"use client";

import { cache } from "@/lib/photo-cache";
import { useQueue } from "@/lib/set-queue";
import WallFit from "./WallFit";
import { dimensions, fits, fitted, type Space } from "@/lib/sets/dimensions";
import SetShop from "./SetShop";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { preload } from "react-dom";
import { useSearchParams } from "next/navigation";
import type { CatalogData } from "@/lib/frames";
import { arrangements, room, type Wall } from "@/lib/sets/layout";
import { loadImage, loadRail, railPreview, paintFrame } from "@/lib/sets/render";
import { readPhoto, type Photo } from "@/lib/sets/analyze";
import { borders, curate, nextDesign, type Design } from "@/lib/sets/curator";
import styles from "./sets.module.css";

type Scene = { wall: Wall; pictures: HTMLCanvasElement[] };

function Stage({ design, photos, onReady, selected, select }: { selected: number; select?: (i: number) => void; design: Design; photos: string[]; onReady: (d: Design) => void }) {
  const { wall, border } = design;
  for (const frame of wall.frames) {
    preload(railPreview((frame.skin ?? wall.skin).railUrl), { as: "image", crossOrigin: "anonymous", fetchPriority: "high" });
  }
  for (const i of design.order) {
    if (photos[i]?.startsWith("/samples/sets/")) preload(photos[i], { as: "image" });
  }
  const canvas = useRef<HTMLCanvasElement>(null);
  const previous = useRef<Scene | null>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stopped = false;
    let animation = 0;
    const urls = design.order.map(i => photos[i % photos.length]);
    const assets = new Map([...new Set(urls)].map(url => [url, loadImage(url)]));
    const skins = wall.frames.map(frame => frame.skin ?? wall.skin);
    const ctx = canvas.current!.getContext("2d")!;
    const first = !previous.current;
    if (first) ctx.clearRect(0, 0, room.width, room.height);
    // On first paint each frame can appear as soon as its own photo is decoded.
    // Later shuffles keep the old composition intact until the transition.
    Promise.all(wall.frames.map(async (frame, i) => {
      const [rail, image] = await Promise.all([loadRail(skins[i].railUrl), assets.get(urls[i])!]);
      if (stopped) return;
      const picture = paintFrame(frame, skins[i], rail, image,
        frame.border ?? border, design.order[i] >= photos.length ? .72 : 0, design.fit[i]);
      if (first) ctx.drawImage(picture, frame.x, frame.y, frame.w, frame.h);
      return picture;
    })).then(results => {
      if (stopped) return;
      setError(false);
      setReady(true);
      const pictures = results.map(picture => picture!);
      const last = previous.current;
      const start = performance.now();
      const instant = !last || last.wall.pattern === wall.pattern && wall.frames.some(f => f.zoom || f.focusX != null || f.focusY != null) || matchMedia("(prefers-reduced-motion: reduce)").matches;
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
          // Crossfade at native proportions when the slot changes orientation.
          const turns = old && next && (old.w > old.h) !== (next.w > next.h);
          if (last && old && t < 1) {
            ctx.globalAlpha = next && !turns ? 1 : 1 - t;
            if (turns) ctx.drawImage(last.pictures[i], old.x, old.y, old.w, old.h);
            else ctx.drawImage(last.pictures[i], x, y, w, h);
          }
          if (next) {
            ctx.globalAlpha = t;
            if (turns) ctx.drawImage(pictures[i], next.x, next.y, next.w, next.h);
            else ctx.drawImage(pictures[i], x, y, w, h);
          }
        }
        if (p < 1) animation = requestAnimationFrame(draw);
        else {
          previous.current = { wall, pictures };
          onReady(design);
        }
      }
      draw(start);
    }).catch(() => { if (!stopped) setError(true); });
    return () => { stopped = true; cancelAnimationFrame(animation); };
  }, [design, wall, photos, border, onReady]);

  return <div className={styles.scene}>
    <canvas ref={canvas} width={room.width} height={room.height} hidden={error}
      style={{ filter: "drop-shadow(1px 3px 2px #27170d66) drop-shadow(2px 6px 6px #29160b38)" }}
      aria-label={wall.frames.length + " " + wall.skin.name + " frames above the console"} role="img" />
    {ready && !error && wall.frames.map((f, i) => {
      const title = f.size.label + " · " + (f.w > f.h ? "Landscape" : f.w === f.h ? "Square" : "Portrait");
      const style = { left: 100*f.x/room.width+"%", top: 100*f.y/room.height+"%", width: 100*f.w/room.width+"%", height: 100*f.h/room.height+"%" };
      return select ?
      <button key={i} className={styles.hit} aria-label={"Edit frame " + (i+1)}
        aria-pressed={selected === i} onClick={() => select(i)} style={style}
        title={title + " · Click to swap photo"} /> :
        <span key={i} className={styles.hit} style={style} title={title} />;
    })}
    {!ready && !error && <p className="sr-only" role="status">Arranging the wall…</p>}
    {error && <p role="alert">Preview unavailable. Try another moulding or shuffle.</p>}
  </div>;
}

type Props = Pick<CatalogData, "skins" | "sizes"> & { photos: string[]; shared?: { layout: string; moulding: string; border: string } };


const counts = [2, 3, 4, 5, 6];
const editions = [
  { name: "The Pair", pattern: "PP", count: 2, finish: "rounded-walnut-brown", border: 15 },
  { name: "The Triptych", pattern: "PPP", count: 3, finish: "woven-gold-tile", border: 10 },
  { name: "The Quartet", pattern: "SS", count: 4, finish: "white-gold-filigree", border: 15 },
  { name: "The Heirloom", pattern: "SPS", count: 5, finish: "rounded-walnut-brown", border: 15 },
  { name: "The Archive", pattern: "SSS", count: 6, finish: "silver-charcoal-filigree", border: 10 },
];
type Edition = typeof editions[number];

function samples(walls: Wall[]): Design[] {
  return walls.flatMap(wall => [15, 0, 10, 25].map((border, i) => ({
    wall, border, score: wall.skin.slug === "rounded-walnut-brown" ? 100 : 98,
    order: wall.frames.map((_, j) => (j + i) % wall.frames.length),
    fit: wall.frames.map(() => false),
  }))).sort((a, b) => b.score - a.score);
}

// Share the manufactured footprint, never the customer's available wall area.
function footprint(wall: Wall) {
  return wall.pattern + "." + wall.width + "x" + wall.height;
}

export function LinkedWall(props: Props) {
  const query = useSearchParams();
  const layout = query.get("layout"), moulding = query.get("moulding"), border = query.get("border");
  const shared = layout && moulding && border ? { layout, moulding, border } : undefined;
  return <WallSets {...props} key={JSON.stringify(shared)} shared={shared} />;
}

type Draft = { items: Photo[]; design: Design; space?: Space };

export default function WallSets(props: Props) {
  const [collection, setCollection] = useState<{ items: Photo[]; restored?: Design; revision: number }>({ items: [], revision: 0 });
  const [draftMessage, setDraftMessage] = useState("");
  const [hasDraft, setHasDraft] = useState(false);
  useEffect(() => {
    let live = true;
    void cache<Draft>("draft").then(d => { if (live) setHasDraft(!!d); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const [space, setSpace] = useState<Space>();
  const [lastSpace, remember] = useState<Space>();
  function measure() {
    try {
      const saved = JSON.parse(localStorage.getItem("baaqi.wall.space") ?? "null");
      if (saved && Number.isFinite(saved.width) && saved.width > 0 && saved.width <= 100000 &&
        (saved.height == null || (Number.isFinite(saved.height) && saved.height > 0 && saved.height <= 100000))) remember(saved);
    } catch { /* Storage is optional. */ }
  }
  const [edition, setEdition] = useState<Edition>();
  const busy = useQueue().phase === "active";
  // Changing editions remounts the workspace. Preserve the strip offset
  // and reveal only the clipped portion without scrolling the page.
  const stripOffset = useRef(0);
  const editionStrip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = editionStrip.current;
    const active = track?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!track || !active || track.scrollWidth <= track.clientWidth) return;
    track.scrollLeft = stripOffset.current;
    const bounds = track.getBoundingClientRect();
    const chip = active.getBoundingClientRect();
    const delta = Math.min(0, chip.left - bounds.left) + Math.max(0, chip.right - bounds.right);
    track.scrollBy({ left: delta, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [edition, collection.revision]);
  const picker = useRef<HTMLInputElement>(null);
  const { items } = collection;
  const sizedLink = !!props.shared?.layout.includes(".");
  const groups = useMemo(() => counts.map(n => props.skins.flatMap(skin =>
    arrangements(skin, props.sizes, n, sizedLink))), [props.skins, props.sizes, sizedLink]);
  const shared = props.shared;
  const initial = shared && groups.flat().find(w => (sizedLink ? footprint(w) : w.pattern) === shared.layout && w.skin.slug === shared.moulding
    && borders.some(b => String(b) === shared.border));
  const [count, setCount] = useState(initial?.frames.length ?? 5);
  const [showShared, setShowShared] = useState(!!initial);
  const walls = groups[(items.length || count) - 2];
  const previewWalls = useMemo(() => edition && !items.length
    ? walls.filter(w => w.pattern === edition.pattern) : walls, [walls, edition, items.length]);
  function update(next: Photo[]) {
    setError("");
    if (next.length && next.length !== edition?.count) setEdition(undefined);
    setShowShared(false);
    setDraftMessage("");
    setCollection({ items: next, revision: collection.revision + 1 });
  }
  async function select(files: File[]) {
    if (!files.length) return;
    const n = items.length + files.length;
    if (edition && !items.length && n !== edition.count) return setError("Select " + edition.count + " photos for " + edition.name + ".");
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

  async function restoreDraft() {
    try {
      const draft = await cache<Draft>("draft");
      if (!draft) throw Error();
      setEdition(undefined);
      setShowShared(false);
      setSpace(draft.space);
      setCollection({ items: draft.items, restored: draft.design, revision: collection.revision + 1 });
      setError("");
    } catch { setError("Could not open the draft on this device."); }
  }
  const controls = (active: number, pick: (photo: number) => void, shuffle: React.ReactNode) => <div className={styles.upload}>
    {!items.length && <fieldset><legend>Set size · {edition ? edition.count + " photos" : "Auto fits your photo count"}</legend>
      <div className={styles.editions} ref={editionStrip} onScroll={event => { stripOffset.current = event.currentTarget.scrollLeft; }}>
        <button disabled={!!progress} aria-pressed={!edition} onClick={() => {
          setShowShared(false); setEdition(undefined); setError("");
        }}>Auto</button>
        {editions.map(e => <button key={e.name}
        disabled={!!progress || !groups[e.count-2].some(w => w.pattern === e.pattern)}
        aria-pressed={edition === e} onClick={() => {
          setShowShared(false); setEdition(e); setCount(e.count); setError("");
        }}>
        <span>{e.count}</span>{e.name}
      </button>)}</div>

    </fieldset>}
    <input ref={picker} type="file" multiple hidden accept="image/jpeg,image/png,image/webp"
      aria-label="Select photos" onChange={event => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        void select(files);
      }} />
    {items.length > 0 && <div className={styles.tray}>
      {items.map((photo, i) => <div key={i} className={styles.thumb}>
        <button disabled={!!progress || items.length < 2} aria-pressed={active === i}
          aria-label={"Edit photo " + (i+1)} onClick={() => pick(i)}
          style={{ backgroundImage: "url(" + photo.src + ")" }}/>
        <button disabled={!!progress} aria-label={"Remove photo " + (i + 1)}
          onClick={() => update(items.filter((_, j) => i !== j))}>×</button>
      </div>)}
    </div>}
    <div className={styles.actions}>
      {items.length < 6 && <button className={styles.choose} disabled={!!progress} onClick={() => picker.current?.click()}>
        {items.length ? "+ Add photos" : edition ? "+ Choose " + edition.count + " photos" : "+ Choose 2–6 photos"}
      </button>}
      {shuffle}
      {!!items.length && <button disabled={!!progress} onClick={() => update([])}>Use samples</button>}
    </div>
    <p className={!progress && !items.length ? styles.formats : undefined} role="status">{progress || (items.length === 1 ? "Add one more photo to curate your wall." :
      items.length ? "Add to Bag uploads photos and temporarily saves them here for retries." : "JPG, PNG or WebP · Up to 30 MB each")}</p>
    {draftMessage && <p role="status">{draftMessage}</p>}
    {hasDraft && <p className="flex gap-4">
      {!items.length && <button disabled={!!progress} className="underline" onClick={restoreDraft}>Open saved wall</button>}
      <button className="underline" onClick={async () => {
        try { await cache("draft", null); setHasDraft(false); setDraftMessage(""); }
        catch { setError("Could not delete the saved wall."); }
      }}>Delete saved wall</button>
    </p>}
    {error && <p role="alert">{error}</p>}
  </div>;

  return <Workspace restored={collection.restored} saveDraft={async design => {
    try {
      await cache<Draft>("draft", { items, design, space });
      setHasDraft(true); setDraftMessage("Wall saved on this device.");
      setError("");
    } catch { setError("Could not save photos. Check available browser storage."); }
  }} hasDraft={hasDraft} lastSpace={lastSpace} measure={measure} space={space} setSpace={next => {
    setSpace(next);
    remember(next);
    try {
      if (next) localStorage.setItem("baaqi.wall.space", JSON.stringify(next));
      else localStorage.removeItem("baaqi.wall.space");
    } catch { /* Keep the constraint in memory. */ }
  }} count={items.length || count} shared={showShared ? shared : undefined} pickerButton={<button className={styles.buy} disabled={!!progress} onClick={() => picker.current?.click()}><span className="hidden md:inline">Choose {edition?.count ?? "2–6"} Photos to Order</span><span className="md:hidden">Choose Photos</span></button>}
    key={String(showShared) + collection.revision + "-" + count + "-" + edition?.name} edition={edition}
    busy={busy} reading={!!progress} skins={props.skins} sizes={props.sizes} walls={previewWalls ?? []}
    items={items} photos={props.photos} controls={controls} />;
}

function Workspace({ restored, saveDraft, hasDraft, lastSpace, measure, space, setSpace, count, shared, pickerButton, walls, items, photos, controls, edition, busy, reading, sizes, skins }: Pick<Props,"sizes"|"skins"|"shared"> & {
  restored?: Design; saveDraft: (design: Design) => Promise<void>; hasDraft: boolean;
  lastSpace?: Space; measure: () => void; space?: Space; setSpace: (value?: Space) => void; count: number;
  pickerButton: React.ReactNode;
  edition?: Edition; busy: boolean; reading: boolean;
  walls: Wall[]; items: Photo[]; photos: string[]; controls: (active: number, pick: (photo: number) => void, shuffle: React.ReactNode) => React.ReactNode;
}) {
  const sources = useMemo(() => items.length ? items.map(p => p.src) : photos, [items, photos]);
  const [measuring, setMeasuring] = useState(false);
  const expanded = !!space || measuring;
  const candidates = useMemo(() => {
    if (!expanded || count < 2) return [];
    const variants = skins.flatMap(s => arrangements(s, sizes, count, true))
      .filter(w => items.length || !edition || w.pattern === edition.pattern);
    return items.length ? curate(variants, items) : samples(variants);
  }, [expanded, count, skins, sizes, items, edition]);
  const standard = useMemo(() => items.length ? curate(walls, items) : samples(walls), [walls, items]);
  const designs = useMemo(() => space ? fitted(candidates, space) : standard, [space, candidates, standard]);
  const [selected, select] = useState(-1);
  const [history, setHistory] = useState<Design[]>(restored ? [restored] : []);
  const [saved, setSaved] = useState<Design[]>([]);
  const [skin, setSkin] = useState(shared?.moulding ?? "");
  const [border, setBorder] = useState<number | null>(shared ? Number(shared.border) : null);
  const [layout, setLayout] = useState("");
  const [notice, setNotice] = useState("");
  const options = useMemo(() => Array.from(new Set(designs.map(d => d.wall.skin))), [designs]);
  const choices = designs.filter(d => (!skin || d.wall.skin.slug === skin)
    && (border === null || d.border === border) && (!layout || d.wall.pattern === layout));
  const [rendered, setRendered] = useState<Design>();
  const preset = edition && designs.filter(d => d.wall.pattern === edition.pattern && d.border === edition.border);
  const linked = shared && designs.find(d => (d.wall.pattern === shared.layout || footprint(d.wall) === shared.layout) && d.wall.skin.slug === shared.moulding && String(d.border) === shared.border);
  useEffect(() => {
    if (!items.length && !history.length && !space) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [items.length, history.length, space]);

  const current = history[0] ?? linked ?? preset?.find(d => d.wall.skin.slug === edition?.finish) ?? preset?.[0] ?? designs[0];
  const wall = current?.wall;
  function show(design?: Design) {
    if (design && !fits(design.wall, space)) return setNotice("This look exceeds your wall dimensions.");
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
  const strip = useRef<HTMLDivElement>(null);
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 2200);
    return () => clearTimeout(timer);
  }, [feedback]);
  async function share() {
    const url = new URL("/sets", window.location.origin);
    url.search = new URLSearchParams({ layout: space || shared?.layout.includes(".") ? footprint(wall) : wall.pattern, moulding: wall.skin.slug, border: String(current.border) }).toString();
    try {
      await navigator.clipboard.writeText(url.href);
      setFeedback("Link copied");
    } catch {
      window.prompt("Copy this sample wall link", url.href);
    }
  }
  function applySpace(next?: Space, preview?: Design) {
    setSpace(next);
    setMeasuring(false);
    setHistory(preview ? [preview] : []);
    if (preview !== current) {
      setSkin(""); setBorder(null); setLayout(""); select(-1);
    }
    setNotice("");
  }
  const fitButton = <button className={styles.fitWall} disabled={reading} onClick={() => { measure(); setMeasuring(true); }}>
    {space ? (wall ? "Fits " : "Wall ") + dimensions(space) + " · Edit" : "Fit my wall"}
  </button>;
  const favorite = saved.indexOf(current);
  return <main className={styles.workspace} data-photos={items.length || undefined} data-editing={selected >= 0 || undefined} inert={busy} aria-busy={busy}>
    <section>
      {wall ? <>
        <Stage selected={selected} select={items.length ? select : undefined} design={current} photos={sources} onReady={setRendered} />
        <div className={styles.wallBar}>
        <div className={styles.caption} aria-live="polite">
          <em>{wall.name}</em>
          <span>{dimensions(wall)} overall</span>
          {fitButton}
        </div>
        <div className={styles.tools}>
          <button disabled={history.length < 2} onClick={() => {
            setHistory(history.slice(1)); setSkin(""); setBorder(null); setLayout(""); setNotice("");
          }}>↶ Undo</button>
          <button aria-pressed={!!layout} onClick={() => { setLayout(layout ? "" : wall.pattern); setNotice(""); }}>
            {layout ? "Unlock layout" : "Lock arrangement only"}
          </button>
          <button aria-pressed={favorite >= 0} onClick={() => setSaved(favorite >= 0 ?
            saved.filter(d => d !== current) : [...saved, current])}>{favorite >= 0 ? "♥ Saved" : "♡ Save look"}</button>
          <button onClick={share} aria-live="polite" title="Share layout, base moulding and border with sample photos">{feedback || "Share look"}</button>
        </div>
        </div>
      </> : <>
        <div className={styles.scene}><p>{items.length === 1 ? "Choose another photograph" : space ? "No layout fits. Edit your wall or try fewer frames." : "No matching layout available"}</p></div>
        {space && fitButton}
      </>}
    </section>
    <section className={styles.panel}>
      <div className={styles.heading}>
        <h1>Wall Sets</h1>
        <select aria-label="Saved looks" value="" disabled={!saved.length}
          onChange={event => {
            select(-1);
            restore(saved[Number(event.target.value)]);
          }}>
          <option value="" disabled>Saved looks ({saved.length})</option>
          {!!saved.length && <optgroup label="Current photos only">
            {saved.map((design, i) =>
              <option key={i} value={i} disabled={!fits(design.wall, space)}>{i + 1} · {design.wall.name}</option>)}
          </optgroup>}
        </select>
      </div>
      {controls(current?.order[selected] ?? -1, photo => select(current?.order.indexOf(photo) ?? -1), wall && selected < 0 && <button className={styles.shuffle} onClick={() => show(nextDesign(choices, history.length ? history.slice(0, 8) : [current]))}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M3 6h2c6 0 7 12 13 12h3m-4-4 4 4-4 4M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-4-4 4 4-4 4"/>
          </svg>Shuffle wall
        </button>)}
      {wall && <>

        {selected < 0 && <>

        {notice && <p role="status">{notice}</p>}
        <fieldset><legend>Moulding</legend>
          <div className={styles.strip}>
            <button className={styles.auto} aria-pressed={!skin} onClick={() => {
              setSkin("");
              show(designs.find(d => (!layout || layout === d.wall.pattern) && (border === null || d.border === border)));
            }}>Auto</button>
          <button aria-label="Previous mouldings" onClick={() => strip.current?.scrollBy({ left: -220, behavior: "smooth" })}>‹</button>
          <div className={styles.swatches} ref={strip}>
            {options.map(s => {
              const choice = designs.find(d => d.wall.skin === s && (!layout || layout === d.wall.pattern)
                && (border === null || d.border === border));
              return <button key={s.id} aria-label={s.name} title={s.name} disabled={!choice}
                aria-pressed={s.slug === skin} onClick={() => { setSkin(s.slug); show(choice); }}>
                <WallSwatch source={s.railUrl} filter={s.filterCss} />
              </button>;
            })}
          </div>
          <button aria-label="Next mouldings" onClick={() => strip.current?.scrollBy({ left: 220, behavior: "smooth" })}>›</button>
          </div>
          <p>{wall.frames.some(f => f.skin) ? "Custom finishes · Base " : ""}{wall.skin.name} · {wall.skin.faceWidthMm} mm</p>
        </fieldset>
        <fieldset><legend>White print border · {wall.frames.some(f => f.border != null) ? "Custom" : current.border + " mm"}</legend>
          <div className={styles.row}>{[null, ...borders].map(mm => {
            const choice = designs.find(d => (!skin || d.wall.skin.slug === skin)
              && (!layout || d.wall.pattern === layout) && (mm === null || d.border === mm));
            return <button key={mm ?? "auto"} disabled={!choice} aria-pressed={mm === border}
              onClick={() => { setBorder(mm); show(choice); }}>{mm === null ? "Auto" : mm ? mm + " mm" : "None"}</button>;
          })}</div>

        </fieldset>
        </>}
        {!!items.length && <p className="text-xs">
          <button disabled={reading} className="underline" onClick={async () => {
            await saveDraft(current);
          }}>{hasDraft ? "Replace saved wall" : "Save draft"} including photos on this device</button>
        </p>}
        <SetShop space={space} pickerButton={pickerButton} selected={selected} select={select} design={current} items={items} busy={busy}
          ready={!reading && rendered === current} sizes={sizes} skins={skins} change={show} />
        <Link prefetch={false} href={"/studio?moulding=" + encodeURIComponent(wall.skin.slug)}>Try this moulding in Studio →</Link>
      </>}
    </section>
    {measuring && <WallFit lastSpace={lastSpace} current={current} space={space} candidates={candidates} close={() => setMeasuring(false)} apply={applySpace} />}
  </main>;
}

// The corner texture contains the first three rail widths, enough for both arms.
function WallSwatch({ source, filter }: { source: string; filter: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let disposed = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void loadRail(source, true).then(img => {
        if (disposed) return;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, 120, 120);
        for (const vertical of [false, true]) {
          ctx.save();
          if (vertical) ctx.transform(0, 1, 1, 0, 0, 0);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(120, 0);
          ctx.lineTo(120, 43);
          ctx.lineTo(43, 43);
          ctx.closePath();
          ctx.clip();
          ctx.filter = filter;
          const width = 43 * img.width / img.height;
          for (let x = 0; x < 120; x += width) ctx.drawImage(img, x, 0, width + .5, 43);
          ctx.restore();
        }
      }).catch(() => { /* The labelled button remains available. */ });
    });
    observer.observe(canvas);
    return () => { disposed = true; observer.disconnect(); };
  }, [source, filter]);
  return <canvas ref={ref} width={120} height={120} aria-hidden="true" />;
}
