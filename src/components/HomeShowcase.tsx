"use client";

import { finishBackground } from "@/lib/finish-background";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import FrameCanvas from "@/components/FrameCanvas";
import {
  getFrameFamilies,
  getSkinSizePrice,
  isSizeInStockForSkin,
  type CatalogData,
} from "@/lib/frames";

export default function HomeShowcase({ catalog }: { catalog: CatalogData }) {
  const families = useMemo(() => getFrameFamilies(catalog.skins), [catalog.skins]);
  const allSkins = useMemo(
    () =>
      families.flatMap((family) =>
        family.variants.map((variant) => ({ family, skin: variant }))
      ),
    [families]
  );

  const [familyIdx, setFamilyIdx] = useState(() => {
    const baroque = families.findIndex((f) => f.familyId === "baroque-scroll");
    return baroque >= 0 ? baroque : Math.max(0, Math.min(2, families.length - 1));
  });
  const [variantIdx, setVariantIdx] = useState(0);

  const family = families[familyIdx] ?? families[0];
  const skin = family?.variants[variantIdx] ?? family?.variants[0];
  const previewSize =
    catalog.sizes.find((size) => size.code === "8x10") ??
    catalog.sizes[Math.min(1, Math.max(0, catalog.sizes.length - 1))] ??
    catalog.sizes[0];

  const handleSelectFamily = (idx: number) => {
    setFamilyIdx(idx);
    setVariantIdx(0);
  };

  if (!family || !skin || !previewSize) {
    return null;
  }

  const sample =
    catalog.samples.length > 0
      ? catalog.samples[familyIdx % catalog.samples.length]
      : null;

  const pricedSizes = catalog.sizes.filter((size) =>
    isSizeInStockForSkin(skin, size.code)
  );
  const priceBasis = pricedSizes.length > 0 ? pricedSizes : catalog.sizes;
  const minEmpty =
    priceBasis.length > 0
      ? Math.min(...priceBasis.map((size) => getSkinSizePrice(skin, size, "empty")))
      : 0;
  const minFramed =
    priceBasis.length > 0
      ? Math.min(
          ...priceBasis.map((size) => getSkinSizePrice(skin, size, "framed"))
        )
      : 0;

  return (
    <section
      id="showcase"
      aria-label="Live moulding showcase"
      className="grid grid-cols-1 lg:grid-cols-2 bg-[var(--paper)]"
    >
      {/* Left: Square gallery plate with live 45° miter FrameCanvas */}
      <div className="showcase-plate bg-[var(--stone)] flex flex-col items-center justify-center p-6 md:p-9">
        <div className="relative w-full max-w-[500px] h-[345px] md:h-[470px]">
          <FrameCanvas
            skin={skin}
            size={previewSize}
            orientation="portrait"
            mode="framed"
            artworkSrc={sample?.src ?? null}
            showDepthLight
            showGlassSheen
          />
        </div>
        <p className="mt-5 font-sans-ui text-xs text-[var(--ink-soft)] tracking-wide text-center">
          <span className="hidden md:inline">
            Move your cursor across the moulding to inspect relief &amp; glass sheen
          </span>
          <span className="md:hidden">
            Touch &amp; slide across the moulding or tap a finish to inspect relief
          </span>
        </p>
      </div>

      {/* Right: Spare editorial column */}
      <div className="flex flex-col justify-center gap-6 bg-[var(--paper)] px-6 py-8 md:px-[3.5vw] md:py-10">
        {/* Family tabs */}
        <div className="flex flex-wrap gap-x-5 gap-y-1 font-sans-ui text-sm">
          {families.map((fam, idx) => {
            const active = idx === familyIdx;
            return (
              <button
                key={fam.familyId}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectFamily(idx)}
                className={`min-h-11 pb-1 border-b transition-colors ${
                  active
                    ? "text-[var(--ink)] font-medium border-[var(--ink)]"
                    : "text-[var(--ink-soft)] hover:text-[var(--ink)] border-transparent"
                }`}
              >
                {fam.familyName}
              </button>
            );
          })}
        </div>

        {/* Center editorial block — every finish is stacked in one grid cell so
            switching never changes the block height or shifts the page below. */}
        <div className="border-t border-[var(--stone-deep)] pt-3">
          <div className="grid">
            {allSkins.map(({ family: fam, skin: s }) => {
              const active = s.id === skin.id;
              const sFaceInches = (s.faceWidthMm / 25.4)
                .toFixed(1)
                .replace(/\.0$/, "");
              return (
                <div
                  key={s.id}
                  aria-hidden={!active}
                  inert={!active ? true : undefined}
                  style={{ gridArea: "1 / 1" }}
                  className={`space-y-3 ${
                    active ? "visible" : "invisible pointer-events-none"
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <p className="font-sans-ui text-xs uppercase tracking-[0.18em] text-[var(--ink-soft)]">
                      {sFaceInches} in ({s.faceWidthMm} mm) border · Front Glass
                    </p>
                    {fam.urduName && (
                      <span
                        dir="rtl"
                        lang="ur"
                        className="font-urdu shrink-0 text-2xl text-[var(--accent)] py-1"
                      >
                        {fam.urduName}
                      </span>
                    )}
                  </div>

                  <h2 className="text-[clamp(2rem,3.5vw,3.4rem)] leading-[1.0] font-bold tracking-[-0.025em]">
                    {s.name}
                  </h2>
                  <p className="text-lg md:text-xl leading-snug text-[#2c2925] max-w-[38ch]">
                    {s.subtitle}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-3 font-sans-ui text-xs text-[var(--ink-soft)]">
                    <span className="uppercase tracking-[0.14em]">Finish</span>
                    <div className="flex items-center gap-2">
                      {fam.variants.map((v, idx) => {
                        const activeVariant = active && idx === variantIdx;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            title={v.finishTag}
                            aria-label={v.finishTag}
                            aria-pressed={activeVariant}
                            tabIndex={active ? 0 : -1}
                            onClick={() => {
                              if (active) setVariantIdx(idx);
                            }}
                            className={`relative w-8 h-8 after:absolute after:-inset-1.5 sm:w-6 sm:h-6 rounded-full border-2 transition-transform ${
                              activeVariant
                                ? "border-[var(--ink)] scale-110 ring-2 ring-[var(--ink)]/20"
                                : "border-white shadow-sm hover:scale-105"
                            }`}
                            style={{ background: finishBackground(v) }}
                          />
                        );
                      })}
                    </div>
                    <span className="text-[var(--ink)] font-medium">
                      {s.finishTag}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Keep each starting price with its action */}
        <div className="grid grid-cols-2 gap-3 font-sans-ui text-sm font-medium">
          <Link
            href={`/studio?moulding=${encodeURIComponent(skin.slug)}&mode=framed`}
            className="min-h-20 py-3 px-2 text-center flex-col gap-1 bg-[var(--ink)] text-[var(--paper)] flex items-center justify-center tracking-wide hover:bg-[#2c2924] transition-colors"
          >
            Frame a Photo
            <span className="text-xs font-normal">From PKR {minFramed.toLocaleString("en-US")}</span>
          </Link>
          <Link
            href={`/studio?moulding=${encodeURIComponent(skin.slug)}&mode=empty`}
            className="min-h-20 py-3 px-2 text-center flex-col gap-1 bg-[var(--stone)] text-[var(--ink)] flex items-center justify-center tracking-wide hover:bg-[var(--stone-deep)] transition-colors"
          >
            Buy Empty Frame
            <span className="text-xs font-normal">From PKR {minEmpty.toLocaleString("en-US")}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
