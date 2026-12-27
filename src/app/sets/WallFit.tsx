"use client";

import { useEffect, useRef, useState } from "react";
import { priceOf } from "@/lib/sets/shop";
import { fits, fitted, hangingPlan, units, type Space, type Unit } from "@/lib/sets/dimensions";
import type { Design } from "@/lib/sets/curator";
import styles from "./fit.module.css";

type Props = {
  lastSpace?: Space;
  current?: Design;
  space?: Space;
  candidates: Design[];
  close: () => void;
  apply: (space?: Space, design?: Design) => void;
};

export default function WallFit({ lastSpace, current, space, candidates, close, apply }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [unit, setUnit] = useState<Unit>("cm");
  const [width, setWidth] = useState(space?.width);
  const [height, setHeight] = useState(space?.height);
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const invalid = (width != null && !(width > 0 && width <= 100000)) ||
    (height != null && !(height > 0 && height <= 100000)) || (height != null && !width);
  const draft = width && !invalid ? { width, height } : undefined;
  const ranked = draft ? fitted(candidates, draft) : [];
  const measure = (mm: number) => Number((mm / units[unit]).toFixed(2));
  const dimensions = (s: Space) => measure(s.width) + (s.height ? " × " + measure(s.height) : "") + " " + unit;
  const finishes = (d: Design) => [...new Set(d.wall.frames.map(f => (f.skin ?? d.wall.skin).name))].join(", ");
  const total = (d: Design) => d.wall.frames.reduce((sum, f) => sum + priceOf(d, f), 0);
  const keep = current && fits(current.wall, draft);
  const preview = invalid ? undefined : keep ? current :
    ranked.find(d => d.wall.pattern === current?.wall.pattern && d.wall.skin === current.wall.skin && d.border === current.border)
    ?? ranked[0];
  const plan = preview && hangingPlan(preview.wall, draft);
  const closest = !preview && draft && candidates.reduce<Design | undefined>((best, d) => {
    const cost = (v: Design) => Math.max(0, v.wall.width - draft.width) + Math.max(0, v.wall.height - (draft.height ?? Infinity));
    return !best || cost(d) < cost(best) ? d : best;
  }, undefined);

  async function download() {
    if (!plan) return;
    setExporting(true);
    setFailed(false);
    try {
      const { guidePdf } = await import("@/lib/sets/hanging-pdf");
      const bytes = await guidePdf(plan);
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "BAAQI-" + plan.name.replaceAll(" ", "-") + "-guide.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
  }

  function field(label: string, value: number | undefined, change: (value?: number) => void) {
    return <label>{label}
      <input type="number" inputMode="decimal" min="0" step="any"
        value={value == null ? "" : Number((value / units[unit]).toFixed(5))}
        onChange={e => change(e.target.value === "" ? undefined : Math.round(e.target.valueAsNumber * units[unit] * 1000) / 1000)} />
    </label>;
  }
  return <dialog ref={dialog} className={styles.sheet} aria-labelledby="fit-title" onCancel={close}>
    <div className={styles.head}>
      <h2 id="fit-title">Fit my wall</h2>
      <button aria-label="Close wall settings" onClick={close}>×</button>
    </div>
    <p>Measure the clear space above your furniture. The room preview stays at its original scale.</p>
    <div className={styles.inputs}>
      {field("Width", width, setWidth)}
      {field("Height (optional)", height, setHeight)}
      <label>Unit<select aria-label="Unit" value={unit} onChange={e => setUnit(e.target.value as Unit)}>
        {Object.keys(units).map(u => <option key={u}>{u}</option>)}
      </select></label>
    </div>
    <div className={styles.quick}>
      {[900,1200,1500,2000].map(mm => <button key={mm} aria-pressed={width === mm} onClick={() => setWidth(mm)}>
        {Number((mm / units[unit]).toFixed(2))} {unit}
      </button>)}
    </div>
    {!space && lastSpace && <button className={styles.download} onClick={() => { setWidth(lastSpace.width); setHeight(lastSpace.height); }}>Use last wall · {dimensions(lastSpace)}</button>}
    {invalid ? <p role="alert">Enter a positive width and optional height up to 100 m.</p> : plan ? <>
      <div className={styles.summary} aria-live="polite"><strong>{plan.name}</strong>{dimensions(plan)} overall</div>
      {!keep && <p>New arrangement suggested. Applying replaces the current frame edits.</p>}
      {!keep && current && preview && <p aria-live="polite">
        {finishes(current)} → {finishes(preview)}<br />
        Set total PKR {total(current).toLocaleString("en-US")} → PKR {total(preview).toLocaleString("en-US")}
        {" "}({(total(preview) - total(current)).toLocaleString("en-US", { signDisplay: "exceptZero" })} PKR)
      </p>}
      <svg className={styles.diagram} role="img" aria-label="Numbered hanging diagram" viewBox={`0 0 ${plan.width} ${plan.height}`}>
        {plan.frames.map(f => <g key={f.number}>
          <rect x={f.x+2} y={f.y+2} width={f.w-4} height={f.h-4} stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" fill="#f0eae1"/>
          <text x={f.x+f.w/2} y={f.y+f.h/2} fontSize={Math.min(f.w*.38,f.h*.38,Math.max(plan.height/10,plan.width/24))} textAnchor="middle" dominantBaseline="central">{f.number}</text>
        </g>)}
      </svg>
      {plan.side != null && <p>Centred · {measure(plan.side)} {unit} each side{plan.above != null && " · " + measure(plan.above) + " " + unit + " above and below"}</p>}
      <details><summary>Hanging guide · frame edges in {unit}</summary>
        <p>Measure from the arrangement’s top-left corner. Check actual hangers before drilling.</p>
        <table><thead><tr><th>Slot</th><th>Outer W × H</th><th>Left</th><th>Top</th></tr></thead>
          <tbody>{plan.frames.map(f => <tr key={f.number}><td>{f.number}</td><td>{measure(f.w)} × {measure(f.h)}</td><td>{measure(f.x)}</td><td>{measure(f.y)}</td></tr>)}</tbody>
        </table>
      </details>
      <button className={styles.download} disabled={exporting} onClick={download}>{exporting ? "Preparing…" : "Download hanging guide · PDF"}</button>
      {failed && <p role="alert">Could not prepare the guide. Please try again.</p>}
    </> : <p role="status">No matching layout fits. {closest ? "Try at least " + dimensions(closest.wall) + " or fewer frames." : "Try another set size or reset your wall."}</p>}
    <div className={styles.footer}>
      <button onClick={() => apply()}>Reset</button>
      <button disabled={!draft || !preview} onClick={() => apply(draft, preview)}>Apply dimensions</button>
    </div>
  </dialog>;
}
