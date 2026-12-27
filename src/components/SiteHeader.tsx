"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import BagDrawer from "@/components/BagDrawer";
import { getBag } from "@/lib/store";

interface SiteHeaderProps {
  variant?: "overlay" | "solid" | "studio";
  sectionLabel?: string;
  hideCta?: boolean;
}

export default function SiteHeader({
  variant = "solid",
  sectionLabel,
  hideCta = false,
}: SiteHeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname);
  const isMenuOpen = menuOpen && menuPath === pathname;
  const [bagCount, setBagCount] = useState(0);
  const [bagOpen, setBagOpen] = useState(false);
  const [pastHero, setPastHero] = useState(false);

  useEffect(() => {
    const sync = () => {
      const total = getBag().reduce((sum, item) => sum + item.quantity, 0);
      setBagCount(total);
    };
    sync();
    const open = () => setBagOpen(true);
    window.addEventListener("baaqi-open-bag", open);
    window.addEventListener("frame-atelier-store-update", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("baaqi-open-bag", open);
      window.removeEventListener("frame-atelier-store-update", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (variant !== "studio") return;
    document.documentElement.dataset.studioActive = "true";
    return () => {
      delete document.documentElement.dataset.studioActive;
    };
  }, [variant]);

  useEffect(() => {
    if (variant !== "overlay") return;
    const onScroll = () => {
      setPastHero(window.scrollY > window.innerHeight * 0.65);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [variant]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onResize = () => {
      if (window.innerWidth >= 768) setMenuOpen(false);
    };
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("resize", onResize);
    };
  }, [isMenuOpen]);

  const baseClass = variant === "studio"
    ? "studio-header fixed inset-x-0 top-0 z-40 flex items-center justify-between font-sans-ui bg-[var(--paper)]"
    : variant === "overlay"
      ? `fixed inset-x-0 top-0 h-[var(--nav-height)] z-40 px-[6vw] md:px-[7vw] flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] font-sans-ui transition-[background-color,border-color] duration-300 ${pastHero ? "bg-[var(--paper)] border-b border-black/10" : "bg-[var(--paper)]"}`
      : "sticky top-0 h-[var(--nav-height)] z-40 px-[6vw] md:px-[7vw] flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] font-sans-ui bg-[var(--paper)] border-b border-black/10";

  return (
    <>
      {isMenuOpen && variant !== "studio" && (
        <div
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-x-0 top-[var(--nav-height)] bottom-0 z-30 bg-black/20 md:hidden"
        />
      )}
      <header className={baseClass} onKeyDown={(event) => {
        if (event.key === "Escape" && isMenuOpen) {
          setMenuOpen(false);
          document.getElementById("site-toggle")?.focus();
        }
      }}>
        {/* Left: Brand Lockup */}
        <div className="flex items-center gap-3 justify-self-start">
          <Link
            href="/"
            aria-label="BAAQI home"
            className="baaqi-brand-mark text-[var(--ink)]"
          >
            <span className="baaqi-brand-latin text-xl md:text-[28px] tracking-[.18em] font-semibold [font-family:var(--font-display)]">
              BAAQI
            </span>
            <img
              src="/brand/baaqi-mark-oxblood.png"
              alt="باقی"
              className="baaqi-brand-urdu"
            />
          </Link>
          {variant === "studio" && (
            <Link href="/frames" className="ml-2 py-3 text-xs text-[var(--ink-soft)] hover:text-[var(--accent)]">
              ← Collection
            </Link>
          )}
          {sectionLabel && (
            <span className="text-xs tracking-[0.14em] uppercase text-[var(--ink-soft)] hidden xl:inline">
              / {sectionLabel}
            </span>
          )}
        </div>

        {/* Center: Clean Editorial Navigation (desktop) */}
        {variant === "studio" && pathname === "/studio" && (
          <span aria-current="page" className="absolute left-1/2 -translate-x-1/2 text-xs uppercase tracking-[.14em] underline underline-offset-[6px] decoration-1 max-md:sr-only">
            Studio
          </span>
        )}
        {variant !== "studio" && <nav
          id="site-links"
          style={{ columnGap: "clamp(16px, 7vw - 56px, 40px)", whiteSpace: "nowrap" }}
          onClick={() => setMenuOpen(false)}
          className={`${isMenuOpen ? "flex shadow-[0_12px_28px_-12px_rgba(0,0,0,0.14)]" : "hidden"} absolute inset-x-0 top-full flex-col bg-[var(--paper)] md:bg-transparent md:shadow-none px-[6vw] pb-5 border-b border-black/10 md:border-0 md:p-0 md:static md:flex md:flex-row text-xs tracking-[.14em] uppercase [&>a]:py-4`}
        >
          {Object.entries({ "/frames": "Collection", "/sets": "Wall Sets", "/guide": "Guide", "/about": "Craft", "/studio": "Studio" }).map(([href, label]) =>
            <Link key={href} href={href}
              aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}
              className="hover:text-[var(--accent)] transition-colors aria-[current=page]:underline underline-offset-[6px] decoration-1">
              {label}
            </Link>)}
        </nav>}

        {/* Right: Mobile (MENU + BAG grouped) / Desktop (BAG + contextual CTA) */}
        <div className="flex items-center gap-3 md:gap-6 justify-self-end">
          {variant !== "studio" && (
            <button
              type="button"
              id="site-toggle"
              aria-expanded={isMenuOpen}
              aria-controls="site-links"
              onClick={() => {
                if (isMenuOpen) {
                  setMenuOpen(false);
                } else {
                  setMenuPath(pathname);
                  setMenuOpen(true);
                }
              }}
              className="md:hidden min-h-11 px-2 uppercase tracking-[.14em] text-[11px] font-medium text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
            >
              {isMenuOpen ? "Close" : "Menu"}
            </button>
          )}
          <button
            type="button"
            onClick={() => { setMenuOpen(false); setBagOpen(true); }}
            className="text-[11px] md:text-[12px] uppercase tracking-[0.16em] font-medium text-[var(--ink)] hover:text-[var(--accent)] transition-colors min-h-11"
          >
            Bag <span className="text-[var(--accent)] tabular-nums">({bagCount})</span>
          </button>
          {!hideCta && variant !== "studio" && (variant !== "overlay" || pastHero) && (
            <Link
              href="/studio"
              className="hidden xl:inline-flex items-center justify-center bg-[var(--accent)] text-[var(--paper)] text-[11px] uppercase tracking-[0.18em] font-medium px-5 py-2.5 hover:bg-[var(--accent-soft)] transition-all duration-300"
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
