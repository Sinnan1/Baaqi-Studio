"use client";

import React, { useId, useState } from "react";
import type { PublicOrder } from "@/lib/order-types";

const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;

export default function PaymentProofUpload({
  orderCode,
  onUploaded,
}: {
  orderCode: string;
  onUploaded: (order: PublicOrder) => void;
}) {
  const inputId = useId();
  const refId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [paymentRef, setPaymentRef] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.files?.[0] ?? null;
    setError(null);
    if (!next) {
      setFile(null);
      return;
    }
    if (!next.type.startsWith("image/")) {
      setError("Please attach an image of your payment confirmation.");
      e.target.value = "";
      setFile(null);
      return;
    }
    if (next.size > MAX_SCREENSHOT_BYTES) {
      setError("Screenshot is over 10 MB. Please attach a smaller image.");
      e.target.value = "";
      setFile(null);
      return;
    }
    setFile(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!file) {
      setError("Choose a screenshot of your payment confirmation.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("screenshot", file);
      if (paymentRef.trim()) form.append("paymentRef", paymentRef.trim());
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderCode)}/payment-proof`,
        { method: "POST", body: form }
      );
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        order?: PublicOrder;
        error?: string;
      };
      if (!res.ok || !payload.ok || !payload.order) {
        setError(
          payload.error ||
            "Could not submit your payment screenshot. Please try again."
        );
        return;
      }
      setFile(null);
      onUploaded(payload.order);
    } catch {
      setError(
        "Network error while submitting your screenshot. Check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 font-sans-ui">
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink)]"
        >
          Payment Screenshot
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          onChange={handleFileChange}
          disabled={submitting}
          aria-describedby={`${inputId}-hint`}
          className="block w-full text-xs text-[var(--ink-soft)] file:mr-3 file:min-h-10 file:py-2 file:px-4 file:border file:border-[var(--ink)]/15 file:bg-white file:text-xs file:font-medium file:text-[var(--ink)] hover:file:bg-[var(--stone)] file:cursor-pointer cursor-pointer disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        />
        <p id={`${inputId}-hint`} className="text-[11px] text-[var(--ink-soft)]">
          JPG, PNG, WebP, or AVIF up to 10 MB. Your screenshot is private and
          only visible to the BAAQI studio.
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={refId}
          className="block text-xs font-medium text-[var(--ink)]"
        >
          Transaction / bank reference{" "}
          <span className="font-normal text-[var(--ink-soft)]">(optional)</span>
        </label>
        <input
          id={refId}
          type="text"
          value={paymentRef}
          onChange={(e) => setPaymentRef(e.target.value)}
          maxLength={120}
          disabled={submitting}
          placeholder="e.g. Raast transaction ID"
          autoComplete="off"
          className="w-full border border-[var(--ink)]/20 bg-white px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
        />
      </div>

      {error && (
        <p
          role="alert"
          className="px-3.5 py-2.5 text-xs font-medium bg-[#f4e6e7] border border-[var(--accent)]/25 text-[var(--accent)]"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting || !file}
        className="w-full min-h-12 py-3.5 bg-[var(--accent)] text-[var(--paper)] text-sm font-medium tracking-wide hover:bg-[var(--accent-soft)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
      >
        {submitting ? "Submitting Screenshot…" : "Submit Payment Screenshot"}
      </button>
    </form>
  );
}
