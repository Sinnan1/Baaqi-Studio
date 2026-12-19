"use client";

import React, { useState } from "react";
import Link from "next/link";
import FrameCanvas from "@/components/FrameCanvas";
import {
  DEFAULT_FRAME_SKINS,
  FRAME_SIZES,
  SAMPLE_ARTWORKS,
} from "@/lib/frames";

export default function HomeShowcase() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const skin = DEFAULT_FRAME_SKINS[selectedIdx];
  const size = FRAME_SIZES[1]; // 8x10 showcase

  return (
    <section
      id="showcase"
      className="grid grid-cols-1 lg:grid-cols-2 min-h-[88svh] bg-[#f6f5f1]"
    >
      {/* Left: Square plate with live 45° miter FrameCanvas */}
      <div className="bg-[#ece9e0] flex flex-col items-center justify-center p-8 md:p-14 relative">
        <div className="w-full max-w-[520px] flex items-center justify-center">
          <FrameCanvas
            skin={skin}
            size={size}
            orientation="portrait"
            mode="framed"
            artworkSrc={SAMPLE_ARTWORKS[selectedIdx % SAMPLE_ARTWORKS.length].src}
            showDepthLight
            showGlassSheen
          />
        </div>
        <p className="mt-4 font-sans-ui text-xs text-[#5b564e] tracking-wide">
          Move cursor across the frame to preview moving gold relief &amp; glass reflection
        </p>
      </div>

      {/* Right: Spare editorial column */}
      <div className="flex flex-col justify-between bg-[#f6f5f1]">
        {/* Finish tabs */}
        <div className="flex flex-wrap gap-x-7 gap-y-3 px-8 md:px-14 pt-10 md:pt-14 font-sans-ui text-sm">
          {DEFAULT_FRAME_SKINS.map((m, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`pb-1 transition-colors ${
                  active
                    ? "text-[#141413] font-medium border-b border-[#141413]"
                    : "text-[#5b564e]/60 hover:text-[#141413]"
                }`}
              >
                {m.finishTag}
              </button>
            );
          })}
        </div>

        {/* Center editorial block */}
        <div className="px-8 md:px-14 py-14 space-y-5">
          <p className="font-sans-ui text-xs uppercase tracking-[0.18em] text-[#5b564e]">
            {skin.faceWidthMm} mm face · {skin.rabbetDepthMm} mm depth · Front Glass
          </p>
          <h2 className="text-[clamp(2.4rem,4vw,3.6rem)] leading-[1.02] font-bold tracking-[-0.02em]">
            {skin.name}
          </h2>
          <p className="text-lg md:text-xl leading-relaxed text-[#2e2c28] max-w-[36ch]">
            {skin.subtitle}
          </p>
          <div className="font-sans-ui text-sm text-[#5b564e] pt-2">
            From <strong className="text-[#141413]">PKR 2,400</strong> empty ·{" "}
            <strong className="text-[#141413]">PKR 3,600</strong> framed print
          </div>
        </div>

        {/* Bottom dual full-bleed action cells */}
        <div className="grid grid-cols-2 font-sans-ui text-sm font-medium">
          <Link
            href={`/studio?moulding=${skin.slug}&mode=framed`}
            className="h-[72px] bg-[#141413] text-[#f6f5f1] flex items-center justify-center tracking-wide hover:bg-[#2a2824] transition-colors"
          >
            Frame a Photo
          </Link>
          <Link
            href={`/studio?moulding=${skin.slug}&mode=empty`}
            className="h-[72px] bg-[#e5e2da] text-[#141413] flex items-center justify-center tracking-wide hover:bg-[#dad5c9] transition-colors"
          >
            Buy Empty Frame
          </Link>
        </div>
      </div>
    </section>
  );
}
