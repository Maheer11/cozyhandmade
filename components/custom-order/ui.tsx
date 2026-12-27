// Small pieces shared by the custom order screens and the homepage sections
// (chosen design F1–F4 and E, 2026-12-24). Sizes follow that design: 13px
// body, 16px/500 section headings, 44px controls, 12px corners.

import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/** A piece's photo, or a plain peach block when it has none. Fills its box. */
export function PieceImage({
  image,
  alt,
  sizes,
  priority = false,
  className,
}: {
  image: string | null;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("relative block overflow-hidden bg-peach", className)}>
      {image && (
        <Image
          src={image}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      )}
    </span>
  );
}

/** Pressed = brown with white text; otherwise white with brown text. */
export function choiceClass(on: boolean): string {
  return cn(
    "focus-ring h-11 rounded-xl px-3 font-body text-[13px] transition-colors duration-150",
    on ? "bg-brown text-white" : "bg-white text-brown hover:bg-milk",
  );
}

/** A row of toggle buttons (size, when, delivery). One is pressed at a time. */
export function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  labelId,
  fill = true,
}: {
  label: string;
  options: readonly T[];
  value: T | "";
  onChange: (v: T) => void;
  /** id of a visible heading that names the group, if there is one. */
  labelId?: string;
  /** Stretch the buttons to share the row. */
  fill?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={labelId ? undefined : label}
      aria-labelledby={labelId}
      className="flex gap-2"
    >
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={cn(choiceClass(value === o), fill && "min-w-0 flex-1")}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** The small up-right arrow in a white square, as on the design's buttons. */
export function ArrowChip() {
  return (
    <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-white text-brown">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 17L17 7M9 7h8v8" />
      </svg>
    </span>
  );
}

export function ArrowRight({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

/** Burgundy action with the arrow chip: "Next", "Send request", "Pay". */
export const actionButtonClass =
  "focus-ring inline-flex h-12 shrink-0 items-center gap-3.5 whitespace-nowrap rounded-xl bg-burgundy pl-5 pr-2 " +
  "font-body text-[13px] font-medium text-white transition-colors duration-150 hover:bg-burgundy-dark " +
  "disabled:cursor-not-allowed disabled:bg-line disabled:text-stone";

export function ActionLabel({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <ArrowChip />
    </>
  );
}

/** Field label in these screens: 13px, medium. */
export const fieldLabelClass = "mb-2 mt-[18px] block font-body text-[13px] font-medium leading-[19px] text-brown";

/** Textarea in these screens: 16px text so iOS doesn't zoom. */
export const textareaClass =
  "block h-[76px] w-full resize-none rounded-xl border bg-white px-3.5 py-3 font-body text-base leading-6 text-brown " +
  "placeholder:text-[#7A6A62]/70 focus:border-2 focus:border-brown focus:px-[13px] focus:py-[11px] focus:outline-none";

export const textInputClass =
  "block h-12 w-full rounded-xl border bg-white px-3.5 font-body text-base text-brown " +
  "placeholder:text-[#7A6A62]/70 focus:border-2 focus:border-brown focus:px-[13px] focus:outline-none";

/** Border colour for an input: red when it has an error. */
export function borderFor(error: boolean): string {
  return error ? "border-2 border-error px-[13px]" : "border-[#7A6A62]";
}

export function FieldMessage({ id, children }: { id: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="mt-1 font-body text-xs leading-[18px] text-error">
      {children}
    </p>
  );
}
