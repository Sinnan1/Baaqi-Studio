"use client";

import { useState } from "react";
import { guideIds, purchasedGuide, type GuideItem, type OrderGuide } from "@/lib/sets/purchased";

type Props = {
  code: string;
  items: GuideItem[];
  workshop?: (guide: OrderGuide) => React.ReactNode;
};

export default function OrderGuides({ code, items, workshop }: Props) {
  const [failure, setFailure] = useState("");
  const ids = guideIds(items);
  if (!ids.length) return null;

  async function download(guide: OrderGuide, labels = false) {
    setFailure("");
    try {
      const { guidePdf, labelPdf } = await import("@/lib/sets/hanging-pdf");
      const bytes = await (labels ? labelPdf : guidePdf)(guide.plan, { code, id: guide.id, mounts: guide.mounts });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], {type:"application/pdf"}));
      link.download = code + "-" + guide.id + (labels ? "-labels.pdf" : "-guide.pdf");
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      setFailure("Could not prepare the PDF. Please retry.");
    }
  }

  return <div className="space-y-2 text-sm">
    {ids.map(id => {
      const guide = purchasedGuide(items,id);
      const ref = id.slice(0,8).toUpperCase();
      if (!guide) return <p key={id}>Set {ref} · Incomplete measurements. Contact BAAQI for a guide.</p>;
      return <div className="border-b border-black/10 py-2" key={id}>
        <strong>{guide.plan.name} · {ref}</strong>
        <div className="text-xs">{guide.mounts ? "Workshop-verified hanging points included" : "Frame edges only · measure hangers separately"}</div>
        <div className="flex flex-wrap gap-x-4 text-[var(--accent)]">
          <button type="button" className="min-h-10 underline" onClick={() => download(guide)}>Hanging guide · PDF</button>
          {workshop && <button type="button" className="min-h-10 underline" onClick={() => download(guide,true)}>Frame labels · PDF</button>}
        </div>
        {workshop?.(guide)}
      </div>;
    })}
    {failure && <p role="alert">{failure}</p>}
  </div>;
}
