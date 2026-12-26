import Image from "next/image";
import { resolveComposition } from "@/lib/sets/line";
import type { BagComposition } from "@/lib/store";

interface Props {
  src: string;
  alt: string;
  composition?: BagComposition;
  onError?: () => void;
  onLoad?: (image: HTMLImageElement) => void;
}

/** Fit the entire print opening inside the thumbnail, including landscape prints. */
export default function BagPhoto({ src, alt, composition, onError, onLoad }: Props) {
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
