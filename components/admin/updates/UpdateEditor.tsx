"use client";

// Compose page for an Update: subject, preview text, blocks, live preview,
// "Send test" and "Send to all subscribers". All checks that matter (admin,
// validation, double sends, broadcasts switched off outside production) are
// made on the server; this page only mirrors them for a clearer UI.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import BlockEditor from "./BlockEditor";
import EmailPreview from "./EmailPreview";
import { LIMITS, type Issue, type UpdateContent, type UpdateDto } from "@/lib/updates/blocks";

const INPUT =
  "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-gray-300 disabled:bg-gray-50";
const PRIMARY =
  "px-5 py-2.5 rounded-lg text-sm font-medium text-white bg-burgundy transition-opacity hover:opacity-90 disabled:opacity-50";
const SECONDARY =
  "px-5 py-2.5 rounded-lg text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors disabled:opacity-50";

type Notice = { kind: "ok" | "error"; text: string } | null;

async function json(res: Response): Promise<Record<string, unknown>> {
  return (await res.json().catch(() => ({}))) as Record<string, unknown>;
}

function errorText(data: Record<string, unknown>, fallback: string): string {
  const list = Array.isArray(data.errors) ? ` ${(data.errors as string[]).join(" ")}` : "";
  return (typeof data.error === "string" ? data.error : fallback) + list;
}

export default function UpdateEditor({
  initial,
  sent,
  broadcastsEnabled,
  testEmail,
}: {
  initial: UpdateDto | null;
  /** For a sent update: the exact HTML/text that went out. */
  sent?: { html: string; text: string } | null;
  broadcastsEnabled: boolean;
  /**
   * Where "Send test" goes: the owner's own admin email (UPDATES_TEST_EMAIL).
   * null for every other admin, who doesn't see "Send test" at all.
   */
  testEmail: string | null;
}) {
  const [id, setId] = useState<string | null>(initial?.id ?? null);
  const [content, setContent] = useState<UpdateContent>({
    subject: initial?.subject ?? "",
    previewText: initial?.previewText ?? "",
    blocks: initial?.blocks ?? [],
  });
  const [status, setStatus] = useState(initial?.status ?? "draft");
  const [editable, setEditable] = useState(initial?.editable ?? true);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(content));
  const dirty = JSON.stringify(content) !== savedJson;

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(
    initial?.status === "failed" && initial.lastError ? { kind: "error", text: `Last send failed: ${initial.lastError}` } : null,
  );

  /* ── Preview (server-rendered, debounced) ── */
  const [preview, setPreview] = useState({ html: sent?.html ?? "", text: sent?.text ?? "" });
  const [issues, setIssues] = useState<{ errors: Issue[]; warnings: Issue[] }>({ errors: [], warnings: [] });
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (sent) return; // history: show what was actually sent
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const res = await fetch("/api/admin/updates/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(content),
          signal: ctrl.signal,
        });
        const data = await json(res);
        if (!res.ok) throw new Error(errorText(data, "Preview failed."));
        setPreview({ html: String(data.html ?? ""), text: String(data.text ?? "") });
        setIssues({ errors: (data.errors as Issue[]) ?? [], warnings: (data.warnings as Issue[]) ?? [] });
        setPreviewError(null);
      } catch (err) {
        if (!ctrl.signal.aborted) setPreviewError(err instanceof Error ? err.message : "Preview failed.");
      } finally {
        if (!ctrl.signal.aborted) setPreviewLoading(false);
      }
    }, 400);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [content, sent]);

  /* ── Unsaved-changes guard ── */
  const leaving = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { if (!leaving.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /* ── Save ── */
  const save = useCallback(async (): Promise<string | null> => {
    setSaving(true);
    try {
      const body = JSON.stringify(content);
      const res = await fetch(id ? `/api/admin/updates/${id}` : "/api/admin/updates", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const data = await json(res);
      if (!res.ok) {
        setNotice({ kind: "error", text: errorText(data, "Couldn't save the draft.") });
        return null;
      }
      const saved = data.update as UpdateDto;
      setId(saved.id);
      setStatus(saved.status);
      setEditable(saved.editable);
      setSavedJson(body);
      if (!id) window.history.replaceState(null, "", `/admin/updates/${saved.id}`);
      return saved.id;
    } catch {
      setNotice({ kind: "error", text: "Couldn't save the draft. Check your connection." });
      return null;
    } finally {
      setSaving(false);
    }
  }, [content, id]);

  async function deleteDraft() {
    if (!id || !window.confirm("Delete this draft? This can't be undone.")) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/updates/${id}`, { method: "DELETE" });
      if (res.ok) {
        leaving.current = true; // nothing left to warn about
        window.location.assign("/admin/updates");
        return;
      }
      setNotice({ kind: "error", text: errorText(await json(res), "Couldn't delete the draft.") });
    } catch {
      setNotice({ kind: "error", text: "Couldn't delete the draft. Check your connection." });
    } finally {
      setSaving(false);
    }
  }

  /** The saved id, saving first when there are unsaved changes. */
  async function ensureSaved(): Promise<string | null> {
    return !id || dirty ? save() : id;
  }

  /* ── Send test ── */
  const [testing, setTesting] = useState(false);

  async function sendTest() {
    if (testing || !testEmail) return;
    setTesting(true);
    setNotice(null);
    try {
      const savedId = await ensureSaved();
      if (!savedId) return;
      // No address in the body: the server always sends to the owner's email.
      const res = await fetch(`/api/admin/updates/${savedId}/test`, { method: "POST" });
      const data = await json(res);
      setNotice(res.ok ? { kind: "ok", text: `Test sent to ${String(data.to ?? testEmail)}.` } : { kind: "error", text: errorText(data, "Test not sent.") });
    } catch {
      setNotice({ kind: "error", text: "Test not sent. Check your connection." });
    } finally {
      setTesting(false);
    }
  }

  /* ── Send to all ── */
  const [confirm, setConfirm] = useState<{ count: number } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);
  const inFlight = useRef(false);
  const confirmBtn = useRef<HTMLButtonElement>(null);

  async function openConfirm() {
    if (preparing || broadcasting) return;
    setNotice(null);
    if (issues.errors.length) {
      setNotice({ kind: "error", text: "Fix the problems marked in red first." });
      return;
    }
    setPreparing(true);
    try {
      const savedId = await ensureSaved();
      if (!savedId) return;
      const res = await fetch("/api/admin/updates/recipients");
      const data = await json(res);
      if (!res.ok) {
        setNotice({ kind: "error", text: errorText(data, "Couldn't count subscribers.") });
        return;
      }
      setConfirm({ count: Number(data.count ?? 0) });
    } catch {
      setNotice({ kind: "error", text: "Couldn't count subscribers. Check your connection." });
    } finally {
      setPreparing(false);
    }
  }

  async function sendToAll() {
    if (inFlight.current || !id) return; // blocks double clicks before React re-renders
    inFlight.current = true;
    setBroadcasting(true);
    try {
      const res = await fetch(`/api/admin/updates/${id}/send`, { method: "POST" });
      const data = await json(res);
      if (res.ok) {
        setStatus("sent");
        setEditable(false);
        setNotice({ kind: "ok", text: `Sent to ${Number(data.recipientCount ?? confirm?.count ?? 0)} subscribers.` });
      } else {
        setNotice({ kind: "error", text: errorText(data, "Not sent.") });
        // 502: the server recorded the failure; reload to see whether the
        // draft is still editable (it isn't once Resend has the broadcast).
        if (res.status === 502) { setStatus("failed"); setEditable(false); }
        if (res.status === 409) setEditable(false);
      }
      setConfirm(null);
    } catch {
      setNotice({ kind: "error", text: "The request failed. Check the Updates list before trying again: it may have been sent." });
      setConfirm(null);
    } finally {
      setBroadcasting(false);
      inFlight.current = false;
    }
  }

  useEffect(() => {
    if (!confirm) return;
    confirmBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !inFlight.current) setConfirm(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm]);

  const generalIssues = useMemo(
    () => ({ errors: issues.errors.filter((x) => !x.blockId), warnings: issues.warnings.filter((x) => !x.blockId) }),
    [issues],
  );
  const locked = !editable;
  const sentInfo = status === "sent" && initial?.sentAt
    ? `Sent ${new Date(initial.sentAt).toLocaleString("en-IE")} to ${initial.recipientCount ?? "?"} subscribers${initial.sentBy ? ` by ${initial.sentBy}` : ""}.`
    : null;

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Link href="/admin/updates" className="text-gray-400 hover:text-gray-600 transition-colors" aria-label="Back to updates">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </Link>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-gray-900">{id ? "Edit update" : "New update"}</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {status === "sent" ? "Sent (read-only)" : status === "sending" ? "Sending…" : locked ? "Locked: a send already reached Resend" : dirty ? "Unsaved changes" : id ? "Draft saved" : "Not saved yet"}
          </p>
        </div>
        {!locked && (
          <div className="ml-auto flex gap-2">
            {id && (
              <button type="button" className={SECONDARY} disabled={saving} onClick={deleteDraft}>
                Delete draft
              </button>
            )}
            <button type="button" className={SECONDARY} disabled={saving || (!dirty && !!id)} onClick={() => save()}>
              {saving ? "Saving…" : "Save draft"}
            </button>
          </div>
        )}
      </div>

      {sentInfo && <p className="mb-4 px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">{sentInfo}</p>}
      {notice && (
        <p
          role={notice.kind === "error" ? "alert" : "status"}
          className={`mb-4 px-4 py-3 rounded-lg text-sm border ${notice.kind === "ok" ? "bg-green-50 border-green-200 text-green-800" : "bg-red-50 border-red-200 text-red-700"}`}
        >
          {notice.text}
        </p>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-start">
        {/* Compose */}
        <div className="space-y-6 min-w-0">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
            <div>
              <label htmlFor="update-subject" className="block text-sm font-medium text-gray-700 mb-1">Subject line</label>
              <input
                id="update-subject"
                className={INPUT}
                value={content.subject}
                maxLength={LIMITS.subject}
                disabled={locked}
                onChange={(e) => setContent({ ...content, subject: e.target.value })}
                placeholder="New in: the winter collection"
              />
            </div>
            <div>
              <label htmlFor="update-preview-text" className="block text-sm font-medium text-gray-700 mb-1">Preview text</label>
              <input
                id="update-preview-text"
                className={INPUT}
                value={content.previewText}
                maxLength={LIMITS.previewText}
                disabled={locked}
                onChange={(e) => setContent({ ...content, previewText: e.target.value })}
                placeholder="Shown after the subject in most inboxes"
              />
            </div>
            {(generalIssues.errors.length > 0 || generalIssues.warnings.length > 0) && (
              <ul className="space-y-0.5">
                {generalIssues.errors.map((x, n) => <li key={`e${n}`} className="text-xs text-red-600">{x.message}</li>)}
                {generalIssues.warnings.map((x, n) => <li key={`w${n}`} className="text-xs text-amber-700">{x.message}</li>)}
              </ul>
            )}
          </div>

          <BlockEditor blocks={content.blocks} disabled={locked} issues={issues} onChange={(blocks) => setContent({ ...content, blocks })} />

          {/* Sending */}
          {status !== "sent" && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-5">
              {/* Only the owner's admin account sees this; tests go to that account only. */}
              {testEmail && (
                <div>
                  <p className="block text-sm font-medium text-gray-700 mb-1">Send a test to yourself</p>
                  <div className="flex items-center gap-3">
                    <button type="button" className={SECONDARY} disabled={testing} onClick={sendTest}>
                      {testing ? "Sending…" : "Send test"}
                    </button>
                    <span className="text-sm text-gray-600 truncate" data-testid="test-recipient">{testEmail}</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1.5">Only goes to your admin email. Subject starts with [Test]. The unsubscribe link only works in the real send.</p>
                </div>
              )}

              <div className={testEmail ? "border-t border-gray-100 pt-5" : ""}>
                <button
                  type="button"
                  className={PRIMARY}
                  disabled={!broadcastsEnabled || preparing || broadcasting || status === "sending" || (locked && status !== "failed")}
                  onClick={openConfirm}
                >
                  {preparing ? "Checking…" : "Send to all subscribers"}
                </button>
                {!broadcastsEnabled && (
                  <p className="text-xs text-gray-500 mt-2">
                    Switched off here: sending to subscribers only works on the live site with UPDATES_BROADCAST_ENABLED=true.{testEmail ? " Use Send test." : ""}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Preview */}
        <div className="xl:sticky xl:top-6 min-w-0">
          <EmailPreview html={preview.html} text={preview.text} loading={previewLoading} error={previewError} />
        </div>
      </div>

      {/* Confirm dialog */}
      {confirm && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="confirm-title" className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h2 id="confirm-title" className="text-lg font-semibold text-gray-900">
              Send to {confirm.count} {confirm.count === 1 ? "subscriber" : "subscribers"}?
            </h2>
            <p className="text-sm text-gray-600 mt-2">
              &ldquo;{content.subject}&rdquo; goes out now from the Cozi newsletter list. This can&rsquo;t be undone.
            </p>
            <div className="flex justify-end gap-2 mt-6">
              <button type="button" className={SECONDARY} disabled={broadcasting} onClick={() => setConfirm(null)}>Cancel</button>
              <button ref={confirmBtn} type="button" className={PRIMARY} disabled={broadcasting} onClick={sendToAll}>
                {broadcasting ? "Sending…" : `Send to ${confirm.count}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
