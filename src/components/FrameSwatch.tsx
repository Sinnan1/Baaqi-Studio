"use client";

import React, { useEffect, useRef } from "react";
import type { FrameSkin } from "@/lib/frames";

const swatchImageCache = new Map<string, HTMLImageElement>();

function loadSwatchImage(src: string): Promise<HTMLImageElement> {
  const existing = swatchImageCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      swatchImageCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

function drawSwatchRail(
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
  ctx.lineTo(len, thick);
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

export default function FrameSwatch({
  skin,
  className = "",
  resolution = 96,
  pad = 6,
  thick = 30,
}: {
  skin: FrameSkin;
  className?: string;
  resolution?: number;
  pad?: number;
  thick?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadSwatchImage(skin.railUrl)
      .then((img) => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const size = resolution;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size, size);

        const len = size - pad;

        // Subtle inner drop shadow onto the swatch ground
        ctx.save();
        ctx.shadowColor = "rgba(20, 16, 12, 0.16)";
        ctx.shadowBlur = 6;
        ctx.shadowOffsetX = 2;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = "#2f241c";
        ctx.beginPath();
        ctx.moveTo(pad, pad);
        ctx.lineTo(size, pad);
        ctx.lineTo(size, pad + thick);
        ctx.lineTo(pad + thick, pad + thick);
        ctx.lineTo(pad + thick, size);
        ctx.lineTo(pad, size);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Top horizontal rail (clipped cleanly at 45° miter)
        ctx.save();
        ctx.translate(pad, pad);
        drawSwatchRail(ctx, img, len, thick, skin.filterCss);
        ctx.restore();

        // Left vertical rail (rotated -90° and flipped cleanly so miter matches)
        ctx.save();
        ctx.translate(pad, pad);
        ctx.rotate(Math.PI / 2);
        ctx.scale(1, -1);
        drawSwatchRail(ctx, img, len, thick, skin.filterCss);
        ctx.restore();

        // Crisp 45° miter bevel line
        ctx.save();
        ctx.strokeStyle = "rgba(20, 12, 6, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad, pad);
        ctx.lineTo(pad + thick, pad + thick);
        ctx.stroke();
        ctx.restore();
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [skin.railUrl, skin.filterCss, resolution, pad, thick]);

  return (
    <canvas
      ref={canvasRef}
      className={`w-full h-full block ${className}`}
      aria-hidden="true"
    />
  );
}
