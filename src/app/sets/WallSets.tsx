"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import FrameSwatch from "@/components/FrameSwatch";
import type { CatalogData } from "@/lib/frames";
import { arrangements, room, type Wall } from "@/lib/sets/layout";
import { loadImage, paintFrame } from "@/lib/sets/render";
import { readPhoto, type Photo } from "@/lib/sets/analyze";
import { borders, curate, nextDesign, type Design } from "@/lib/sets/curator";
import styles from "./sets.module.css";

type Scene = { wall: Wall; pictures: HTMLCanvasElement[] };

function Stage({ design, photos }: { design: Design; photos: string[] }) {
  const { wall, border } = design;
  const canvas = useRef<HTMLCanvasElement>(null);
  const previous = useRef<Scene | null>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stopped = false;
    let animation = 0;
    const urls = design.order.map(i => photos[i % photos.length]);
    const assets = new Map([...new Set(urls)].map(url => [url, loadImage(url)]));
    Promise.all([loadImage(wall.skin.railUrl), ...urls.map(url => assets.get(url)!)]).then(([rail, ...images]) => {
      if (stopped) return;
      setError(false);
      setReady(true);
      const ctx = canvas.current!.getContext("2d")!;
      const pictures = wall.frames.map((frame, i) => paintFrame(frame, wall.skin, rail, images[i],
        border, design.order[i] >= photos.length ? .72 : 0, design.fit[i]));
      const last = previous.current;
      const start = performance.now();
      const instant = !last || matchMedia("(prefers-reduced-motion: reduce)").matches;
      function draw(now: number) {
        const p = instant ? 1 : Math.min(1, Math.max(0, (now - start) / 520));
        const t = p * p * (3 - 2 * p);
        ctx.clearRect(0, 0, room.width, room.height);
        for (let i = 0; i < Math.max(pictures.length, last?.pictures.length ?? 0); i++) {
          const old = last?.wall.frames[i];
          const next = wall.frames[i];
          const from = old ?? next;
          const to = next ?? old!;
          const x = from.x + (to.x - from.x) * t;
          const y = from.y + (to.y - from.y) * t;
          const w = from.w + (to.w - from.w) * t;
          const h = from.h + (to.h - from.h) * t;
          if (last && old && t < 1) {
            ctx.globalAlpha = next ? 1 : 1 - t;
            ctx.drawImage(last.pictures[i], x, y, w, h);
          }
          if (next) {
            ctx.globalAlpha = t;
            ctx.drawImage(pictures[i], x, y, w, h);
          }
        }
        if (p < 1) animation = requestAnimationFrame(draw);
        else previous.current = { wall, pictures };
      }
      draw(start);
    }).catch(() => { if (!stopped) setError(true); });
    return () => { stopped = true; cancelAnimationFrame(animation); };
  }, [design, wall, photos, border]);

  return <div className={styles.scene}>
    <canvas ref={canvas} width={room.width} height={room.height} hidden={error}
      style={{ filter: "drop-shadow(1px 3px 2px #27170d66) drop-shadow(2px 6px 6px #29160b38)" }}
      aria-label={wall.frames.length + " " + wall.skin.name + " frames above the console"} role="img" />
    {!ready && !error && <p role="status">Arranging the wall…</p>}
    {error && <p role="alert">Preview unavailable. Try another moulding or shuffle.</p>}
  </div>;
}

type Props = Pick<CatalogData, "skins" | "sizes"> & { photos: string[] };


const counts = [2, 3, 4, 5, 6];

function samples(walls: Wall[]): Design[] {
  return walls.flatMap(wall => [15, 0, 10, 25].map((border, i) => ({
    wall, border, score: wall.skin.slug === "rounded-walnut-brown" ? 100 : 98,
    order: wall.frames.map((_, j) => (j + i) % wall.frames.length),
    fit: wall.frames.map(() => false),
  }))).sort((a, b) => b.score - a.score);
}

export default function WallSets(props: Props) {
  const [collection, setCollection] = useState<{ items: Photo[]; revision: number }>({ items: [], revision: 0 });
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [count, setCount] = useState(5);
  const picker = useRef<HTMLInputElement>(null);
  const { items } = collection;
  const groups = useMemo(() => counts.map(n => props.skins.flatMap(skin =>
    arrangements(skin, props.sizes, n))), [props.skins, props.sizes]);
  const walls = groups[(items.length || count) - 2];
  function update(next: Photo[]) {
    setError("");
    setCollection({ items: next, revision: collection.revision + 1 });
  }
  async function select(files: File[]) {
    if (!files.length) return;
    const n = items.length + files.length;
    if (n < 2 || n > 6) return setError("Choose 2–6 photos in total.");
    if (!groups[n - 2].length) return setError("No arrangement is available for that many photos.");
    try {
      const next = [...items];
      for (const [index, file] of files.entries()) {
        setProgress("Reading photo " + (index + 1) + " of " + files.length + "…");
        next.push(await readPhoto(file));
      }
      update(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try different photos.");
    } finally {
      setProgress("");
    }
  }

  const controls = <div className={styles.upload}>
    <input ref={picker} type="file" multiple hidden accept="image/jpeg,image/png,image/webp"
      aria-label="Select photos" onChange={event => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        void select(files);
      }} />
    {items.length > 0 && <div className={styles.tray}>
      {items.map((photo, i) => <button key={i} type="button" disabled={!!progress}
        aria-label={"Remove photo " + (i + 1)} style={{ backgroundImage: "url(" + photo.src + ")" }}
        onClick={() => update(items.filter((_, j) => i !== j))}>×</button>)}
    </div>}
    <div className={styles.actions}>
      {items.length < 6 && <button className={styles.choose} disabled={!!progress} onClick={() => picker.current?.click()}>
        {items.length ? "+ Add photos" : "+ Choose 2–6 photos"}
      </button>}
      {!!items.length && <button disabled={!!progress} onClick={() => update([])}>Use samples</button>}
    </div>
    <p role="status">{progress || (items.length === 1 ? "Add one more photo to curate your wall." :
      items.length ? "Photos stay in this tab. Refreshing clears them." : "JPG, PNG or WebP · Up to 30 MB each · Private to this tab")}</p>
    {error && <p role="alert">{error}</p>}
    {!items.length && <fieldset><legend>Sample frames</legend>
      <div className={styles.row}>{counts.map((n, i) =>
        <button key={n} disabled={!groups[i].length} aria-pressed={count === n}
          onClick={() => setCount(n)}>{n}</button>)}</div>
    </fieldset>}
  </div>;

  return <Workspace key={collection.revision + "-" + count} walls={walls ?? []}
    items={items} photos={props.photos} controls={controls} />;
}

function Workspace({ walls, items, photos, controls }: {
  walls: Wall[]; items: Photo[]; photos: string[]; controls: React.ReactNode;
}) {
  const sources = useMemo(() => items.length ? items.map(p => p.src) : photos, [items, photos]);
  const designs = useMemo(() => items.length ? curate(walls, items) : samples(walls), [walls, items]);
  const [history, setHistory] = useState<Design[]>([]);
  const [saved, setSaved] = useState<Design[]>([]);
  const [skin, setSkin] = useState("");
  const [border, setBorder] = useState<number | null>(null);
  const [layout, setLayout] = useState("");
  const [notice, setNotice] = useState("");
  const options = useMemo(() => Array.from(new Set(walls.map(w => w.skin))), [walls]);
  const choices = designs.filter(d => (!skin || d.wall.skin.slug === skin)
    && (border === null || d.border === border) && (!layout || d.wall.pattern === layout));
  const current = history[0] ?? designs[0];
  const wall = current?.wall;
  function show(design?: Design) {
    if (!design) return setNotice("Try Auto or unlock the layout for more arrangements.");
    setNotice("");
    if (design !== current) setHistory([design, ...(history.length ? history : [current])].slice(0, 30));
  }
  function restore(design: Design) {
    setSkin("");
    setBorder(null);
    setLayout("");
    show(design);
  }
  const favorite = saved.indexOf(current);
  return <main className={styles.workspace}>
    <section>
      {wall ? <>
        <Stage design={current} photos={sources} />
        <div className={styles.caption} aria-live="polite">
          <em>{wall.name}</em>
          <span>{wall.width / 10} × {wall.height / 10} cm overall</span>
        </div>
        <div className={styles.tools}>
          <button disabled={history.length < 2} onClick={() => {
            setHistory(history.slice(1)); setSkin(""); setBorder(null); setLayout(""); setNotice("");
          }}>↶ Undo</button>
          <button aria-pressed={!!layout} onClick={() => { setLayout(layout ? "" : wall.pattern); setNotice(""); }}>
            {layout ? "Unlock layout" : "Lock layout"}
          </button>
          <button aria-pressed={favorite >= 0} onClick={() => setSaved(favorite >= 0 ?
            saved.filter(d => d !== current) : [...saved, current])}>{favorite >= 0 ? "♥ Saved" : "♡ Save look"}</button>
        </div>
      </> : <div className={styles.scene}><p>{items.length === 1 ? "Choose another photograph" : "No matching layout available"}</p></div>}
    </section>
    <section className={styles.panel}>
      <h1>Wall Sets</h1>
      {controls}
      {wall && <>
        <button className={styles.shuffle} onClick={() => show(nextDesign(choices, history.length ? history.slice(0, 8) : [current]))}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M3 6h2c6 0 7 12 13 12h3m-4-4 4 4-4 4M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-4-4 4 4-4 4"/>
          </svg>Shuffle wall
        </button>
        {notice && <p role="status">{notice}</p>}
        <fieldset><legend>Moulding</legend>
          <div className={styles.swatches}>
            <button aria-pressed={!skin} onClick={() => {
              setSkin("");
              show(designs.find(d => (!layout || layout === d.wall.pattern) && (border === null || d.border === border)));
            }}>Auto</button>
            {options.map(s => {
              const choice = designs.find(d => d.wall.skin === s && (!layout || layout === d.wall.pattern)
                && (border === null || d.border === border));
              return <button key={s.id} aria-label={s.name} title={s.name} disabled={!choice}
                aria-pressed={s.slug === skin} onClick={() => { setSkin(s.slug); show(choice); }}>
                <FrameSwatch skin={s} resolution={120} />
              </button>;
            })}
          </div>
          <p>{wall.skin.name} · {wall.skin.faceWidthMm} mm</p>
        </fieldset>
        <fieldset><legend>White print border · {current.border} mm</legend>
          <div className={styles.row}>{[null, ...borders].map(mm => {
            const choice = designs.find(d => (!skin || d.wall.skin.slug === skin)
              && (!layout || d.wall.pattern === layout) && (mm === null || d.border === mm));
            return <button key={mm ?? "auto"} disabled={!choice} aria-pressed={mm === border}
              onClick={() => { setBorder(mm); show(choice); }}>{mm === null ? "Auto" : mm ? mm + " mm" : "None"}</button>;
          })}</div>
          {current.fit.includes(true) && <p>Extra white space keeps wide or tall photos uncropped.</p>}
        </fieldset>
        {!!saved.length && <fieldset><legend>Saved looks · current photos only</legend>
          <div className={styles.actions}>{saved.map((design, i) =>
            <button key={i} onClick={() => restore(design)}>{i + 1} · {design.wall.name}</button>)}</div>
        </fieldset>}
        <Link href={"/studio?moulding=" + encodeURIComponent(wall.skin.slug)}>Try this moulding in Studio →</Link>
      </>}
    </section>
  </main>;
}
