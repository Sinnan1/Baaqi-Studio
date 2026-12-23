"use client";

import React from "react";

const badgeClass =
  "inline-flex items-center justify-center h-6 px-2 rounded-[3px] border border-[var(--ink)]/12 bg-white shrink-0";

export function RaastLogo() {
  return (
    <span
      className="inline-flex items-center justify-center gap-1.5 h-6 px-2 rounded-[3px] border border-[var(--ink)]/12 bg-white shrink-0"
      aria-label="Raast"
      title="Raast"
    >
      <img
        src="/payments/raast.svg"
        alt="Raast"
        className="h-4 w-auto object-contain"
      />
      <span className="text-[11px] font-semibold tracking-tight text-[#0B5D3B]">
        Raast
      </span>
    </span>
  );
}

export function BankIcon() {
  return (
    <span className={badgeClass} aria-label="Bank transfer" title="Bank transfer">
      <svg
        viewBox="0 0 24 24"
        className="h-3.5 w-3.5 text-[var(--ink)]/75"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path d="M3 10l9-6 9 6" strokeLinejoin="round" />
        <path d="M5 10v7M10 10v7M14 10v7M19 10v7M3 20h18" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function VisaLogo() {
  return (
    <img
      src="/payments/visa.svg"
      alt="Visa"
      title="Visa"
      className="h-6 w-auto object-contain shrink-0"
    />
  );
}

export function MastercardLogo() {
  return (
    <img
      src="/payments/mastercard.svg"
      alt="Mastercard"
      title="Mastercard"
      className="h-6 w-auto object-contain shrink-0"
    />
  );
}

export function ApplePayLogo() {
  return (
    <span className={badgeClass} aria-label="Apple Pay" title="Apple Pay">
      <img
        src="/payments/apple-pay.svg"
        alt="Apple Pay"
        className="h-3.5 w-auto object-contain"
      />
    </span>
  );
}

export function PaymentOptionLogos({ method }: { method: string }) {
  if (method === "CYBERSOURCE") {
    return (
      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
        <VisaLogo />
        <MastercardLogo />
        <ApplePayLogo />
      </div>
    );
  }
  if (method === "RAAST") {
    return (
      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
        <RaastLogo />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
      <RaastLogo />
      <BankIcon />
    </div>
  );
}
