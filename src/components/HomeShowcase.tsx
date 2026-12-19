"use client";

import React, { useState } from "react";
import Link from "next/link";
import FrameCanvas from "@/components/FrameCanvas";
import {
  DEFAULT_FRAME_SKINS,
  FRAME_SIZES,
  SAMPLE_ARTWORKS,
  getFrameFamilies,
} from "@/lib/frames";

const FAMILIES = getFrameFamilies(DEFAULT_FRAME_SKINS);
const ALL_SKINS = FAMILIES.flatMap((family) =>
  family.variants.map((variant) => ({ family, skin: variant }))
);

export default function HomeShowcase() {
  const [familyIdx, setFamilyIdx] = useState(2); // Start on Baroque Scroll (iconic ornate showcase)
  const [variantIdx, setVariantIdx] = useState(0);

  const family = FAMILIES[familyIdx] ?? FAMILIES[0];
  const skin = family.variants[variantIdx] ?? family.variants[0];
  const size = FRAME_SIZES[1]; // 8x10

  const handleSelectFamily = (idx: number) => {
    setFamilyIdx(idx);
    setVariantIdx(0);
  };

  return (
    <section
      id="showcase"
      className="grid grid-cols-1 lg:grid-cols-2 min-h-[86svh] bg-[var(--paper)]"
    >
      {/* Left: Square gallery plate with live 45° miter FrameCanvas */}
      <div className="bg-[var(--stone)] flex flex-col items-center justify-center p-8 md:p-14">
        <div className="relative w-full max-w-[500px] h-[345px] md:h-[470px]">
          <FrameCanvas
            skin={skin}
            size={size}
            orientation="portrait"
            mode="framed"
            artworkSrc={SAMPLE_ARTWORKS[familyIdx % SAMPLE_ARTWORKS.length].src}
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
      <div className="flex flex-col justify-between bg-[var(--paper)]">
        {/* Family tabs */}
        <div className="flex flex-wrap gap-x-7 gap-y-3 px-8 md:px-14 pt-10 md:pt-14 font-sans-ui text-sm">
          {FAMILIES.map((fam, idx) => {
            const active = idx === familyIdx;
            return (
              <button
                key={fam.familyId}
                type="button"
                onClick={() => handleSelectFamily(idx)}
                className={`pb-1 border-b transition-colors ${
                  active
                    ? "text-[var(--ink)] font-medium border-[var(--ink)]"
                    : "text-[var(--ink-soft)]/65 hover:text-[var(--ink)] border-transparent"
                }`}
              >
                {fam.familyName}
              </button>
            );
          })}
        </div>

        {/* Center editorial block — every finish is stacked in one grid cell so
            switching never changes the block height or shifts the page below. */}
        <div className="px-8 md:px-14 py-12">
          <div className="grid">
            {ALL_SKINS.map(({ family: fam, skin: s }) => {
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
                  className={`space-y-5 ${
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
                        className="font-urdu text-2xl text-[var(--accent)] leading-none"
                      >
                        {fam.urduName}
                      </span>
                    )}
                  </div>

                  <h2 className="text-[clamp(2.4rem,4.2vw,3.8rem)] leading-[1.0] font-bold tracking-[-0.025em]">
                    {s.name}
                  </h2>
                  <p className="text-lg md:text-xl leading-relaxed text-[#2c2925] max-w-[38ch]">
                    {s.subtitle}
                  </p>

                  <div className="flex items-center gap-3 pt-1 font-sans-ui text-xs text-[var(--ink-soft)]">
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
                            tabIndex={active ? 0 : -1}
                            onClick={() => {
                              if (active) setVariantIdx(idx);
                            }}
                            className={`w-6 h-6 rounded-full border-2 transition-transform ${
                              activeVariant
                                ? "border-[var(--ink)] scale-110 ring-2 ring-[var(--ink)]/20"
                                : "border-white shadow-sm hover:scale-105"
                            }`}
                            style={{ backgroundColor: v.accentHex }}
                          />
                        );
                      })}
                    </div>
                    <span className="text-[var(--ink)] font-medium">
                      {s.finishTag}
                    </span>
                  </div>

                  <div className="font-sans-ui text-sm text-[var(--ink-soft)] pt-2">
                    From <strong className="text-[var(--ink)]">PKR 2,400</strong>{" "}
                    empty ·{" "}
                    <strong className="text-[var(--ink)]">PKR 3,600</strong>{" "}
                    framed print
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dual full-bleed bottom action cells */}
        <div className="grid grid-cols-2 font-sans-ui text-sm font-medium">
          <Link
            href={`/studio?moulding=${skin.slug}&mode=framed`}
            className="h-[72px] bg-[var(--ink)] text-[var(--paper)] flex items-center justify-center tracking-wide hover:bg-[#2c2924] transition-colors"
          >
            Frame a Photo
          </Link>
          <Link
            href={`/studio?moulding=${skin.slug}&mode=empty`}
            className="h-[72px] bg-[var(--stone)] text-[var(--ink)] flex items-center justify-center tracking-wide hover:bg-[var(--stone-deep)] transition-colors"
          >
            Buy Empty Frame
          </Link>
        </div>
      </div>
    </section>
  );
}
