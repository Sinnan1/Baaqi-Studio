"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_FRAME_SKINS,
  FRAME_SIZES,
  getFrameFamilies,
  type FrameSkin,
} from "@/lib/frames";
import {
  getEffectiveSkins,
  resetInventoryOverrides,
  updateSkinInventory,
} from "@/lib/inventory";

export default function AdminInventoryPage() {
  const [skins, setSkins] = useState<FrameSkin[]>(DEFAULT_FRAME_SKINS);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const sync = () => setSkins(getEffectiveSkins());
    sync();
    window.addEventListener("frame-atelier-inventory-update", sync);
    return () =>
      window.removeEventListener("frame-atelier-inventory-update", sync);
  }, []);

  const families = getFrameFamilies(skins);
  const allCodes = FRAME_SIZES.map((s) => s.code);

  const toggleColorStock = (skin: FrameSkin) => {
    updateSkinInventory(skin.id, { inStock: skin.inStock === false });
  };

  const toggleSizeAvailable = (skin: FrameSkin, sizeCode: string) => {
    const current = skin.availableSizes ?? allCodes;
    const exists = current.includes(sizeCode);
    const next = exists
      ? current.filter((c) => c !== sizeCode)
      : [...current, sizeCode];
    const inStockCurrent = skin.inStockSizes ?? allCodes;
    const nextInStock = exists
      ? inStockCurrent.filter((c) => c !== sizeCode)
      : [...inStockCurrent, sizeCode];
    updateSkinInventory(skin.id, {
      availableSizes: next,
      inStockSizes: nextInStock,
    });
  };

  const toggleSizeStock = (skin: FrameSkin, sizeCode: string) => {
    const current = skin.inStockSizes ?? allCodes;
    const exists = current.includes(sizeCode);
    const next = exists
      ? current.filter((c) => c !== sizeCode)
      : [...current, sizeCode];
    updateSkinInventory(skin.id, { inStockSizes: next });
  };

  const handleCopyJson = () => {
    const payload = skins.map((s) => ({
      id: s.id,
      slug: s.slug,
      inStock: s.inStock !== false,
      availableSizes: s.availableSizes ?? allCodes,
      inStockSizes: s.inStockSizes ?? allCodes,
    }));
    navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] font-sans-ui">
      <header className="flex items-center justify-between px-6 md:px-10 py-4 border-b border-[var(--ink)]/10 bg-white text-sm">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-bold tracking-[0.2em] uppercase">
            BAAQI
          </Link>
          <span className="text-[var(--ink-soft)]">/ Admin / Inventory</span>
        </div>
        <div className="flex items-center gap-6">
          <Link
            href="/admin/orders"
            className="text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            Orders
          </Link>
          <Link
            href="/admin/skins"
            className="text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            Skin Maker
          </Link>
          <Link
            href="/studio"
            className="font-medium border-b border-[var(--ink)]"
          >
            Studio
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1
              className="text-4xl font-bold"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Variant &amp; Size Inventory
            </h1>
            <p className="text-sm text-[var(--ink-soft)] mt-1">
              Toggle which sizes and colors are available or in stock. Changes
              update <strong>/studio</strong> immediately.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleCopyJson}
              className="px-4 py-2 text-xs font-medium bg-[var(--ink)] text-[var(--paper)] hover:opacity-90"
            >
              {copied ? "Copied JSON!" : "Copy JSON"}
            </button>
            <button
              onClick={() => resetInventoryOverrides()}
              className="px-4 py-2 text-xs font-medium border border-[var(--ink)]/20 bg-white hover:bg-[var(--stone)]"
            >
              Reset Defaults
            </button>
          </div>
        </div>

        <div className="space-y-6">
          {families.map((family) => (
            <section
              key={family.familyId}
              className="bg-white border border-[var(--ink)]/10 overflow-x-auto"
            >
              <div className="px-5 py-3.5 bg-[var(--stone)]/60 border-b border-[var(--ink)]/10 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <h2
                    className="text-xl font-bold"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {family.familyName}
                  </h2>
                  {family.urduName && (
                    <span
                      dir="rtl"
                      className="font-urdu text-lg text-[var(--accent)] leading-none"
                    >
                      {family.urduName}
                    </span>
                  )}
                </div>
                <span className="text-xs text-[var(--ink-soft)]">
                  {family.variants.length}{" "}
                  {family.variants.length === 1 ? "color" : "colors"}
                </span>
              </div>

              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--ink)]/10 text-[var(--ink-soft)] uppercase tracking-wider">
                    <th className="py-3 px-5">Color / Finish</th>
                    <th className="py-3 px-4 text-center">Color Stock</th>
                    {FRAME_SIZES.map((s) => (
                      <th key={s.id} className="py-3 px-4 text-center">
                        {s.code}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {family.variants.map((skin) => {
                    const colorOn = skin.inStock !== false;
                    const avail = skin.availableSizes ?? allCodes;
                    const stock = skin.inStockSizes ?? allCodes;
                    return (
                      <tr
                        key={skin.id}
                        className="border-b border-[var(--ink)]/5 last:border-b-0"
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <span
                              className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: skin.accentHex }}
                            />
                            <div>
                              <p className="font-semibold text-sm text-[var(--ink)]">
                                {skin.finishTag}
                              </p>
                              <p className="text-[11px] text-[var(--ink-soft)]">
                                {skin.name}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <button
                            onClick={() => toggleColorStock(skin)}
                            className={`px-3 py-1 text-[11px] font-medium border transition-colors ${
                              colorOn
                                ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                                : "bg-white text-[var(--accent)] border-[var(--accent)]/40"
                            }`}
                          >
                            {colorOn ? "In Stock" : "Sold Out"}
                          </button>
                        </td>
                        {FRAME_SIZES.map((s) => {
                          const isAvail = avail.includes(s.code);
                          const isStock = stock.includes(s.code);
                          return (
                            <td key={s.id} className="py-3.5 px-4 text-center">
                              <div className="inline-flex flex-col items-center gap-1">
                                <label className="inline-flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={isAvail}
                                    onChange={() =>
                                      toggleSizeAvailable(skin, s.code)
                                    }
                                    className="accent-[var(--ink)]"
                                  />
                                  <span className="text-[10px] text-[var(--ink-soft)]">
                                    Offer
                                  </span>
                                </label>
                                {isAvail && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleSizeStock(skin, s.code)
                                    }
                                    className={`text-[10px] px-2 py-0.5 rounded-sm ${
                                      isStock
                                        ? "bg-[#e7efe9] text-[#1d4e31]"
                                        : "bg-[#f4e6e7] text-[var(--accent)]"
                                    }`}
                                  >
                                    {isStock ? "In stock" : "Out"}
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
