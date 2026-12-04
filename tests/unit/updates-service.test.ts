// "Updates" sending rules (lib/updates/service.ts) on in-memory fakes:
// no Supabase, no Resend, no emails sent.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  broadcastsEnabled,
  deleteDraft,
  saveDraft,
  sendTest,
  sendToAll,
  type UpdateRow,
  type UpdatesDeps,
  type UpdateStore,
} from "@/lib/updates/service";
import type { ResendBroadcastsClient } from "@/lib/updates/resend-broadcasts";

const SITE = "https://cozihandmade.com";
const GOOD = { subject: "New in", previewText: "Fresh", blocks: [{ id: "t", type: "text", text: "Hello" }] };

function fakeStore(initial: Partial<UpdateRow>[] = []) {
  const rows: UpdateRow[] = initial.map((r, i) => ({
    id: `00000000-0000-0000-0000-00000000000${i + 1}`,
    subject: GOOD.subject,
    preview_text: GOOD.previewText,
    blocks: GOOD.blocks,
    status: "draft",
    html_snapshot: null,
    text_snapshot: null,
    resend_broadcast_id: null,
    recipient_count: null,
    sent_at: null,
    sent_by: null,
    last_error: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...r,
  }));
  const matches = (r: UpdateRow, w: { status: string[]; noBroadcast?: boolean }) =>
    w.status.includes(r.status) && (!w.noBroadcast || !r.resend_broadcast_id);
  const store: UpdateStore = {
    async list() { return rows; },
    async get(id) { return rows.find((r) => r.id === id) ?? null; },
    async insert(f) { const r = { ...rows[0], ...f } as UpdateRow; rows.push(r); return r; },
    // Synchronous check-and-set, like the conditional UPDATE in Postgres.
    async update(id, patch, w) {
      const r = rows.find((x) => x.id === id);
      if (!r || !matches(r, w)) return null;
      Object.assign(r, patch);
      return { ...r };
    },
    async delete(id, w) {
      const i = rows.findIndex((x) => x.id === id && matches(x, w));
      if (i < 0) return false;
      rows.splice(i, 1);
      return true;
    },
  };
  return { rows, store };
}

function fakeBroadcasts(opts: { failSend?: number; count?: number } = {}) {
  const calls = { create: 0, send: [] as string[] };
  let sendFailures = opts.failSend ?? 0;
  const client: ResendBroadcastsClient = {
    async create(input) {
      calls.create++;
      expect(input.html).toContain("{{{RESEND_UNSUBSCRIBE_URL}}}");
      return { ok: true, value: `bc-${calls.create}` };
    },
    async send(id) {
      calls.send.push(id);
      if (sendFailures > 0) { sendFailures--; return { ok: false, error: "Resend send broadcast failed (500)" }; }
      return { ok: true, value: null };
    },
    async countRecipients() { return { ok: true, value: opts.count ?? 4 }; },
  };
  return { calls, client };
}

let emails: { to: string; from: string; subject: string; html: string; text: string }[];

function deps(store: UpdateStore, broadcasts: ResendBroadcastsClient, over: Partial<UpdatesDeps> = {}): UpdatesDeps {
  return {
    store,
    broadcasts,
    siteUrl: SITE,
    from: "Cozi Handmade <studio@orders.cozihandmade.com>",
    broadcastsEnabled: true,
    now: () => new Date("2026-12-03T10:00:00Z"),
    async sendEmail(m) { emails.push(m); return { sent: true }; },
    ...over,
  };
}

const ID = "00000000-0000-0000-0000-000000000001";
beforeEach(() => { emails = []; });

describe("sendToAll", () => {
  it("is refused when broadcasts are switched off (development), touching nothing", async () => {
    const db = fakeStore([{}]);
    const bc = fakeBroadcasts();
    expect(await sendToAll(ID, "owner@x.ie", deps(db.store, bc.client, { broadcastsEnabled: false }))).toEqual({ kind: "disabled" });
    expect(bc.calls.create).toBe(0);
    expect(db.rows[0].status).toBe("draft");
  });

  it("sends once: creates the broadcast, records it, marks the row sent", async () => {
    const db = fakeStore([{}]);
    const bc = fakeBroadcasts({ count: 7 });
    expect(await sendToAll(ID, "owner@x.ie", deps(db.store, bc.client))).toEqual({ kind: "sent", recipientCount: 7 });
    expect(bc.calls).toEqual({ create: 1, send: ["bc-1"] });
    expect(db.rows[0]).toMatchObject({
      status: "sent",
      resend_broadcast_id: "bc-1",
      recipient_count: 7,
      sent_by: "owner@x.ie",
      sent_at: "2026-12-03T10:00:00.000Z",
    });
    expect(db.rows[0].html_snapshot).toContain("{{{RESEND_UNSUBSCRIBE_URL}}}");
  });

  it("blocks double submits: two requests at once send one broadcast", async () => {
    const db = fakeStore([{}]);
    const bc = fakeBroadcasts();
    const d = deps(db.store, bc.client);
    const results = await Promise.all([sendToAll(ID, "a@x.ie", d), sendToAll(ID, "a@x.ie", d)]);
    expect(results.map((r) => r.kind).sort()).toEqual(["busy", "sent"]);
    expect(bc.calls.create).toBe(1);
    expect(bc.calls.send).toHaveLength(1);
  });

  it("refuses to send an update twice", async () => {
    const db = fakeStore([{ status: "sent" }]);
    const bc = fakeBroadcasts();
    expect((await sendToAll(ID, "a@x.ie", deps(db.store, bc.client))).kind).toBe("already_sent");
    expect(bc.calls.create).toBe(0);
  });

  it("refuses invalid content before claiming the row", async () => {
    const db = fakeStore([{ subject: "" }]);
    const bc = fakeBroadcasts();
    const r = await sendToAll(ID, "a@x.ie", deps(db.store, bc.client));
    expect(r).toMatchObject({ kind: "invalid", errors: ["Add a subject line."] });
    expect(db.rows[0].status).toBe("draft");
  });

  it("refuses when nobody is subscribed", async () => {
    const db = fakeStore([{}]);
    expect((await sendToAll(ID, "a@x.ie", deps(db.store, fakeBroadcasts({ count: 0 }).client))).kind).toBe("no_recipients");
    expect(db.rows[0].status).toBe("draft");
  });

  it("a failed send keeps the broadcast id; the retry sends the same broadcast, never a second one", async () => {
    const db = fakeStore([{}]);
    const bc = fakeBroadcasts({ failSend: 1 });
    const d = deps(db.store, bc.client);

    expect((await sendToAll(ID, "a@x.ie", d)).kind).toBe("error");
    expect(db.rows[0]).toMatchObject({ status: "failed", resend_broadcast_id: "bc-1" });
    expect(db.rows[0].last_error).toContain("500");

    // Locked: can't be edited into something different from what Resend holds.
    expect((await saveDraft(ID, { ...GOOD, subject: "Changed" }, d)).kind).toBe("locked");

    expect((await sendToAll(ID, "a@x.ie", d)).kind).toBe("sent");
    expect(bc.calls.create).toBe(1);
    expect(bc.calls.send).toEqual(["bc-1", "bc-1"]);
  });
});

describe("drafts", () => {
  it("saves while draft; locked once sent; never deletes a sent update", async () => {
    const db = fakeStore([{}, { status: "sent" }]);
    const d = deps(db.store, fakeBroadcasts().client);
    const saved = await saveDraft(ID, { ...GOOD, subject: "  Edited  " }, d);
    expect(saved.kind).toBe("ok");
    expect(db.rows[0].subject).toBe("Edited");

    const sentId = db.rows[1].id;
    expect((await saveDraft(sentId, GOOD, d)).kind).toBe("locked");
    expect(await deleteDraft(sentId, d)).toBe("locked");
    expect(await deleteDraft("00000000-0000-0000-0000-000000000009", d)).toBe("not_found");
    expect(await deleteDraft(ID, d)).toBe("ok");
  });
});

describe("sendTest", () => {
  it("sends the saved update to one address from EMAIL_FROM, marked [Test], unsubscribe placeholder replaced", async () => {
    const db = fakeStore([{}]);
    const r = await sendTest(ID, " Owner@Example.com ", deps(db.store, fakeBroadcasts().client));
    expect(r).toEqual({ kind: "sent", to: "owner@example.com" });
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: "owner@example.com", from: "Cozi Handmade <studio@orders.cozihandmade.com>", subject: "[Test] New in" });
    expect(emails[0].html).not.toContain("RESEND_UNSUBSCRIBE_URL");
    expect(emails[0].text).toContain("Hello");
  });

  it("rejects a bad address, invalid content, and a missing sender", async () => {
    const db = fakeStore([{}, { subject: "" }]);
    const d = deps(db.store, fakeBroadcasts().client);
    expect((await sendTest(ID, "not-an-email", d)).kind).toBe("invalid_email");
    expect((await sendTest(db.rows[1].id, "a@b.ie", d)).kind).toBe("invalid");
    expect((await sendTest(ID, "a@b.ie", { ...d, from: undefined })).kind).toBe("not_configured");
    expect(emails).toHaveLength(0);
  });
});

describe("broadcastsEnabled()", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is true only on the production deployment with the switch on", () => {
    const cases: [string | undefined, string | undefined, boolean][] = [
      ["production", "true", true],
      ["production", undefined, false],
      ["preview", "true", false],
      [undefined, "true", false],
    ];
    for (const [env, flag, expected] of cases) {
      vi.stubEnv("VERCEL_ENV", env as string);
      vi.stubEnv("UPDATES_BROADCAST_ENABLED", flag as string);
      expect(broadcastsEnabled()).toBe(expected);
    }
  });
});
