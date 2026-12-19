import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import HomeShowcase from "@/components/HomeShowcase";
import FrameSwatch from "@/components/FrameSwatch";
import { DEFAULT_FRAME_SKINS, SAMPLE_ARTWORKS } from "@/lib/frames";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#f6f5f1] text-[#141413]">
      <SiteHeader variant="overlay" />

      {/* 1. MONUMENTAL TWO-INK HERO */}
      <section className="min-h-[78svh] md:min-h-[100svh] bg-[#e5e2da] flex flex-col justify-center md:justify-between gap-10 md:gap-0 px-6 md:px-12 pt-24 pb-12">
        <div className="mt-6 md:mt-12">
          <h1 className="text-[clamp(4.4rem,15.5vw,13.5rem)] font-bold leading-[0.82] tracking-[-0.045em] select-none">
            <span className="block text-[#5f594f]">Frame</span>
            <span className="block text-[#141413]">Atelier</span>
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 items-end gap-8 pt-12">
          <div className="lg:col-span-6">
            <Link
              href="/studio"
              className="inline-flex items-center gap-3 font-sans-ui text-sm font-medium bg-[#141413] text-[#f6f5f1] px-7 py-3.5 tracking-wide hover:bg-[#2a2824] transition-colors"
            >
              Enter the Studio
            </Link>
          </div>
          <div className="lg:col-span-6 lg:text-right">
            <p className="text-lg md:text-2xl leading-snug text-[#141413] max-w-[34ch] lg:ml-auto">
              Bespoke ornate front-glass frames and 6-color archival prints,
              crafted in Lahore and shipped nationwide across Pakistan.
            </p>
          </div>
        </div>
      </section>

      {/* 2. LIVE INTERACTIVE SHOWCASE */}
      <HomeShowcase />

      {/* 3. CURATED COLLECTION (prints & mouldings) */}
      <section
        id="collection"
        className="bg-[#f6f5f1] px-6 md:px-12 py-24 md:py-32 space-y-14"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 items-end gap-6">
          <h2 className="md:col-span-7 text-[clamp(2.8rem,6vw,5.2rem)] leading-[0.92] font-bold tracking-[-0.03em]">
            Heirloom Glass
          </h2>
          <p className="md:col-span-5 text-base md:text-lg text-[#4e4a42] leading-relaxed">
            Eight launch finishes sculpted for bridal portraits, nikah
            keepsakes, and warm Pakistani interiors. Order framed with your
            photo or empty with front glass.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {DEFAULT_FRAME_SKINS.map((m, idx) => (
            <Link
              key={m.id}
              href={`/studio?moulding=${m.slug}`}
              className="group block space-y-3"
            >
              <div className="aspect-square bg-[#ece9e0] p-6 overflow-hidden flex items-center justify-center">
                <FrameSwatch
                  skin={m}
                  resolution={280}
                  pad={20}
                  thick={78}
                  className="transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="font-sans-ui flex items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#141413] group-hover:text-[#8f6b29] transition-colors">
                    {m.name}
                  </h3>
                  <p className="text-xs text-[#5b564e] mt-0.5">
                    {m.faceWidthMm} mm · {idx % 2 === 0 ? "5×7 to A3" : "A3 & Below"}
                  </p>
                </div>
                <span className="text-xs text-[#5b564e] whitespace-nowrap">
                  From PKR 2,400
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. LAHORE CRAFT / PROCESS */}
      <section
        id="craft"
        className="bg-[#e5e2da] px-6 md:px-12 py-24 md:py-32 space-y-16"
      >
        <div className="max-w-2xl space-y-4">
          <h2 className="text-[clamp(2.5rem,5vw,4.2rem)] leading-[0.95] font-bold tracking-[-0.03em]">
            From photo to wall, finished in Lahore.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          <article className="space-y-5">
            <div className="aspect-[4/3] overflow-hidden bg-[#d8d3c8]">
              <img
                src={SAMPLE_ARTWORKS[0].src}
                alt="High-resolution archival artwork prepared for printing"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-bold">On the first hour</h3>
              <p className="font-sans-ui text-sm leading-relaxed text-[#3d3a34]">
                Upload your portrait or choose an empty frame in the Studio.
                We check crop safety against the rabbet lip before printing at
                native 360 DPI sRGB on our Epson EcoTank L18050.
              </p>
            </div>
          </article>

          <article className="space-y-5">
            <div className="aspect-[4/3] overflow-hidden bg-[#d8d3c8]">
              <img
                src={SAMPLE_ARTWORKS[1].src}
                alt="Shalimar Gardens, Lahore architectural light"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-bold">In the Lahore workshop</h3>
              <p className="font-sans-ui text-sm leading-relaxed text-[#3d3a34]">
                Each print cures before hand-assembly behind clear front glass
                inside your chosen ornate moulding, backed and sealed against
                humidity and dust.
              </p>
            </div>
          </article>

          <article className="space-y-5">
            <div className="aspect-[4/3] overflow-hidden bg-[#d8d3c8]">
              <img
                src={SAMPLE_ARTWORKS[2].src}
                alt="Archival framed wedding portrait"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-bold">Across Pakistan</h3>
              <p className="font-sans-ui text-sm leading-relaxed text-[#3d3a34]">
                Packed in 4-layer glass-safe protection with corner guards and
                5-ply outer cartons. Dispatched by dedicated rider in Lahore and
                insured courier nationwide.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* 5. INVERTED CLOSING CTA */}
      <section className="bg-[#141413] text-[#f6f5f1] px-6 md:px-12 py-28 md:py-36 flex flex-col justify-between gap-20">
        <h2 className="text-[clamp(3.2rem,8.5vw,7.6rem)] font-bold leading-[0.88] tracking-[-0.04em]">
          Ready to
          <br />
          frame yours?
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-8">
          <p className="text-lg md:text-xl text-[#d6d2c9] max-w-[36ch]">
            Preview your own photograph behind real ornate mouldings and front
            glass before you checkout.
          </p>
          <Link
            href="/studio"
            className="inline-flex items-center justify-center px-9 py-4 bg-[#f6f5f1] text-[#141413] font-sans-ui text-sm font-medium tracking-wide hover:bg-[#e5e2da] transition-colors shrink-0"
          >
            Open the Studio
          </Link>
        </div>
      </section>

      {/* 6. CLIENT-FACING FOOTER */}
      <footer className="bg-[#141413] text-[#f6f5f1] px-6 md:px-12 pt-8 pb-10 border-t border-[#f6f5f1]/10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 font-sans-ui text-sm pb-16">
          <div className="space-y-2">
            <p className="font-semibold text-[#f6f5f1]">Atelier</p>
            <p className="text-[#a8a296]">Lahore, Pakistan</p>
            <p className="text-[#a8a296]">Nationwide Delivery</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#f6f5f1]">Explore</p>
            <Link href="/studio" className="block text-[#a8a296] hover:text-[#f6f5f1]">
              Framing Studio
            </Link>
            <Link href="/#collection" className="block text-[#a8a296] hover:text-[#f6f5f1]">
              Moulding Collection
            </Link>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#f6f5f1]">Sizes</p>
            <p className="text-[#a8a296]">5 × 7 · 8 × 10</p>
            <p className="text-[#a8a296]">A4 · A3</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#f6f5f1]">Payment</p>
            <p className="text-[#a8a296]">100% Prepaid Only</p>
            <p className="text-[#a8a296]">Raast · Cards · Apple Pay</p>
          </div>
        </div>

        <div className="text-[clamp(2.8rem,12vw,10rem)] font-bold leading-none tracking-[-0.045em] text-[#f6f5f1]/95 select-none">
          Frame Atelier
        </div>
        <p className="mt-4 font-sans-ui text-xs text-[#a8a296]">
          © 2026 Frame Atelier. Standalone bespoke framing studio, Lahore.
        </p>
      </footer>
    </div>
  );
}
