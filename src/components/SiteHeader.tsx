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
      ? "fixed top-0 left-0 right-0 z-40 px-6 md:px-12 py-4 md:py-5 grid grid-cols-2 md:grid-cols-3 items-center font-sans-ui bg-[var(--paper)]/90 backdrop-blur-md border-b border-[var(--ink)]/10"
      : "sticky top-0 z-30 px-6 md:px-10 py-3.5 grid grid-cols-2 md:grid-cols-3 items-center font-sans-ui bg-[var(--paper)]/95 backdrop-blur-md border-b border-[var(--ink)]/10";

  return (
    <>
      <header className={baseClass}>
        {/* Left: Brand Lockup */}
        <div className="flex items-center gap-3 justify-self-start">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[var(--ink)] hover:opacity-80 transition-opacity"
          >
            <span className="font-bold tracking-[0.26em] uppercase text-sm md:text-[15px]">
              BAAQI
            </span>
            <span className="h-4 w-px bg-[var(--ink)]/20" aria-hidden="true" />
            <img
              src="/brand/baaqi-mark-oxblood.png"
              alt="باقی"
              className="h-6 md:h-7 w-auto"
            />
          </Link>
          {sectionLabel && (
            <span className="text-xs tracking-[0.14em] uppercase text-[var(--ink-soft)] hidden sm:inline">
              / {sectionLabel}
            </span>
          )}
        </div>

        {/* Center: Clean Editorial Navigation */}
        <nav className="hidden md:flex items-center justify-center gap-8 text-[12px] uppercase tracking-[0.18em] text-[var(--ink)]/85">
          <Link
            href="/#collection"
            className="hover:text-[var(--accent)] transition-colors"
          >
            Collection
          </Link>
          <Link
            href="/#craft"
            className="hover:text-[var(--accent)] transition-colors"
          >
            Craft
          </Link>
          <Link
            href="/studio"
            className="hover:text-[var(--accent)] transition-colors"
          >
            Studio
          </Link>
        </nav>

        {/* Right: Bag + Primary Action */}
        <div className="flex items-center gap-4 md:gap-6 justify-self-end">
          <button
            type="button"
            onClick={() => setBagOpen(true)}
            className="text-[12px] uppercase tracking-[0.16em] font-medium text-[var(--ink)] hover:text-[var(--accent)] transition-colors py-1"
          >
            Bag <span className="text-[var(--accent)] tabular-nums">({bagCount})</span>
          </button>
          <Link
            href="/studio"
            className="hidden sm:inline-flex items-center justify-center bg-[var(--accent)] text-[var(--paper)] text-[11px] uppercase tracking-[0.18em] font-medium px-5 py-2.5 hover:bg-[var(--accent-soft)] transition-colors"
          >
            Frame a Photo
          </Link>
        </div>
      </header>

      <BagDrawer open={bagOpen} onClose={() => setBagOpen(false)} />
    </>
  );
}
