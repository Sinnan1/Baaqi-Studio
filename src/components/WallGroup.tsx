import { removeBagItem, type BagItem } from "@/lib/store";
import { BagThumbnail } from "./BagPhoto";

export default function WallGroup({ first, items }: { first: BagItem; items: BagItem[] }) {
  const wall = first.composition!.wall!;
  const lines = items.filter(i => i.composition?.wall?.id === wall.id)
    .sort((a, b) => a.composition!.wall!.slot - b.composition!.wall!.slot);
  return <div className="bg-white border border-black/10 p-4 space-y-3">
    <div className="flex justify-between gap-2">
      <strong>{wall.name} · {lines.length} frames</strong>
      <button type="button" className="text-xs text-[var(--accent)] underline"
        onClick={() => removeBagItem(first.id)}>Remove set</button>
    </div>
    {lines.length !== wall.count && <p role="alert">This set is incomplete. Remove it and arrange your photos again.</p>}
    {lines.map(line => {
      const slot = line.composition!.wall!;
      return <div key={line.id} className="flex gap-3 items-center text-xs">
        <div className="w-12 shrink-0"><BagThumbnail src={line.artworkPreviewUrl!}
          composition={line.composition} alt={"Frame " + slot.slot} /></div>
        <div>{slot.slot}. {line.mouldingName}<br/>{line.sizeCode} · {line.orientation}
          <br/>{slot.border} mm border · {slot.fit ? "Fit" : "Crop"}</div>
        <span className="ml-auto">{line.unitPricePkr.toLocaleString("en-US")}</span>
      </div>;
    })}
    <p className="text-right text-sm font-semibold">PKR {lines.reduce((sum, i) => sum + i.unitPricePkr, 0).toLocaleString("en-US")}</p>
  </div>;
}
