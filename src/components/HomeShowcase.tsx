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

      <div className="flex items-center justify-center px-6 py-8 md:px-[5vw] md:py-12">
        <div className="w-full max-w-[29rem]">
          <div className="flex items-center justify-between border-b border-[var(--stone-deep)] pb-2 font-sans-ui text-sm">
            <label className="relative flex min-w-0 items-center text-[var(--accent)]">
              <select
                aria-label="Moulding style"
                className="min-h-11 w-full min-w-0 cursor-pointer border-0 bg-transparent p-0 font-medium hover:text-[var(--ink)]"
                value={familyIdx}
                onChange={event => handleSelectFamily(Number(event.target.value))}
              >
                {families.map((f, i) => <option key={f.familyId} value={i}>{f.familyName}</option>)}
              </select>
            </label>
            {families.length > 1 && <div className="flex shrink-0">
              {[-1, 1].map(step => (
                <button key={step} type="button" aria-label={step < 0 ? "Previous moulding" : "Next moulding"}
                  className="grid size-11 cursor-pointer place-items-center hover:text-[var(--accent)] hover:bg-[var(--stone)]"
                  onClick={() => handleSelectFamily((familyIdx + step + families.length) % families.length)}>
                  <svg aria-hidden="true" width="22" height="16" viewBox="0 0 22 16" className={step < 0 ? "rotate-180" : ""}>
                    <path d="M1 8h19m-7-7 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                </button>
              ))}
            </div>}
          </div>

          <h2 className="mt-3 mb-3 grid items-end text-balance text-[clamp(2rem,3.3vw,3.25rem)] leading-[1.08] font-bold tracking-[-0.025em] md:mt-4" aria-live="polite" aria-atomic="true">
            {/* Size to the longest title so the swatches and prices stay still. */}
            {catalog.skins.map(v => (
              <span key={v.id} className="col-start-1 row-start-1 invisible" aria-hidden="true">
                {v.name}
              </span>
            ))}
            <span className="col-start-1 row-start-1">{skin.name}</span>
          </h2>
          <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
            {skin.faceWidthMm} mm moulding · Front glass
          </p>

          <div role="group" aria-label="Finish" className="mt-5 -ml-2 flex flex-wrap">
            {family.variants.map((v, idx) => (
              <button key={v.id} type="button" title={v.finishTag} aria-label={v.finishTag}
                aria-pressed={skin.id === v.id} onClick={() => setVariantIdx(idx)}
                className="group grid size-11 cursor-pointer place-items-center rounded-full">
                <span style={{ background: finishBackground(v) }}
                  className="size-7 rounded-full border border-black/10 outline-offset-3 group-hover:outline group-hover:outline-[var(--stone-deep)] group-aria-pressed:outline-[1.5px] group-aria-pressed:outline-solid group-aria-pressed:outline-[var(--ink)]" />
              </button>
            ))}
          </div>

          <div className="mt-8 font-sans-ui text-sm md:mt-10">
            <Link href={`/studio?moulding=${encodeURIComponent(skin.slug)}&mode=framed`}
              className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 bg-[var(--accent)] px-5 py-3 text-[var(--paper)] hover:bg-[var(--accent-soft)]">
              <span className="font-medium">Frame a Photo</span>
              <span className="text-xs">From PKR {minFramed.toLocaleString("en-US")}</span>
            </Link>
            <Link href={`/studio?moulding=${encodeURIComponent(skin.slug)}&mode=empty`}
              className="group mt-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-5 text-[var(--ink-soft)] hover:text-[var(--accent)]">
              <span className="underline underline-offset-4">Buy Empty Frame</span>
              <span className="text-xs">From PKR {minEmpty.toLocaleString("en-US")}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
