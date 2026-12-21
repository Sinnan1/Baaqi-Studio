"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import AdminShell from "@/components/admin/AdminShell";

interface Counts {
  totalOrders: number;
  awaitingVerification: number;
  paidOrders: number;
  inProduction: number;
  dispatched: number;
  mouldingCount: number;
  mediaCount: number;
  sampleCount: number;
}

export default function AdminDashboardPage() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [outOfStock, setOutOfStock] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stockError, setStockError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch("/api/admin/overview", { cache: "no-store" });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          counts?: Counts;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.ok || !data.counts) {
          setError(data.error || "Could not load dashboard.");
          return;
        }
        setCounts(data.counts);
        setError(null);
      } catch {
        if (!cancelled) setError("Network error while loading dashboard.");
      }
    };
    const runStock = async () => {
      try {
        const res = await fetch("/api/admin/frames", { cache: "no-store" });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: { mouldings?: Array<{ isInStock: boolean }> };
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.ok || !data.data?.mouldings) {
          setStockError(data.error || "Could not load stock.");
          return;
        }
        setOutOfStock(
          data.data.mouldings.filter((moulding) => !moulding.isInStock).length
        );
        setStockError(null);
      } catch {
        if (!cancelled) setStockError("Network error while loading stock.");
      }
    };
    void run();
    void runStock();
    return () => {
      cancelled = true;
    };
  }, []);

  const cards = [
    {
      label: "Awaiting verification",
      value: counts?.awaitingVerification,
      hint: "Payment screenshots to review",
      href: "/admin/orders",
      emphasis: true,
    },
    {
      label: "Paid · needs production",
      value: counts?.paidOrders,
      hint: "Verified orders ready to queue",
      href: "/admin/orders",
    },
    {
      label: "In production",
      value: counts?.inProduction,
      hint: "Printing, framing or packing",
      href: "/admin/orders",
    },
    {
      label: "Out of stock",
      value: outOfStock,
      hint: "Mouldings to restock",
      href: "/admin/inventory",
    },
  ];

  return (
    <AdminShell
      heading="Studio Dashboard"
      description="The work queue for orders and live stock."
    >
      {error && (
        <p
          role="alert"
          className="font-sans-ui text-sm text-[var(--accent)] bg-[var(--accent)]/5 border border-[var(--accent)]/20 px-4 py-3"
        >
          {error}
        </p>
      )}

      {stockError && (
        <p
          role="alert"
          className="font-sans-ui text-sm text-[var(--accent)] bg-[var(--accent)]/5 border border-[var(--accent)]/20 px-4 py-3"
        >
          {stockError}
        </p>
      )}

      <section aria-label="Needs attention">
        <h2 className="text-lg font-bold mb-3">Needs attention</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((card) => (
            <Link
              key={card.label}
              href={card.href}
              className={`block p-5 border transition-colors ${
                card.emphasis && (counts?.awaitingVerification ?? 0) > 0
                  ? "bg-[var(--accent)] text-[var(--paper)] border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                  : "bg-white border-[var(--ink)]/10 hover:border-[var(--ink)]/30"
              }`}
            >
              <p className="font-sans-ui text-[11px] uppercase tracking-[0.14em] opacity-75">
                {card.label}
              </p>
              <p className="text-4xl font-bold tabular-nums mt-2 leading-none">
                {card.value === undefined || card.value === null
                  ? card.label === "Out of stock"
                    ? stockError
                      ? "Unavailable"
                      : "Loading…"
                    : error
                      ? "Unavailable"
                      : "Loading…"
                  : card.value}
              </p>
              <p className="font-sans-ui text-xs opacity-70 mt-2">{card.hint}</p>
            </Link>
          ))}
        </div>
      </section>
    </AdminShell>
  );
}
