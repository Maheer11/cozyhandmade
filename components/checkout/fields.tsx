"use client";

// Form fields shared by the checkout (app/checkout/page.tsx) and the custom
// order delivery step (app/custom-order/[slug]). Moved here unchanged from
// the checkout page so both use the same fields, look and behaviour.

import { useState, useEffect, useRef } from "react";

export function IcoWarning() {
  return (
    <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round"
            d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────
   FORM FIELDS
   Shared warm-neutral border/surface + a single umber (#8B2035) focus
   treatment across every field in checkout — border colour change plus a
   soft matching ring, not a competing browser-default outline on top.
───────────────────────────────────────────────────────── */
// text-base (16px) on mobile is NOT a style choice — iOS Safari auto-zooms
// the viewport whenever a focused input renders below 16px, which shifts the
// page sideways mid-typing and leaves the user scrolled off-target. That
// zoom is the single biggest cause of a mobile checkout feeling broken.
// sm:text-sm restores the smaller size from tablet up, where no browser
// zooms and the tighter type looks better.
export const FIELD_BASE =
  "w-full h-12 px-4 rounded-tile bg-white text-brown text-base sm:text-sm font-body " +
  "placeholder:text-[#7A6A62]/70 focus:outline-none transition-colors duration-150 " +
  "disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-[#F5F4F0]";
export const FIELD_OK = "border border-[#7A6A62] focus:border-2 focus:border-[#4D1808] focus:px-[15px]";

export const FIELD_ERROR = "border-2 border-error focus:border-error px-[15px]";

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1 text-xs text-error font-body">
      <IcoWarning />
      {message}
    </p>
  );
}

export function Field({
  id, label, type = "text", inputMode, autoComplete, placeholder, value, onChange, onBlur,
  error, span2 = false,
}: {
  id: string; label: string; type?: string;
  inputMode?: "text" | "email" | "tel" | "numeric" | "search" | "url" | "none" | "decimal";
  autoComplete?: string;
  placeholder: string;
  value: string; onChange: (v: string) => void; onBlur?: () => void;
  error?: string; span2?: boolean;
}) {
  const errorId = `${id}-error`;
  return (
    <div className={span2 ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="block type-small font-semibold text-brown mb-2">
        {label}
      </label>
      <input
        id={id} type={type} inputMode={inputMode} autoComplete={autoComplete}
        placeholder={placeholder} value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        className={`${FIELD_BASE} ${error ? FIELD_ERROR : FIELD_OK}`}
      />
      <FieldError id={errorId} message={error} />
    </div>
  );
}

export interface SelectOption { value: string; label: string; }

// Fully custom listbox — NOT a native <select>. Native <select> option
// popups render as an unstyleable OS/browser list in every browser (a real
// CSS platform limitation, not something fixable with classNames on the
// <select> itself), which is exactly what looked out of place against the
// rest of this hand-styled checkout form. This renders its own dropdown
// panel so both the closed trigger AND the open option list match the
// site's design — at the cost of implementing keyboard nav / a11y
// ourselves instead of getting it for free from the browser.
export function SelectField({ id, label, value, onChange, onBlur, error, options, placeholder, span2 = false }: {
  id: string; label: string; value: string; onChange: (v: string) => void; onBlur?: () => void;
  error?: string; options: SelectOption[]; placeholder?: string; span2?: boolean;
}) {
  const errorId = `${id}-error`;
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeaheadRef = useRef("");
  const typeaheadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selectedLabel = selectedIndex >= 0 ? options[selectedIndex].label : "";

  // Close on outside click/tap, same as any native dropdown would.
  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        onBlur?.();
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open, onBlur]);

  // Keep the highlighted option scrolled into view as it changes via keyboard.
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.children[highlighted] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [open, highlighted]);

  function openList() {
    setHighlighted(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }

  function selectIndex(i: number) {
    const opt = options[i];
    if (!opt) return;
    onChange(opt.value);
    setOpen(false);
    onBlur?.();
  }

  function handleTriggerKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openList();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setHighlighted((h) => Math.min(h + 1, options.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlighted((h) => Math.max(h - 1, 0));
        break;
      case "Home":
        e.preventDefault();
        setHighlighted(0);
        break;
      case "End":
        e.preventDefault();
        setHighlighted(options.length - 1);
        break;
      case "Enter":
        e.preventDefault();
        selectIndex(highlighted);
        break;
      case "Escape":
        e.preventDefault();
        setOpen(false);
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        // Typeahead: typing letters jumps to the first matching option,
        // same behaviour a native <select> gives you for free.
        if (e.key.length === 1 && /[a-z0-9]/i.test(e.key)) {
          if (typeaheadTimerRef.current) clearTimeout(typeaheadTimerRef.current);
          typeaheadRef.current += e.key.toLowerCase();
          const match = options.findIndex((o) => o.label.toLowerCase().startsWith(typeaheadRef.current));
          if (match >= 0) setHighlighted(match);
          typeaheadTimerRef.current = setTimeout(() => { typeaheadRef.current = ""; }, 600);
        }
    }
  }

  return (
    <div className={span2 ? "sm:col-span-2" : ""} ref={containerRef}>
      <label id={`${id}-label`} htmlFor={id} className="block type-small font-semibold text-brown mb-2">
        {label}
      </label>
      <div className="relative">
        <button
          type="button" id={id}
          onClick={() => (open ? setOpen(false) : openList())}
          onKeyDown={handleTriggerKeyDown}
          role="combobox" aria-haspopup="listbox" aria-expanded={open}
          aria-labelledby={`${id}-label`} aria-controls={`${id}-listbox`}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className={`${FIELD_BASE} flex items-center justify-between text-left pr-10 cursor-pointer ${error ? FIELD_ERROR : FIELD_OK}`}>
          <span className={selectedLabel ? "" : "text-[#7A6A62]/70"}>
            {selectedLabel || placeholder || "Select…"}
          </span>
        </button>
        <svg
          className={`pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#7A6A62] transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
          aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>

        {open && (
          <ul
            ref={listRef} id={`${id}-listbox`} role="listbox" aria-labelledby={`${id}-label`}
            tabIndex={-1}
            className="absolute z-20 mt-1.5 w-full max-h-60 overflow-y-auto rounded-tile border border-[#E2DCD3]
                       bg-white shadow-lg py-1 font-body text-sm">
            {options.map((opt, i) => (
              <li
                key={opt.value}
                role="option"
                aria-selected={opt.value === value}
                onMouseEnter={() => setHighlighted(i)}
                onMouseDown={(e) => { e.preventDefault(); selectIndex(i); }}
                className={`px-4 py-2.5 cursor-pointer flex items-center justify-between
                            ${i === highlighted ? "bg-white" : ""}
                            ${opt.value === value ? "text-[#8B2035] font-semibold" : "text-brown"}`}>
                {opt.label}
                {opt.value === value && (
                  <svg className="w-3.5 h-3.5 text-[#8B2035]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
