"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PHOTO_MAX_BYTES } from "@/lib/photo-limit";
import { createCrop, maxPhotoZoom, resolvePrintCrop } from "@/lib/crop";
import FrameCanvas from "@/components/FrameCanvas";
import PhotoEditor, { type PhotoAdjustment } from "@/components/PhotoEditor";
import FrameSwatch from "@/components/FrameSwatch";
import { addBagItem, type BagComposition } from "@/lib/store";
import BagPhoto from "@/components/BagPhoto";
import { trackEvent } from "@/lib/analytics";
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

interface UploadedPhoto {
  id: string;
  width: number;
  height: number;
  bytes: number;
  originalName: string | null;
  previewUrl: string;
}

export default function StudioClient({ catalog }: { catalog: CatalogData }) {
  const { skins, sizes } = catalog;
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
  const [view, setView] = useState<"Gallery" | "Room Wall" | "Corner Detail">("Gallery");
  const [showDepth, setShowDepth] = useState(true);
  const [showSheen, setShowSheen] = useState(true);
  const [upload, setUpload] = useState<UploadedPhoto | null>(null);
  const [adjustment, setAdjustment] = useState<PhotoAdjustment>();
  const [editingPhoto, setEditingPhoto] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [addedFlash, setAddedFlash] = useState(false);
  const [bagError, setBagError] = useState(false);
  const [addedSummary, setAddedSummary] = useState<{
    mouldingName: string;
    finishTag?: string;
    sizeCode: string;
    mode: ProductMode;
    priceLabel: string;
    previewUrl: string | null;
    composition?: BagComposition;
  } | null>(null);
  const [dockOpen, setDockOpen] = useState(false);
  const [dockMetrics, setDockMetrics] = useState({
    footerH: 103,
    collapsedH: 173,
    controlsH: 242,
    dimLineH: 24,
    sceneScale: 0.68,
  });
  const dockHeaderRef = useRef<HTMLDivElement>(null);
  const dockControlsRef = useRef<HTMLDivElement>(null);
  const dockFooterRef = useRef<HTMLDivElement>(null);
  const stageDimRef = useRef<HTMLParagraphElement>(null);
  const stageSceneRef = useRef<HTMLDivElement>(null);
  const stageFootRef = useRef<HTMLDivElement>(null);
  const dockDragRef = useRef<{
    pointerId: number;
    startY: number;
    lastY: number;
    moved: boolean;
    startedOnButton: boolean;
  } | null>(null);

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

  const artworkSrc = localPreviewUrl ?? upload?.previewUrl ?? "/samples/lahore.jpg";

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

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

  const handleUpload = async (file: File) => {
    if (uploading) return;
    if (!file.type.startsWith("image/")) {
      setUploadError("Please choose a JPG, PNG, or WebP photograph.");
      return;
    }
    if (file.size > PHOTO_MAX_BYTES) {
      setUploadError("Photo is over 30 MB. Please upload a smaller copy.");
      return;
    }
    setUploadError(null);
    setUploading(true);
    setUploadProgress(0);
    const objectUrl = URL.createObjectURL(file);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objectUrl;
    });

    try {
      const form = new FormData();
      form.append("photo", file);
      const { status, payload } = await new Promise<{
        status: number;
        payload: {
          ok?: boolean;
          upload?: UploadedPhoto;
          error?: string;
        };
      }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/uploads");
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            setUploadProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
          }
        };
        xhr.onload = () => {
          let parsed: { ok?: boolean; upload?: UploadedPhoto; error?: string } = {};
          try {
            parsed = JSON.parse(xhr.responseText || "{}");
          } catch {
            parsed = {};
          }
          resolve({ status: xhr.status, payload: parsed });
        };
        xhr.onerror = () => reject(new Error("network"));
        xhr.send(form);
      });

      if (status < 200 || status >= 300 || !payload.ok || !payload.upload) {
        setUploadError(
          payload.error || "Upload failed. Please try another photograph."
        );
        setLocalPreviewUrl((prev) => {
          if (prev === objectUrl) {
            URL.revokeObjectURL(objectUrl);
            return null;
          }
          return prev;
        });
        return;
      }
      setUpload(payload.upload);
      setAdjustment(undefined);
      trackEvent("upload_photo", {
        width: payload.upload.width,
        height: payload.upload.height,
        sizeCode: size.code,
      });
      setLocalPreviewUrl((prev) => {
        if (prev === objectUrl) {
          URL.revokeObjectURL(objectUrl);
          return null;
        }
        return prev;
      });
      // The server normalizes EXIF orientation before returning pixel dimensions.
      setOrientation(payload.upload.width > payload.upload.height ? "landscape" : "portrait");
    } catch {
      setUploadError(
        "Network error while uploading. Please check your connection and try again."
      );
      setLocalPreviewUrl((prev) => {
        if (prev === objectUrl) {
          URL.revokeObjectURL(objectUrl);
          return null;
        }
        return prev;
      });
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const photoPicker = useRef<HTMLInputElement>(null);
  const landscape = orientation === "landscape";
  const widthMm = landscape ? size.innerHeightMm : size.innerWidthMm;
  const heightMm = landscape ? size.innerWidthMm : size.innerHeightMm;
  const border = skin.faceWidthMm * 2;
  // The local preview may still have the original file's orientation or size.
  // Only apply saved pixel coordinates to the processed upload.
  const print = useMemo(() => {
    if (mode !== "framed" || !upload || localPreviewUrl) return null;
    const opening = { widthMm, heightMm };
    const zoom = Math.min(adjustment?.zoom ?? 1, maxPhotoZoom(upload, opening));
    const crop = createCrop(upload, opening, { ...adjustment, zoom });
    const composition = { width: upload.width, height: upload.height, ...opening, crop };
    return { ...resolvePrintCrop(upload, opening, crop), composition };
  }, [mode, upload, localPreviewUrl, widthMm, heightMm, adjustment]);
  const lowResolution = print?.quality === "low";
  const currentArea = size.innerWidthMm * size.innerHeightMm;
  const hasSmallerInStockSize = sizes.some(
    (item) =>
      item.innerWidthMm * item.innerHeightMm < currentArea &&
      isSizeInStockForSkin(skin, item.code)
  );
  const quality = !print || print.quality === "high"
    ? ""
    : lowResolution
      ? hasSmallerInStockSize
        ? `Low resolution for ${size.code} — try a smaller size or upload a higher-res photo.`
        : `Low resolution for ${size.code} — upload a higher-res photo for a sharp print.`
      : "Good for wall viewing";
  const priceLabel = "PKR " + price.toLocaleString("en-US");

  const handleAddToBag = () => {
    if (!canAddToBag) return;
    const savedBag = addBagItem({
      mouldingId: skin.id,
      mouldingName: skin.name,
      finishTag: skin.finishTag,
      sizeCode: size.code,
      sizeLabel: size.label,
      dimensionsMm: `${widthMm} × ${heightMm} mm`,
      mode,
      orientation,
      unitPricePkr: price,
      uploadId: mode === "framed" ? upload?.id ?? null : null,
      artworkPreviewUrl: mode === "framed" ? upload?.previewUrl ?? null : null,
      composition: print?.composition,
      accentHex: skin.accentHex,
    });
    setBagError(!savedBag);
    if (!savedBag) return;
    trackEvent("add_to_cart", {
      mouldingId: skin.id,
      mouldingName: skin.name,
      sizeCode: size.code,
      mode,
      value: price,
      currency: "PKR",
    });
    setAddedFlash(true);
    setAddedSummary({
      mouldingName: skin.name,
      finishTag: skin.finishTag,
      sizeCode: size.code,
      mode,
      priceLabel,
      previewUrl: mode === "framed" ? upload?.previewUrl ?? null : null,
      composition: print?.composition,
    });
    window.setTimeout(() => setAddedFlash(false), 1800);
  };

  useEffect(() => {
    if (!addedSummary) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAddedSummary(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addedSummary]);

  // Measure the mobile drawer and scene once (and on resize/content changes)
  // so opening/closing runs purely on GPU transforms with zero canvas redraws.
  useEffect(() => {
    const measure = () => {
      if (window.innerWidth >= 1024) return;
      const headerH = dockHeaderRef.current?.getBoundingClientRect().height ?? 70;
      const footerH = dockFooterRef.current?.getBoundingClientRect().height ?? 103;
      const collapsedH = Math.ceil(headerH + footerH);
      const maxControlsH = Math.max(120, Math.round(window.innerHeight * 0.6) - collapsedH);
      const rawControlsH = dockControlsRef.current?.scrollHeight ?? 242;
      const controlsH = Math.min(rawControlsH, maxControlsH);
      const dimLineH = Math.ceil((stageDimRef.current?.getBoundingClientRect().height ?? 20) + 4);
      const sceneH = stageSceneRef.current?.getBoundingClientRect().height ?? 450;
      const footH = stageFootRef.current?.getBoundingClientRect().height ?? 48;
      const visibleH = Math.max(120, sceneH + footH + dimLineH - controlsH - 12);
      const sceneScale = Math.max(0.5, Math.min(1, visibleH / Math.max(1, sceneH)));
      setDockMetrics((prev) =>
        prev.footerH === Math.ceil(footerH) &&
        prev.collapsedH === collapsedH &&
        prev.controlsH === controlsH &&
        prev.dimLineH === dimLineH &&
        Math.abs(prev.sceneScale - sceneScale) < 0.005
          ? prev
          : { footerH: Math.ceil(footerH), collapsedH, controlsH, dimLineH, sceneScale }
      );
    };
    measure();
    window.addEventListener("resize", measure);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      if (dockControlsRef.current) ro.observe(dockControlsRef.current);
      if (dockFooterRef.current) ro.observe(dockFooterRef.current);
      if (dockHeaderRef.current) ro.observe(dockHeaderRef.current);
    }
    return () => {
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, [upload, uploading, uploadError, lowResolution, mode, skin.id]);

  const toggleDock = () => {
    setDockOpen((prev) => !prev);
  };

  const handleDockPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const toggleBtn = e.currentTarget.querySelector(
      'button[aria-controls="studio-dock-controls"]'
    );
    const clickedButton = (e.target as Element | null)?.closest?.("button");
    if (clickedButton && clickedButton !== toggleBtn) return;

    dockDragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
      moved: false,
      startedOnButton: !!toggleBtn && toggleBtn.contains(e.target as Node),
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events (tests) have no active pointer to capture.
    }
  };

  const handleDockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dockDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    drag.lastY = e.clientY;
    if (!drag.moved && Math.abs(e.clientY - drag.startY) >= 8) {
      drag.moved = true;
    }
    if (drag.moved) e.preventDefault();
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
    if (cancelled) return;

    const dy = drag.lastY - drag.startY;
    if (!drag.moved) {
      if (drag.startedOnButton) toggleDock();
      return;
    }
    if (dy < -24) setDockOpen(true);
    else if (dy > 24) setDockOpen(false);
  };

  const controls = (
    <>
      <div className="studio-design">
        <div className="studio-mode" role="group" aria-label="Product type">
          <button type="button" aria-pressed={mode === "framed"} onClick={() => setMode("framed")}>Framed Print</button>
          <button type="button" aria-pressed={mode === "empty"} onClick={() => setMode("empty")}>Empty Frame</button>
        </div>
          <div className="studio-product hidden lg:block">
            <div className="flex items-center justify-between gap-2">
              <h1 className="font-bold text-[var(--ink)]">{skin.name}</h1>
              {activeFamily.urduName && (
                <span dir="rtl" lang="ur" className="font-urdu shrink-0 text-lg text-[var(--accent)]">
                  {activeFamily.urduName}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--ink-soft)] leading-snug">{skin.subtitle}</p>
          </div>

        <div className="studio-moulding-row">
          <span>Moulding</span>
          <span className="ml-auto text-right text-xs">{skin.finishTag}</span>
          {activeFamily.variants.length > 1 && (
            <div className="flex" role="group" aria-label="Finish">
              {activeFamily.variants.map((variant) => (
                <button key={variant.id} type="button"
                  aria-label={variant.finishTag}
                  title={variant.finishTag + (isSkinInStock(variant) ? "" : " (Sold out)")}
                  aria-pressed={variant.id === skin.id}
                  onClick={() => selectSkinByIdx(skins.findIndex((item) => item.id === variant.id))}>
                  <span style={{ backgroundColor: variant.accentHex }} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="grid grid-cols-5 gap-2" role="group" aria-label="Moulding">
          {frameFamilies.map((family) => {
            const active = family.familyId === activeFamily.familyId;
            const item = active ? skin : family.variants[0];
            return (
              <button key={family.familyId} type="button" className="studio-corner"
                aria-label={family.familyName + " moulding"} aria-pressed={active}
                onClick={() => selectSkinByIdx(skins.findIndex((s) => s.id === item.id))}>
                <FrameSwatch skin={item} />
                <span aria-hidden="true">{family.familyName}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="studio-sizes">
        <span>Size</span>
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Size">
          {sizes.map((item, idx) => {
            const inStock = isSizeInStockForSkin(skin, item.code);
            const amount = getSkinSizePrice(skin, item, mode);
            return (
              <button key={item.id} className="studio-size" type="button"
                disabled={!inStock} aria-pressed={idx === sizeIdx && inStock}
                onClick={() => setSizeIdx(idx)}>
                <strong>{item.code}</strong>
                <span>{inStock ? "PKR " + amount.toLocaleString("en-US") : "Sold out"}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const showPhotoStatus =
    mode === "framed" && (uploading || !!uploadError || !!quality || !!upload);
  const isWarningStatus = !uploading && (!!uploadError || lowResolution);

  const photoStatus = showPhotoStatus ? (
    <div
      className={`studio-photo-status ${
        isWarningStatus
          ? "mb-1 rounded-[10px] border border-[#e6cca0] bg-[#fbf3e4] px-2.5 py-1.5 text-[#7c4a03]"
          : ""
      }`}
      role="status"
      aria-live="polite"
    >
      {uploading ? (
        <span className="inline-flex items-center gap-2 text-[var(--ink)]">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-[var(--accent)] animate-pulse shrink-0"
          />
          <span>
            {uploadProgress >= 100
              ? "Preparing print preview…"
              : `Uploading photo… ${uploadProgress}%`}
          </span>
        </span>
      ) : (
        <span className={`inline-flex min-w-0 items-start gap-1.5 ${isWarningStatus ? "font-medium" : ""}`}>
          {isWarningStatus && (
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              className="mt-[1px] h-3.5 w-3.5 shrink-0 text-[#9c5d06]"
            >
              <path
                d="M10 3.2 2.8 16h14.4L10 3.2Z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M10 8v3.6M10 13.8h.01"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          )}
          <span className="min-w-0">{uploadError || quality}</span>
        </span>
      )}
      {upload && !uploading && (
        <button
          type="button"
          className={`shrink-0 underline underline-offset-4 ${
            isWarningStatus ? "text-[#7c4a03] hover:text-[#5c3602]" : "text-[var(--accent)]"
          }`}
          disabled={uploading}
          onClick={() => photoPicker.current?.click()}
        >
          Change photo
        </button>
      )}
    </div>
  ) : null;

  const purchase = (
    <div className="studio-purchase">
      {bagError && (
        <p role="alert" className="text-xs text-[var(--accent)]">
          Bag not saved. Check browser storage and try again.
        </p>
      )}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>{size.code} · {mode === "framed" ? "Framed Print" : "Empty Frame"} · Front Glass</span>
        <strong className="text-base tabular-nums">{priceLabel}</strong>
      </div>
      <button
        type="button"
        disabled={!stockOk || uploading || addedFlash}
        onClick={framedNeedsUpload ? () => photoPicker.current?.click() : handleAddToBag}
        className={uploading ? "relative overflow-hidden !bg-[var(--ink)]/90" : ""}
      >
        {uploading && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 bg-[var(--accent)] transition-[width] duration-150 ease-out"
            style={{ width: `${Math.max(4, uploadProgress)}%` }}
          />
        )}
        <span className="relative z-10">
          {!stockOk
            ? "Out of Stock"
            : uploading
              ? uploadProgress >= 100
                ? "Finishing print preview…"
                : `Securing your photo · ${uploadProgress}%`
              : addedFlash
                ? "Added to Bag"
                : framedNeedsUpload
                  ? "Upload Photo to Continue"
                  : "Add to Bag"}
        </span>
      </button>
    </div>
  );

  return (
    <div
      data-dock-open={dockOpen || undefined}
      style={{
        ["--dock-collapsed-h" as string]: `${dockMetrics.collapsedH}px`,
        ["--dock-controls-h" as string]: `${dockMetrics.controlsH}px`,
        ["--dim-line-h" as string]: `${dockMetrics.dimLineH}px`,
        ["--scene-open-scale" as string]: String(dockMetrics.sceneScale),
      }}
      className="studio-shell pt-[var(--nav-height)] min-h-[100svh] bg-[var(--paper)] text-[var(--ink)] flex flex-col"
    >
      <input
        ref={photoPicker}
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void handleUpload(file);
        }}
      />
      {/* Main split workspace */}
      <main
        id="studio-main"
        className="studio-workspace flex-1 min-h-0 grid grid-cols-1"
      >
        {/* Live Canvas Stage */}
        <section
          aria-label="Live frame preview"
          className={`studio-stage relative flex-1 min-h-0 flex flex-col overflow-hidden ${
            view === "Room Wall" ? "studio-wall" : "bg-[#eeebe2]"
          }`}
        >
          <div className="studio-stage-tools shrink-0 relative z-20 font-sans-ui">
            <p
              ref={stageDimRef}
              className="max-lg:text-[11px] max-lg:leading-snug max-lg:transition-opacity max-lg:duration-200"
            >
              {size.code} {mode === "framed" ? "Print" : "Opening"} ({widthMm} × {heightMm} mm) ·{" "}
              Outer {widthMm + border} × {heightMm + border} mm · {faceInches} in moulding
            </p>
            <div role="group" aria-label="Preview mode" className="studio-segment">
              {(["Gallery", "Room Wall", "Corner Detail"] as const).map((option) => (
                <button key={option} type="button" aria-pressed={view === option}
                  onClick={() => setView(option)}>{option}</button>
              ))}
            </div>
          </div>

          {/* Constant-size canvas container on mobile so opening/closing the
              sheet uses pure GPU transforms and never redraws the 4.7x canvas. */}
          <div
            ref={stageSceneRef}
            className="studio-scene flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden"
          >
            <div className="studio-scene-content absolute inset-0 origin-top">
              <FrameCanvas
                skin={skin}
                size={size}
                orientation={orientation}
                mode={mode}
                artworkSrc={artworkSrc}
                artworkCrop={print?.pixels}
                hasPhoto={!!upload || !!localPreviewUrl}
                onPickPhoto={uploading ? undefined : () => photoPicker.current?.click()}
                onDropPhoto={handleUpload}
                backdrop={view === "Room Wall" ? "room" : "gallery"}
                cornerZoom={view === "Corner Detail"}
                showDepthLight={showDepth}
                showGlassSheen={showSheen}
                previewScale={1.15}
              />
            </div>
          </div>

          <div
            ref={stageFootRef}
            className="studio-stage-foot shrink-0 relative z-20 font-sans-ui"
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <button type="button" className="studio-rotate" aria-label="Rotate frame"
                onClick={() => setOrientation(landscape ? "portrait" : "landscape")}>
                <span aria-hidden="true">↻</span> Rotate
              </button>
              <div
                role="group"
                aria-label="Lighting effects"
                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#f6f5f1] p-[3px] text-xs"
              >
                <button
                  type="button"
                  aria-pressed={showDepth}
                  onClick={() => setShowDepth((v) => !v)}
                  title={showDepth ? "Turn off carving depth lighting" : "Turn on carving depth lighting"}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors duration-200 max-lg:px-2.5 max-lg:py-1.5 max-lg:text-[12px] ${
                    showDepth
                      ? "bg-[#141413] text-white"
                      : "text-[var(--ink)] hover:bg-[#e2dfd7]"
                  }`}
                >
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
                  Depth
                </button>
                <button
                  type="button"
                  aria-pressed={showSheen}
                  onClick={() => setShowSheen((v) => !v)}
                  title={showSheen ? "Turn off glass sheen" : "Turn on glass sheen"}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition-colors duration-200 max-lg:px-2.5 max-lg:py-1.5 max-lg:text-[12px] ${
                    showSheen
                      ? "bg-[#141413] text-white"
                      : "text-[var(--ink)] hover:bg-[#e2dfd7]"
                  }`}
                >
                  <span aria-hidden="true" className="leading-none">✦</span>
                  Sheen
                </button>
              </div>
            </div>
            {print && !uploading ? (
              <button type="button" className="studio-adjust" aria-haspopup="dialog"
                onClick={() => setEditingPhoto(true)}>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14" />
                </svg>
                Adjust photo
              </button>
            ) : (
              <p className="studio-caption font-sans-ui text-xs text-[var(--ink-soft)]">
                {showDepth || showSheen ? (
                  <>
                    <span>Move across frame to preview relief &amp; glass sheen</span>
                    <span>Drag across frame to preview relief &amp; glass sheen</span>
                  </>
                ) : (
                  <>
                    <span>Flat view · relief &amp; glass sheen off</span>
                    <span>Flat view · relief &amp; glass sheen off</span>
                  </>
                )}
              </p>
            )}
          </div>
        </section>

        {/* Controls Panel — desktop sidebar */}
        <aside
          aria-label="Frame configuration"
          className="studio-panel hidden lg:flex flex-col bg-white font-sans-ui"
        >
          {controls}
          <div className="studio-order">
            {photoStatus}
            {purchase}
          </div>
        </aside>
      </main>

      {/* Mobile bottom sheet: GPU-only transform animation.
          The upper group (header + scrollable controls) translates smoothly on
          the compositor layer while the footer stays pinned at the bottom edge.
          This guarantees locked 60fps with zero ResizeObserver / canvas redraws. */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 pointer-events-none font-sans-ui">
        <div
          className="pointer-events-auto absolute inset-x-0 will-change-transform bg-white rounded-t-[20px] border-t border-[var(--ink)]/10 shadow-[0_-10px_32px_rgba(20,16,12,0.12)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            bottom: dockMetrics.footerH,
            transform: dockOpen
              ? "translate3d(0, 0, 0)"
              : `translate3d(0, ${dockMetrics.controlsH}px, 0)`,
          }}
        >
          {/* 1) Fixed top bar: drag handle, subtitle, title + Urdu label, pill toggle */}
          <div
            ref={dockHeaderRef}
            onPointerDown={handleDockPointerDown}
            onPointerMove={handleDockPointerMove}
            onPointerUp={(e) => finishDockDrag(e, false)}
            onPointerCancel={(e) => finishDockDrag(e, true)}
            onLostPointerCapture={(e) => {
              if (dockDragRef.current) finishDockDrag(e, true);
            }}
            className={`group shrink-0 px-4 pt-1 cursor-grab touch-none select-none active:cursor-grabbing ${
              dockOpen ? "pb-2 border-b border-[var(--ink)]/8" : "pb-2"
            }`}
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
                className="mx-auto mb-1.5 flex h-3 w-12 items-center justify-center"
              >
                <span className="block h-1 w-9 rounded-full bg-[var(--ink)]/20 transition-colors group-active:bg-[var(--ink)]/45" />
              </span>
              <span className="flex items-center justify-between gap-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                    {size.code} · {faceInches} in moulding
                  </span>
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[17px] [font-family:var(--font-display)] font-bold leading-tight text-[var(--ink)]">
                      {skin.name}
                    </span>
                    {activeFamily.urduName && (
                      <span
                        dir="rtl"
                        lang="ur"
                        className="font-urdu shrink-0 text-[15px] leading-none text-[var(--accent)]/85"
                      >
                        {activeFamily.urduName}
                      </span>
                    )}
                  </span>
                </span>
                <span className="shrink-0 inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--ink)]/15 bg-[#f6f5f1] px-3 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[#e8e5dd]">
                  <span className="inline-grid">
                    <span
                      className={`col-start-1 row-start-1 text-left ${
                        dockOpen ? "invisible" : ""
                      }`}
                    >
                      Customize
                    </span>
                    <span
                      className={`col-start-1 row-start-1 text-center ${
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
                    className={`h-3.5 w-3.5 text-[var(--ink-soft)] transition-transform duration-200 ${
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

          {/* 2) Scrollable middle controls */}
          <div
            ref={dockControlsRef}
            id="studio-dock-controls"
            aria-hidden={!dockOpen}
            inert={!dockOpen ? true : undefined}
            className={`overflow-y-auto overscroll-contain px-4 transition-opacity duration-200 ease-out motion-reduce:transition-none ${
              dockOpen ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
            style={{ height: dockMetrics.controlsH }}
          >
            <div className="space-y-2.5 pt-2 pb-4">{controls}</div>
          </div>
        </div>

        {/* 3) Fixed bottom footer: always pinned flush to the bottom edge */}
        <div
          ref={dockFooterRef}
          className="pointer-events-auto relative z-10 px-4 pt-1 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-white border-t border-[var(--ink)]/5"
        >
          {photoStatus}
          {purchase}
        </div>
      </div>

      {editingPhoto && upload && (
        <PhotoEditor photo={upload} widthMm={widthMm} heightMm={heightMm} initial={adjustment}
          onCancel={() => setEditingPhoto(false)}
          onSave={value => {
            setAdjustment(value);
            setEditingPhoto(false);
          }} />
      )}

      {addedSummary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 font-sans-ui"
          role="dialog"
          aria-modal="true"
          aria-labelledby="added-to-bag-title"
        >
          <div
            className="absolute inset-0 bg-[var(--ink)]/45 backdrop-blur-[2px]"
            onClick={() => setAddedSummary(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-[var(--paper)] border border-[var(--ink)]/15 shadow-2xl p-6 md:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[var(--accent)] font-medium">
                  Added to bag
                </p>
                <h2
                  id="added-to-bag-title"
                  className="text-2xl md:text-3xl font-bold tracking-tight text-[var(--ink)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Ready for checkout?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddedSummary(null)}
                aria-label="Close confirmation"
                className="min-h-10 px-2 text-xs uppercase tracking-widest text-[var(--ink-soft)] hover:text-[var(--accent)]"
              >
                Close
              </button>
            </div>

            <div className="flex items-center gap-4 bg-white border border-[var(--ink)]/10 p-4">
              <div className="w-14 h-16 shrink-0 bg-[var(--stone)] border border-[var(--ink)]/10 overflow-hidden flex items-center justify-center p-1">
                {addedSummary.previewUrl ? (
                  <BagPhoto
                    src={addedSummary.previewUrl}
                    alt=""
                    composition={addedSummary.composition}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-full border border-white/70"
                    style={{ backgroundColor: skin.accentHex || "#7b5a34" }}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm font-semibold text-[var(--ink)] truncate">
                  {addedSummary.mouldingName}
                </p>
                <p className="text-xs text-[var(--ink-soft)]">
                  {addedSummary.mode === "framed" ? "Framed Print" : "Empty Frame"} ·{" "}
                  {addedSummary.sizeCode}
                  {addedSummary.finishTag ? ` · ${addedSummary.finishTag}` : ""}
                </p>
                <p className="text-sm font-semibold tabular-nums text-[var(--ink)] pt-0.5">
                  {addedSummary.priceLabel}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <Link
                href="/checkout"
                onClick={() => setAddedSummary(null)}
                className="flex items-center justify-center gap-2.5 w-full min-h-12 bg-[var(--accent)] hover:bg-[var(--accent-soft)] text-[var(--paper)] text-sm font-medium tracking-wide transition-colors"
              >
                <span>Proceed to Checkout</span>
                <span aria-hidden="true">→</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setAddedSummary(null);
                  setUpload(null);
                  setUploadError(null);
                  if (mode === "framed") {
                    setTimeout(() => photoPicker.current?.click(), 120);
                  }
                }}
                className="w-full min-h-11 border border-[var(--ink)]/20 hover:border-[var(--accent)] hover:text-[var(--accent)] text-sm font-medium text-[var(--ink)] transition-colors"
              >
                {mode === "framed" ? "Frame Another Photo" : "Add Another Frame"}
              </button>
              <button
                type="button"
                onClick={() => setAddedSummary(null)}
                className="w-full py-2 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] underline-offset-4 hover:underline"
              >
                Keep adjusting this frame
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
