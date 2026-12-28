import { resume } from "@/lib/set-queue";
import { pendingWall, removeBagItem, type BagItem } from "@/lib/store";
import { BagThumbnail } from "./BagPhoto";

export function SetStatus({ lines, checkout }: { lines: BagItem[]; checkout?: boolean }) {
  const pending = lines.filter(pendingWall);
  if (!pending.length) return null;
  const error = pending.find(l => l.transferStatus === "error" || (l.transferStatus ?? "ready") === "ready");
  const uploading = pending.filter(l => l.transferStatus === "uploading").length;
  return <div role="status" className="text-sm py-2 text-[var(--accent)]">
    {error ? <>Photo preparation paused.{" "}
      {error.transferStatus === "error" && error.transferJobId && <button type="button" className="underline" onClick={() => void resume(error.transferJobId!)}>
        Retry photo upload</button>}
      {checkout && <button type="button" className="underline ml-3" onClick={() => removeBagItem(error.id)}>Remove set</button>}
    </> : uploading ? "Preparing photos (" + (lines.length - uploading) + "/" + lines.length + ")…" : "Verifying prints…"}
  </div>;
}

export default function WallGroup({ first, items, hideStatus }: { first: BagItem; items: BagItem[]; hideStatus?: boolean }) {
  const wall = first.composition!.wall!;
  const lines = items.filter(i => i.composition?.wall?.id === wall.id)
    .sort((a, b) => a.composition!.wall!.slot - b.composition!.wall!.slot);
  return <div className="bg-white border border-black/10 p-4 space-y-3">
    <div className="flex justify-between gap-2">
      <strong>{wall.name} · {lines.length} frames</strong>
      <button type="button" className="text-xs text-[var(--accent)] underline"
        onClick={() => removeBagItem(first.id)}>Remove set</button>
    </div>
    {!hideStatus && <SetStatus lines={lines} />}
    {lines.length !== wall.count && <p role="alert">This set is incomplete. Remove it and arrange your photos again.</p>}
    {lines.map(line => {
      const slot = line.composition!.wall!;
      return <div key={line.id} className="flex gap-3 items-center text-xs">
        <div className="w-12 shrink-0"><BagThumbnail key={line.uploadId} thumbnail src={line.artworkPreviewUrl!}
          composition={line.composition} alt={"Frame " + slot.slot} /></div>
        <div>{slot.slot}. {line.mouldingName}<br/>{line.sizeCode} · {line.orientation}
          <br/>{slot.border} mm border · {slot.fit ? "Fit" : "Crop"}</div>
        <span className="ml-auto">{line.unitPricePkr.toLocaleString("en-US")}</span>
      </div>;
    })}
    <p className="text-right text-sm font-semibold">PKR {lines.reduce((sum, i) => sum + i.unitPricePkr, 0).toLocaleString("en-US")}</p>
  </div>;
}
