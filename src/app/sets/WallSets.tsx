"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import FrameSwatch from "@/components/FrameSwatch";
import type { CatalogData } from "@/lib/frames";
import { compose, editions, room, type Wall } from "@/lib/sets/layout";
import { loadImage, paintFrame } from "@/lib/sets/render";
import styles from "./sets.module.css";

type Scene = { wall: Wall; pictures: HTMLCanvasElement[] };

function Stage({ wall, photos, turn, border }: { wall: Wall; photos: string[]; turn: number; border: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const previous = useRef<Scene | null>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stopped = false;
    let animation = 0;
    const urls = wall.frames.map((_, i) => photos[(i + turn) % photos.length]);
    const assets = new Map([...new Set(urls)].map(url => [url, loadImage(url)]));
    Promise.all([loadImage(wall.skin.railUrl), ...urls.map(url => assets.get(url)!)]).then(([rail, ...images]) => {
      if (stopped) return;
      setError(false);
      setReady(true);
      const ctx = canvas.current!.getContext("2d")!;
      const pictures = wall.frames.map((frame, i) => paintFrame(frame, wall.skin, rail, images[i],
        border, i >= photos.length ? .72 : 0));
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
  }, [wall, photos, turn, border]);

  return <div className={styles.scene}>
    <canvas ref={canvas} width={room.width} height={room.height} hidden={error}
      style={{ filter: "drop-shadow(1px 3px 2px #27170d66) drop-shadow(2px 6px 6px #29160b38)" }}
      aria-label={wall.frames.length + " " + wall.skin.name + " frames above the console"} role="img" />
    {!ready && !error && <p role="status">Arranging the wall…</p>}
    {error && <p role="alert">Preview unavailable. Try another moulding or shuffle.</p>}
  </div>;
}

type Props = Pick<CatalogData, "skins" | "sizes"> & { photos: string[] };

export default function WallSets({ skins, sizes, photos }: Props) {
  const [count, setCount] = useState(5);
  const [turn, setTurn] = useState(0);
  const [slug, setSlug] = useState("rounded-walnut-brown");
  const [border, setBorder] = useState(15);
  const layouts = useMemo(() => editions.map((_, i) => skins.flatMap(skin => {
    const wall = compose(skin, sizes, i + 2, !!(turn % 2));
    return wall ? [wall] : [];
  })), [skins, sizes, turn]);
  const options = layouts[count - 2].length ? layouts[count - 2] : layouts.find(group => group.length) ?? [];
  if (!options.length) return <main className="p-12">No wall sets available. <Link href="/frames">Browse frames</Link></main>;
  const wall = options.find(item => item.skin.slug === slug) ?? options[0];
  const current = wall.frames.length;
  const index = options.indexOf(wall);
  function shuffle() {
    const others = options.filter((_, i) => i !== index);
    const next = others[Math.floor(Math.random() * others.length)];
    if (next) setSlug(next.skin.slug);
    setTurn(value => value + 1);
  }
  return <main className={styles.workspace}>
    <section>
      <Stage wall={wall} turn={turn} photos={photos} border={border} />
      <div className={styles.caption} aria-live="polite">
        <em>{editions[current - 2]}</em>
        <span>{wall.width / 10} × {wall.height / 10} cm overall</span>
      </div>
    </section>
    <section className={styles.panel}>
      <h1>Wall Sets</h1>
      <p>Explore arrangements with sample artwork on our 2.4 metre wall.</p>
      <fieldset><legend>Frames</legend>
        <div className={styles.row}>{layouts.map((group, i) =>
          <button key={i} disabled={!group.length} aria-pressed={current === i + 2}
            onClick={() => setCount(i + 2)}>{i + 2}</button>)}</div>
      </fieldset>
      <fieldset><legend>Moulding</legend>
        <div className={styles.swatches}>{options.map(({ skin }) =>
          <button key={skin.id} aria-label={skin.name} title={skin.name} aria-pressed={skin === wall.skin}
            onClick={() => setSlug(skin.slug)}><FrameSwatch skin={skin} resolution={120} /></button>)}</div>
        <p>{wall.skin.name} · {wall.skin.faceWidthMm} mm</p>
      </fieldset>
      <fieldset><legend>White print border</legend>
        <div className={styles.row}>{[0, 10, 15, 25].map(mm =>
          <button key={mm} aria-pressed={mm === border} onClick={() => setBorder(mm)}>
            {mm ? mm + " mm" : "None"}</button>)}</div>
      </fieldset>
      <button className={styles.shuffle} onClick={shuffle}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M3 6h2c6 0 7 12 13 12h3m-4-4 4 4-4 4M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-4-4 4 4-4 4"/>
        </svg>Shuffle wall
      </button>
      <Link href={"/studio?moulding=" + encodeURIComponent(wall.skin.slug)}>Try this moulding in Studio →</Link>
    </section>
  </main>;
}
