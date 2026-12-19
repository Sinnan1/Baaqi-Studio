import Link from "next/link";
import { DEFAULT_FRAME_SKINS, FRAME_SIZES, SAMPLE_ARTWORKS } from "@/lib/frames";
import FrameCanvas from "@/components/FrameCanvas";

export default function HomePage() {
  const heroSkin = DEFAULT_FRAME_SKINS[0];
  const heroSize = FRAME_SIZES[1]; // 8x10

  return (
    <div className="min-h-screen bg-[#f6f5f1] text-[#141413]">
      {/* Minimal top bar */}
      <header className="flex items-center justify-between px-6 md:px-12 py-6 font-sans-ui text-sm">
        <Link href="/" className="font-semibold tracking-[0.14em] uppercase">
          Frame Atelier
        </Link>
        <nav className="flex items-center gap-7">
          <Link href="/studio" className="hover:text-[#8f6b29] transition-colors">
            Studio
          </Link>
          <Link
            href="/admin/skins"
            className="hover:text-[#8f6b29] transition-colors"
          >
            Skin Maker
          </Link>
          <Link
            href="/studio"
            className="border-b border-[#141413] pb-0.5 font-medium"
          >
            Frame a Print
          </Link>
        </nav>
      </header>

      {/* Hero Split */}
      <main className="grid grid-cols-1 lg:grid-cols-12 min-h-[calc(100vh-80px)] items-center px-6 md:px-12 pb-16 gap-12">
        <div className="lg:col-span-6 space-y-7">
          <p className="font-sans-ui text-xs tracking-[0.18em] uppercase text-[#5b564e]">
            Lahore · Nationwide Pakistan
          </p>
          <h1 className="text-[clamp(3.6rem,7.8vw,6.8rem)] leading-[0.86] tracking-[-0.04em] font-bold">
            Heirloom
            <br />
            <span className="text-[#6a6357] font-medium">Framing.</span>
          </h1>
          <p className="text-xl md:text-2xl leading-snug max-w-[38ch] text-[#2a2824]">
            Ornate front-glass mouldings and 6-color Epson L18050 archival dye
            prints, assembled to the millimeter in Lahore.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2 font-sans-ui">
            <Link
              href="/studio"
              className="px-7 py-3.5 bg-[#141413] text-[#f6f5f1] text-sm font-medium tracking-wide hover:bg-[#2a2824] transition-colors"
            >
              Open Live Studio
            </Link>
            <Link
              href="/admin/skins"
              className="px-7 py-3.5 bg-[#e8e5dc] text-[#141413] text-sm font-medium tracking-wide hover:bg-[#ddd8cc] transition-colors"
            >
              Add a Frame Skin
            </Link>
          </div>
          <div className="pt-6 grid grid-cols-3 gap-6 max-w-md font-sans-ui text-xs text-[#5b564e]">
            <div>
              <p className="text-[#141413] font-semibold text-sm">A3 &amp; Below</p>
              <p className="mt-1">5×7, 8×10, A4, A3</p>
            </div>
            <div>
              <p className="text-[#141413] font-semibold text-sm">360 DPI sRGB</p>
              <p className="mt-1">Borderless L18050</p>
            </div>
            <div>
              <p className="text-[#141413] font-semibold text-sm">Prepaid Only</p>
              <p className="mt-1">Safepay &amp; Raast</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 flex flex-col items-center justify-center">
          <div className="w-full max-w-[560px] flex items-center justify-center bg-[#ece9e0] p-6 md:p-10">
            <FrameCanvas
              skin={heroSkin}
              size={heroSize}
              orientation="portrait"
              mode="framed"
              artworkSrc={SAMPLE_ARTWORKS[0].src}
              showDepthLight
              showGlassSheen
            />
          </div>
          <p className="mt-4 font-sans-ui text-xs text-[#5b564e] tracking-wide">
            Move your cursor across the frame — live depth-mapped gold relief on{" "}
            <strong className="text-[#141413]">{heroSkin.name}</strong>
          </p>
        </div>
      </main>
    </div>
  );
}
