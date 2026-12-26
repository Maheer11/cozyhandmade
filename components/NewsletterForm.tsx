"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { CONSENT_TEXT } from "@/lib/subscribe/consent";

type Status = "idle" | "sending" | "done" | "error";

/**
 * "Letters from our Studio" sign-up. Posts to /api/subscribe, the same double
 * opt-in as the "Private access" intro (lib/subscribe/service.ts): one list,
 * and nobody is added until they click the link in the confirmation email.
 * A failure says so and keeps the email in the box to try again.
 */
export default function NewsletterForm({ tone = "light" }: { tone?: "light" | "dark" } = {}) {
  // "dark": on the brown "Join the circle" band. Milk button with brown text
  // (never burgundy on brown, docs/DESIGN.md §2); field and button side by
  // side from sm.
  const dark = tone === "dark";
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  if (status === "done") {
    return (
      <p className={dark ? "type-body font-semibold text-milk" : "type-body font-semibold text-success"} role="status">
        Almost there: check your inbox. We sent a link to {email.trim().toLowerCase()} to confirm your place.
      </p>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "sending") return;
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source: "newsletter" }),
      });
      if (res.ok) {
        setStatus("done");
        return;
      }
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Something went wrong. Please try again.");
      setStatus("error");
    } catch {
      setError("Network error. Please check your connection and try again.");
      setStatus("error");
    }
  }

  return (
    <div>
      <form className={dark ? "flex flex-col gap-4 sm:flex-row sm:items-start" : "flex flex-col gap-4"} onSubmit={handleSubmit} noValidate={false}>
        <Input
          id="newsletter-email"
          label="Email address"
          type="email"
          placeholder="you@example.com"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={status === "error" ? error : undefined}
          tone={tone}
          className={dark ? "sm:flex-1" : undefined}
        />
        <Button
          type="submit"
          fullWidth={!dark}
          variant={dark ? "onDark" : "primary"}
          className={dark ? "w-full !rounded-[4px] uppercase tracking-[0.1em] sm:mt-7 sm:w-40" : undefined}
          disabled={status === "sending"}
        >
          {status === "sending" ? "Subscribing…" : "Subscribe"}
        </Button>
      </form>
      <p className={dark ? "type-caption mt-3 text-milk" : "type-caption mt-3 text-stone"}>
        {CONSENT_TEXT.newsletter}
      </p>
    </div>
  );
}
