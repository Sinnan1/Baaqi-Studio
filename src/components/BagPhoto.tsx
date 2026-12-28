"use client";

import { useState } from "react";
import Image from "next/image";
import { resolveComposition } from "@/lib/sets/line";
import type { BagComposition } from "@/lib/store";

interface Props {
  src: string;
  alt: string;
  thumbnail?: boolean;
  composition?: BagComposition;
  onError?: () => void;
  onLoad?: (image: HTMLImageElement) => void;
}

/** Fit the entire print opening inside the thumbnail, including landscape prints. */
export default function BagPhoto({ src, thumbnail, alt, composition, onError, onLoad }: Props) {
  if (thumbnail && /^\/api\/uploads\/[^/]+\/preview(?:\?|$)/.test(src)) {
    const url = new URL(src, "https://localhost");
    url.searchParams.set("variant", "thumb");
    src = url.pathname + url.search;
  }
  const pixels = composition && resolveComposition(composition).pixels;
  const ratio = composition ? composition.widthMm / composition.heightMm : 1;
  const border = composition?.wall?.border ?? 0;
  const x = composition ? 100 * border / composition.widthMm : 0;
  const y = composition ? 100 * border / composition.heightMm : 0;
  return (
    <span className="relative block overflow-hidden" style={{
      width: `${Math.min(1, ratio) * 100}%`, aspectRatio: ratio, background: "white",
    }}>
      <span className="absolute overflow-hidden" style={{ inset: y + "% " + x + "%" }}>
      <Image unoptimized src={src} alt={alt} width={composition?.width ?? 64} height={composition?.height ?? 64}
        onError={onError} onLoad={event => onLoad?.(event.currentTarget)}
        className="absolute max-w-none"
        style={composition?.wall?.fit ? { width: "100%", height: "100%", objectFit: "contain" } : composition && pixels ? {
          width: `${100 * composition.width / pixels.width}%`,
          height: `${100 * composition.height / pixels.height}%`,
          left: `${-100 * pixels.left / pixels.width}%`,
          top: `${-100 * pixels.top / pixels.height}%`,
        } : { width: "100%", height: "100%", objectFit: "cover" }} />
      </span>
    </span>
  );
}

export function BagThumbnail(props: Props) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  if (state === "failed") return (
    <button type="button" className="block text-[10px] leading-tight underline"
      aria-label={"Retry preview for " + props.alt} onClick={() => setState("loading")}>
      Failed. Retry
    </button>
  );
  return <div className="relative flex w-full items-center justify-center">
    <BagPhoto {...props} onError={() => {
      setState("failed");
      props.onError?.();
    }} onLoad={image => {
      setState("ready");
      props.onLoad?.(image);
    }} />
    {state === "loading" && <span className="absolute bg-white text-[10px]" role="status">Loading...</span>}
  </div>;
}
