"use client";

import React, { useEffect, useRef, useState } from "react";
import type { FrameSkin, FrameSizeSpec, Orientation, ProductMode } from "@/lib/frames";
import type { resolvePrintCrop } from "@/lib/crop";

export interface FrameCanvasProps {
  skin: FrameSkin;
  size: FrameSizeSpec;
  orientation: Orientation;
  mode: ProductMode;
  artworkSrc?: string | null;
  artworkCrop?: ReturnType<typeof resolvePrintCrop>["pixels"];
  showDepthLight?: boolean;
  showGlassSheen?: boolean;
  lightStrength?: number;
  faceWidthOverrideMm?: number;
  backdrop?: "gallery" | "room";
  previewScale?: number;
  onPickPhoto?: () => void;
  onDropPhoto?: (file: File) => void;
  hasPhoto?: boolean;
  cornerZoom?: boolean;
  className?: string;
}

const DETAIL_SCALE = 2.35;
const imageCache = new Map<string, HTMLImageElement>();

function loadCachedImage(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

function drawMiteredBar(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  len: number,
  thick: number,
  filterCss: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.lineTo(len - thick, thick);
  ctx.lineTo(thick, thick);
  ctx.closePath();
  ctx.clip();

  if (filterCss && filterCss !== "none") {
    ctx.filter = filterCss;
  }

  const tileW = thick * (img.naturalWidth / img.naturalHeight);
  const needed = Math.ceil(len / tileW) + 1;

  for (let i = 0; i < needed; i++) {
    const x = i * tileW;
    if (i % 2 === 1) {
      ctx.save();
      ctx.translate(x + tileW, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, tileW + 0.8, thick);
      ctx.restore();
    } else {
      ctx.drawImage(img, x, 0, tileW + 0.8, thick);
    }
  }
  ctx.restore();
}

function drawLinenBacking(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.save();
  ctx.fillStyle = "#e8e2d5";
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = "rgba(92, 82, 66, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const step = 6;
  for (let gx = x; gx < x + w; gx += step) {
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
  }
  for (let gy = y; gy < y + h; gy += step) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
  }
  ctx.stroke();

  ctx.fillStyle = "rgba(92, 82, 66, 0.48)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const maxTextW = Math.max(0, w - 16);
  const fullLabel = "EMPTY FRAME · FRONT GLASS";
  const shortLabel = "EMPTY FRAME";
  let fontSize = 11;
  ctx.font = `500 ${fontSize}px system-ui, sans-serif`;
  let label = fullLabel;
  if (ctx.measureText(fullLabel).width > maxTextW) {
    fontSize = Math.max(8, Math.min(10, Math.floor((maxTextW / ctx.measureText(fullLabel).width) * 11)));
    ctx.font = `500 ${fontSize}px system-ui, sans-serif`;
    if (ctx.measureText(fullLabel).width > maxTextW) {
      label = shortLabel;
      fontSize = Math.max(8, Math.min(10, Math.floor((maxTextW / Math.max(1, ctx.measureText(shortLabel).width)) * 10)));
      ctx.font = `500 ${fontSize}px system-ui, sans-serif`;
    }
  }
  ctx.fillText(label, x + w / 2, y + h / 2, maxTextW);
  ctx.restore();
}

export default function FrameCanvas({
  skin,
  size,
  orientation,
  mode,
  artworkSrc,
  artworkCrop,
  showDepthLight = true,
  showGlassSheen = true,
  lightStrength = 0.85,
  faceWidthOverrideMm,
  backdrop = "gallery",
  previewScale = 1,
  onPickPhoto,
  onDropPhoto,
  hasPhoto,
  cornerZoom,
  className = "",
}: FrameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetAngle = orientation === "landscape" ? Math.PI / 2 : 0;
  const [angle, setAngle] = useState(targetAngle);
  const currentAngle = useRef(targetAngle);
  React.useLayoutEffect(() => {
    const from = currentAngle.current;
    if (from === targetAngle) return;
    const start = performance.now();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame: number;
    const turn = (now: number) => {
      const t = reduced ? 1 : Math.min(1, Math.max(0, (now - start) / 420));
      const eased = t * t * (3 - 2 * t);
      currentAngle.current = t === 1 ? targetAngle : from + (targetAngle - from) * eased;
      setAngle(currentAngle.current);
      if (t < 1) frame = requestAnimationFrame(turn);
    };
    frame = requestAnimationFrame(turn);
    return () => cancelAnimationFrame(frame);
  }, [targetAngle]);
  const rotation = angle - targetAngle;
  const inRoom = backdrop === "room";
  const rotateAtWallScale = rotation !== 0 && inRoom;
  const hasDetailView = cornerZoom !== undefined;
  const depthBufRef = useRef<HTMLCanvasElement | null>(null);
  const [pointer, setPointer] = useState({ x: 0.3, y: 0.25 });
  const [dragging, setDragging] = useState(false);
  const press = useRef<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [loaded, setLoaded] = useState<{
    rail: HTMLImageElement | null;
    depth: HTMLImageElement | null;
    art: HTMLImageElement | null;
  }>({ rail: null, depth: null, art: null });

  // The canvas always fills its CSS box; changing frame/size/mode only redraws
  // inside it. This keeps the layout footprint (and neighbours) completely stable.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const updateBox = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w > 0 && h > 0) {
        setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };
    updateBox();
    window.addEventListener("resize", updateBox);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateBox);
      ro.observe(canvas);
    }
    return () => {
      window.removeEventListener("resize", updateBox);
      ro?.disconnect();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const tasks: Promise<void>[] = [];
    let railImg: HTMLImageElement | null = null;
    let depthImg: HTMLImageElement | null = null;
    let artImg: HTMLImageElement | null = null;

    tasks.push(
      loadCachedImage(skin.railUrl)
        .then((img) => {
          railImg = img;
        })
        .catch(() => {})
    );

    if (skin.depthUrl) {
      tasks.push(
        loadCachedImage(skin.depthUrl)
          .then((img) => {
            depthImg = img;
          })
          .catch(() => {})
      );
    }

    if (mode === "framed" && artworkSrc) {
      tasks.push(
        loadCachedImage(artworkSrc)
          .then((img) => {
            artImg = img;
          })
          .catch(() => {})
      );
    }

    Promise.all(tasks).then(() => {
      if (!cancelled) {
        setLoaded({ rail: railImg, depth: depthImg, art: artImg });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [skin.railUrl, skin.depthUrl, mode, artworkSrc]);

  const geometry = React.useMemo(() => {
    const realW = orientation === "landscape" ? size.innerHeightMm : size.innerWidthMm;
    const realH = orientation === "landscape" ? size.innerWidthMm : size.innerHeightMm;
    const faceMm = faceWidthOverrideMm ?? skin.faceWidthMm;

    const isNarrow = box.w < 460;
    const pad = previewScale > 1 ? (isNarrow ? 12 : 20) : (isNarrow ? 22 : 44);
    const availW = Math.max(80, box.w - pad * 2);
    const availH = Math.max(80, box.h - pad * 2);
    // A 1,100 mm console sets a constant scale across all sizes and orientations.
    const consoleWidth = Math.min(box.w * 0.84, box.h * (isNarrow ? 0.96 : 1.1));
    const rawW = realW + faceMm * 2;
    const rawH = realH + faceMm * 2;
    const pxPerMm = Math.min(availW / rawW, availH / rawH, 1.06 * previewScale);
    // Keep one drawing in gallery coordinates. The wall and close-up are
    // camera transforms of the same frame, including its photo hit area.
    const innerW = Math.max(1, realW * pxPerMm);
    const innerH = Math.max(1, realH * pxPerMm);
    const thick = Math.max(hasDetailView ? 1 : 14, faceMm * pxPerMm);

    const outerW = innerW + thick * 2;
    const outerH = innerH + thick * 2;
    const cw = box.w;
    const ch = box.h;

    const fx = (cw - outerW) / 2;
    const fy = (ch - outerH) / 2;
    const ix = fx + thick;
    const iy = fy + thick;
    return { isNarrow, consoleWidth, availW, availH, pxPerMm, innerW, innerH, outerW, outerH, cw, ch, thick, fx, fy, ix, iy };
  }, [box, orientation, size, faceWidthOverrideMm, skin.faceWidthMm, previewScale, hasDetailView]);

  // A shared origin and identical transform lists let CSS retarget even
  // midway through a move without resetting the frame to the gallery.
  const { isNarrow, cw, ch, fx, fy, thick, consoleWidth, pxPerMm } = geometry;
  const scale = cornerZoom ? DETAIL_SCALE : inRoom ? consoleWidth / (1100 * pxPerMm) : 1;
  // Center the zoomed mitered corner horizontally (and in the upper-middle vertically)
  // so the corner joint sits cleanly in the middle of the preview box at every size.
  const scaledThick = thick * scale;
  const cornerScreenX = cw / 2 - scaledThick / 2;
  const cornerScreenY = Math.max(20, Math.min(ch * 0.36 - scaledThick / 2, ch - scaledThick - 24));
  const x = cornerZoom ? cornerScreenX - fx * scale : cw * (1 - scale) / 2;
  const y = cornerZoom
    ? cornerScreenY - fy * scale
    : ch * ((inRoom ? (isNarrow ? 0.36 : 0.375) : 0.5) - scale / 2);

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const rail = loaded.rail;
    if (!canvas || !rail || box.w === 0 || box.h === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { innerW, innerH, outerW, outerH, cw, ch, thick, fx, fy, ix, iy } = geometry;
    // Reserve detail resolution once to avoid swapping buffers during a zoom.
    // Guard total pixel area (~8M px) so high-DPI mobile browsers stay well
    // under canvas memory limits while keeping Corner Detail razor-sharp.
    const deviceScale = Math.min(window.devicePixelRatio || 1, 2);
    const maxSafeDpr = Math.sqrt(8_000_000 / Math.max(1, cw * ch));
    const dpr = hasDetailView
      ? Math.min(deviceScale * DETAIL_SCALE, maxSafeDpr)
      : deviceScale;
    const shadowScale = dpr / deviceScale;
    const bufW = Math.round(cw * dpr);
    const bufH = Math.round(ch * dpr);
    if (canvas.width !== bufW) canvas.width = bufW;
    if (canvas.height !== bufH) canvas.height = bufH;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, cw, ch);
    const cx = fx + outerW / 2;
    const cy = fy + outerH / 2;
    const cos = Math.abs(Math.cos(rotation));
    const sin = Math.abs(Math.sin(rotation));
    if (rotation) {
      // Fit the turning corners in Gallery. Room Wall keeps its physical scale.
      const scale = rotateAtWallScale ? 1 : Math.min(
        geometry.availW / (outerW * cos + outerH * sin),
        geometry.availH / (outerH * cos + outerW * sin),
        1.06 * previewScale / geometry.pxPerMm,
      );
      ctx.translate(cx, cy);
      ctx.rotate(rotation);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);
    }

    // 1. Dual-layer realistic wall drop shadow (subtly scaled by profileDepthMm when provided)
    const depthFactor =
      skin.profileDepthMm && skin.profileDepthMm > 0
        ? Math.max(0.75, Math.min(1.65, skin.profileDepthMm / 28))
        : 1;
    ctx.save();
    ctx.shadowColor = "rgba(20, 16, 12, 0.24)";
    ctx.shadowBlur = 38 * shadowScale * depthFactor;
    ctx.shadowOffsetX = 10 * shadowScale * depthFactor;
    ctx.shadowOffsetY = 18 * shadowScale * depthFactor;
    ctx.fillStyle = "#2f241c";
    ctx.fillRect(fx, fy, outerW, outerH);
    ctx.restore();

    ctx.save();
    ctx.shadowColor = "rgba(20, 16, 12, 0.30)";
    ctx.shadowBlur = 9 * shadowScale * depthFactor;
    ctx.shadowOffsetX = 2 * shadowScale * depthFactor;
    ctx.shadowOffsetY = 4 * shadowScale * depthFactor;
    ctx.fillStyle = "#2f241c";
    ctx.fillRect(fx, fy, outerW, outerH);
    ctx.restore();

    // 2. Inner opening (Artwork or Empty Frame Linen)
    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, innerW, innerH);
    ctx.clip();

    if (mode === "framed" && loaded.art) {
      const iw = loaded.art.naturalWidth;
      const ih = loaded.art.naturalHeight;
      // An earlier image may still be on screen while a replacement decodes.
      const crop = loaded.art.getAttribute("src") === artworkSrc ? artworkCrop : undefined;
      if (crop && !rotation) {
        ctx.drawImage(loaded.art, crop.left, crop.top, crop.width, crop.height,
          ix, iy, innerW, innerH);
      } else {
        // Keep the photograph upright and cover the turning opening without
        // moving the focal point farther than the source edges allow.
        const dw = innerW * cos + innerH * sin;
        const dh = innerH * cos + innerW * sin;
        const zoom = crop ? Math.min(iw / crop.width, ih / crop.height) : 1;
        const fit = Math.min(iw / dw, ih / dh) / zoom;
        const sw = dw * fit;
        const sh = dh * fit;
        const focusX = crop ? crop.left + crop.width / 2 : iw / 2;
        const focusY = crop ? crop.top + crop.height / 2 : ih / 2;
        const sx = Math.max(0, Math.min(iw - sw, focusX - sw / 2));
        const sy = Math.max(0, Math.min(ih - sh, focusY - sh / 2));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-rotation);
        ctx.drawImage(loaded.art, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      }
    } else {
      drawLinenBacking(ctx, ix, iy, innerW, innerH);
    }

    // 3. Inner rabbet lip shadow
    const topShadow = ctx.createLinearGradient(0, iy, 0, iy + 16);
    topShadow.addColorStop(0, "rgba(12, 8, 4, 0.50)");
    topShadow.addColorStop(1, "rgba(12, 8, 4, 0)");
    ctx.fillStyle = topShadow;
    ctx.fillRect(ix, iy, innerW, 16);

    const leftShadow = ctx.createLinearGradient(ix, 0, ix + 14, 0);
    leftShadow.addColorStop(0, "rgba(12, 8, 4, 0.40)");
    leftShadow.addColorStop(1, "rgba(12, 8, 4, 0)");
    ctx.fillStyle = leftShadow;
    ctx.fillRect(ix, iy, 14, innerH);

    // 4. Cursor-reactive glass sheen
    if (showGlassSheen) {
      // A fixed diagonal reflection remains under the moving highlight.
      if (previewScale > 1) {
        const reflection = ctx.createLinearGradient(ix, iy, ix + innerW, iy + innerH * 0.6);
        reflection.addColorStop(0.28, "rgba(255,255,255,0)");
        reflection.addColorStop(0.44, "rgba(255,255,255,0.08)");
        reflection.addColorStop(0.47, "rgba(255,255,255,0.025)");
        reflection.addColorStop(0.59, "rgba(255,255,255,0)");
        ctx.fillStyle = reflection;
        ctx.fillRect(ix, iy, innerW, innerH);
      }
      const gx = ix + pointer.x * innerW;
      const gy = iy + pointer.y * innerH;
      const sheen = ctx.createLinearGradient(
        gx - innerW * 0.55,
        gy - innerH * 0.55,
        gx + innerW * 0.55,
        gy + innerH * 0.55
      );
      sheen.addColorStop(0, "rgba(255,255,255,0)");
      sheen.addColorStop(0.42, "rgba(255,255,255,0.03)");
      sheen.addColorStop(0.5, "rgba(255,255,255,0.16)");
      sheen.addColorStop(0.56, "rgba(255,255,255,0.05)");
      sheen.addColorStop(0.68, "rgba(255,255,255,0)");
      ctx.fillStyle = sheen;
      ctx.fillRect(ix, iy, innerW, innerH);
    }
    ctx.restore();

    // 5. Four razor-sharp 45° mitered rails (same sprite = zero step/seam)
    ctx.save();
    ctx.translate(fx, fy);
    drawMiteredBar(ctx, rail, outerW, thick, skin.filterCss);
    ctx.restore();

    ctx.save();
    ctx.translate(fx + outerW, fy + outerH);
    ctx.rotate(Math.PI);
    drawMiteredBar(ctx, rail, outerW, thick, skin.filterCss);
    ctx.restore();

    ctx.save();
    ctx.translate(fx, fy + outerH);
    ctx.rotate(-Math.PI / 2);
    drawMiteredBar(ctx, rail, outerH, thick, skin.filterCss);
    ctx.restore();

    ctx.save();
    ctx.translate(fx + outerW, fy);
    ctx.rotate(Math.PI / 2);
    drawMiteredBar(ctx, rail, outerH, thick, skin.filterCss);
    ctx.restore();

    // Hairline physical miter join bevels
    ctx.save();
    ctx.strokeStyle = "rgba(20, 12, 6, 0.34)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(ix, iy);
    ctx.moveTo(fx + outerW, fy);
    ctx.lineTo(ix + innerW, iy);
    ctx.moveTo(fx, fy + outerH);
    ctx.lineTo(ix, iy + innerH);
    ctx.moveTo(fx + outerW, fy + outerH);
    ctx.lineTo(ix + innerW, iy + innerH);
    ctx.stroke();
    ctx.restore();

    // 6. Directional window lighting
    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, fy, outerW, outerH);
    ctx.rect(ix, iy, innerW, innerH);
    ctx.clip("evenodd");
    const dirLight = ctx.createLinearGradient(fx, fy, fx + outerW, fy + outerH);
    dirLight.addColorStop(0, "rgba(255, 244, 214, 0.12)");
    dirLight.addColorStop(0.5, "rgba(255, 255, 255, 0)");
    dirLight.addColorStop(1, "rgba(18, 12, 8, 0.24)");
    ctx.fillStyle = dirLight;
    ctx.fillRect(fx, fy, outerW, outerH);
    ctx.restore();

    // 7. Live 3D depth-map specular gold glint
    if (showDepthLight && loaded.depth && lightStrength > 0.01) {
      if (!depthBufRef.current) {
        depthBufRef.current = document.createElement("canvas");
      }
      const buf = depthBufRef.current;
      const depthBufW = Math.round(outerW * dpr);
      const depthBufH = Math.round(outerH * dpr);
      if (buf.width !== depthBufW) buf.width = depthBufW;
      if (buf.height !== depthBufH) buf.height = depthBufH;
      const bctx = buf.getContext("2d");
      if (bctx) {
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bctx.imageSmoothingEnabled = true;
        bctx.imageSmoothingQuality = "high";
        bctx.clearRect(0, 0, outerW, outerH);

        bctx.save();
        drawMiteredBar(bctx, loaded.depth, outerW, thick, "none");
        bctx.restore();

        bctx.save();
        bctx.translate(outerW, outerH);
        bctx.rotate(Math.PI);
        drawMiteredBar(bctx, loaded.depth, outerW, thick, "none");
        bctx.restore();

        bctx.save();
        bctx.translate(0, outerH);
        bctx.rotate(-Math.PI / 2);
        drawMiteredBar(bctx, loaded.depth, outerH, thick, "none");
        bctx.restore();

        bctx.save();
        bctx.translate(outerW, 0);
        bctx.rotate(Math.PI / 2);
        drawMiteredBar(bctx, loaded.depth, outerH, thick, "none");
        bctx.restore();

        bctx.globalCompositeOperation = "source-in";
        const lx = pointer.x * outerW;
        const ly = pointer.y * outerH;
        const radius = Math.max(outerW, outerH) * 0.58;
        const alpha = Math.min(0.95, 0.52 * lightStrength);
        const glow = bctx.createRadialGradient(lx, ly, 0, lx, ly, radius);
        glow.addColorStop(0, `rgba(255, 232, 165, ${alpha})`);
        glow.addColorStop(0.38, `rgba(235, 198, 112, ${alpha * 0.45})`);
        glow.addColorStop(1, "rgba(255, 220, 130, 0)");
        bctx.fillStyle = glow;
        bctx.fillRect(0, 0, outerW, outerH);
        bctx.globalCompositeOperation = "source-over";

        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.62;
        ctx.drawImage(buf, fx, fy, outerW, outerH);
        ctx.restore();
      }
    }
  }, [
    rotation,
    geometry,
    loaded,
    artworkSrc,
    artworkCrop,
    skin,
    size,
    orientation,
    mode,
    showDepthLight,
    showGlassSheen,
    lightStrength,
    faceWidthOverrideMm,
    rotateAtWallScale,
    previewScale,
    hasDetailView,
    pointer,
    box.w,
    box.h,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPointer({
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    });
  };

  return (
    <>
      <div
        aria-hidden="true"
        className="studio-console"
        style={{
          width: consoleWidth,
          opacity: inRoom ? 1 : 0,
          transform: `translate(-50%, calc(-41.66667% + ${inRoom ? 0 : 28}px))`,
        }}
      />
      <div
        className="studio-camera absolute inset-0"
        style={{ transform: `translate(${x}px, ${y}px) scale(${scale})` }}
        onPointerLeave={() => setPointer({ x: 0.3, y: 0.25 })}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerMove}
      >
        <canvas ref={canvasRef} className={`absolute inset-0 w-full h-full block cursor-crosshair ${className}`} />
        {mode === "framed" && onPickPhoto && onDropPhoto && box.w > 0 && (
          <button
            type="button"
            className="artwork-target"
            aria-label={hasPhoto ? "Replace preview photo" : "Choose preview photo"}
            data-dragging={dragging}
            style={{ left: geometry.ix, top: geometry.iy, width: geometry.innerW, height: geometry.innerH }}
            onPointerDown={(e) => { press.current = { x: e.clientX, y: e.clientY }; }}
            onClick={(e) => {
              const start = press.current;
              if (!e.detail || !start || Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) onPickPhoto();
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files[0];
              if (file) onDropPhoto(file);
            }}
          >
            {(!hasPhoto || dragging) && <span>Drop or click to preview your photo</span>}
          </button>
        )}
      </div>
    </>
  );
}
