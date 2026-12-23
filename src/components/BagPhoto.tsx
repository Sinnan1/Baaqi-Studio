import Image from "next/image";
import { resolvePrintCrop } from "@/lib/crop";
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
  const pixels = composition && resolvePrintCrop(composition, composition, composition.crop).pixels;
  const ratio = composition ? composition.widthMm / composition.heightMm : 1;
  return (
    <span className="relative block overflow-hidden" style={{
      width: `${Math.min(1, ratio) * 100}%`, aspectRatio: ratio,
    }}>
      <Image unoptimized src={src} alt={alt} width={composition?.width ?? 64} height={composition?.height ?? 64}
        onError={onError} onLoad={event => onLoad?.(event.currentTarget)}
        className="absolute max-w-none"
        style={composition && pixels ? {
          width: `${100 * composition.width / pixels.width}%`,
          height: `${100 * composition.height / pixels.height}%`,
          left: `${-100 * pixels.left / pixels.width}%`,
          top: `${-100 * pixels.top / pixels.height}%`,
        } : { width: "100%", height: "100%", objectFit: "cover" }} />
    </span>
  );
}
