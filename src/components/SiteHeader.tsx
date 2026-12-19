"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import BagDrawer from "@/components/BagDrawer";
import { getBag } from "@/lib/store";

interface SiteHeaderProps {
  variant?: "overlay" | "solid";
  sectionLabel?: string;
}

export default function SiteHeader({
  variant = "solid",
  sectionLabel,
}: SiteHeaderProps) {
  const [bagCount, setBagCount] = useState(0);
  const [bagOpen, setBagOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      const total = getBag().reduce((sum, item) => sum + item.quantity, 0);
      setBagCount(total);
    };
    sync();
    window.addEventListener("frame-atelier-store-update", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("frame-atelier-store-update", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const baseClass =
    variant === "overlay"
      ? "fixed top-0 left-0 right-0 z-40 px-6 md:px-12 py-4 flex items-center justify-between font-sans-ui text-sm bg-[var(--stone)]/85 backdrop-blur-md border-b border-[var(--ink)]/5"
      : "sticky top-0 z-30 px-6 md:px-10 py-3.5 flex items-center justify-between font-sans-ui text-sm bg-[var(--paper)]/95 backdrop-blur-md border-b border-[var(--ink)]/10";

  return (
    <>
      <header className={baseClass}>
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
          >
            <span className="font-bold tracking-[0.22em] uppercase text-sm">
              BAAQI
            </span>
            <img
              src="/brand/baaqi-mark-ink.png"
              alt="باقی"
              className="h-6 w-auto opacity-85"
            />
          </Link>
          {sectionLabel && (
            <span className="text-[var(--ink-soft)] hidden sm:inline">
              / {sectionLabel}
            </span>
          )}
        </div>

        <nav className="flex items-center gap-6 md:gap-8 text-[var(--ink)]">
          <Link
            href="/#collection"
            className="hidden sm:inline hover:text-[var(--accent)] transition-colors"
          >
            Collection
          </Link>
          <Link
            href="/#craft"
            className="hidden sm:inline hover:text-[var(--accent)] transition-colors"
          >
            Craft
          </Link>
          <Link
            href="/studio"
            className="hover:text-[var(--accent)] transition-colors"
          >
            Studio
          </Link>
          <button
            type="button"
            onClick={() => setBagOpen(true)}
            className="font-medium border-b border-[var(--ink)] pb-0.5 hover:text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
          >
            Bag ({bagCount})
          </button>
        </nav>
      </header>

      <BagDrawer open={bagOpen} onClose={() => setBagOpen(false)} />
    </>
  );
}
