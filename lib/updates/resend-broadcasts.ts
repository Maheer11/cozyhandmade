// Resend Broadcasts over plain fetch (no SDK, like lib/subscribe/resend-contacts.ts).
// API checked against the Resend docs on 2026-12-03:
//   POST /broadcasts { segment_id, from, subject, html, text, name, send:false } → { id }
//   POST /broadcasts/{id}/send                                               → { id }
//   GET  /contacts?segment_id=…&limit=100&after=…  → { data:[{ id, unsubscribed }], has_more }
// Broadcasts have no Idempotency-Key support, so double sends are stopped in
// the database instead (lib/updates/service.ts).
//
// Env (server only):
//   RESEND_CONTACTS_API_KEY  Full access key (falls back to RESEND_API_KEY);
//                            a "Sending access" key can't create broadcasts.
//   RESEND_SEGMENT_ID        the "cozi newsletter" segment

const API = "https://api.resend.com";
const TIMEOUT_MS = 15000;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export interface BroadcastInput {
  from: string;
  subject: string;
  html: string;
  text: string;
  /** Internal name shown in the Resend dashboard. */
  name: string;
}

export interface ResendBroadcastsClient {
  /** Creates the broadcast for the subscriber segment without sending it. */
  create(input: BroadcastInput): Promise<Result<string>>;
  send(broadcastId: string): Promise<Result<null>>;
  /** Contacts in the segment that are not unsubscribed: who a broadcast reaches. */
  countRecipients(): Promise<Result<number>>;
}

function apiKey(): string | undefined {
  return process.env.RESEND_CONTACTS_API_KEY || process.env.RESEND_API_KEY || undefined;
}

async function call(method: string, path: string, body?: unknown): Promise<Response | string> {
  const key = apiKey();
  if (!key) return "Resend API key not configured";
  try {
    return await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "User-Agent": "cozihandmade-store",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    return timedOut ? "Resend timed out" : "Network error reaching Resend";
  }
}

/** Resend's own error message, without echoing the whole body into logs. */
async function failure(res: Response, what: string): Promise<string> {
  const data = (await res.json().catch(() => null)) as { message?: unknown } | null;
  const detail = typeof data?.message === "string" ? `: ${data.message.slice(0, 200)}` : "";
  console.error(`Updates: Resend ${what} failed:`, res.status, detail);
  return `Resend ${what} failed (${res.status})${detail}`;
}

export function createResendBroadcastsClient(): ResendBroadcastsClient {
  const segmentId = process.env.RESEND_SEGMENT_ID;

  return {
    async create(input) {
      if (!segmentId) return { ok: false, error: "RESEND_SEGMENT_ID not configured" };
      const res = await call("POST", "/broadcasts", {
        segment_id: segmentId,
        from: input.from,
        subject: input.subject,
        html: input.html,
        text: input.text,
        name: input.name,
        send: false,
      });
      if (typeof res === "string") return { ok: false, error: res };
      if (!res.ok) return { ok: false, error: await failure(res, "create broadcast") };
      const data = (await res.json().catch(() => null)) as { id?: unknown } | null;
      return typeof data?.id === "string" ? { ok: true, value: data.id } : { ok: false, error: "Resend returned no broadcast id" };
    },

    async send(broadcastId) {
      const res = await call("POST", `/broadcasts/${encodeURIComponent(broadcastId)}/send`, {});
      if (typeof res === "string") return { ok: false, error: res };
      if (!res.ok) return { ok: false, error: await failure(res, "send broadcast") };
      return { ok: true, value: null };
    },

    async countRecipients() {
      if (!segmentId) return { ok: false, error: "RESEND_SEGMENT_ID not configured" };
      let count = 0;
      let after: string | undefined;
      // 100 per page; the cap stops a runaway loop if has_more never clears.
      for (let page = 0; page < 500; page++) {
        const q = new URLSearchParams({ segment_id: segmentId, limit: "100", ...(after ? { after } : {}) });
        const res = await call("GET", `/contacts?${q}`);
        if (typeof res === "string") return { ok: false, error: res };
        if (!res.ok) return { ok: false, error: await failure(res, "list contacts") };
        const data = (await res.json().catch(() => null)) as {
          data?: { id?: string; unsubscribed?: boolean }[];
          has_more?: boolean;
        } | null;
        const contacts = data?.data ?? [];
        count += contacts.filter((c) => !c.unsubscribed).length;
        after = contacts.at(-1)?.id;
        if (!data?.has_more || !after) return { ok: true, value: count };
      }
      return { ok: false, error: "Too many contacts to count" };
    },
  };
}
