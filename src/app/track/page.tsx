"use client";

import React, { useTransition, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";

export default function TrackLookupPage() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const normalized = code.trim().toUpperCase();
    if (normalized.length < 4) {
      setError("Enter the order code from your confirmation, e.g. BQ-2026-ABC123.");
      return;
    }
    setError(null);
    startTransition(() => router.push(`/track/${encodeURIComponent(normalized)}`));
  };

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col">
      <a
        href="#track-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-[var(--ink)] focus:text-[var(--paper)] focus:px-4 focus:py-2 focus:text-sm font-sans-ui"
      >
        Skip to content
      </a>
      <SiteHeader variant="solid" sectionLabel="Track Order" />
      <main
        id="track-main"
        className="flex-1 w-full max-w-xl mx-auto px-6 py-14 md:py-20 space-y-8"
      >
        <div className="space-y-3">
          <p className="font-sans-ui text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">
            Order tracking
          </p>
          <h1 className="text-[clamp(2.4rem,7vw,3.8rem)] font-bold leading-[0.95] tracking-[-0.02em]">
            Track your frame.
          </h1>
          <p className="font-sans-ui text-sm md:text-base text-[var(--ink-soft)] leading-relaxed">
            Enter the order code from your confirmation to see payment status,
            workshop progress, and courier details — or to upload a payment
            screenshot.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-white border border-[var(--ink)]/10 p-6 md:p-7 space-y-4 font-sans-ui"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="track-code"
              className="block text-xs font-medium text-[var(--ink)]"
            >
              Order code
            </label>
            <input
              id="track-code"
              name="orderCode"
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError(null);
              }}
              placeholder="BQ-2026-ABC123"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "track-code-error" : "track-code-hint"}
              className="w-full min-h-11 border border-[var(--ink)]/20 bg-white px-3 py-2.5 text-sm uppercase tracking-[0.08em] text-[var(--ink)] placeholder:normal-case placeholder:tracking-normal placeholder:text-[var(--ink-soft)]/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
            />
            {error ? (
              <p
                id="track-code-error"
                role="alert"
                className="text-xs font-medium text-[var(--accent)]"
              >
                {error}
              </p>
            ) : (
              <p id="track-code-hint" className="text-xs text-[var(--ink-soft)]">
                Starts with <strong className="text-[var(--ink)]">BQ-</strong>{" "}
                and appears on your order confirmation.
              </p>
            )}
          </div>
          <button
            type="submit" disabled={pending}
            className="w-full min-h-12 py-3.5 bg-[var(--accent)] text-[var(--paper)] text-sm font-medium tracking-wide hover:bg-[var(--accent-soft)] transition-colors"
          >
            {pending ? "Looking up order…" : "Track Order"}
          </button>
        </form>

        <p className="font-sans-ui text-xs text-[var(--ink-soft)]">
          Need to add a frame?{" "}
          <Link
            href="/studio"
            className="underline underline-offset-2 text-[var(--ink)] hover:text-[var(--accent)]"
          >
            Return to the Studio
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
