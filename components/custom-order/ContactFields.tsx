"use client";

// "Your details" on every custom order request: name, email, WhatsApp number
// (optional) and delivery country. The checkout's own fields; the rules are in
// lib/custom-order/contact.

import { Field, SelectField } from "@/components/checkout/fields";
import { COUNTRY_OPTIONS } from "@/lib/checkout/address";
import type { ContactErrors, RequestContact } from "@/lib/custom-order/contact";

const IDS: Record<keyof RequestContact, string> = {
  name: "cr-name", email: "cr-email", whatsapp: "cr-whatsapp", country: "cr-country", otherCountry: "cr-other-country",
};

/** Moves focus to the first field with a problem. */
export function focusFirstContactError(errors: ContactErrors): void {
  const first = (Object.keys(IDS) as (keyof RequestContact)[]).find((k) => errors[k]);
  if (first) document.getElementById(IDS[first])?.focus();
}

export default function ContactFields({ value, errors, onChange }: {
  value: RequestContact;
  errors: ContactErrors;
  onChange: (patch: Partial<RequestContact>) => void;
}) {
  return (
    <div className="mt-4 flex flex-col gap-4">
      <Field id={IDS.name} label="Your name" autoComplete="name" placeholder="e.g. Sarah"
             value={value.name} onChange={(name) => onChange({ name })} error={errors.name} />
      <Field id={IDS.email} label="Email" type="email" inputMode="email" autoComplete="email"
             placeholder="We'll send your price here"
             value={value.email} onChange={(email) => onChange({ email })} error={errors.email} />
      <div>
        <Field id={IDS.whatsapp} label="WhatsApp number (optional)" type="tel" inputMode="tel" autoComplete="tel"
               placeholder="e.g. +353 87 000 0000"
               value={value.whatsapp} onChange={(whatsapp) => onChange({ whatsapp })} error={errors.whatsapp} />
        <p className="mt-1.5 font-body text-xs leading-[18px] text-stone">The quickest way for us to talk through your piece.</p>
      </div>
      <SelectField id={IDS.country} label="Delivery country" value={value.country}
                   onChange={(country) => onChange({ country })} options={COUNTRY_OPTIONS} error={errors.country} />
      {value.country === "Other" && (
        <Field id={IDS.otherCountry} label="Which country?" autoComplete="country-name" placeholder="e.g. Spain"
               value={value.otherCountry} onChange={(otherCountry) => onChange({ otherCountry })} error={errors.otherCountry} />
      )}
    </div>
  );
}
