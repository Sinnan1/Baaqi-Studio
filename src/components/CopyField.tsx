"use client";

import React, { useState } from "react";

export default function CopyField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-[var(--ink)]/10 last:border-b-0">
      <div className="min-w-0">
        <p className="font-sans-ui text-[11px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">
          {label}
        </p>
        <p className="text-sm font-medium text-[var(--ink)] break-all">
          {value}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={`Copy ${label}`}
        className="shrink-0 min-h-11 min-w-11 px-3 border border-[var(--ink)]/15 text-xs font-medium font-sans-ui bg-white hover:bg-[var(--stone)] transition-colors"
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? `${label} copied to clipboard` : ""}
      </span>
    </div>
  );
}
