"use client";

import React, { Suspense, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import FrameCanvas from "@/components/FrameCanvas";
import FrameSwatch from "@/components/FrameSwatch";
import SiteHeader from "@/components/SiteHeader";
import { addBagItem } from "@/lib/store";
import {
  DEFAULT_FRAME_SKINS,
  FRAME_SIZES,
  SAMPLE_ARTWORKS,
  getFrameFamilies,
  type Orientation,
  type ProductMode,
} from "@/lib/frames";

const FRAME_FAMILIES = getFrameFamilies(DEFAULT_FRAME_SKINS);
const DOCK_PEEK = "calc(130px + env(safe-area-inset-bottom))";
const DOCK_SNAP_TRANSITION = "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)";

function StudioContent() {
  const searchParams = useSearchParams();
  const initialSlug = searchParams.get("moulding");
  const initialMode = searchParams.get("mode");
  const initialSkinIdx = Math.max(
    0,
    DEFAULT_FRAME_SKINS.findIndex((s) => s.slug === initialSlug)
  );

  const [skinIdx, setSkinIdx] = useState(initialSkinIdx);
  const [sizeIdx, setSizeIdx] = useState(1); // 8x10
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [mode, setMode] = useState<ProductMode>(
    initialMode === "empty" ? "empty" : "framed"
  );
  const [backdrop, setBackdrop] = useState<"gallery" | "room">("gallery");
  const [artworkSrc, setArtworkSrc] = useState<string>(SAMPLE_ARTWORKS[0].src);
  const [showDepthLight, setShowDepthLight] = useState(true);
  const [showGlassSheen, setShowGlassSheen] = useState(true);
  const [addedFlash, setAddedFlash] = useState(false);
  const [dockOpen, setDockOpen] = useState(false);
  const dockPanelRef = useRef<HTMLDivElement>(null);
  const dockBackdropRef = useRef<HTMLDivElement>(null);
  const dockControlsRef = useRef<HTMLDivElement>(null);
  const dockDragRef = useRef<{
    pointerId: number;
    startY: number;
    startOffset: number;
    offset: number;
    height: number;
    lastTime: number;
    velocity: number;
    moved: boolean;
  } | null>(null);
  const dockLastDragEndRef = useRef(0);
  const dockSnapTimerRef = useRef<number | null>(null);

  const skin = DEFAULT_FRAME_SKINS[skinIdx];
  const activeFamily =
    FRAME_FAMILIES.find((f) => f.familyId === skin.familyId) ?? FRAME_FAMILIES[0];
  const size = FRAME_SIZES[sizeIdx];
  const price = mode === "framed" ? size.framedPricePkr : size.emptyPricePkr;
  const faceInches = (skin.faceWidthMm / 25.4)
    .toFixed(1)
    .replace(/\.0$/, "");
  const widthLabel = `${faceInches} in (${skin.faceWidthMm} mm)`;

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
    setTimeout(() => setAddedFlash(false), 1800);
  };

  const clearDockInline = () => {
    if (dockSnapTimerRef.current !== null) {
      window.clearTimeout(dockSnapTimerRef.current);
      dockSnapTimerRef.current = null;
    }
    const panel = dockPanelRef.current;
    if (panel) {
      panel.style.transition = "";
      panel.style.transform = "";
    }
    const backdrop = dockBackdropRef.current;
    if (backdrop) {
      backdrop.style.transition = "";
      backdrop.style.opacity = "";
      backdrop.style.pointerEvents = "";
    }
  };

  // Animate the sheet to its open/closed resting position and hand styling
  // back to the React class once the transition finishes.
  const snapDock = (open: boolean) => {
    const panel = dockPanelRef.current;
    const backdrop = dockBackdropRef.current;
    const height = dockControlsRef.current?.getBoundingClientRect().height ?? 0;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (panel && height > 0) {
      panel.style.transition = reduceMotion ? "none" : DOCK_SNAP_TRANSITION;
      panel.style.transform = `translateY(${open ? 0 : height}px)`;
    }
    if (backdrop) {
      backdrop.style.transition = reduceMotion ? "none" : "opacity 300ms ease";
      backdrop.style.opacity = open ? "1" : "0";
      backdrop.style.pointerEvents = open ? "auto" : "none";
    }

    setDockOpen(open);

    if (dockSnapTimerRef.current !== null) {
      window.clearTimeout(dockSnapTimerRef.current);
    }
    dockSnapTimerRef.current = window.setTimeout(() => {
      const panelNow = dockPanelRef.current;
      const backdropNow = dockBackdropRef.current;
      if (panelNow) {
        panelNow.style.transition = "";
        panelNow.style.transform = "";
      }
      if (backdropNow) {
        backdropNow.style.transition = "";
        backdropNow.style.opacity = "";
        backdropNow.style.pointerEvents = "";
      }
      dockSnapTimerRef.current = null;
    }, 330);
  };

  const toggleDock = () => {
    // A drag that just ended also emits a click; ignore that one.
    if (Date.now() - dockLastDragEndRef.current < 350) return;
    snapDock(!dockOpen);
  };

  const handleDockPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const panel = dockPanelRef.current;
    const controlsEl = dockControlsRef.current;
    if (!panel || !controlsEl) return;
    const height = controlsEl.getBoundingClientRect().height;
    if (height <= 0) return;

    if (dockSnapTimerRef.current !== null) {
      window.clearTimeout(dockSnapTimerRef.current);
      dockSnapTimerRef.current = null;
    }

    // Start from the sheet's current visual position so a drag can catch it mid-snap.
    let currentOffset = dockOpen ? 0 : height;
    const transform = window.getComputedStyle(panel).transform;
    if (transform && transform !== "none") {
      const match = transform.match(/matrix(?:3d)?\(([^)]+)\)/);
      if (match) {
        const parts = match[1].split(",");
        const ty = parseFloat(parts[transform.startsWith("matrix3d") ? 13 : 5]);
        if (!Number.isNaN(ty)) {
          currentOffset = Math.max(0, Math.min(height, ty));
        }
      }
    }

    dockDragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startOffset: currentOffset,
      offset: currentOffset,
      height,
      lastTime: performance.now(),
      velocity: 0,
      moved: false,
    };

    panel.style.transition = "none";
    panel.style.transform = `translateY(${currentOffset}px)`;
    const backdrop = dockBackdropRef.current;
    if (backdrop) {
      backdrop.style.transition = "none";
      backdrop.style.opacity = String(1 - currentOffset / height);
      backdrop.style.pointerEvents = currentOffset < height ? "auto" : "none";
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events (tests) have no active pointer to capture.
    }
  };

  const handleDockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dockDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.abs(dy) < 6) return;
      drag.moved = true;
    }
    e.preventDefault();

    const offset = Math.max(0, Math.min(drag.height, drag.startOffset + dy));
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime);
    drag.velocity = (offset - drag.offset) / dt;
    drag.offset = offset;
    drag.lastTime = now;

    const panel = dockPanelRef.current;
    if (panel) {
      panel.style.transition = "none";
      panel.style.transform = `translateY(${offset}px)`;
    }
    const backdrop = dockBackdropRef.current;
    if (backdrop) {
      const progress = 1 - offset / drag.height;
      backdrop.style.transition = "none";
      backdrop.style.opacity = String(progress);
      backdrop.style.pointerEvents = progress > 0.02 ? "auto" : "none";
    }
  };

  const finishDockDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    cancelled: boolean
  ) => {
    const drag = dockDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dockDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Pointer capture may already be released.
    }

    if (!drag.moved) {
      if (cancelled) clearDockInline();
      return;
    }

    dockLastDragEndRef.current = Date.now();
    const shouldOpen = cancelled
      ? dockOpen
      : drag.velocity < -0.35
      ? true
      : drag.velocity > 0.35
      ? false
      : drag.offset < drag.height * 0.5;
    snapDock(shouldOpen);
  };

  const controls = (
    <>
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

      {/* Design Family Swatches (1 per physical moulding carving) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5b564e]">
            Moulding Design
          </p>
          <span className="text-[11px] text-[#141413] font-medium">
            {activeFamily.familyName}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {FRAME_FAMILIES.map((family) => {
            const isSelected = family.familyId === activeFamily.familyId;
            const displaySkin = isSelected ? skin : family.variants[0];
            return (
              <button
                key={family.familyId}
                onClick={() => {
                  const targetIdx = DEFAULT_FRAME_SKINS.findIndex(
                    (s) => s.id === family.variants[0].id
                  );
                  if (targetIdx >= 0) setSkinIdx(targetIdx);
                }}
                title={family.familyName}
                className={`aspect-square border-2 p-0.5 bg-[#f6f5f1] transition-all overflow-hidden ${
                  isSelected
                    ? "border-[#141413]"
                    : "border-transparent hover:border-[#141413]/30"
                }`}
              >
                <FrameSwatch skin={displaySkin} />
              </button>
            );
          })}
        </div>

        {/* Color / Finish Swatches — always shown so row height stays stable */}
        <div className="flex items-center justify-between pt-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5b564e]">
            Color ·{" "}
            <strong className="text-[#141413] normal-case tracking-normal font-medium">
              {skin.finishTag}
            </strong>
          </span>
          <div className="flex items-center justify-end gap-2 min-w-[152px] sm:min-w-[120px]">
            {(activeFamily.variants.length > 1
              ? activeFamily.variants
              : [skin]
            ).map((variant) => {
              const active = variant.id === skin.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  title={variant.finishTag}
                  aria-label={variant.finishTag}
                  onClick={() => {
                    const idx = DEFAULT_FRAME_SKINS.findIndex(
                      (s) => s.id === variant.id
                    );
                    if (idx >= 0) setSkinIdx(idx);
                  }}
                  className={`w-8 h-8 sm:w-6 sm:h-6 rounded-full border-2 transition-transform ${
                    active
                      ? "border-[#141413] scale-110 ring-2 ring-[#141413]/20"
                      : "border-white shadow-sm hover:scale-105"
                  }`}
                  style={{ backgroundColor: variant.accentHex }}
                />
              );
            })}
          </div>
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

      {/* Artwork Upload — kept in flow in both modes so toggling never
          changes the control panel height (hidden/inert in Empty Frame). */}
      <div
        aria-hidden={mode !== "framed"}
        inert={mode !== "framed" ? true : undefined}
        className={`space-y-1.5 ${mode === "framed" ? "" : "invisible"}`}
      >
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5b564e]">
          Your Photograph
        </p>
        <div className="grid grid-cols-2 gap-2">
          {SAMPLE_ARTWORKS.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => setArtworkSrc(art.src)}
              className={`aspect-[16/9] overflow-hidden border-2 ${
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
        <label className="block w-full text-center py-2 text-[11px] font-medium border border-dashed border-[#141413]/30 bg-[#f6f5f1] hover:bg-[#ece9e0] cursor-pointer transition-colors">
          Upload High-Res Photo
          <input
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="hidden"
          />
        </label>
      </div>

      {/* Realism toggles */}
      <div className="flex items-center justify-between gap-4 pt-1 border-t border-[#141413]/10 text-[11px]">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showDepthLight}
            onChange={(e) => setShowDepthLight(e.target.checked)}
            className="accent-[#141413]"
          />
          <span>Depth Relief</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showGlassSheen}
            onChange={(e) => setShowGlassSheen(e.target.checked)}
            className="accent-[#141413]"
          />
          <span>Glass Sheen</span>
        </label>
      </div>
    </>
  );

  return (
    <div className="min-h-[100svh] lg:h-screen lg:overflow-hidden bg-[#f6f5f1] text-[#141413] flex flex-col">
      <SiteHeader sectionLabel="Studio" />

      {/* Main split workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Live Canvas Stage */}
        <section
          className={`lg:col-span-8 min-h-0 flex flex-col items-center p-4 md:p-6 transition-colors relative overflow-hidden ${
            backdrop === "room" ? "bg-[#ddd7ca]" : "bg-[#eeebe2]"
          }`}
        >
          <div className="w-full flex flex-wrap items-center justify-between gap-2 font-sans-ui text-xs text-[#5b564e]">
            <div className="flex items-center gap-2">
              <span>
                {orientation === "landscape"
                  ? `${size.innerHeightMm} × ${size.innerWidthMm} mm`
                  : `${size.innerWidthMm} × ${size.innerHeightMm} mm`}
              </span>
              <span>·</span>
              <span className="font-medium text-[#141413]">
                {widthLabel} border
              </span>
            </div>

            <div className="flex bg-white/75 p-1 rounded-full border border-[#141413]/10">
              <button
                onClick={() => setBackdrop("gallery")}
                className={`px-3 py-1.5 rounded-full transition-colors ${
                  backdrop === "gallery"
                    ? "bg-[#141413] text-white"
                    : "text-[#5b564e]"
                }`}
              >
                Gallery
              </button>
              <button
                onClick={() => setBackdrop("room")}
                className={`px-3 py-1.5 rounded-full transition-colors ${
                  backdrop === "room" ? "bg-[#141413] text-white" : "text-[#5b564e]"
                }`}
              >
                Room Wall
              </button>
            </div>
          </div>

          {/* min-height keeps the preview usable on short landscape phones
              (the page scrolls there instead of clipping the frame). */}
          <div className="relative w-full flex-1 min-h-[240px] lg:min-h-0 my-2">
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

          {/* Always in flow so the Room Wall bar can never push content down */}
          <div
            aria-hidden="true"
            className={`w-[70%] max-w-lg h-3 bg-[#6d573f] transition-opacity duration-300 ${
              backdrop === "room" ? "opacity-85" : "opacity-0"
            }`}
          />

          <p className="mt-2 font-sans-ui text-xs text-[#5b564e]">
            <span className="hidden md:inline">
              Move cursor across the frame to preview moving relief &amp; glass sheen
            </span>
            <span className="md:hidden">
              Slide across the frame to preview relief &amp; glass sheen
            </span>
          </p>
        </section>

        {/* Controls Panel — desktop sidebar */}
        <aside className="hidden lg:flex lg:col-span-4 bg-white border-l border-[#141413]/10 p-4 md:p-5 overflow-y-auto flex-col justify-between gap-3 font-sans-ui">
          <div className="space-y-3">
            <div className="min-h-[80px]">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#5b564e]">
                {skin.finishTag} · {widthLabel}
              </p>
              <h1 className="font-serif text-2xl font-bold mt-0.5 leading-tight">
                {skin.name}
              </h1>
              <p className="text-[11px] text-[#5b564e] mt-0.5 leading-snug min-h-[31px]">
                {skin.subtitle}
              </p>
            </div>

            {controls}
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
              100% prepaid via Safepay (Raast, Cards, Apple Pay)
            </p>
          </div>
        </aside>
      </div>

      {/* Reserve the dock's collapsed height on phones so the stage never hides behind it */}
      <div
        aria-hidden="true"
        className="lg:hidden shrink-0"
        style={{ height: DOCK_PEEK }}
      />

      {/* Controls Panel — mobile bottom dock */}
      <div
        ref={dockBackdropRef}
        aria-hidden="true"
        onClick={() => snapDock(false)}
        className={`lg:hidden fixed inset-0 z-30 bg-[#141413]/35 transition-opacity duration-300 ${
          dockOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 font-sans-ui">
        <div
          ref={dockPanelRef}
          className={`[--dock-h:min(56svh,500px)] bg-white rounded-t-[22px] border-t border-[#141413]/10 shadow-[0_-16px_48px_rgba(20,16,12,0.22)] flex flex-col transition-[transform] duration-300 ease-out ${
            dockOpen
              ? "[transform:translateY(0px)]"
              : "[transform:translateY(var(--dock-h))]"
          }`}
        >
          <div className="shrink-0 px-4 pt-2.5 pb-3">
            <div
              onPointerDown={handleDockPointerDown}
              onPointerMove={handleDockPointerMove}
              onPointerUp={(e) => finishDockDrag(e, false)}
              onPointerCancel={(e) => finishDockDrag(e, true)}
              onLostPointerCapture={(e) => {
                if (dockDragRef.current) finishDockDrag(e, true);
              }}
              className="group cursor-grab touch-none select-none active:cursor-grabbing"
            >
              <button
                type="button"
                onClick={toggleDock}
                aria-expanded={dockOpen}
                aria-controls="studio-dock-controls"
                className="block w-full text-left"
              >
                <span
                  aria-hidden="true"
                  className="mx-auto mb-2 flex h-5 w-14 items-center justify-center"
                >
                  <span className="block h-1 w-10 rounded-full bg-[#141413]/25 transition-colors group-active:bg-[#141413]/50" />
                </span>
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[10px] uppercase tracking-[0.14em] text-[#5b564e]">
                      {skin.finishTag} · {widthLabel}
                    </span>
                    <span className="block truncate font-serif text-lg font-bold leading-tight text-[#141413]">
                      {skin.name}
                    </span>
                  </span>
                  <span className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-[#5b564e]">
                    {dockOpen ? "Close" : "Customize"}
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        dockOpen ? "rotate-180" : ""
                      }`}
                    >
                      <path
                        d="M5 12.5 10 7.5l5 5"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </span>
              </button>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <div className="min-w-0 flex-1 leading-tight">
                <span className="block text-[10px] uppercase tracking-[0.12em] text-[#5b564e]">
                  {mode === "framed"
                    ? "Framed Print · Front Glass"
                    : "Empty Frame · Front Glass"}
                </span>
                <span className="text-xl font-semibold">
                  PKR {price.toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddToBag}
                className="shrink-0 px-5 py-3 bg-[#141413] text-[#f6f5f1] text-sm font-medium tracking-wide hover:bg-[#2a2824] transition-colors"
              >
                {addedFlash
                  ? "Added to Bag"
                  : mode === "framed"
                  ? "Add Framed Print"
                  : "Add Empty Frame"}
              </button>
            </div>
          </div>

          <div
            ref={dockControlsRef}
            id="studio-dock-controls"
            aria-hidden={dockOpen ? undefined : true}
            inert={dockOpen ? undefined : true}
            className="h-[var(--dock-h)] overflow-y-auto border-t border-[#141413]/10 px-4 py-4"
          >
            <div className="space-y-3">{controls}</div>
            <p className="pt-3 text-[11px] text-center text-[#5b564e]">
              100% prepaid via Safepay (Raast, Cards, Apple Pay)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f6f5f1] flex items-center justify-center font-sans-ui text-sm text-[#5b564e]">
          Loading Studio…
        </div>
      }
    >
      <StudioContent />
    </Suspense>
  );
}
