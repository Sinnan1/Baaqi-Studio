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
      ? "fixed top-0 left-0 right-0 z-40 px-6 md:px-12 py-5 flex items-center justify-between font-sans-ui text-sm bg-[#e5e2da]/90 backdrop-blur-sm border-b border-[#141413]/5"
      : "sticky top-0 z-30 px-6 md:px-10 py-4 flex items-center justify-between font-sans-ui text-sm bg-[#f6f5f1]/95 backdrop-blur-sm border-b border-[#141413]/10";

  return (
    <>
      <header className={baseClass}>
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="font-semibold tracking-[0.16em] uppercase text-[#141413]"
          >
            Frame Atelier
          </Link>
          {sectionLabel && (
            <span className="text-[#5b564e] hidden sm:inline">
              / {sectionLabel}
            </span>
          )}
        </div>

        <nav className="flex items-center gap-6 md:gap-8 text-[#141413]">
          <Link
            href="/#collection"
            className="hidden sm:inline hover:text-[#8f6b29] transition-colors"
          >
            Collection
          </Link>
          <Link
            href="/#craft"
            className="hidden sm:inline hover:text-[#8f6b29] transition-colors"
          >
            Craft
          </Link>
          <Link
            href="/studio"
            className="hover:text-[#8f6b29] transition-colors"
          >
            Studio
          </Link>
          <button
            type="button"
            onClick={() => setBagOpen(true)}
            className="font-medium border-b border-[#141413] pb-0.5 hover:text-[#8f6b29] hover:border-[#8f6b29] transition-colors"
          >
            Bag ({bagCount})
          </button>
        </nav>
      </header>

      <BagDrawer open={bagOpen} onClose={() => setBagOpen(false)} />
    </>
  );
}
