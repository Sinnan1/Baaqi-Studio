"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import FrameCanvas from "@/components/FrameCanvas";
import BagDrawer from "@/components/BagDrawer";
import { addBagItem, getBag } from "@/lib/store";
import {
  DEFAULT_FRAME_SKINS,
  FRAME_SIZES,
  SAMPLE_ARTWORKS,
  type Orientation,
  type ProductMode,
} from "@/lib/frames";

export default function StudioPage() {
  const [skinIdx, setSkinIdx] = useState(0);
  const [sizeIdx, setSizeIdx] = useState(1); // 8x10
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [mode, setMode] = useState<ProductMode>("framed");
  const [backdrop, setBackdrop] = useState<"gallery" | "room">("gallery");
  const [artworkSrc, setArtworkSrc] = useState<string>(SAMPLE_ARTWORKS[0].src);
  const [showDepthLight, setShowDepthLight] = useState(true);
  const [showGlassSheen, setShowGlassSheen] = useState(true);
  const [bagCount, setBagCount] = useState(0);
  const [bagOpen, setBagOpen] = useState(false);
  const [addedFlash, setAddedFlash] = useState(false);

  useEffect(() => {
    const sync = () => {
      const count = getBag().reduce((s, i) => s + i.quantity, 0);
      setBagCount(count);
    };
    sync();
    window.addEventListener("frame-atelier-store-update", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("frame-atelier-store-update", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const skin = DEFAULT_FRAME_SKINS[skinIdx];
  const size = FRAME_SIZES[sizeIdx];
  const price = mode === "framed" ? size.framedPricePkr : size.emptyPricePkr;

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setArtworkSrc(url);
    setMode("framed");
  };

  const handleAddToBag = () => {
    addBagItem({
      mouldingId: skin.id,
      mouldingName: skin.name,
      finishTag: skin.finishTag,
      sizeCode: size.code,
      sizeLabel: size.label,
      dimensionsMm:
        orientation === "landscape"
          ? `${size.innerHeightMm} × ${size.innerWidthMm} mm`
          : `${size.innerWidthMm} × ${size.innerHeightMm} mm`,
      mode,
      orientation,
      unitPricePkr: price,
      artworkSrc: mode === "framed" ? artworkSrc : null,
      cornerUrl: skin.cornerUrl,
    });
    setAddedFlash(true);
    setBagOpen(true);
    setTimeout(() => setAddedFlash(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[#f6f5f1] text-[#141413] flex flex-col">
      {/* Top bar */}
      <header className="flex items-center justify-between px-6 md:px-10 py-4 border-b border-[#141413]/10 font-sans-ui text-sm bg-[#f6f5f1]/95 sticky top-0 z-20">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-semibold tracking-[0.14em] uppercase">
            Frame Atelier
          </Link>
          <span className="text-[#5b564e] hidden sm:inline">/ Studio</span>
        </div>
        <div className="flex items-center gap-6">
          <Link
            href="/admin/skins"
            className="text-[#5b564e] hover:text-[#141413] transition-colors"
          >
            Skin Maker
          </Link>
          <button
            onClick={() => setBagOpen(true)}
            className="font-medium border-b border-[#141413] pb-0.5"
          >
            Bag ({bagCount})
          </button>
        </div>
      </header>

      {/* Main split workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Live Canvas Stage */}
        <section
          className={`lg:col-span-8 flex flex-col items-center justify-center p-6 md:p-12 transition-colors relative ${
            backdrop === "room" ? "bg-[#ddd7ca]" : "bg-[#eeebe2]"
          }`}
        >
          <div className="absolute top-5 left-6 font-sans-ui text-xs text-[#5b564e] flex items-center gap-3">
            <span>
              {orientation === "landscape"
                ? `${size.innerHeightMm} × ${size.innerWidthMm} mm`
                : `${size.innerWidthMm} × ${size.innerHeightMm} mm`}
            </span>
            <span>·</span>
            <span>{skin.faceWidthMm} mm moulding</span>
          </div>

          <div className="absolute top-4 right-6 font-sans-ui text-xs flex bg-white/75 p-1 rounded-full border border-[#141413]/10">
            <button
              onClick={() => setBackdrop("gallery")}
              className={`px-3 py-1 rounded-full transition-colors ${
                backdrop === "gallery"
                  ? "bg-[#141413] text-white"
                  : "text-[#5b564e]"
              }`}
            >
              Gallery
            </button>
            <button
              onClick={() => setBackdrop("room")}
              className={`px-3 py-1 rounded-full transition-colors ${
                backdrop === "room" ? "bg-[#141413] text-white" : "text-[#5b564e]"
              }`}
            >
              Room Wall
            </button>
          </div>

          <div className="flex items-center justify-center my-8">
            <FrameCanvas
              skin={skin}
              size={size}
              orientation={orientation}
              mode={mode}
              artworkSrc={artworkSrc}
              showDepthLight={showDepthLight}
              showGlassSheen={showGlassSheen}
              backdrop={backdrop}
            />
          </div>

          {backdrop === "room" && (
            <div className="w-[70%] max-w-lg h-3 bg-[#6d573f] opacity-85" />
          )}

          <p className="mt-4 font-sans-ui text-xs text-[#5b564e]">
            Move cursor across the frame to preview moving gold relief &amp; glass sheen
          </p>
        </section>

        {/* Controls Panel */}
        <aside className="lg:col-span-4 bg-white border-t lg:border-t-0 lg:border-l border-[#141413]/10 p-6 md:p-8 flex flex-col justify-between gap-6 font-sans-ui">
          <div className="space-y-6">
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-[#5b564e]">
                {skin.finishTag}
              </p>
              <h1 className="font-serif text-3xl font-bold mt-1">{skin.name}</h1>
              <p className="text-sm text-[#5b564e] mt-1.5 leading-relaxed">
                {skin.subtitle}
              </p>
            </div>

            {/* Mode */}
            <div className="grid grid-cols-2 bg-[#f3f1eb] p-1 gap-1">
              <button
                onClick={() => setMode("framed")}
                className={`py-2.5 text-sm font-medium transition-colors ${
                  mode === "framed"
                    ? "bg-white text-[#141413] shadow-sm"
                    : "text-[#5b564e]"
                }`}
              >
                Framed Print
              </button>
              <button
                onClick={() => setMode("empty")}
                className={`py-2.5 text-sm font-medium transition-colors ${
                  mode === "empty"
                    ? "bg-white text-[#141413] shadow-sm"
                    : "text-[#5b564e]"
                }`}
              >
                Empty Frame
              </button>
            </div>

            {/* Finish Swatches */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#5b564e]">
                Moulding Finish
              </p>
              <div className="grid grid-cols-4 gap-2.5">
                {DEFAULT_FRAME_SKINS.map((m, idx) => (
                  <button
                    key={m.id}
                    onClick={() => setSkinIdx(idx)}
                    title={m.name}
                    className={`aspect-square border-2 p-1 bg-[#f6f5f1] transition-all overflow-hidden ${
                      idx === skinIdx
                        ? "border-[#141413]"
                        : "border-transparent hover:border-[#141413]/30"
                    }`}
                  >
                    <div
                      className="w-full h-full bg-cover bg-center"
                      style={{
                        backgroundImage: `url(${m.cornerUrl ?? m.railUrl})`,
                        filter: m.filterCss,
                      }}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Size */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#5b564e]">
                Opening Size (A3 &amp; Below)
              </p>
              <div className="grid grid-cols-4 gap-2">
                {FRAME_SIZES.map((s, idx) => (
                  <button
                    key={s.id}
                    onClick={() => setSizeIdx(idx)}
                    className={`py-2.5 text-xs font-medium border transition-colors ${
                      idx === sizeIdx
                        ? "bg-[#141413] text-white border-[#141413]"
                        : "bg-white text-[#141413] border-[#141413]/15 hover:border-[#141413]/40"
                    }`}
                  >
                    {s.code}
                  </button>
                ))}
              </div>
            </div>

            {/* Orientation */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setOrientation("portrait")}
                className={`py-2 text-xs font-medium border ${
                  orientation === "portrait"
                    ? "bg-[#141413] text-white border-[#141413]"
                    : "border-[#141413]/15 text-[#5b564e]"
                }`}
              >
                Portrait
              </button>
              <button
                onClick={() => setOrientation("landscape")}
                className={`py-2 text-xs font-medium border ${
                  orientation === "landscape"
                    ? "bg-[#141413] text-white border-[#141413]"
                    : "border-[#141413]/15 text-[#5b564e]"
                }`}
              >
                Landscape
              </button>
            </div>

            {/* Artwork Upload */}
            {mode === "framed" && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#5b564e]">
                  Your Photo (Epson L18050 Borderless)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {SAMPLE_ARTWORKS.map((art) => (
                    <button
                      key={art.id}
                      onClick={() => setArtworkSrc(art.src)}
                      className={`aspect-[4/3] overflow-hidden border-2 ${
                        artworkSrc === art.src
                          ? "border-[#141413]"
                          : "border-transparent"
                      }`}
                    >
                      <img
                        src={art.src}
                        alt={art.label}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
                <label className="block w-full text-center py-2.5 text-xs font-medium border border-dashed border-[#141413]/30 bg-[#f6f5f1] hover:bg-[#ece9e0] cursor-pointer transition-colors">
                  Upload High-Res Photo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {/* Realism toggles */}
            <div className="space-y-2 pt-2 border-t border-[#141413]/10 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span>Depth-Map Gold Highlight</span>
                <input
                  type="checkbox"
                  checked={showDepthLight}
                  onChange={(e) => setShowDepthLight(e.target.checked)}
                  className="accent-[#141413]"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Front Glass Sheen</span>
                <input
                  type="checkbox"
                  checked={showGlassSheen}
                  onChange={(e) => setShowGlassSheen(e.target.checked)}
                  className="accent-[#141413]"
                />
              </label>
            </div>
          </div>

          {/* CTA */}
          <div className="pt-4 border-t border-[#141413]/10 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-[#5b564e]">
                {mode === "framed" ? "Framed Print · Front Glass" : "Empty Frame · Front Glass"}
              </span>
              <span className="text-xl font-semibold">
                PKR {price.toLocaleString()}
              </span>
            </div>
            <button
              onClick={handleAddToBag}
              className="w-full py-3.5 bg-[#141413] text-[#f6f5f1] text-sm font-medium tracking-wide hover:bg-[#2a2824] transition-colors"
            >
              {addedFlash
                ? "Added to Bag"
                : mode === "framed"
                ? "Add Framed Print"
                : "Add Empty Frame"}
            </button>
            <p className="text-[11px] text-center text-[#5b564e]">
              100% prepaid via Safepay (Raast, Apple Pay, Cards) · Placeholder PKR pricing
            </p>
          </div>
        </aside>
      </div>
      <BagDrawer open={bagOpen} onClose={() => setBagOpen(false)} />
    </div>
  );
}
