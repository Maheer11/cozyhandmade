"use client";

// Shows the HTML the server rendered (the exact string a send uses) in an
// iframe at a desktop or phone width. The iframe is sandboxed without
// scripts; same-origin is allowed only so its height can be measured.

import { useEffect, useRef, useState } from "react";

const WIDTHS = { desktop: 700, mobile: 375 } as const;
type Mode = keyof typeof WIDTHS | "text";

export default function EmailPreview({
  html,
  text,
  loading,
  error,
}: {
  html: string;
  text: string;
  loading: boolean;
  error: string | null;
}) {
  const [mode, setMode] = useState<Mode>("desktop");
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(600);

  function measure() {
    const doc = frame.current?.contentDocument;
    if (doc?.documentElement) setHeight(Math.max(300, doc.documentElement.scrollHeight));
  }

  // A width change reflows the email without reloading the iframe.
  useEffect(() => {
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  // Images load after the iframe's load event; re-measure as they arrive.
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    const imgs = Array.from(doc.images);
    imgs.forEach((img) => img.addEventListener("load", measure));
    return () => imgs.forEach((img) => img.removeEventListener("load", measure));
  });

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => setMode(m)}
      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
        mode === m ? "bg-brown text-white" : "text-gray-600 bg-gray-100 hover:bg-gray-200"
      }`}
    >
      {label}
    </button>
  );

  return (
    <section aria-label="Email preview">
      <div className="flex items-center gap-2 mb-3" role="tablist">
        {tab("desktop", `Desktop (${WIDTHS.desktop}px)`)}
        {tab("mobile", `Mobile (${WIDTHS.mobile}px)`)}
        {tab("text", "Plain text")}
        <span className="ml-auto text-xs text-gray-400" aria-live="polite">
          {loading ? "Updating…" : error ? "" : "Exactly what will be sent"}
        </span>
      </div>
      {error && <p className="text-sm text-red-600 mb-2">{error}</p>}
      {mode === "text" ? (
        <pre className="bg-white border border-gray-200 rounded-xl p-4 text-xs whitespace-pre-wrap font-mono text-gray-800 overflow-auto" data-testid="preview-text">
          {text}
        </pre>
      ) : (
        <div className="bg-gray-200 rounded-xl p-4 overflow-auto">
          <iframe
            ref={frame}
            title={`Email preview, ${mode}`}
            data-testid="preview-frame"
            data-width={WIDTHS[mode]}
            srcDoc={html}
            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            onLoad={measure}
            className="block mx-auto bg-white shadow-sm border-0"
            style={{ width: WIDTHS[mode], height }}
          />
        </div>
      )}
    </section>
  );
}
