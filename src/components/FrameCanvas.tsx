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
  onPreviewState?: (state: "loading" | "ready" | "error") => void;
  showDepthLight?: boolean;
  showGlassSheen?: boolean;
  lightStrength?: number;
  faceWidthOverrideMm?: number;
  backdrop?: "gallery" | "room";
  previewScale?: number;
  /** Shared physical reference for Studio. Standalone previews fit their own frame. */
  maxOuterEdgeMm?: number;
  /** Widest profile in Studio, used to calibrate the corner sample. */
  maxFaceMm?: number;
  onPickPhoto?: () => void;
  onDropPhoto?: (file: File) => void;
  hasPhoto?: boolean;
  cornerZoom?: boolean;
  className?: string;
}

const WALL_WIDTH_MM = 2400;
const TABLE_TOP_Y = 0.78;
const TABLE_GAP = 0.20;
const MAX_DEPTH_MM = 50;

// Offsets are in camera coordinates. Undo rotation so the light stays fixed
// on the wall while the frame turns. CSS shadows can extend past the canvas.
function roomShadow(depth: number, scale: number, rotation: number) {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const layer = (x: number, y: number, blur: number, color: string) =>
    `${x * cos + y * sin}px ${y * cos - x * sin}px ${blur}px ${color}`;
  return [
    layer(1 / scale, 1 / scale, 2 / scale, "rgba(36, 28, 20, 0.30)"),
    layer(depth * 0.65, depth * 0.40, depth * 0.85, "rgba(46, 36, 26, 0.22)"),
    layer(depth * 1.15, depth * 0.70, depth * 1.80, "rgba(54, 44, 34, 0.12)"),
  ].join(", ");
}

const DETAIL_SCALE = 2.35;
// Keep the sample's far edges offscreen while the two cameras overlap.
const SAMPLE_OVERSCAN = 1.18;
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
  filterCss: string,
  textureOffset = 0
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
  // A mirrored pair is one repeat. Keep the same grain at the miter
  // when a longer sample replaces a physical rail drawn from its far end.
  const repeat = 2 * tileW;
  const phase = ((textureOffset % repeat) + repeat) % repeat;
  const needed = Math.ceil((len + phase) / tileW) + 1;

  for (let i = 0; i < needed; i++) {
    const x = i * tileW - phase;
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

function useFrameImages({ skin, mode, artworkSrc, onPreviewState, showDepthLight = true }: FrameCanvasProps) {
  const [loaded, setLoaded] = useState<{
    profile: FrameSkin;
    rail: HTMLImageElement | null;
    depth: HTMLImageElement | null;
    art: HTMLImageElement | null;
  }>({ profile: skin, rail: null, depth: null, art: null });

  useEffect(() => {
    let cancelled = false;
    const tasks: Promise<void>[] = [];
    onPreviewState?.("loading");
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

    if (showDepthLight && skin.depthUrl) {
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
        setLoaded({ profile: skin, rail: railImg, depth: depthImg, art: artImg });
        onPreviewState?.(railImg ? "ready" : "error");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [skin, mode, artworkSrc, showDepthLight, onPreviewState]);

  return loaded;
}

export default function FrameCanvas(props: FrameCanvasProps) {
  const loaded = useFrameImages(props);
  if (!props.maxFaceMm) return <FrameLayer {...props} loaded={loaded} />;

  // Keep the old rail and its physical dimensions together until the
  // replacement texture and depth map are both ready.
  const profile = loaded.rail ? loaded.profile : props.skin;

  // Both canvases follow the same physical camera. The sample takes over
  // at close range, where a small print would reveal the opposite rails.
  return (
    <>
      <div className="studio-full-frame absolute inset-0" inert={props.cornerZoom}>
        <FrameLayer {...props} skin={profile} loaded={loaded} />
      </div>
      <div className="studio-corner-sample absolute inset-0" inert={!props.cornerZoom}>
        <FrameLayer {...props} skin={profile} loaded={loaded} isSample />
      </div>
    </>
  );
}

// Interpolate the opening in millimetres, keeping the moulding width fixed.
// The next selection starts from the currently visible dimensions.
function usePreviewSize(target: FrameSizeSpec, enabled: boolean) {
  const current = useRef(target);
  const [displayed, setDisplayed] = useState(target);

  React.useLayoutEffect(() => {
    const from = current.current;
    const dw = target.innerWidthMm - from.innerWidthMm;
    const dh = target.innerHeightMm - from.innerHeightMm;
    if (!enabled || (!dw && !dh) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      setDisplayed(target);
      return;
    }

    const start = performance.now();
    let frame: number;
    const resize = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / 320));
      const progress = t * t * (3 - 2 * t);
      current.current = t === 1 ? target : {
        ...target,
        innerWidthMm: from.innerWidthMm + dw * progress,
        innerHeightMm: from.innerHeightMm + dh * progress,
      };
      setDisplayed(current.current);
      if (t < 1) frame = requestAnimationFrame(resize);
    };
    frame = requestAnimationFrame(resize);
    return () => cancelAnimationFrame(frame);
  }, [target, enabled]);

  return enabled ? displayed : target;
}

function FrameLayer({
  loaded,
  isSample,
  skin,
  size: targetSize,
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
  maxOuterEdgeMm,
  maxFaceMm,
  onPickPhoto,
  onDropPhoto,
  hasPhoto,
  cornerZoom,
  className = "",
}: FrameCanvasProps & {
  loaded: ReturnType<typeof useFrameImages>;
  isSample?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = usePreviewSize(targetSize, !!maxFaceMm && !cornerZoom && !isSample);
  const resizing = size !== targetSize;
  const targetAngle = !isSample && orientation === "landscape" ? Math.PI / 2 : 0;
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
  const inRoom = backdrop === "room" && !isSample;
  const galleryShadowRef = useRef<HTMLCanvasElement>(null);
  const rotateAtWallScale = rotation !== 0 && inRoom;
  const hasDetailView = cornerZoom !== undefined && !isSample;
  const depthBufRef = useRef<HTMLCanvasElement | null>(null);
  const [pointer, setPointer] = useState({ x: 0.3, y: 0.25 });
  const [dragging, setDragging] = useState(false);
  const press = useRef<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  // Measure the camera, independent of the canvas crop and CSS zoom.
  useEffect(() => {
    const canvas = canvasRef.current?.parentElement;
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

  const fullFrame = React.useMemo(() => {
    const realW = orientation === "landscape" ? size.innerHeightMm : size.innerWidthMm;
    const realH = orientation === "landscape" ? size.innerWidthMm : size.innerHeightMm;
    const faceMm = faceWidthOverrideMm ?? skin.faceWidthMm;

    const isNarrow = box.w < 460;
    const pad = maxOuterEdgeMm ? (isNarrow ? 8 : 14)
      : previewScale > 1 ? (isNarrow ? 12 : 20) : (isNarrow ? 22 : 44);
    const availW = Math.max(maxOuterEdgeMm ? box.w * 0.7 : 80, box.w - pad * 2);
    const availH = Math.max(maxOuterEdgeMm ? box.h * 0.7 : 80, box.h - pad * 2);
    const referenceW = maxOuterEdgeMm || realW + faceMm * 2;
    const referenceH = maxOuterEdgeMm || realH + faceMm * 2;
    const fit = Math.min(availW / referenceW, availH / referenceH);
    const pxPerMm = maxOuterEdgeMm ? fit : Math.min(fit, 1.06 * previewScale);
    // Keep one drawing in gallery coordinates. The wall and close-up are
    // camera transforms of the same frame, including its photo hit area.
    const innerW = maxOuterEdgeMm ? realW * pxPerMm : Math.max(1, realW * pxPerMm);
    const innerH = maxOuterEdgeMm ? realH * pxPerMm : Math.max(1, realH * pxPerMm);
    const thick = maxOuterEdgeMm ? faceMm * pxPerMm : Math.max(hasDetailView ? 1 : 14, faceMm * pxPerMm);

    const outerW = innerW + thick * 2;
    const outerH = innerH + thick * 2;
    const cw = box.w;
    const ch = box.h;

    const fx = (cw - outerW) / 2;
    const fy = (ch - outerH) / 2;
    const ix = fx + thick;
    const iy = fy + thick;
    return { faceMm, availW, availH, pxPerMm, innerW, innerH, outerW, outerH, cw, ch, thick, fx, fy, ix, iy };
  }, [box, orientation, size, faceWidthOverrideMm, skin.faceWidthMm, previewScale, hasDetailView, maxOuterEdgeMm]);

  const { cw, ch, faceMm, outerW, outerH } = fullFrame;
  const corner = React.useMemo(() => {
    // Anchor the joint independently of the horizontal rail's reach.
    const side = Math.round(Math.min(cw, ch) * 0.92);
    const pxPerMm = maxFaceMm ? side * 0.74 / maxFaceMm : 0;
    const thick = faceMm * pxPerMm;
    const inset = Math.round(side * 0.02);
    const fx = cw - side - inset - Math.round((cw - side) * 0.16);
    const fy = Math.round((ch - side) / 2) + inset + 50;
    const innerW = Math.ceil(cw * SAMPLE_OVERSCAN) - fx - thick;
    const innerH = Math.max(1, Math.ceil(ch * SAMPLE_OVERSCAN) - fy - thick);
    return {
      cw, ch, faceMm, pxPerMm, thick, fx, fy, ix: fx + thick, iy: fy + thick,
      innerW, innerH, outerW: innerW + 2 * thick, outerH: innerH + 2 * thick,
      availW: cw, availH: ch,
    };
  }, [cw, ch, faceMm, maxFaceMm]);
  const geometry = isSample ? corner : fullFrame;
  const { fx, fy, pxPerMm } = geometry;
  const roomWidth = Math.min(cw, ch * 16 / 9);
  const roomHeight = roomWidth * 9 / 16;
  const wallScale = roomWidth ? roomWidth / WALL_WIDTH_MM / fullFrame.pxPerMm : 1;
  const frameHeight = (outerH * Math.abs(Math.cos(rotation)) + outerW * Math.abs(Math.sin(rotation))) * wallScale;
  const roomTop = (ch - roomHeight) / 2 + Math.max(
    roomHeight * 0.08,
    roomHeight * (TABLE_TOP_Y - TABLE_GAP) - frameHeight,
  );
  // Estimate 22 mm at one inch and about 41 mm at four inches.
  const depthMm = Math.min(MAX_DEPTH_MM, skin.profileDepthMm && skin.profileDepthMm > 0
    ? skin.profileDepthMm : 22 + Math.max(0, faceMm - 25.4) * 0.25);
  // Match the outer miter and mm scale at every destination. Interpolating
  // identical translate/scale lists keeps both layers registered in flight.
  const wall = backdrop === "room";
  const detail = cornerZoom && !!maxFaceMm;
  const target = detail ? corner : fullFrame;
  // Gallery moves closer for smaller prints. Reserve the same space for
  // every moulding on a given print, including after a quarter turn.
  const printEdge = Math.max(size.innerWidthMm, size.innerHeightMm);
  const galleryScale = maxOuterEdgeMm && maxFaceMm && !wall && !detail
    ? Math.max(1, maxOuterEdgeMm / (printEdge + 2 * maxFaceMm))
    : 1;
  const cameraScale = wall ? wallScale : galleryScale;
  const targetX = detail ? target.fx : (cw - outerW * cameraScale) / 2;
  const targetY = wall ? roomTop + (frameHeight - outerH * wallScale) / 2
    : detail ? target.fy : (ch - outerH * galleryScale) / 2;
  const scale = pxPerMm ? target.pxPerMm * cameraScale / pxPerMm : 1;
  let x = targetX - fx * scale;
  let y = targetY - fy * scale;
  // Standalone admin previews retain their original corner magnifier.
  const adminZoom = cornerZoom && !maxFaceMm;
  if (adminZoom) {
    const t = geometry.thick * DETAIL_SCALE;
    x = (cw - t) / 2 - fx * DETAIL_SCALE;
    y = Math.max(20, Math.min(ch * 0.36 - t / 2, ch - t - 24)) - fy * DETAIL_SCALE;
  }

  // Spend the pixel budget on the frame, not the empty stage around it.
  // Rotation needs the entire viewport. Shadows have their own layer.
  const trim = !!maxFaceMm && !isSample && !rotation && !resizing;
  const left = trim ? Math.floor(fx) - 1 : 0;
  const top = trim ? Math.floor(fy) - 1 : 0;
  const canvasWidth = isSample ? Math.ceil(cw * SAMPLE_OVERSCAN) : cw - 2 * left;
  const canvasHeight = isSample ? Math.ceil(ch * SAMPLE_OVERSCAN) : ch - 2 * top;
  const zoomResolution = maxFaceMm && !isSample && fullFrame.pxPerMm
    ? Math.max(1, corner.pxPerMm / fullFrame.pxPerMm)
    : hasDetailView ? DETAIL_SCALE : 1;

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const rail = loaded.rail;
    if (!canvas || !rail || box.w === 0 || box.h === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { innerW, innerH, outerW, outerH, cw, ch, thick, fx, fy, ix, iy } = geometry;
    // Pre-render at close-up resolution before motion starts. Cap memory
    // and texture dimensions on high-DPI and very wide screens.
    const deviceScale = Math.min(window.devicePixelRatio || 1, 2);
    const dpr = Math.min(
      deviceScale * (resizing && !inRoom ? galleryScale : zoomResolution),
      Math.sqrt(8_000_000 / (canvasWidth * canvasHeight)),
      4096 / Math.max(canvasWidth, canvasHeight),
    );
    const bufW = Math.ceil(canvasWidth * dpr);
    const bufH = Math.ceil(canvasHeight * dpr);
    if (canvas.width !== bufW) canvas.width = bufW;
    if (canvas.height !== bufH) canvas.height = bufH;

    ctx.resetTransform();
    ctx.clearRect(0, 0, bufW, bufH);
    ctx.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const cx = fx + outerW / 2;
    const cy = fy + outerH / 2;
    const cos = Math.abs(Math.cos(rotation));
    const sin = Math.abs(Math.sin(rotation));
    if (rotation) {
      // Fit the turning corners in Gallery. Room Wall keeps its physical scale.
      const scale = rotateAtWallScale ? 1 : Math.min(
        geometry.availW / (galleryScale * (outerW * cos + outerH * sin)),
        geometry.availH / (galleryScale * (outerH * cos + outerW * sin)),
        maxOuterEdgeMm ? 1 : 1.06 * previewScale / geometry.pxPerMm,
      );
      ctx.translate(cx, cy);
      ctx.rotate(rotation);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);
    }

    // Keep the soft Gallery shadow on a CSS-resolution layer in Studio.
    // Crossfading it avoids repainting the high-resolution artwork each tick.
    const layer = galleryShadowRef.current;
    const shadow = layer?.getContext("2d") ?? ctx;
    if (layer && shadow !== ctx) {
      if (layer.width !== cw) layer.width = cw;
      if (layer.height !== ch) layer.height = ch;
      shadow.resetTransform();
      shadow.clearRect(0, 0, cw, ch);
      if (rotation) shadow.setTransform(new DOMMatrix().scale(1 / dpr).multiply(ctx.getTransform()));
    }
    if (layer || !inRoom) {
      const shadowScale = (shadow === ctx ? dpr : 1) / deviceScale;
      const depthFactor =
        skin.profileDepthMm && skin.profileDepthMm > 0
          ? Math.max(0.75, Math.min(1.65, skin.profileDepthMm / 28))
          : 1;
      shadow.save();
      shadow.shadowColor = "rgba(20, 16, 12, 0.24)";
      shadow.shadowBlur = 38 * shadowScale * depthFactor;
      shadow.shadowOffsetX = 10 * shadowScale * depthFactor;
      shadow.shadowOffsetY = 18 * shadowScale * depthFactor;
      shadow.fillStyle = "#2f241c";
      shadow.fillRect(fx, fy, outerW, outerH);
      shadow.restore();

      shadow.save();
      shadow.shadowColor = "rgba(20, 16, 12, 0.30)";
      shadow.shadowBlur = 9 * shadowScale * depthFactor;
      shadow.shadowOffsetX = 2 * shadowScale * depthFactor;
      shadow.shadowOffsetY = 4 * shadowScale * depthFactor;
      shadow.fillStyle = "#2f241c";
      shadow.fillRect(fx, fy, outerW, outerH);
      shadow.restore();
    }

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
      if (isSample) {
        // Follow the exact same upper-left crop as Gallery. Small prints
        // may need more of the source to cover the extended sample rails.
        const printW = geometry.pxPerMm * (orientation === "landscape" ? size.innerHeightMm : size.innerWidthMm);
        const printH = geometry.pxPerMm * (orientation === "landscape" ? size.innerWidthMm : size.innerHeightMm);
        const fit = Math.min(iw / printW, ih / printH);
        const source = crop ?? {
          left: (iw - printW * fit) / 2, top: (ih - printH * fit) / 2,
          width: printW * fit, height: printH * fit,
        };
        // Extra canvas space must not change the visible photo's magnification.
        const availableW = crop?.width ?? iw - source.left;
        const availableH = crop?.height ?? ih - source.top;
        const ratio = Math.min(source.width / printW, source.height / printH,
          availableW / Math.max(1, cw - ix), availableH / Math.max(1, ch - iy));
        const sw = Math.min(availableW, innerW * ratio);
        const sh = Math.min(availableH, innerH * ratio);
        ctx.drawImage(loaded.art, source.left, source.top, sw, sh,
          ix, iy, sw / ratio, sh / ratio);
      } else if (crop && !rotation && !resizing) {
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
    if (inRoom) {
      // The opening clips the ring, leaving only its inward cast. Canvas
      // shadow distances use buffer pixels and ignore the context transform.
      const recess = Math.min(skin.rabbetDepthMm, depthMm, 24) * geometry.pxPerMm * dpr;
      ctx.save();
      ctx.shadowColor = "rgba(46, 36, 26, 0.46)";
      ctx.shadowOffsetX = recess * 0.45;
      ctx.shadowOffsetY = recess * 0.28;
      ctx.shadowBlur = recess * 0.86;
      ctx.fillStyle = "#34291e";
      ctx.beginPath();
      ctx.rect(fx, fy, outerW, outerH);
      ctx.rect(ix, iy, innerW, innerH);
      ctx.fill("evenodd");
      ctx.restore();
    } else {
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
    }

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

    const leftOffset = isSample
      ? ((orientation === "landscape" ? size.innerWidthMm : size.innerHeightMm) + 2 * geometry.faceMm)
        * geometry.pxPerMm - outerH
      : 0;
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
    drawMiteredBar(ctx, rail, outerH, thick, skin.filterCss, leftOffset);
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
        drawMiteredBar(bctx, loaded.depth, outerH, thick, "none", leftOffset);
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
    galleryScale,
    resizing,
    canvasWidth,
    canvasHeight,
    left,
    top,
    zoomResolution,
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
    inRoom,
    depthMm,
    rotateAtWallScale,
    maxOuterEdgeMm,
    isSample,
    previewScale,
    hasDetailView,
    pointer,
    box.w,
    box.h,
  ]);

  const interactiveLight = showGlassSheen || showDepthLight;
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
        className="studio-camera absolute inset-0"
        style={{
          transform: `translate(${x}px, ${y}px) scale(${adminZoom ? DETAIL_SCALE : scale})`,
          transition: resizing ? "none" : undefined,
        }}
        onPointerLeave={interactiveLight ? () => setPointer({ x: 0.3, y: 0.25 }) : undefined}
        onPointerMove={interactiveLight ? handlePointerMove : undefined}
        onPointerDown={interactiveLight ? handlePointerMove : undefined}
      >
        {hasDetailView && (
          <div
            aria-hidden="true"
            className="studio-room-shadow absolute pointer-events-none"
            style={{
              visibility: loaded.rail && roomWidth ? "visible" : "hidden",
              left: fx, top: fy, width: outerW, height: outerH,
              transform: `rotate(${rotation}rad)`,
              // The camera multiplies pxPerMm by scale to give wallPxPerMm.
              boxShadow: roomShadow(depthMm * pxPerMm, wallScale, rotation),
            }}
          />
        )}
        {hasDetailView && (
          <canvas
            ref={galleryShadowRef}
            aria-hidden="true"
            className="studio-gallery-shadow absolute inset-0 w-full h-full pointer-events-none"
          />
        )}
        <canvas
          ref={canvasRef}
          className={`absolute block ${interactiveLight ? "cursor-crosshair" : ""} ${className}`}
          style={{ left, top, width: canvasWidth, height: canvasHeight }}
        />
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
