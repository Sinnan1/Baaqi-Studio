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
  const quality = !print || print.quality === "high" ? "" : lowResolution
    ? "Low resolution for " + size.code + ". Print may look soft."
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

  const photoStatus = (
    <div className="studio-photo-status" role="status" aria-live="polite">
      {mode === "framed" && (
        <>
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
            <span className={uploadError || lowResolution ? "text-[var(--accent)]" : ""}>
              {uploadError || quality}
            </span>
          )}
          {upload && !uploading && (
            <button type="button" className="shrink-0 underline underline-offset-4"
              disabled={uploading} onClick={() => photoPicker.current?.click()}>
              Change photo
            </button>
          )}
        </>
      )}
    </div>
  );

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
                  : "Add to Bag — " + priceLabel}
        </span>
      </button>
    </div>
  );

  return (
    <div className="studio-shell [--dock-h:clamp(8rem,min(56svh,500px),calc(100svh-16rem))] pt-[var(--nav-height)] min-h-[100svh] bg-[var(--paper)] text-[var(--ink)] flex flex-col">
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
          className={`studio-stage relative min-h-0 flex flex-col overflow-hidden ${
            view === "Room Wall" ? "studio-wall" : "bg-[#eeebe2]"
          }`}
        >
          <div className="studio-stage-tools font-sans-ui">
            <p>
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

          {/* min-height keeps the preview usable on short landscape phones
              (the page scrolls there instead of clipping the frame). */}
          <div className="studio-scene">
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
              previewScale={1.15}
            />
          </div>

          <div className="studio-stage-foot font-sans-ui">
            <button type="button" className="studio-rotate" aria-label="Rotate frame"
              onClick={() => setOrientation(landscape ? "portrait" : "landscape")}>
              <span aria-hidden="true">↻</span> Rotate
            </button>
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
                <span>Move across frame to preview relief &amp; glass sheen</span>
                <span>Drag across frame to preview relief &amp; glass sheen</span>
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
                      {size.code} · {skin.faceWidthMm} mm border
                    </span>
                    <span className="block truncate text-lg [font-family:var(--font-display)] font-bold leading-tight text-[var(--ink)]">
                      {skin.name}
                    </span>
                  </span>
                  <span className="shrink-0 inline-flex min-h-11 items-center gap-1 border border-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent)]">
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

            {photoStatus}
            {purchase}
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
          <div className="space-y-6">{controls}</div>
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
