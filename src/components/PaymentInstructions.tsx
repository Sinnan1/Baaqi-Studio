"use client";

import React, { useId } from "react";
import CopyField from "@/components/CopyField";
import type { PaymentConfig } from "@/lib/order-types";

export default function PaymentInstructions({
  orderCode,
  amountPkr,
  config,
}: {
  orderCode: string;
  amountPkr: number;
  config: PaymentConfig;
}) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="bg-white border border-[var(--ink)]/10 p-6 space-y-5 font-sans-ui"
    >
      <div className="space-y-1.5">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--ink-soft)]">
          {config.providerLabel}
        </p>
        <h2
          id={headingId}
          className="text-2xl md:text-[1.75rem] font-bold leading-tight text-[var(--ink)]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Transfer PKR {amountPkr.toLocaleString("en-US")}
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
          {config.note}
        </p>
      </div>

      <div className="border-t border-[var(--ink)]/10">
        <CopyField label="Payment reference · Order code" value={orderCode} />
        {config.raastId && <CopyField label="Raast ID" value={config.raastId} />}
        {config.iban && (
          <CopyField
            label={config.bankName ? `${config.bankName} IBAN` : "Bank IBAN"}
            value={config.iban}
          />
        )}
        {config.bankName && !config.iban && (
          <div className="py-2.5 border-b border-[var(--ink)]/10">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">
              Bank
            </p>
            <p className="text-sm font-medium text-[var(--ink)]">
              {config.bankName}
            </p>
          </div>
        )}
        <CopyField label="Account title" value={config.recipientName} />
      </div>

      <p className="text-xs leading-relaxed text-[var(--ink)] bg-[var(--stone)]/60 border border-[var(--ink)]/10 px-3.5 py-3">
        Use <strong>{orderCode}</strong> as the payment reference.{" "}
        {config.requiresProofUpload
          ? "After transferring, upload a screenshot of your payment confirmation so our studio can verify it by hand."
          : "Our studio confirms your transfer before production begins."}
      </p>
    </section>
  );
}
