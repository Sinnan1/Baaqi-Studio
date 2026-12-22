"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import BagDrawer from "@/components/BagDrawer";
import { getBag } from "@/lib/store";

interface SiteHeaderProps {
  variant?: "overlay" | "solid" | "studio";
  sectionLabel?: string;
}

export default function SiteHeader({
  variant = "solid",
  sectionLabel,
}: SiteHeaderProps) {
  const compact = variant !== "solid";
  const [menuOpen, setMenuOpen] = useState(false);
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

  const baseClass = variant === "studio"
    ? "studio-header fixed inset-x-0 top-0 z-40 flex items-center justify-between font-sans-ui bg-[var(--paper)]"
    : compact
      ? "fixed inset-x-0 top-0 h-[var(--nav-height)] z-40 px-[7vw] grid grid-cols-[1fr_auto_1fr] items-center font-sans-ui bg-[var(--paper)]"
      : "sticky top-0 z-30 px-6 md:px-10 py-3.5 grid grid-cols-2 md:grid-cols-3 items-center font-sans-ui bg-[var(--paper)]/95 backdrop-blur-md border-b border-[var(--ink)]/10";

  return (
    <>
      <header className={baseClass} onKeyDown={(event) => {
        if (event.key === "Escape" && menuOpen) {
          setMenuOpen(false);
          document.getElementById("site-toggle")?.focus();
        }
      }}>
        {/* Left: Brand Lockup */}
        <div className="flex items-center gap-3 justify-self-start">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[var(--ink)] hover:opacity-80 transition-opacity"
          >
            {compact ? (
              <span className="text-2xl md:text-[28px] tracking-[.18em] font-semibold [font-family:var(--font-display)]">
                BAAQI
              </span>
            ) : (
              <>
                <span className="font-bold tracking-[0.26em] uppercase text-sm md:text-[15px]">BAAQI</span>
                <span className="h-4 w-px bg-[var(--ink)]/20" aria-hidden="true" />
                <img src="/brand/baaqi-mark-oxblood.png" alt="باقی" className="h-6 md:h-7 w-auto" />
              </>
            )}
          </Link>
          {variant === "studio" && (
            <Link href="/frames" className="ml-2 py-3 text-xs text-[var(--ink-soft)] hover:text-[var(--accent)]">
              ← Frames
            </Link>
          )}
          {sectionLabel && (
            <span className="text-xs tracking-[0.14em] uppercase text-[var(--ink-soft)] hidden sm:inline">
              / {sectionLabel}
            </span>
          )}
        </div>

        {/* Center: Clean Editorial Navigation */}
        {variant === "overlay" && (
          <button
            type="button"
            id="site-toggle"
            aria-expanded={menuOpen}
            aria-controls="site-links"
            onClick={() => setMenuOpen(!menuOpen)}
            className="md:hidden min-h-11 px-3 py-3 uppercase tracking-[.14em] text-xs"
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        )}
        {variant !== "studio" && <nav
          id={compact ? "site-links" : undefined}
          onClick={() => setMenuOpen(false)}
          className={compact
            ? `${menuOpen ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col bg-[var(--paper)] px-[7vw] pb-5 border-b border-black/10 md:border-0 md:p-0 md:static md:flex md:flex-row md:gap-10 text-xs tracking-[.14em] uppercase [&>a]:py-4`
            : "hidden md:flex items-center justify-center gap-8 text-[12px] uppercase tracking-[0.18em] text-[var(--ink)]/85"}
        >
          <Link
            href="/frames"
            className="hover:text-[var(--accent)] transition-colors"
          >
            Frames
          </Link>
          <Link
            href="/guide"
            className="hover:text-[var(--accent)] transition-colors"
          >
            Guide
          </Link>
          <Link
            href="/about"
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
        </nav>}

        {/* Right: Bag + Primary Action */}
        <div className="flex items-center gap-4 md:gap-6 justify-self-end">
          <button
            type="button"
            onClick={() => { setMenuOpen(false); setBagOpen(true); }}
            className="text-[12px] uppercase tracking-[0.16em] font-medium text-[var(--ink)] hover:text-[var(--accent)] transition-colors min-h-11"
          >
            Bag <span className="text-[var(--accent)] tabular-nums">({bagCount})</span>
          </button>
          {!compact && (
            <Link
              href="/studio"
              className="hidden sm:inline-flex items-center justify-center bg-[var(--accent)] text-[var(--paper)] text-[11px] uppercase tracking-[0.18em] font-medium px-5 py-2.5 hover:bg-[var(--accent-soft)] transition-colors"
            >
              Frame a Photo
            </Link>
          )}
        </div>
      </header>

      <BagDrawer open={bagOpen} onClose={() => setBagOpen(false)} />
    </>
  );
}
