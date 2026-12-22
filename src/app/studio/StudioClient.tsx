"use client";

import React, { useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import FrameCanvas from "@/components/FrameCanvas";
import FrameSwatch from "@/components/FrameSwatch";
import SiteHeader from "@/components/SiteHeader";
import { addBagItem } from "@/lib/store";
import {
  getFrameFamilies,
  getSkinSizePrice,
  isSizeAvailableForSkin,
  isSizeInStockForSkin,
  isSkinInStock,
  type CatalogData,
  type Orientation,
  type ProductMode,
} from "@/lib/frames";

const DOCK_SNAP_TRANSITION = "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)";

interface UploadedPhoto {
  id: string;
  width: number;
  height: number;
  bytes: number;
  originalName: string | null;
  previewUrl: string;
}

export default function StudioClient({ catalog }: { catalog: CatalogData }) {
  const { skins, sizes, samples } = catalog;
  const searchParams = useSearchParams();
  const initialSlug = searchParams.get("moulding");
  const initialMode = searchParams.get("mode");

  const frameFamilies = useMemo(() => getFrameFamilies(skins), [skins]);
  const [skinIdx, setSkinIdx] = useState(() => {
    const idx = skins.findIndex((s) => s.slug === initialSlug);
    return idx >= 0 ? idx : 0;
  });
  const [sizeIdx, setSizeIdx] = useState(() => {
    const initialSkin = skins[skinIdx];
    const preferred = sizes.findIndex(
      (size) => size.code === "8x10" && isSizeInStockForSkin(initialSkin, size.code)
    );
    if (preferred >= 0) return preferred;
    const available = sizes.findIndex((size) => isSizeInStockForSkin(initialSkin, size.code));
    if (available >= 0) return available;
    return Math.max(0, sizes.findIndex((size) => isSizeAvailableForSkin(initialSkin, size.code)));
  });
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [mode, setMode] = useState<ProductMode>(
    initialMode === "empty" ? "empty" : "framed"
  );
  const [backdrop, setBackdrop] = useState<"gallery" | "room">("gallery");
  const [cornerZoom, setCornerZoom] = useState(false);
  const [selectedSampleId, setSelectedSampleId] = useState(
    () => samples[0]?.id ?? ""
  );
  const [upload, setUpload] = useState<UploadedPhoto | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showDepthLight, setShowDepthLight] = useState(true);
  const [showGlassSheen, setShowGlassSheen] = useState(true);
  const [addedFlash, setAddedFlash] = useState(false);
  const [dockOpen, setDockOpen] = useState(false);
  const dockHeaderRef = useRef<HTMLDivElement>(null);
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
    startedOnButton: boolean;
  } | null>(null);
  const dockSnapTimerRef = useRef<number | null>(null);

  const skin = skins[skinIdx] ?? skins[0];
  const activeFamily =
    frameFamilies.find((f) => f.familyId === skin.familyId) ?? frameFamilies[0];
  const size = sizes[sizeIdx] ?? sizes[0];
  const skinAvailable = isSkinInStock(skin);
  const currentSizeInStock = isSizeInStockForSkin(skin, size.code);
  const stockOk = skinAvailable && currentSizeInStock;
  const framedNeedsUpload = mode === "framed" && !upload;
  const canAddToBag = stockOk && !framedNeedsUpload && !uploading;
  const price = getSkinSizePrice(skin, size, mode);
  const faceInches = (skin.faceWidthMm / 25.4).toFixed(1).replace(/\.0$/, "");
  const widthLabel = `${faceInches} in (${skin.faceWidthMm} mm)`;

  const selectedSample =
    samples.find((sample) => sample.id === selectedSampleId) ?? samples[0] ?? null;
  const artworkSrc = upload ? upload.previewUrl : selectedSample?.src ?? null;

  // Auto-fallback to the first available/in-stock size when switching mouldings
  const selectSkinByIdx = (nextIdx: number) => {
    const nextSkin = skins[nextIdx];
    setSkinIdx(nextIdx);
    if (nextSkin && !isSizeInStockForSkin(nextSkin, size.code)) {
      const firstInStock = sizes.findIndex((s) =>
        isSizeInStockForSkin(nextSkin, s.code)
      );
      if (firstInStock >= 0) setSizeIdx(firstInStock);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setUploadError("Please choose a JPG, PNG, or WebP photograph.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError("Photo is over 15 MB. Please upload a smaller copy.");
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("photo", file);
      const res = await fetch("/api/uploads", { method: "POST", body: form });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        upload?: UploadedPhoto;
        error?: string;
      };
      if (!res.ok || !payload.ok || !payload.upload) {
        setUploadError(
          payload.error || "Upload failed. Please try another photograph."
        );
        return;
      }
      setUpload(payload.upload);
      setMode("framed");
    } catch {
      setUploadError(
        "Network error while uploading. Please check your connection and try again."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleClearUpload = () => {
    setUpload(null);
    setUploadError(null);
  };

  const minRecommendedPx = Math.round(
    (Math.min(size.innerWidthMm, size.innerHeightMm) / 25.4) * 150
  );
  const isLowRes =
    upload !== null && Math.min(upload.width, upload.height) < minRecommendedPx;

  const handleAddToBag = () => {
    if (!canAddToBag) return;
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
      uploadId: mode === "framed" ? upload?.id ?? null : null,
      artworkPreviewUrl: mode === "framed" ? upload?.previewUrl ?? null : null,
      accentHex: skin.accentHex,
    });
    setAddedFlash(true);
    window.setTimeout(() => setAddedFlash(false), 1800);
  };

  // The header bar stays in normal flow so the stage always reserves its real
  // height; opening slides it up while the controls sheet follows beneath it.
  const setDockTransforms = (
    header: HTMLElement,
    controls: HTMLElement,
    offset: number,
    height: number
  ) => {
    header.style.transform = `translateY(${offset - height}px)`;
    controls.style.transform = `translateY(${offset}px)`;
  };

  const clearDockInline = () => {
    if (dockSnapTimerRef.current !== null) {
      window.clearTimeout(dockSnapTimerRef.current);
      dockSnapTimerRef.current = null;
    }
    const header = dockHeaderRef.current;
    const controls = dockControlsRef.current;
    if (header) {
      header.style.transition = "";
      header.style.transform = "";
    }
    if (controls) {
      controls.style.transition = "";
      controls.style.transform = "";
    }
    const backdrop = dockBackdropRef.current;
    if (backdrop) {
      backdrop.style.transition = "";
      backdrop.style.opacity = "";
      backdrop.style.pointerEvents = "";
    }
  };

  // Animate the sheet to its open/closed resting position and hand styling
  // back to the React classes once the transition finishes.
  const snapDock = (open: boolean) => {
    const header = dockHeaderRef.current;
    const controls = dockControlsRef.current;
    const backdrop = dockBackdropRef.current;
    const height = controls?.getBoundingClientRect().height ?? 0;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (header && controls && height > 0) {
      const transition = reduceMotion ? "none" : DOCK_SNAP_TRANSITION;
      header.style.transition = transition;
      controls.style.transition = transition;
      setDockTransforms(header, controls, open ? 0 : height, height);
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
      const headerNow = dockHeaderRef.current;
      const controlsNow = dockControlsRef.current;
      const backdropNow = dockBackdropRef.current;
      if (headerNow) {
        headerNow.style.transition = "";
        headerNow.style.transform = "";
      }
      if (controlsNow) {
        controlsNow.style.transition = "";
        controlsNow.style.transform = "";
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
    snapDock(!dockOpen);
  };

  const handleDockPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const header = dockHeaderRef.current;
    const controls = dockControlsRef.current;
    if (!header || !controls) return;
    const height = controls.getBoundingClientRect().height;
    if (height <= 0) return;

    const button = e.currentTarget.querySelector(
      'button[aria-controls="studio-dock-controls"]'
    );
    // Buttons inside the drag zone (the add-to-bag CTA) keep their normal
    // click handling; capturing the pointer here would retarget their tap.
    const clickedButton = (e.target as Element | null)?.closest?.("button");
    if (clickedButton && clickedButton !== button) return;

    if (dockSnapTimerRef.current !== null) {
      window.clearTimeout(dockSnapTimerRef.current);
      dockSnapTimerRef.current = null;
    }

    // Start from the sheet's current visual position so a drag can catch it mid-snap.
    let currentOffset = dockOpen ? 0 : height;
    const transform = window.getComputedStyle(controls).transform;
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
      startedOnButton: !!button && button.contains(e.target as Node),
    };

    header.style.transition = "none";
    controls.style.transition = "none";
    setDockTransforms(header, controls, currentOffset, height);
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

    const header = dockHeaderRef.current;
    const controls = dockControlsRef.current;
    if (header && controls) {
      header.style.transition = "none";
      controls.style.transition = "none";
      setDockTransforms(header, controls, offset, drag.height);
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
      if (cancelled) {
        clearDockInline();
      } else if (drag.startedOnButton) {
        // Pointer capture retargets the click to the drag surface, so the
        // tap-to-toggle has to be resolved here from pointer-up.
        snapDock(!dockOpen);
      } else {
        // A pointer-up without movement on the drag padding restores the
        // sheet instead of leaving it unpinned.
        snapDock(dockOpen);
      }
      return;
    }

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
      <div className="grid grid-cols-2 bg-[var(--stone)] p-1 gap-1" role="group" aria-label="Product type">
        <button
          type="button"
          aria-pressed={mode === "framed"}
          onClick={() => setMode("framed")}
          className={`min-h-11 py-2.5 text-sm font-medium transition-colors ${
            mode === "framed"
              ? "bg-white text-[var(--ink)] shadow-sm"
              : "text-[var(--ink-soft)]"
          }`}
        >
          Framed Print
        </button>
        <button
          type="button"
          aria-pressed={mode === "empty"}
          onClick={() => setMode("empty")}
          className={`min-h-11 py-2.5 text-sm font-medium transition-colors ${
            mode === "empty"
              ? "bg-white text-[var(--ink)] shadow-sm"
              : "text-[var(--ink-soft)]"
          }`}
        >
          Empty Frame
        </button>
      </div>

      {/* Design Family Swatches (1 per physical moulding carving) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">
            Moulding Design
          </p>
          <span className="text-xs text-[var(--ink)] font-medium">
            {activeFamily.familyName}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {frameFamilies.map((family) => {
            const isSelected = family.familyId === activeFamily.familyId;
            const displaySkin = isSelected ? skin : family.variants[0];
            return (
              <button
                key={family.familyId}
                type="button"
                onClick={() => {
                  const targetIdx = skins.findIndex(
                    (s) => s.id === family.variants[0].id
                  );
                  if (targetIdx >= 0) selectSkinByIdx(targetIdx);
                }}
                title={family.familyName}
                aria-pressed={isSelected}
                aria-label={`${family.familyName} moulding`}
                className={`flex min-h-11 flex-col gap-1 border-2 p-0.5 pb-1 bg-[#f6f5f1] transition-all ${
                  isSelected
                    ? "border-[var(--ink)]"
                    : "border-transparent hover:border-[var(--ink)]/30"
                }`}
              >
                <span className="block aspect-square w-full overflow-hidden">
                  <FrameSwatch skin={displaySkin} />
                </span>
                <span className="block truncate px-0.5 text-center text-[10px] leading-tight text-[var(--ink-soft)]">
                  {family.familyName}
                </span>
              </button>
            );
          })}
        </div>

        {/* Color / Finish Swatches — always shown so row height stays stable */}
        <div className="flex items-center justify-between gap-2 pt-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">
            Color ·{" "}
            <strong className="text-[var(--ink)] normal-case tracking-normal font-medium">
              {skin.finishTag}
              {!skinAvailable ? " (Out of Stock)" : ""}
            </strong>
          </span>
          <div className="flex items-center justify-end gap-3 min-w-[152px] sm:min-w-[120px]">
            {(activeFamily.variants.length > 1
              ? activeFamily.variants
              : [skin]
            ).map((variant) => {
              const active = variant.id === skin.id;
              const inStock = isSkinInStock(variant);
              return (
                <button
                  key={variant.id}
                  type="button"
                  title={
                    inStock
                      ? variant.finishTag
                      : `${variant.finishTag} (Out of stock)`
                  }
                  aria-label={variant.finishTag}
                  aria-pressed={active}
                  onClick={() => {
                    const idx = skins.findIndex((s) => s.id === variant.id);
                    if (idx >= 0) selectSkinByIdx(idx);
                  }}
                  className={`relative w-8 h-8 sm:w-6 sm:h-6 rounded-full border-2 transition-transform after:absolute after:-inset-1.5 after:content-[''] sm:after:hidden ${
                    active
                      ? "border-[var(--ink)] scale-110 ring-2 ring-[var(--ink)]/20"
                      : "border-white shadow-sm hover:scale-105"
                  } ${inStock ? "" : "opacity-45"}`}
                  style={{ backgroundColor: variant.accentHex }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Size */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">
          Opening Size (A3 &amp; Below)
        </p>
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Opening size">
          {sizes.map((s, idx) => {
            const available = isSizeAvailableForSkin(skin, s.code);
            const inStock = isSizeInStockForSkin(skin, s.code);
            const btnPrice = getSkinSizePrice(skin, s, mode);
            const selected = idx === sizeIdx && inStock;
            return (
              <button
                key={s.id}
                type="button"
                disabled={!available || !inStock}
                aria-pressed={selected}
                onClick={() => setSizeIdx(idx)}
                title={
                  !available
                    ? `${s.code} not offered in ${skin.finishTag}`
                    : !inStock
                    ? `${s.code} sold out`
                    : `${s.label}`
                }
                className={`min-h-12 py-2 px-1 text-center border transition-colors ${
                  !available || !inStock
                    ? "bg-[var(--paper)] text-[var(--ink-soft)]/50 border-[var(--ink)]/10 cursor-not-allowed line-through"
                    : selected
                    ? "bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]"
                    : "bg-white text-[var(--ink)] border-[var(--ink)]/15 hover:border-[var(--ink)]/40"
                }`}
              >
                <span className="block text-xs font-semibold">{s.code}</span>
                <span
                  className={`block text-[10px] tabular-nums mt-0.5 ${
                    selected
                      ? "text-[var(--paper)]/80"
                      : "text-[var(--ink-soft)]"
                  }`}
                >
                  {!available
                    ? "N/A"
                    : !inStock
                    ? "Sold out"
                    : `PKR ${btnPrice.toLocaleString()}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Orientation */}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Orientation">
        <button
          type="button"
          aria-pressed={orientation === "portrait"}
          onClick={() => setOrientation("portrait")}
          className={`min-h-11 py-2 text-xs font-medium border ${
            orientation === "portrait"
              ? "bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]"
              : "border-[var(--ink)]/15 text-[var(--ink-soft)]"
          }`}
        >
          Portrait
        </button>
        <button
          type="button"
          aria-pressed={orientation === "landscape"}
          onClick={() => setOrientation("landscape")}
          className={`min-h-11 py-2 text-xs font-medium border ${
            orientation === "landscape"
              ? "bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]"
              : "border-[var(--ink)]/15 text-[var(--ink-soft)]"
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
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">
          Your Photograph
        </p>
        {samples.length > 0 && (
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Sample artworks">
            {samples.map((art) => {
              const selected = !upload && selectedSampleId === art.id;
              return (
                <button
                  key={art.id}
                  type="button"
                  disabled={Boolean(upload) || uploading}
                  aria-pressed={selected}
                  aria-label={`Preview with ${art.label}`}
                  onClick={() => setSelectedSampleId(art.id)}
                  className={`aspect-[16/9] overflow-hidden border-2 transition-opacity ${
                    selected ? "border-[var(--ink)]" : "border-transparent"
                  } ${upload ? "opacity-40 cursor-not-allowed" : ""}`}
                >
                  <img
                    src={art.src}
                    alt={art.alt}
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        )}
        <label
          className={`relative block w-full text-center py-2.5 text-xs font-medium border border-dashed border-[var(--ink)]/30 bg-[var(--paper)] transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)] ${
            uploading
              ? "opacity-60 cursor-wait"
              : "hover:bg-[var(--stone)] cursor-pointer"
          }`}
        >
          {uploading
            ? "Uploading Photograph…"
            : upload
            ? "Replace Photograph"
            : "Upload High-Res Photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={handleUpload}
            disabled={uploading}
            className="sr-only"
            aria-label="Upload your photograph"
          />
        </label>
        {uploadError && (
          <p role="alert" className="text-xs text-[var(--accent)] font-medium">
            {uploadError}
          </p>
        )}
        {upload && (
          <div className="flex items-center justify-between gap-2 text-xs bg-[var(--paper)] px-2.5 py-1.5 border border-[var(--ink)]/10">
            <span className="truncate text-[var(--ink)]">
              {upload.originalName || "Your photograph"} ({upload.width}×
              {upload.height}px)
            </span>
            <button
              type="button"
              onClick={handleClearUpload}
              disabled={uploading}
              className="shrink-0 min-h-8 px-1.5 text-[var(--accent)] font-medium hover:underline disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        )}
        {isLowRes && (
          <p className="text-xs text-[#8a4f16]">
            Low resolution for {size.code}. Consider a smaller size or a
            higher-res copy for crisp print detail.
          </p>
        )}
      </div>

      {/* Realism toggles */}
      <div className="flex items-center justify-between gap-4 pt-1 border-t border-[var(--ink)]/10 text-xs">
        <label className="flex items-center gap-2 min-h-11 cursor-pointer">
          <input
            type="checkbox"
            checked={showDepthLight}
            onChange={(e) => setShowDepthLight(e.target.checked)}
            className="accent-[var(--ink)] w-4 h-4"
          />
          <span>Depth Relief</span>
        </label>
        <label className="flex items-center gap-2 min-h-11 cursor-pointer">
          <input
            type="checkbox"
            checked={showGlassSheen}
            onChange={(e) => setShowGlassSheen(e.target.checked)}
            className="accent-[var(--ink)] w-4 h-4"
          />
          <span>Glass Sheen</span>
        </label>
      </div>
    </>
  );

  return (
    <div className="[--dock-h:min(56svh,500px)] min-h-[100svh] lg:h-screen lg:overflow-hidden bg-[var(--paper)] text-[var(--ink)] flex flex-col">
      <a
        href="#studio-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-[var(--ink)] focus:text-[var(--paper)] focus:px-4 focus:py-2 focus:text-sm font-sans-ui"
      >
        Skip to content
      </a>
      <SiteHeader sectionLabel="Studio" />

      {/* Main split workspace */}
      <main
        id="studio-main"
        className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12"
      >
        {/* Live Canvas Stage */}
        <section
          aria-label="Live frame preview"
          className={`lg:col-span-8 min-h-0 flex flex-col items-center px-3 py-2.5 min-[360px]:px-4 md:p-6 transition-colors relative overflow-hidden ${
            backdrop === "room" ? "bg-[#ddd7ca]" : "bg-[#eeebe2]"
          }`}
        >
          <div className="w-full flex flex-wrap items-center justify-between gap-x-1 gap-y-1 min-[360px]:gap-x-2 font-sans-ui text-xs text-[var(--ink-soft)]">
            <div className="flex items-center gap-1.5 whitespace-nowrap sm:gap-2">
              <span>
                {orientation === "landscape"
                  ? `${size.innerHeightMm} × ${size.innerWidthMm} mm`
                  : `${size.innerWidthMm} × ${size.innerHeightMm} mm`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[var(--ink)]">
                <span className="sm:hidden">{skin.faceWidthMm} mm border</span>
                <span className="hidden sm:inline">{widthLabel} border</span>
              </span>
            </div>

            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
              <button
                type="button"
                aria-pressed={cornerZoom}
                onClick={() => setCornerZoom((z) => !z)}
                className={`inline-grid place-items-center px-3 py-1.5 text-xs rounded-full border transition-colors min-h-9 ${
                  cornerZoom
                    ? "bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]"
                    : "bg-white/75 text-[var(--ink-soft)] border-[var(--ink)]/10 hover:text-[var(--ink)]"
                }`}
              >
                {/* Stack both labels so the toggle keeps one width and nothing
                    beside it shifts when entering or leaving zoom. */}
                <span
                  className={`col-start-1 row-start-1 ${
                    cornerZoom ? "invisible" : ""
                  }`}
                >
                  Corner Detail
                </span>
                <span
                  className={`col-start-1 row-start-1 ${
                    cornerZoom ? "" : "invisible"
                  }`}
                >
                  Exit Zoom
                </span>
              </button>

              <div
                className="flex bg-white/75 p-1 rounded-full border border-[var(--ink)]/10"
                role="group"
                aria-label="Preview backdrop"
              >
                <button
                  type="button"
                  aria-pressed={backdrop === "gallery"}
                  onClick={() => setBackdrop("gallery")}
                  className={`px-3 py-1.5 text-xs rounded-full transition-colors min-h-9 ${
                    backdrop === "gallery"
                      ? "bg-[var(--ink)] text-[var(--paper)]"
                      : "text-[var(--ink-soft)]"
                  }`}
                >
                  Gallery
                </button>
                <button
                  type="button"
                  aria-pressed={backdrop === "room"}
                  onClick={() => setBackdrop("room")}
                  className={`px-3 py-1.5 text-xs rounded-full transition-colors min-h-9 ${
                    backdrop === "room"
                      ? "bg-[var(--ink)] text-[var(--paper)]"
                      : "text-[var(--ink-soft)]"
                  }`}
                >
                  Room Wall
                </button>
              </div>
            </div>
          </div>

          {/* min-height keeps the preview usable on short landscape phones
              (the page scrolls there instead of clipping the frame). */}
          <div className="relative w-full flex-1 min-h-[240px] lg:min-h-0 my-1.5 overflow-hidden">
            <FrameCanvas
              skin={skin}
              size={size}
              orientation={orientation}
              mode={mode}
              artworkSrc={artworkSrc}
              showDepthLight={showDepthLight}
              showGlassSheen={showGlassSheen}
              backdrop={backdrop}
              cornerZoom={cornerZoom}
            />
            {/* Room wall skirting is overlaid on the canvas so it never takes
                layout space (or shifts anything when the backdrop toggles). */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-[15%] bottom-0 h-3 bg-[#6d573f] transition-opacity duration-300 ${
                backdrop === "room" ? "opacity-85" : "opacity-0"
              }`}
            />
          </div>

          <p className="mt-2 font-sans-ui text-xs text-[var(--ink-soft)]">
            <span className="hidden md:inline">
              Move cursor across the frame to preview moving relief &amp; glass sheen
            </span>
            <span className="md:hidden">
              Slide across the frame to preview relief &amp; glass sheen
            </span>
          </p>
        </section>

        {/* Controls Panel — desktop sidebar */}
        <aside
          aria-label="Frame configuration"
          className="hidden lg:flex lg:col-span-4 bg-white border-l border-[var(--ink)]/10 p-4 md:p-5 overflow-y-auto flex-col justify-between gap-3 font-sans-ui"
        >
          <div className="space-y-3">
            <div className="min-h-[80px]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                  {skin.finishTag} · {widthLabel}
                </p>
                {activeFamily.urduName && (
                  <span
                    dir="rtl"
                    lang="ur"
                    className="font-urdu text-lg text-[var(--accent)] leading-none"
                  >
                    {activeFamily.urduName}
                  </span>
                )}
              </div>
              <h1
                className="text-2xl font-bold mt-0.5 leading-tight text-[var(--ink)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {skin.name}
              </h1>
              <p className="text-xs text-[var(--ink-soft)] mt-0.5 leading-snug min-h-[31px]">
                {skin.subtitle}
              </p>
            </div>

            {controls}
          </div>

          {/* CTA */}
          <div className="pt-4 border-t border-[var(--ink)]/10 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-[var(--ink-soft)]">
                {mode === "framed" ? "Framed Print · Front Glass" : "Empty Frame · Front Glass"}
              </span>
              <span className="text-xl font-semibold text-[var(--ink)] tabular-nums">
                PKR {price.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={handleAddToBag}
              disabled={!canAddToBag}
              className="w-full inline-grid place-items-center min-h-12 py-3.5 bg-[var(--accent)] text-[var(--paper)] text-sm font-medium tracking-wide hover:bg-[var(--accent-soft)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {/* Stack all states in one grid cell so the label never reflows
                  the pay row when stock, mode, or added state changes. */}
              <span
                className={`col-start-1 row-start-1 whitespace-nowrap ${
                  !stockOk ? "" : "invisible"
                }`}
              >
                Out of Stock
              </span>
              <span
                className={`col-start-1 row-start-1 whitespace-nowrap ${
                  stockOk && uploading ? "" : "invisible"
                }`}
              >
                Uploading Photo…
              </span>
              <span
                className={`col-start-1 row-start-1 whitespace-nowrap ${
                  stockOk && !uploading && addedFlash && !framedNeedsUpload ? "" : "invisible"
                }`}
              >
                Added to Bag
              </span>
              <span
                className={`col-start-1 row-start-1 whitespace-nowrap ${
                  stockOk && !uploading && !addedFlash && framedNeedsUpload ? "" : "invisible"
                }`}
              >
                Upload Photo First
              </span>
              <span
                className={`col-start-1 row-start-1 whitespace-nowrap ${
                  stockOk && !uploading && !addedFlash && mode === "framed" && !framedNeedsUpload
                    ? ""
                    : "invisible"
                }`}
              >
                Add Framed Print
              </span>
              <span
                className={`col-start-1 row-start-1 whitespace-nowrap ${
                  stockOk && !uploading && !addedFlash && mode === "empty"
                    ? ""
                    : "invisible"
                }`}
              >
                Add Empty Frame
              </span>
            </button>
            <p className="text-xs text-center text-[var(--ink-soft)]">
              100% prepaid via Raast or bank transfer, verified before print.
            </p>
            <p className="text-xs text-center">
              <Link
                href="/track"
                className="text-[var(--ink-soft)] underline underline-offset-2 hover:text-[var(--ink)]"
              >
                Track an existing order
              </Link>
            </p>
          </div>
        </aside>
      </main>

      {/* Mobile dock: the header bar stays in normal flow so the stage always
          reserves its exact height. Opening lifts the bar and slides the
          controls sheet in beneath it — transform-only, so zero layout shift. */}
      <div
        ref={dockBackdropRef}
        aria-hidden="true"
        onClick={() => snapDock(false)}
        className={`lg:hidden fixed inset-0 z-30 bg-[var(--ink)]/35 transition-opacity duration-300 ${
          dockOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div className="lg:hidden sticky bottom-0 z-40 shrink-0 font-sans-ui">
        <div
          ref={dockHeaderRef}
          className={`bg-white rounded-t-[22px] border-t border-[var(--ink)]/10 shadow-[0_-16px_48px_rgba(20,16,12,0.22)] transition-[transform] duration-300 ease-out ${
            dockOpen
              ? "[transform:translateY(calc(-1*var(--dock-h)))]"
              : "[transform:translateY(0px)]"
          }`}
        >
          <div className="px-4 pt-2 pb-2.5">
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
                onClick={(e) => {
                  // Pointer taps are handled on pointer-up above; this covers
                  // keyboard and assistive-technology activation.
                  if (e.detail === 0) toggleDock();
                }}
                aria-expanded={dockOpen}
                aria-controls="studio-dock-controls"
                className="block w-full text-left"
              >
                <span
                  aria-hidden="true"
                  className="mx-auto mb-1 flex h-4 w-14 items-center justify-center"
                >
                  <span className="block h-1 w-10 rounded-full bg-[var(--ink)]/25 transition-colors group-active:bg-[var(--ink)]/50" />
                </span>
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[11px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                      {skin.finishTag} · {widthLabel}
                    </span>
                    <span className="block truncate text-lg font-bold leading-tight text-[var(--ink)]">
                      {skin.name}
                    </span>
                  </span>
                  <span className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-soft)]">
                    {/* Both labels share one grid cell so the toggle width
                        never changes when switching between Customize/Close. */}
                    <span className="inline-grid">
                      <span
                        className={`col-start-1 row-start-1 text-left ${
                          dockOpen ? "invisible" : ""
                        }`}
                      >
                        Customize
                      </span>
                      <span
                        className={`col-start-1 row-start-1 text-right ${
                          dockOpen ? "" : "invisible"
                        }`}
                      >
                        Close
                      </span>
                    </span>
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

            <div className="mt-2.5 flex items-center gap-3">
              <div className="min-w-0 flex-1 leading-tight">
                <span className="block whitespace-nowrap text-[11px] uppercase tracking-[0.1em] text-[var(--ink-soft)]">
                  {mode === "framed" ? "Framed Print" : "Empty Frame"}
                </span>
                <span className="block whitespace-nowrap text-xl font-semibold tabular-nums">
                  PKR {price.toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddToBag}
                disabled={!canAddToBag}
                className="shrink-0 inline-grid place-items-center px-4 py-3 min-h-12 bg-[var(--accent)] text-[var(--paper)] text-sm font-medium tracking-wide hover:bg-[var(--accent-soft)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                {/* Stack labels so the button keeps the widest width in every
                    mode, stock state, and after adding — no reflow of the price row. */}
                <span
                  className={`col-start-1 row-start-1 whitespace-nowrap ${
                    !stockOk ? "" : "invisible"
                  }`}
                >
                  Out of Stock
                </span>
                <span
                  className={`col-start-1 row-start-1 whitespace-nowrap ${
                    stockOk && uploading ? "" : "invisible"
                  }`}
                >
                  Uploading…
                </span>
                <span
                  className={`col-start-1 row-start-1 whitespace-nowrap ${
                    stockOk && !uploading && addedFlash && !framedNeedsUpload ? "" : "invisible"
                  }`}
                >
                  Added to Bag
                </span>
                <span
                  className={`col-start-1 row-start-1 whitespace-nowrap ${
                    stockOk && !uploading && !addedFlash && framedNeedsUpload ? "" : "invisible"
                  }`}
                >
                  Upload Photo First
                </span>
                <span
                  className={`col-start-1 row-start-1 whitespace-nowrap ${
                    stockOk && !uploading && !addedFlash && mode === "framed" && !framedNeedsUpload
                      ? ""
                      : "invisible"
                  }`}
                >
                  Add Framed Print
                </span>
                <span
                  className={`col-start-1 row-start-1 whitespace-nowrap ${
                    stockOk && !uploading && !addedFlash && mode === "empty"
                      ? ""
                      : "invisible"
                  }`}
                >
                  Add Empty Frame
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* The wrapper never captures touches while closed — only the visible
          drag bar (above) and the open controls sheet should be hit targets. */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 pointer-events-none font-sans-ui">
        <div
          ref={dockControlsRef}
          id="studio-dock-controls"
          aria-hidden={dockOpen ? undefined : true}
          inert={dockOpen ? undefined : true}
          className={`h-[var(--dock-h)] overflow-y-auto bg-white border-t border-[var(--ink)]/10 shadow-[0_-16px_48px_rgba(20,16,12,0.22)] px-4 py-4 transition-[transform] duration-300 ease-out ${
            dockOpen
              ? "[transform:translateY(0px)] pointer-events-auto"
              : "[transform:translateY(var(--dock-h))] pointer-events-none"
          }`}
        >
          <div className="space-y-3">{controls}</div>
          <p className="pt-3 text-[11px] text-center text-[var(--ink-soft)]">
            100% prepaid via Raast or bank transfer, verified before print.
          </p>
        </div>
      </div>
    </div>
  );
}
