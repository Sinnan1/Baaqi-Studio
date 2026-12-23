"use client";

import React, { useState } from "react";
import type { FrameSizeSpec } from "@/lib/frames";
import type { AdminFramesData } from "@/lib/admin-client-types";

export default function DefaultPricesModal({
  sizes,
  onClose,
  onSaved,
}: {
  sizes: FrameSizeSpec[];
  onClose: () => void;
  onSaved: (data: AdminFramesData) => void;
}) {
  const [drafts, setDrafts] = useState(() =>
    sizes.map((s) => ({
      id: s.id,
      code: s.code,
      label: s.label,
      emptyPrice: String(s.emptyPricePkr),
      framedPrice: String(s.framedPricePkr),
    }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payloadSizes: Array<{
      id: string;
      emptyPricePkr: number;
      framedPricePkr: number;
    }> = [];
    for (const d of drafts) {
      if (!/^\d+$/.test(d.emptyPrice.trim()) || !/^\d+$/.test(d.framedPrice.trim())) {
        setError(`Prices for ${d.label} must be whole PKR amounts.`);
        return;
      }
      payloadSizes.push({
        id: d.id,
        emptyPricePkr: Number.parseInt(d.emptyPrice.trim(), 10),
        framedPricePkr: Number.parseInt(d.framedPrice.trim(), 10),
      });
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/sizes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sizes: payloadSizes }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        setError(body.error || "Could not update default prices.");
        return;
      }
      onSaved(body.data);
      onClose();
    } catch {
      setError("Network error while saving default prices.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="default-prices-title"
    >
      <div className="w-full max-w-lg border border-[var(--ink)]/20 bg-white p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="default-prices-title" className="text-lg font-bold">
              Default size prices
            </h2>
            <p className="font-sans-ui text-xs text-[var(--ink-soft)] mt-0.5">
              Base PKR prices used whenever a moulding leaves its size price override blank.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="px-2 py-1 font-sans-ui text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            ✕
          </button>
        </div>

        {error && (
          <p role="alert" className="font-sans-ui text-xs text-[var(--accent)]">
            {error}
          </p>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="overflow-x-auto border border-[var(--ink)]/10">
            <table className="w-full text-left font-sans-ui text-xs">
              <thead className="bg-[var(--stone)]/60 text-[var(--ink-soft)]">
                <tr>
                  <th className="py-2 px-3 font-medium">Size</th>
                  <th className="py-2 px-3 font-medium">Empty (PKR)</th>
                  <th className="py-2 px-3 font-medium">Framed (PKR)</th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((row, idx) => (
                  <tr key={row.id} className="border-t border-[var(--ink)]/10">
                    <td className="py-2 px-3 font-medium">
                      {row.label}{" "}
                      <span className="text-[var(--ink-soft)]">({row.code})</span>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        inputMode="numeric"
                        value={row.emptyPrice}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, emptyPrice: val } : item
                            )
                          );
                        }}
                        className="w-full min-h-9 border border-[var(--ink)]/20 px-2.5 bg-white text-xs"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        inputMode="numeric"
                        value={row.framedPrice}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, framedPrice: val } : item
                            )
                          );
                        }}
                        className="w-full min-h-9 border border-[var(--ink)]/20 px-2.5 bg-white text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 px-4 border border-[var(--ink)]/20 font-sans-ui text-xs hover:bg-[var(--stone)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-10 px-4 bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-xs font-medium hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save default prices"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
