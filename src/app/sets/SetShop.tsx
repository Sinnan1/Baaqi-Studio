"use client";

import { createPortal } from "react-dom";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { type CatalogData, isSizeInStockForSkin } from "@/lib/frames";
import { addBagSet, getBag, hasBagSet, subscribeBag } from "@/lib/store";
import { fits, type Space } from "@/lib/sets/dimensions";
import type { Photo } from "@/lib/sets/analyze";
import { borders, retained, minRetention, type Design } from "@/lib/sets/curator";
import { approvalInput, editFrame, makeLine, priceOf, type Upload } from "@/lib/sets/shop";
import styles from "./sets.module.css";

const money = (price: number) => "PKR " + price.toLocaleString("en-US");
const uploads = new WeakMap<File, Upload>();

async function uploadPhoto(file: File, signal: AbortSignal) {
  const cached = uploads.get(file);
  if (cached) return cached;
  const form = new FormData();
  form.set("photo", file);
  const response = await fetch("/api/uploads", { method: "POST", signal, body: form });
  const result = await response.json();
  if (!response.ok || !result.upload) throw Error(result.error || "Upload failed. Try again.");
  uploads.set(file, result.upload);
  return result.upload as Upload;
}

type Props = Pick<CatalogData, "skins" | "sizes"> & {
  space?: Space;
  pickerButton: React.ReactNode;
  selected: number; select: (i: number) => void;
  design: Design; items: Photo[]; change: (d: Design) => void;
  busy: boolean; setBusy: (value: boolean) => void; ready: boolean;
};

export default function SetShop({ space, pickerButton, selected, select, design, items, change, busy, setBusy, ready, sizes, skins }: Props) {
  const index = Math.max(selected, 0);
  function edit(patch: Parameters<typeof editFrame>[2], rotate = false) {
    const next = editFrame(design, index, patch, rotate);
    return next && fits(next.wall, space) ? next : null;
  }
  const [reviewed, setReviewed] = useState<Design>();
  const [added, setAdded] = useState<{ design: Design; id: string }>();
  const [job, setJob] = useState<AbortController>();
  const inBag = useSyncExternalStore(subscribeBag, () =>
    added?.design === design && hasBagSet(added.id, design.order.length), () => false);
  const [message, setMessage] = useState("");
  const { wall, order, fit } = design;
  const frame = wall.frames[index];
  const skin = frame.skin ?? wall.skin;
  const lowResolution = items.length ? wall.frames.flatMap((f, i) => {
    const photo = items[order[i]];
    const scale = Math.min(1, 5000 / Math.max(photo.width, photo.height));
    const inset = 2 * ((f.skin ?? wall.skin).faceWidthMm + (f.border ?? design.border));
    const density = (fit[i] ? Math.max : Math.min)(photo.width / (f.w - inset), photo.height / (f.h - inset));
    const ppi = 25.4 * scale * density / (fit[i] ? 1 : f.zoom ?? 1);
    return ppi < 150 ? [i + 1] : [];
  }) : [];
  const heavyCrop = items.length && wall.frames.some((f, i) => {
    const p = items[order[i]];
    const inset = 2 * ((f.skin ?? wall.skin).faceWidthMm + (f.border ?? design.border));
    return !fit[i] && retained(p.width / p.height, (f.w - inset) / (f.h - inset)) < minRetention;
  });
  const compact = new Map<string, number>();
  const breakdown = new Map<string, number>();
  for (const f of wall.frames) {
    const size = f.size.label.replace(/ *× */g, "×");
    const short = size.replace(/ in$/, "");
    compact.set(short, (compact.get(short) ?? 0) + 1);
    const label = size + (f.w > f.h ? " landscape" : f.w === f.h ? " square" : " portrait");
    breakdown.set(label, (breakdown.get(label) ?? 0) + 1);
  }
  const total = wall.frames.reduce((sum, f) => sum + priceOf(design, f), 0);

  async function purchase() {
    if (busy || reviewed !== design || !ready) return;
    if (getBag().length + order.length > 20) return setMessage("Your bag can hold 20 lines. Remove some frames first.");
    const controller = new AbortController();
    const { signal } = controller;
    setJob(controller);
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      const lines = [];
      // Sequential uploads bound memory on mobile. Retry reuses completed uploads.
      for (const [i, photo] of order.entries()) {
        setMessage("Uploading photo " + (i + 1) + " of " + order.length + "…");
        const file = items[photo].file!;
        const upload = await uploadPhoto(file, signal);
        setMessage("Checking print " + (i + 1) + " of " + order.length + "…");
        const line = makeLine(design, i, id, upload, space);
        const response = await fetch("/api/orders/print-approval", {
          signal, method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(approvalInput(line)),
        });
        const result = await response.json();
        if (!response.ok || !result.approval) {
          uploads.delete(file);
          throw Error(result.error || "Could not confirm the print. Try again.");
        }
        lines.push({ ...line, approval: result.approval });
      }
      signal.throwIfAborted();
      if (!addBagSet(lines)) throw Error("Unable to save this set. Check bag space and browser storage.");
      setAdded({ design, id });
      setMessage("");
    } catch (error) {
      setMessage(signal.aborted ? "Cancelled. Your set was not added." : error instanceof Error ? error.message : "Please retry. Your set was not added.");
    } finally {
      setJob(undefined);
      setBusy(false);
    }
  }

  return <div className={styles.shop}>
    <div className={styles.caption}><strong>{order.length} framed prints</strong><strong>{money(total)}</strong></div>
    <div className={styles.breakdown}>{Array.from(breakdown, ([label, n]) => n + "× " + label).join(" · ")}</div>
    {items.length > 0 && <>
      <button className={styles.editToggle} onClick={() => select(selected < 0 ? 0 : -1)}>
        {selected < 0 ? "Edit individual frames" : "Done editing · Frame " + (index + 1)}
      </button>
      {selected >= 0 && <div className={styles.editor}>
        <div className={styles.row}>{order.map((_, i) =>
          <button key={i} aria-pressed={index === i} onClick={() => select(i)}>{i+1}</button>)}</div>
        <p>Frame {index + 1} · {money(priceOf(design, frame))}</p>
        <label>Photograph<select value={order[index]} onChange={e => {
          const other = order.indexOf(Number(e.target.value));
          const swapped = [...order];
          [swapped[index], swapped[other]] = [order[other], order[index]];
          const next = [...fit];
          next[index] = next[other] = false;
          change({ ...design, order: swapped, fit: next });
        }}>{items.map((p,i) => <option key={i} value={i}>{i + 1} · {p.file?.name}</option>)}</select></label>
        <label>Frame finish<select value={skin.id} onChange={e =>
          change(edit({ skin: skins.find(s => s.id === e.target.value) })!)}>
          {skins.map(s => <option key={s.id} value={s.id} disabled={!edit({ skin: s })}>{s.name}</option>)}
        </select></label>
        <label>Print size<select value={frame.size.code} onChange={e =>
          change(edit({ size: sizes.find(s => s.code === e.target.value)! })!)}>
          {sizes.filter(s => isSizeInStockForSkin(skin, s.code)).map(s =>
            <option key={s.id} value={s.code} disabled={!edit({ size: s })}>{s.label}</option>)}
        </select></label>
        <label>Border<select value={frame.border ?? design.border} onChange={e =>
          change(edit({ border: Number(e.target.value) })!)}>
          {borders.map(b => <option key={b} value={b} disabled={!edit({ border: b })}>{b} mm</option>)}
        </select></label>
        <div className={styles.row}>
          <button disabled={!edit({}, true)} onClick={() => change(edit({}, true)!)}>Rotate</button>
          {[true,false].map(value => <button key={String(value)} aria-pressed={fit[index] === value}
            onClick={() => change({ ...design, fit: fit.map((f,i) => i === index ? value : f) })}>{value ? "Fit" : "Crop"}</button>)}
        </div>
        {!fit[index] && (["zoom","focusX","focusY"] as const).map(key =>
          <label key={key}>{key === "zoom" ? "Zoom" : key === "focusX" ? "Horizontal" : "Vertical"}
            <input type="range" min={key === "zoom" ? 1 : 0} max={key === "zoom" ? 3 : 1} step={.01}
              value={frame[key] ?? (key === "zoom" ? 1 : .5)}
              onChange={e => change(edit({ [key]: Number(e.target.value) })!)} />
          </label>)}
      </div>}
      {selected < 0 && <>
      {!!heavyCrop && <p>Check tight crops before approving.</p>}
      {lowResolution.length > 0 && <p className="text-[var(--accent)]">Low resolution · Workshop review for {lowResolution.join(", ")}.</p>}
      {!inBag &&
        <label><input type="checkbox" checked={reviewed === design}
          onChange={e => setReviewed(e.target.checked ? design : undefined)} />I approve all {order.length} placements, crops and borders.</label>}
      </>}
    </>}
    <div className={styles.purchase}>
      <div className={styles.mobileTotal}>
        <strong>{money(total)}</strong>
        <span>{order.length} frames · {Array.from(compact, ([size, n]) => n + "× " + size).join(", ")}</span>
      </div>
      {selected >= 0 ? <button className={styles.finish} onClick={() => select(-1)}>Done editing</button>
        : !items.length ? pickerButton
        : inBag ? <Link href="/checkout">Set added · Go to checkout →</Link>
        : <button className={styles.buy} disabled={busy || !ready || reviewed !== design} onClick={purchase}>
          {busy ? "Preparing prints…" : "Add " + order.length + "-Frame Set to Bag"}
        </button>}
    </div>
    {job && createPortal(<div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-white shadow-lg p-4 text-sm w-max max-w-[95vw]">
      <span role="status">{message}</span>
      <button type="button" className="ml-4 underline" onClick={() => job.abort()}>Cancel</button>
    </div>, document.body)}
    {!job && items.length > 0 && selected < 0 && <p role="status">{message}</p>}
  </div>;
}
