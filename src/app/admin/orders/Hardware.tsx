"use client";

import { useState } from "react";
import { type OrderGuide, type Mounts, validMounts } from "@/lib/sets/purchased";

function HardwareRow({ guide, index }: { guide: OrderGuide; index: number }) {
  const f = guide.plan.frames[index], previous = guide.mounts?.[index];
  const [kind, setKind] = useState(previous?.kind ?? "");
  return <fieldset className="border-t border-black/10 py-2">
    <legend>Frame {f.number} · {f.w} × {f.h} mm</legend>
    <select name={"kind"+index} required value={kind} onChange={e=>setKind(e.target.value)} className="border p-2">
      <option value="">Select hardware</option>
      <option value="Single">Single hanger</option>
      <option value="Pair">Paired rings</option>
      <option value="Wire">Wire under load</option>
    </select>
    {kind && Array.from({length:kind === "Pair" ? 2 : 1},(_,j) =>
      <div key={j} className="flex flex-wrap gap-2 py-1">
        {(["x","y"] as const).map(axis =>
          <label key={axis}>{j+1} · {axis === "x" ? "From left" : "From top"}
            <input className="block w-28 border p-2" required type="number" step="0.1" min=".1"
              max={(axis === "x" ? f.w : f.h)-.1} name={axis+index+j} defaultValue={previous?.points[j]?.[axis]} />
          </label>)}
      </div>)}
  </fieldset>;
}

export default function Hardware({guide, save, enabled}: {
  guide: OrderGuide; save: (hardware: object) => void; enabled: boolean;
}) {
  const [error,setError] = useState("");
  const revision = guide.items[0].printSnapshot?.hardware?.verifiedAt ?? null;
  if (!enabled) return <p className="text-xs">Verification requires cleared print reviews, verified payment and receipt of all frames.</p>;
  return <details className="text-xs">
    <summary className="cursor-pointer underline">Verify hanging hardware</summary>
    <p className="my-2">Use mm from each outer top-left corner as seen from the front. Enter paired points left to right. Measure wire at its loaded support point.</p>
    <form onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const mounts = guide.plan.frames.map((_,i) => {
        const kind = data.get("kind"+i) as Mounts[number]["kind"];
        return { slot:i+1, kind, points:Array.from({length:kind==="Pair"?2:1},(_,j) =>
          ({x:Number(data.get("x"+i+j)),y:Number(data.get("y"+i+j))})) };
      });
      if (!validMounts(guide.plan,mounts)) return setError("Check point order and frame boundaries.");
      setError("");
      save({ setId:guide.id, revision, confirmed:true, mounts });
    }}>
      {guide.plan.frames.map((f,i)=><HardwareRow key={f.number} guide={guide} index={i}/>)}
      <label className="block"><input required type="checkbox" /> I checked the hardware and test-hung the numbered set at these measurements.</label>
      {error && <p role="alert">{error}</p>}
      <button className="underline min-h-10">Publish verified points</button>
      {revision && <button type="button" className="ml-3 underline" onClick={()=>{
        if (window.confirm("Withdraw these points from future downloads?")) save({setId:guide.id,revision,confirmed:true,mounts:null});
      }}>Withdraw points</button>}
    </form>
  </details>;
}
