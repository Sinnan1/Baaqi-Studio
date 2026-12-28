"use client";

import { enqueue } from "@/lib/set-queue";
import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { type CatalogData, isSizeInStockForSkin } from "@/lib/frames";
import { getBag, hasBagSet, subscribeBag } from "@/lib/store";
import { fits, type Space } from "@/lib/sets/dimensions";
import type { Photo } from "@/lib/sets/analyze";
import { borders, retained, minRetention, type Design } from "@/lib/sets/curator";
import { editFrame, priceOf } from "@/lib/sets/shop";
import styles from "./sets.module.css";

const money = (price: number) => "PKR " + price.toLocaleString("en-US");
type Props = Pick<CatalogData, "skins" | "sizes"> & {
  space?: Space;
  pictures?: HTMLCanvasElement[]; pickerButton: React.ReactNode;
  selected: number; select: (i: number) => void;
  design: Design; items: Photo[]; change: (d: Design) => void;
  ready: boolean;
};

export default function SetShop({ pictures, space, pickerButton, selected, select, design, items, change, ready, sizes, skins }: Props) {
  const index = Math.max(selected, 0);
  function edit(patch: Parameters<typeof editFrame>[2], rotate = false) {
    const next = editFrame(design, index, patch, rotate);
    return next && fits(next.wall, space) ? next : null;
  }
  const review = useRef<HTMLDialogElement>(null);
  const [added, setAdded] = useState<{ design: Design; id: string }>();
  const waitingFor = !ready ? "Preparing wall preview…" : "";
  const inBag = useSyncExternalStore(subscribeBag, () =>
    added?.design === design && hasBagSet(added.id, design.order.length), () => false);
  const [message, setMessage] = useState("");
  const { wall, order, fit } = design;
  const frame = wall.frames[index];
  const skin = frame.skin ?? wall.skin;
  const lowResolution = items.length ? wall.frames.flatMap((f, i) => {
    const photo = items[order[i]];

    const inset = 2 * ((f.skin ?? wall.skin).faceWidthMm + (f.border ?? design.border));
    const density = (fit[i] ? Math.max : Math.min)(photo.width / (f.w - inset), photo.height / (f.h - inset));
    const ppi = 25.4 * density / (fit[i] ? 1 : f.zoom ?? 1);
    return ppi < 150 ? [i + 1] : [];
  }) : [];
  const tight = items.length ? wall.frames.flatMap((f, i) => {
    const p = items[order[i]];
    const inset = 2 * ((f.skin ?? wall.skin).faceWidthMm + (f.border ?? design.border));
    return !fit[i] && retained(p.width / p.height, (f.w - inset) / (f.h - inset)) / (f.zoom ?? 1) ** 2 < minRetention ? [i + 1] : [];
  }) : [];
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

  function purchase() {
    if (!review.current?.open || !ready) return;
    review.current.close();
    if (getBag().length + order.length > 20) return setMessage("Your bag can hold 20 lines. Remove some frames first.");
    const id = crypto.randomUUID();
    if (!enqueue(id, design, items, space)) return setMessage("Could not save the set. Check bag space and try again.");
    setAdded({ design, id });
    window.dispatchEvent(new Event("baaqi-open-bag"));
    setMessage("");
  }

  return <div className={styles.shop}>
    <div className={styles.caption}><strong>{inBag && "In bag · "}{order.length} framed prints</strong><strong>{money(total)}</strong></div>
    <div className={styles.breakdown}>{Array.from(breakdown, ([label, n]) => n + "× " + label).join(" · ")}</div>
    {items.length > 0 && <>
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
      {!inBag && tight.length > 0 && <p>Tight crop · {tight.length === 1 ? "Frame" : "Frames"} {tight.join(", ")}</p>}
      {lowResolution.length > 0 && <p className="text-[var(--accent)]">Low resolution · Workshop review for {lowResolution.join(", ")}.</p>}

      </>}
    </>}
    {items.length > 0 && <dialog className={styles.review} ref={review} aria-labelledby="review-wall">
      <h2 id="review-wall">Review your wall</h2>
      <p>Check the placement, crop and white border of each print.</p>
      <div className={styles.proofs}>
        {wall.frames.map((f, i) => {
          const picture = pictures?.[i];
          const border = f.border ?? design.border;
          return <figure key={i}>
            {picture && <canvas width={picture.width} height={picture.height}
              aria-label={"Frame " + (i+1) + " preview"} ref={node => {
                if (node) node.getContext("2d")?.drawImage(picture, 0, 0);
              }} />}
            <figcaption>{i+1} · {f.size.label} · {border ? border + " mm border" : "No border"}</figcaption>
          </figure>;
        })}
      </div>
      <div className={styles.caption}><button type="button" onClick={() => review.current?.close()}>Back to wall</button><strong>{money(total)}</strong></div>
      <button className={styles.buy} disabled={!!waitingFor} onClick={purchase}>Confirm &amp; Add to Bag</button>
    </dialog>}
    <div className={styles.purchase}>
      <div className={styles.mobileTotal}>
        <strong>{money(total)}</strong>
        <span>{order.length} frames · {Array.from(compact, ([size, n]) => n + "× " + size).join(", ")}</span>
      </div>
      {selected >= 0 ? <button className={styles.finish} onClick={() => select(-1)}>Done editing</button>
        : !items.length ? pickerButton
        : inBag ? <Link href="/checkout">Go to checkout →</Link>
        : <button className={styles.buy} disabled={!!waitingFor} onClick={() => { setMessage(""); review.current?.showModal(); }}>
          {waitingFor || "Add " + order.length + "-Frame Set to Bag"}
        </button>}
    </div>
    {items.length > 0 && selected < 0 && <p role="status">{message}</p>}
  </div>;
}
