// "Updates": product-update emails to every confirmed subscriber. Server only.
//
//   createDraft / saveDraft / deleteDraft   product_updates rows (migration 019)
//   preview                                  normalise + validate + render
//   sendTest                                 one email to one address (EMAIL_FROM)
//   sendToAll                                Resend Broadcast to RESEND_SEGMENT_ID
//
// Safety:
// - Callers (the API routes) check the admin on the server first.
// - sendToAll is refused unless broadcastsEnabled() — production AND
//   UPDATES_BROADCAST_ENABLED=true — so development can only "Send test".
// - Double submits: the row is CLAIMED with a conditional update
//   (draft|failed → sending). Only one request can win it; the rest get "busy".
//   Resend has no idempotency key for broadcasts, so this is the only guard.
// - A failed send that already created a Resend broadcast keeps its id; a retry
//   sends that same broadcast instead of creating a second one, and the draft
//   stays locked so it can't drift from what Resend holds.
//
// Dependencies are injected so tests run on fakes (never production data).

import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { emailProblem, normaliseEmail } from "@/lib/intro";
import { normalizeContent, validateUpdate, type UpdateContent, type UpdateDto, type Validation } from "./blocks";
import { renderUpdate, RESEND_UNSUBSCRIBE_PLACEHOLDER, type RenderedUpdate } from "./render";
import { createResendBroadcastsClient, type ResendBroadcastsClient } from "./resend-broadcasts";

export type UpdateStatus = "draft" | "sending" | "sent" | "failed";

export interface UpdateRow {
  id: string;
  subject: string;
  preview_text: string;
  blocks: unknown;
  status: UpdateStatus;
  html_snapshot: string | null;
  text_snapshot: string | null;
  resend_broadcast_id: string | null;
  recipient_count: number | null;
  sent_at: string | null;
  sent_by: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpdateWhere {
  status: UpdateStatus[];
  /** Also require resend_broadcast_id to be null. */
  noBroadcast?: boolean;
}

/** The queries this module needs, so tests can fake them. */
export interface UpdateStore {
  list(): Promise<UpdateRow[]>;
  get(id: string): Promise<UpdateRow | null>;
  insert(fields: Partial<UpdateRow>): Promise<UpdateRow>;
  /** Updates only when the row matches `where`; returns the new row, or null when it didn't match. */
  update(id: string, patch: Partial<UpdateRow>, where: UpdateWhere): Promise<UpdateRow | null>;
  delete(id: string, where: UpdateWhere): Promise<boolean>;
}

export interface UpdatesDeps {
  store: UpdateStore;
  broadcasts: ResendBroadcastsClient;
  sendEmail: (msg: { to: string; from: string; subject: string; html: string; text: string }) => Promise<{ sent: boolean; error?: string }>;
  siteUrl: string;
  /** EMAIL_FROM, e.g. "Cozi Handmade <studio@orders.cozihandmade.com>". */
  from: string | undefined;
  broadcastsEnabled: boolean;
  now: () => Date;
}

export class UpdatesUnavailable extends Error {}

/** Drafts can be edited; so can a failed send that never reached Resend. */
const EDITABLE: UpdateWhere = { status: ["draft", "failed"], noBroadcast: true };

export function isEditable(row: Pick<UpdateRow, "status" | "resend_broadcast_id">): boolean {
  return row.status === "draft" || (row.status === "failed" && !row.resend_broadcast_id);
}

export function contentOf(row: Pick<UpdateRow, "subject" | "preview_text" | "blocks">): UpdateContent {
  return normalizeContent({ subject: row.subject, previewText: row.preview_text, blocks: row.blocks });
}

export function toDto(row: UpdateRow): UpdateDto {
  return {
    id: row.id,
    ...contentOf(row),
    status: row.status,
    editable: isEditable(row),
    recipientCount: row.recipient_count,
    sentAt: row.sent_at,
    sentBy: row.sent_by,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function fields(c: UpdateContent): Partial<UpdateRow> {
  return { subject: c.subject, preview_text: c.previewText, blocks: c.blocks };
}

/* ── Drafts ─────────────────────────────────────────────────────────────── */

export async function createDraft(input: unknown, deps: Pick<UpdatesDeps, "store">): Promise<UpdateRow> {
  return deps.store.insert({ ...fields(normalizeContent(input)), status: "draft" });
}

export type SaveResult = { kind: "ok"; row: UpdateRow } | { kind: "not_found" } | { kind: "locked" };

export async function saveDraft(id: string, input: unknown, deps: Pick<UpdatesDeps, "store">): Promise<SaveResult> {
  const row = await deps.store.update(id, { ...fields(normalizeContent(input)), status: "draft", last_error: null }, EDITABLE);
  if (row) return { kind: "ok", row };
  return (await deps.store.get(id)) ? { kind: "locked" } : { kind: "not_found" };
}

export async function deleteDraft(id: string, deps: Pick<UpdatesDeps, "store">): Promise<SaveResult["kind"]> {
  if (await deps.store.delete(id, EDITABLE)) return "ok";
  return (await deps.store.get(id)) ? "locked" : "not_found";
}

/* ── Preview ────────────────────────────────────────────────────────────── */

export interface Preview extends RenderedUpdate, Validation {}

/** Exactly the HTML a broadcast would carry (with Resend's unsubscribe placeholder). */
export function preview(input: unknown, siteUrl: string): Preview {
  const content = normalizeContent(input);
  return { ...renderUpdate(content, { siteUrl }), ...validateUpdate(content) };
}

/* ── Send test ──────────────────────────────────────────────────────────── */

export type TestResult =
  | { kind: "sent"; to: string }
  | { kind: "invalid_email"; message: string }
  | { kind: "invalid"; errors: string[] }
  | { kind: "not_found" }
  | { kind: "not_configured" }
  | { kind: "error"; message: string };

/**
 * Sends the saved update to one address. The unsubscribe placeholder only
 * works in a Broadcast, so a test points it at "#" instead of showing the raw
 * {{{…}}} text.
 */
export async function sendTest(id: string, rawTo: unknown, deps: UpdatesDeps): Promise<TestResult> {
  const toRaw = typeof rawTo === "string" ? rawTo : "";
  const problem = emailProblem(toRaw);
  if (problem) return { kind: "invalid_email", message: problem };
  const to = normaliseEmail(toRaw);

  const row = await deps.store.get(id);
  if (!row) return { kind: "not_found" };
  const content = contentOf(row);
  const { errors } = validateUpdate(content);
  if (errors.length) return { kind: "invalid", errors: errors.map((e) => e.message) };
  if (!deps.from) return { kind: "not_configured" };

  const r = renderUpdate(content, { siteUrl: deps.siteUrl, unsubscribeUrl: "#" });
  const res = await deps.sendEmail({ to, from: deps.from, subject: `[Test] ${r.subject}`, html: r.html, text: r.text });
  return res.sent ? { kind: "sent", to } : { kind: "error", message: res.error ?? "Email not sent" };
}

/* ── Send to all subscribers ────────────────────────────────────────────── */

export type BroadcastResult =
  | { kind: "sent"; recipientCount: number }
  | { kind: "disabled" }
  | { kind: "not_found" }
  | { kind: "already_sent" }
  | { kind: "busy" }
  | { kind: "invalid"; errors: string[] }
  | { kind: "no_recipients" }
  | { kind: "not_configured" }
  | { kind: "error"; message: string };

export async function sendToAll(id: string, adminEmail: string, deps: UpdatesDeps): Promise<BroadcastResult> {
  if (!deps.broadcastsEnabled) return { kind: "disabled" };

  const row = await deps.store.get(id);
  if (!row) return { kind: "not_found" };
  if (row.status === "sent") return { kind: "already_sent" };
  if (row.status === "sending") return { kind: "busy" };

  const content = contentOf(row);
  const { errors } = validateUpdate(content);
  if (errors.length) return { kind: "invalid", errors: errors.map((e) => e.message) };
  if (!deps.from) return { kind: "not_configured" };

  const count = await deps.broadcasts.countRecipients();
  if (!count.ok) return { kind: "error", message: count.error };
  if (count.value === 0) return { kind: "no_recipients" };

  const rendered = renderUpdate(content, { siteUrl: deps.siteUrl, unsubscribeUrl: RESEND_UNSUBSCRIBE_PLACEHOLDER });

  // The claim: only one request can move the row out of draft/failed.
  const claimed = await deps.store.update(
    id,
    {
      status: "sending",
      last_error: null,
      html_snapshot: rendered.html,
      text_snapshot: rendered.text,
      recipient_count: count.value,
    },
    { status: ["draft", "failed"] },
  );
  if (!claimed) return { kind: "busy" };

  const fail = async (message: string): Promise<BroadcastResult> => {
    try {
      await deps.store.update(id, { status: "failed", last_error: message.slice(0, 500) }, { status: ["sending"] });
    } catch (err) {
      console.error("Updates: could not record the failure:", err);
    }
    return { kind: "error", message };
  };

  try {
    let broadcastId = claimed.resend_broadcast_id;
    if (!broadcastId) {
      const created = await deps.broadcasts.create({
        from: deps.from,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        name: `Update: ${rendered.subject} (${deps.now().toISOString().slice(0, 10)})`.slice(0, 200),
      });
      if (!created.ok) return await fail(created.error);
      broadcastId = created.value;
      // Recorded before sending, so a retry reuses it instead of creating another.
      await deps.store.update(id, { resend_broadcast_id: broadcastId }, { status: ["sending"] });
    }

    const sent = await deps.broadcasts.send(broadcastId);
    if (!sent.ok) return await fail(sent.error);

    await deps.store.update(
      id,
      { status: "sent", sent_at: deps.now().toISOString(), sent_by: adminEmail },
      { status: ["sending"] },
    );
    return { kind: "sent", recipientCount: count.value };
  } catch (err) {
    return await fail(err instanceof Error ? err.message : "Unexpected error");
  }
}

/* ── Real dependencies ──────────────────────────────────────────────────── */

/** Broadcasts only from the production deployment, and only when switched on. */
export function broadcastsEnabled(): boolean {
  return process.env.VERCEL_ENV === "production" && process.env.UPDATES_BROADCAST_ENABLED === "true";
}

const COLUMNS =
  "id, subject, preview_text, blocks, status, html_snapshot, text_snapshot, resend_broadcast_id, recipient_count, sent_at, sent_by, last_error, created_at, updated_at";

export function createSupabaseUpdateStore(): UpdateStore {
  // product_updates is newer than lib/supabase/types.ts (migration 019).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;
  try {
    db = createAdminClient();
  } catch (err) {
    throw new UpdatesUnavailable(String(err));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where = (q: any, w: UpdateWhere) => {
    q = q.in("status", w.status);
    return w.noBroadcast ? q.is("resend_broadcast_id", null) : q;
  };
  return {
    async list() {
      const { data, error } = await db.from("product_updates").select(COLUMNS).order("updated_at", { ascending: false }).limit(200);
      if (error) throw new UpdatesUnavailable(error.message);
      return (data ?? []) as UpdateRow[];
    },
    async get(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const { data, error } = await db.from("product_updates").select(COLUMNS).eq("id", id).maybeSingle();
      if (error) throw new UpdatesUnavailable(error.message);
      return (data as UpdateRow | null) ?? null;
    },
    async insert(fields) {
      const { data, error } = await db.from("product_updates").insert(fields).select(COLUMNS).single();
      if (error) throw new UpdatesUnavailable(error.message);
      return data as UpdateRow;
    },
    async update(id, patch, w) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const { data, error } = await where(db.from("product_updates").update(patch).eq("id", id), w).select(COLUMNS).maybeSingle();
      if (error) throw new UpdatesUnavailable(error.message);
      return (data as UpdateRow | null) ?? null;
    },
    async delete(id, w) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
      const { data, error } = await where(db.from("product_updates").delete().eq("id", id), w).select("id");
      if (error) throw new UpdatesUnavailable(error.message);
      return (data ?? []).length > 0;
    },
  };
}

export function realUpdatesDeps(siteUrl: string): UpdatesDeps {
  return {
    store: createSupabaseUpdateStore(),
    broadcasts: createResendBroadcastsClient(),
    sendEmail: (m) => sendEmail({ to: m.to, from: m.from, subject: m.subject, html: m.html, text: m.text }),
    siteUrl,
    from: process.env.EMAIL_FROM || undefined,
    broadcastsEnabled: broadcastsEnabled(),
    now: () => new Date(),
  };
}
