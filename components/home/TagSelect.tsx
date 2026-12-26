"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { CustomOrderOption } from "@/config/custom-order";
import { cn } from "@/components/ui/cn";

/**
 * One selector on the homepage custom order tag ("I'd like a [throw ▾]",
 * components/home/CustomOrderTag; restored 2026-12-26 with flat corners).
 *
 * A WAI-ARIA "select-only combobox"
 * (https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/):
 * keyboard focus always stays on the combobox, and the highlighted option is
 * announced through aria-activedescendant. So focus never has to be "returned":
 * it never leaves.
 *
 *   Closed: ↓ ↑ Enter Space open on the chosen option; Home / End open on the
 *           first / last; typing a letter opens on the first match.
 *   Open:   ↓ ↑ move; Home / End jump; a letter jumps to a match;
 *           Enter / Space / Alt+↑ choose and close; Tab chooses and moves on;
 *           Escape closes without changing anything.
 *   Pointer: tap the selector to open or close it; tap an option to choose it;
 *           tap anywhere else to close it.
 *
 * Which list is open lives in the parent (`open` / `onOpenChange`), so only
 * one is ever open at a time.
 */
interface TagSelectProps {
  label: string;
  options: readonly CustomOrderOption[];
  value: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (value: string) => void;
  /** 2 for the colour list. */
  columns?: 1 | 2;
}

/** The colour dot. The swatch can be a gradient, so it's set as a style. */
function Swatch({ colour, size }: { colour: string; size: "sm" | "md" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-full",
        size === "sm"
          ? "h-4.5 w-4.5 shadow-[0_0_0_1px_rgba(77,24,8,0.35)]"
          : "h-5 w-5 shadow-[0_0_0_1px_rgba(77,24,8,0.35),0_0_0_2px_var(--color-cream)]",
      )}
      style={{ background: colour }}
    />
  );
}

export default function TagSelect({
  label,
  options,
  value,
  open,
  onOpenChange,
  onChange,
  columns = 1,
}: TagSelectProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-option-${i}`;

  const rootRef = useRef<HTMLDivElement>(null);
  const comboRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });

  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex];
  // The highlighted option while the list is open.
  const [active, setActive] = useState(selectedIndex);
  const last = options.length - 1;

  // Tap or click anywhere outside the selector and its list: close it.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onOpenChange(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, onOpenChange]);

  function openAt(index: number) {
    setActive(index);
    onOpenChange(true);
  }

  function choose(index: number, refocus = true) {
    onChange(options[index].value);
    onOpenChange(false);
    if (refocus) comboRef.current?.focus();
  }

  /** Type-ahead: the first option starting with what was typed in the last
   *  half second, searching from the one after `from`. */
  function matchTyped(key: string, from: number): number {
    const now = Date.now();
    typed.current.text = now - typed.current.at > 500 ? key : typed.current.text + key;
    typed.current.at = now;
    const text = typed.current.text.toLowerCase();
    for (let step = 1; step <= options.length; step++) {
      const i = (from + step) % options.length;
      if (options[i].value.toLowerCase().startsWith(text)) return i;
    }
    return -1;
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const printable = e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey;

    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openAt(selectedIndex);
      } else if (e.key === "Home") {
        e.preventDefault();
        openAt(0);
      } else if (e.key === "End") {
        e.preventDefault();
        openAt(last);
      } else if (printable) {
        const match = matchTyped(e.key, selectedIndex);
        openAt(match >= 0 ? match : selectedIndex);
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(i + 1, last));
        return;
      case "ArrowUp":
        e.preventDefault();
        if (e.altKey) choose(active);
        else setActive((i) => Math.max(i - 1, 0));
        return;
      case "Home":
        e.preventDefault();
        setActive(0);
        return;
      case "End":
        e.preventDefault();
        setActive(last);
        return;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(active);
        return;
      case "Escape":
        e.preventDefault();
        onOpenChange(false);
        return;
      case "Tab":
        // Choose and let focus move on as normal.
        choose(active, false);
        return;
    }
    if (printable) {
      const match = matchTyped(e.key, active);
      if (match >= 0) setActive(match);
    }
  }

  return (
    <div ref={rootRef} className={cn("relative flex items-center gap-2.5", open && "z-10")}>
      <span id={labelId} className="shrink-0 font-body text-base font-medium text-brown">
        {label}
      </span>
      <div
        ref={comboRef}
        role="combobox"
        tabIndex={0}
        aria-labelledby={labelId}
        aria-controls={listId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-activedescendant={open ? optionId(active) : undefined}
        onClick={() => (open ? onOpenChange(false) : openAt(selectedIndex))}
        onKeyDown={onKeyDown}
        className={cn(
          "focus-ring flex h-12 min-w-0 flex-1 cursor-pointer select-none items-center gap-2.5 rounded-[4px] bg-peach px-3.5",
          "font-body text-base font-normal text-brown",
          open ? "border-2 border-burgundy" : "border border-[#C98A6B]",
        )}
      >
        {selected.swatch && <Swatch colour={selected.swatch} size="sm" />}
        <span className="min-w-0 flex-1 truncate">{selected.value}</span>
        <svg aria-hidden="true" viewBox="0 0 12 8" className="h-2 w-3 shrink-0 text-burgundy" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <path d="M1 1l5 5 5-5" />
        </svg>
      </div>

      {/* Not focusable itself: mousedown is cancelled so a tap on an option
          never takes focus away from the combobox. Sits outside the tag's
          clipped shape (see CustomOrderTag), so it is never cut off. */}
      <div
        id={listId}
        role="listbox"
        aria-labelledby={labelId}
        hidden={!open}
        onMouseDown={(e) => e.preventDefault()}
        className={cn(
          "absolute inset-x-0 top-[52px] grid max-h-[60vh] gap-0.5 overflow-y-auto rounded-[4px] border border-burgundy bg-cream p-1.5 shadow-soft",
          columns === 2 ? "grid-cols-2" : "grid-cols-1",
        )}
      >
        {options.map((option, i) => {
          const isSelected = i === selectedIndex;
          const isActive = open && i === active;
          return (
            <div
              key={option.value}
              id={optionId(i)}
              role="option"
              aria-selected={isSelected}
              onClick={() => choose(i)}
              onPointerMove={() => setActive(i)}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[2px] px-3 py-1 font-body text-[15px] font-medium leading-tight",
                isSelected ? "bg-burgundy text-white" : "text-brown hover:bg-peach",
                // The keyboard highlight: a ring inside the option.
                isActive && "outline-2 -outline-offset-2",
                isActive && (isSelected ? "outline-white" : "outline-burgundy"),
              )}
            >
              {option.swatch && <Swatch colour={option.swatch} size="md" />}
              {option.value}
            </div>
          );
        })}
      </div>
    </div>
  );
}
