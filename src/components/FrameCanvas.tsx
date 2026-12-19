"use client";

import React, { useEffect, useRef, useState } from "react";
import type { FrameSkin, FrameSizeSpec, Orientation, ProductMode } from "@/lib/frames";

export interface FrameCanvasProps {
  skin: FrameSkin;
  size: FrameSizeSpec;
  orientation: Orientation;
  mode: ProductMode;
  artworkSrc?: string | null;
  showDepthLight?: boolean;
  showGlassSheen?: boolean;
  lightStrength?: number;
  faceWidthOverrideMm?: number;
  backdrop?: "gallery" | "room";
  cornerZoom?: boolean;
  className?: string;
}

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

  ctx.fillStyle = "rgba(92, 82, 66, 0.45)";
  ctx.font = "500 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("EMPTY FRAME · FRONT GLASS", x + w / 2, y + h / 2);
  ctx.restore();
}

export default function FrameCanvas({
  skin,
  size,
  orientation,
  mode,
  artworkSrc,
  showDepthLight = true,
  showGlassSheen = true,
  lightStrength = 0.85,
  faceWidthOverrideMm,
  backdrop = "gallery",
  cornerZoom = false,
  className = "",
}: FrameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const depthBufRef = useRef<HTMLCanvasElement | null>(null);
  const [pointer, setPointer] = useState({ x: 0.3, y: 0.25 });
  const [zoomOrigin, setZoomOrigin] = useState("22% 18%");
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

  useEffect(() => {
    const canvas = canvasRef.current;
    const rail = loaded.rail;
    if (!canvas || !rail || box.w === 0 || box.h === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const realW = orientation === "landscape" ? size.innerHeightMm : size.innerWidthMm;
    const realH = orientation === "landscape" ? size.innerWidthMm : size.innerHeightMm;
    const faceMm = faceWidthOverrideMm ?? skin.faceWidthMm;

    const isNarrow = box.w < 460;
    const pad = isNarrow ? 22 : 44;
    const availW = Math.max(80, box.w - pad * 2);
    const availH = Math.max(80, box.h - pad * 2);
    const scaleBase = backdrop === "room" ? 0.72 : 1.0;
    const rawW = realW + faceMm * 2;
    const rawH = realH + faceMm * 2;
    const fitScale = Math.min(availW / rawW, availH / rawH, 1.06);
    const pxPerMm = fitScale * scaleBase;

    const innerW = Math.max(1, Math.round(realW * pxPerMm));
    const innerH = Math.max(1, Math.round(realH * pxPerMm));
    const thick = Math.max(14, Math.round(faceMm * pxPerMm));

    const outerW = innerW + thick * 2;
    const outerH = innerH + thick * 2;
    const cw = box.w;
    const ch = box.h;

    const dpr =
      Math.min(window.devicePixelRatio || 1, 2) * (cornerZoom ? 2.35 : 1);
    const bufW = Math.round(cw * dpr);
    const bufH = Math.round(ch * dpr);
    if (canvas.width !== bufW) canvas.width = bufW;
    if (canvas.height !== bufH) canvas.height = bufH;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    // Centre the frame inside the fixed canvas box (no layout movement).
    const fx = Math.round((cw - outerW) / 2);
    const fy = Math.round((ch - outerH) / 2);
    const ix = fx + thick;
    const iy = fy + thick;

    const ox = Math.max(0, ((fx - 16) / cw) * 100).toFixed(2);
    const oy = Math.max(0, ((fy - 16) / ch) * 100).toFixed(2);
    const nextOrigin = `${ox}% ${oy}%`;
    setZoomOrigin((prev) => (prev === nextOrigin ? prev : nextOrigin));

    // 1. Dual-layer realistic wall drop shadow
    ctx.save();
    ctx.shadowColor = "rgba(20, 16, 12, 0.24)";
    ctx.shadowBlur = 38;
    ctx.shadowOffsetX = 10;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = "#2f241c";
    ctx.fillRect(fx, fy, outerW, outerH);
    ctx.restore();

    ctx.save();
    ctx.shadowColor = "rgba(20, 16, 12, 0.30)";
    ctx.shadowBlur = 9;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 4;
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
      const imgRatio = iw / ih;
      const boxRatio = innerW / innerH;
      let dw = innerW;
      let dh = innerH;
      let dx = ix;
      let dy = iy;

      if (imgRatio > boxRatio) {
        dh = innerH;
        dw = dh * imgRatio;
        dx = ix - (dw - innerW) / 2;
      } else {
        dw = innerW;
        dh = dw / imgRatio;
        dy = iy - (dh - innerH) / 2;
      }
      ctx.drawImage(loaded.art, dx, dy, dw, dh);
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
      buf.width = outerW;
      buf.height = outerH;
      const bctx = buf.getContext("2d");
      if (bctx) {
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
        ctx.drawImage(buf, fx, fy);
        ctx.restore();
      }
    }
  }, [
    loaded,
    skin,
    size,
    orientation,
    mode,
    showDepthLight,
    showGlassSheen,
    lightStrength,
    faceWidthOverrideMm,
    backdrop,
    cornerZoom,
    pointer,
    box.w,
    box.h,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPointer({
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    });
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerMove}
      style={{
        transform: cornerZoom ? "scale(2.35)" : "scale(1)",
        transformOrigin: zoomOrigin,
      }}
      className={`absolute inset-0 w-full h-full block cursor-crosshair transition-transform duration-300 ease-out ${className}`}
    />
  );
}
