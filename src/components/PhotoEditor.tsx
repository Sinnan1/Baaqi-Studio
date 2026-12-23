"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import { createCrop, maxPhotoZoom, resolvePrintCrop } from "@/lib/crop";

export type PhotoAdjustment = { zoom: number; focusX: number; focusY: number };

interface Props {
  photo: { width: number; height: number; previewUrl: string };
  widthMm: number;
  heightMm: number;
  initial?: PhotoAdjustment;
  saveLabel?: string;
  onSave: (value: PhotoAdjustment) => void | false;
  onCancel: () => void;
}

const center = { zoom: 1, focusX: 0.5, focusY: 0.5 };
const directions = [
  { key: "ArrowLeft", label: "left", icon: "←", dx: -1, dy: 0 },
  { key: "ArrowUp", label: "up", icon: "↑", dx: 0, dy: -1 },
  { key: "ArrowDown", label: "down", icon: "↓", dx: 0, dy: 1 },
  { key: "ArrowRight", label: "right", icon: "→", dx: 1, dy: 0 },
];

type Point = { x: number; y: number };

function gesture(points: Map<number, Point>) {
  const [a, b = a] = points.values();
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
}

export default function PhotoEditor({ photo, widthMm, heightMm, initial, saveLabel = "Save preview", onSave, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const opening = { widthMm, heightMm };
  const maxZoom = maxPhotoZoom(photo, opening);
  const [draft, setDraft] = useState(() => ({
    ...(initial ?? center), zoom: Math.min(initial?.zoom ?? 1, maxZoom),
  }));
  const [loading, setLoading] = useState<"loading" | "ready" | "error">("loading");
  const [dragging, setDragging] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const crop = createCrop(photo, opening, draft);
  const { pixels, quality, ppi } = resolvePrintCrop(photo, opening, crop);
  const percent = Math.round(draft.zoom * 100);

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    viewport.current?.focus({ preventScroll: true });
    return () => modal.close();
  }, []);

  // Keep the source point under the pinch midpoint as both fingers move.
  // Input coordinates are fractions of the visible print area.
  function adjust(scale: number, from: Point, to: Point) {
    setDraft(previous => {
      const current = createCrop(photo, opening, previous);
      const nextZoom = Math.min(maxZoom, Math.max(1, previous.zoom * scale));
      const next = createCrop(photo, opening, { zoom: nextZoom });
      const x = current.x + from.x * current.width - to.x * next.width;
      const y = current.y + from.y * current.height - to.y * next.height;
      return {
        zoom: nextZoom,
        focusX: Math.min(1 - next.width, Math.max(0, x)) + next.width / 2,
        focusY: Math.min(1 - next.height, Math.max(0, y)) + next.height / 2,
      };
    });
  }

  function zoomTo(value: number) {
    const middle = { x: 0.5, y: 0.5 };
    adjust(value / draft.zoom, middle, middle);
  }

  function pan(dx: number, dy: number, step = 0.05) {
    adjust(1, { x: 0, y: 0 }, { x: dx * step, y: dy * step });
  }

  function move(event: React.PointerEvent<HTMLDivElement>) {
    const active = pointers.current;
    if (!active.has(event.pointerId)) return;
    const before = gesture(active);
    active.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = gesture(active);
    const rect = event.currentTarget.getBoundingClientRect();
    const relative = (p: Point) => ({ x: (p.x - rect.left) / rect.width, y: (p.y - rect.top) / rect.height });
    adjust(before.distance && after.distance ? after.distance / before.distance : 1,
      relative(before), relative(after));
  }

  function release(event: React.PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    if (!pointers.current.size) setDragging(false);
  }

  return (
    <dialog ref={dialog} className="photo-editor font-sans-ui" aria-labelledby="edit-title"
      onCancel={event => { event.preventDefault(); onCancel(); }}>
      <header>
        <h2 id="edit-title">Adjust photo</h2>
        <button type="button" onClick={() => setDraft(center)}>Reset</button>
      </header>
      <div className="photo-mat">
        <div ref={viewport} className="photo-window" tabIndex={0} role="group"
          aria-label="Photo position" aria-describedby="edit-help" data-dragging={dragging}
          style={{ aspectRatio: widthMm / heightMm, width: `min(100cqw, ${100 * widthMm / heightMm}cqh)` }}
          onPointerDown={event => {
            if (event.button !== 0 || pointers.current.size >= 2) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            setDragging(true);
          }}
          onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
          onKeyDown={event => {
            const direction = directions.find(d => d.key === event.key);
            if (!direction) return;
            event.preventDefault();
            pan(direction.dx, direction.dy, event.shiftKey ? 0.1 : 0.01);
          }}>
          <Image unoptimized loading="eager" draggable={false} alt="Your photo inside the print area"
            src={photo.previewUrl} width={photo.width} height={photo.height}
            onLoad={() => setLoading("ready")} onError={() => setLoading("error")}
            style={{
              width: `${100 * photo.width / pixels.width}%`, height: `${100 * photo.height / pixels.height}%`,
              left: `${-100 * pixels.left / pixels.width}%`, top: `${-100 * pixels.top / pixels.height}%`,
            }} />
          {loading !== "ready" && <p role="status">{loading === "error"
            ? "Photo unavailable. Cancel and upload it again." : "Loading photo…"}</p>}
        </div>
      </div>
      <div className="photo-tools">
        <p id="edit-help">Drag or use the arrows to position your photo. Pinch or use the slider to zoom.</p>
        <div className="photo-row">
          <label htmlFor="photo-zoom">Zoom</label>
          <span className="tabular-nums">{percent}%</span>
        </div>
        <div className="photo-row">
          <button type="button" aria-label="Zoom out" disabled={draft.zoom <= 1}
            onClick={() => zoomTo((percent - 10) / 100)}>−</button>
          <input id="photo-zoom" type="range" min={100} max={Math.round(maxZoom * 100)} value={percent}
            aria-valuetext={`${percent}%`} onChange={event => zoomTo(event.target.valueAsNumber / 100)} />
          <button type="button" aria-label="Zoom in" disabled={draft.zoom >= maxZoom}
            onClick={() => zoomTo((percent + 10) / 100)}>+</button>
        </div>
        <div className="photo-row photo-pan" role="group" aria-label="Move photo">
          <span>Move</span>
          {directions.map(({ key, label, icon, dx, dy }) => (
            <button key={key} type="button" aria-label={`Move photo ${label}`}
              disabled={(dx > 0 && pixels.left === 0) || (dy > 0 && pixels.top === 0) ||
                (dx < 0 && pixels.left + pixels.width === photo.width) ||
                (dy < 0 && pixels.top + pixels.height === photo.height)}
              onClick={() => pan(dx, dy)}>{icon}</button>
          ))}
        </div>
        <div className="photo-info">
          {saveFailed && <p role="alert">Crop not saved. Check browser storage and try again.</p>}
          <p>{widthMm} × {heightMm} mm · {Math.floor(ppi)} ppi</p>
          <p role="status" data-low={quality === "low"}>{quality === "low"
            ? "Low resolution. Print may look soft."
            : quality === "good" ? "Good for wall viewing" : "High print quality"}</p>
        </div>
      </div>
      <footer>
        <button type="button" onClick={onCancel}>Cancel</button>
        <button type="button" disabled={loading !== "ready"} onClick={() => {
          if (onSave(draft) === false) setSaveFailed(true);
        }}>{saveLabel}</button>
      </footer>
    </dialog>
  );
}
