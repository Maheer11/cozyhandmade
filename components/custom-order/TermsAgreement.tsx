"use client";

// "I agree to the custom order terms", with the terms themselves behind a tap.
// The wording comes from config/custom-order-terms.ts.

import { CUSTOM_ORDER_TERMS } from "@/config/custom-order-terms";
import { FieldMessage } from "./ui";

export default function TermsAgreement({ id, checked, error, onChange }: {
  id: string;
  checked: boolean;
  error: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="mt-4">
      <div className="flex min-h-12 items-center gap-3">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-6 w-6 shrink-0 accent-burgundy"
        />
        <label htmlFor={id} className="font-body text-[13px] leading-[19px] text-brown">
          I agree to the custom order terms
        </label>
      </div>
      <FieldMessage id={`${id}-error`}>{error}</FieldMessage>
      <details className="font-body text-[13px] leading-[19px] text-brown">
        <summary className="focus-ring flex min-h-11 cursor-pointer items-center font-medium text-burgundy underline underline-offset-4">
          Read the terms
        </summary>
        <p className="whitespace-pre-line rounded-xl bg-white p-4">
          {CUSTOM_ORDER_TERMS.trim() || "The custom order terms haven't been added yet."}
        </p>
      </details>
    </div>
  );
}
