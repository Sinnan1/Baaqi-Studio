import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import HomeShowcase from "@/components/HomeShowcase";
import FrameSwatch from "@/components/FrameSwatch";
import { getCatalogSafe } from "@/lib/catalog";
import { getFrameFamilies } from "@/lib/frames";

export default async function HomePage() {
  const catalog = await getCatalogSafe();
  const families = getFrameFamilies(catalog.skins);
  const samples = catalog.samples;
  const processSwatch = catalog.skins[4] ?? catalog.skins[0];
  const sizeLine = catalog.sizes
    .map((size) => size.label.replace(/\s*in$/i, ""))
    .join(" · ");

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-[var(--ink)] focus:text-[var(--paper)] focus:px-4 focus:py-2 focus:text-sm font-sans-ui"
      >
        Skip to content
      </a>
      <SiteHeader variant="overlay" />

      <main id="main-content">
        {/* 1. MONUMENTAL BAAQI / باقی EXHIBITION HERO */}
        <section className="min-h-[100svh] bg-[var(--stone)] flex flex-col justify-between px-7 md:px-12 pt-[88px] md:pt-28 pb-10 md:pb-12 relative overflow-hidden">
          {/* Hairline inner architectural frame rule (clears fixed header on mobile) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[68px] bottom-4 left-4 right-4 md:top-7 md:bottom-7 md:left-7 md:right-7 border border-[var(--ink)]/[0.10]"
          />

          {/* Foreground editorial Roman + sweeping Urdu lockup */}
          <div className="animate-baaqi-rise relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center lg:items-start gap-3 md:gap-4 pt-4 md:pt-12 text-center lg:text-left">
            <div className="lg:col-span-4 order-1 lg:order-2 flex justify-center lg:justify-end pt-1 lg:pt-2">
              <img
                src="/brand/baaqi-mark-oxblood.png"
                alt="باقی"
                lang="ur"
                className="w-[clamp(7.5rem,38vw,20rem)] lg:w-[clamp(9rem,22vw,20rem)] h-auto select-none"
              />
            </div>

            <div className="lg:col-span-8 order-2 lg:order-1">
              <h1 className="text-[clamp(4.4rem,22vw,16.5rem)] font-bold leading-[0.82] tracking-[-0.05em] text-[var(--ink)] select-none">
                BAAQI
              </h1>
              <p className="mt-5 md:mt-10 font-sans-ui text-[11px] md:text-sm uppercase tracking-[0.24em] text-[var(--ink-soft)]">
                Lahore · Archival Fine-Art Prints &amp; Framing
              </p>
            </div>
          </div>

          {/* Bottom statement & primary action — zero overlap */}
          <div className="animate-baaqi-rise-delay relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center lg:items-end gap-6 lg:gap-8 pt-6 lg:pt-10 pb-2 md:pb-0 text-center lg:text-left">
            <div className="lg:col-span-6 order-1 lg:order-2 lg:text-right">
              <p className="text-xl md:text-3xl leading-snug text-[var(--ink)] max-w-[26ch] mx-auto lg:mx-0 lg:ml-auto">
                What remains after the lights fade and the courtyard grows quiet.
              </p>
            </div>

            <div className="lg:col-span-6 order-2 lg:order-1">
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4">
                <Link
                  href="/studio"
                  className="w-full sm:w-auto inline-flex items-center justify-center font-sans-ui text-sm font-medium bg-[var(--accent)] text-[var(--paper)] px-8 py-4 tracking-wide hover:bg-[var(--accent-soft)] transition-colors"
                >
                  Enter the Studio
                </Link>
                <a
                  href="#collection"
                  className="inline-flex items-center font-sans-ui text-sm font-medium text-[var(--ink)] border-b border-[var(--ink)]/50 pb-1 hover:border-[var(--ink)] transition-colors"
                >
                  Explore Mouldings
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 2. EDITORIAL MEANING SPREAD (FULL-BLEED OXBLOOD SIGNATURE BAND) */}
        <section className="bg-[var(--accent)] text-[var(--paper)] px-6 md:px-12 py-28 md:py-36">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 lg:pt-4">
              <p
                dir="rtl"
                lang="ur"
                className="font-urdu font-semibold text-[clamp(2.5rem,4.8vw,4.2rem)] leading-[1.95] text-[var(--paper)]"
              >
                لمحے گزر جاتے ہیں۔
                <br />
                تصویر رہ جاتی ہے۔
              </p>
            </div>

            <div className="lg:col-span-6 lg:col-start-7 space-y-6 lg:pt-8">
              <p className="font-sans-ui text-xs uppercase tracking-[0.22em] text-[var(--paper)]/70">
                The Meaning of BAAQI
              </p>
              <p className="text-[clamp(1.9rem,3.6vw,2.9rem)] leading-[1.15] tracking-[-0.02em] text-[var(--paper)]">
                A wedding lasts three evenings. A frame holds it for three
                generations.
              </p>
              <p className="font-sans-ui text-sm md:text-base text-[var(--paper)]/80 max-w-[52ch] leading-relaxed">
                Every photograph is printed in 6-color archival color, cured
                in-house, and hand-sealed behind clear front glass in Lahore
                inside ornate mouldings chosen to endure.
              </p>
            </div>
          </div>
        </section>

        {/* 3. INTERACTIVE LIVE SHOWCASE */}
        <HomeShowcase catalog={catalog} />

        {/* 4. CURATED COLLECTION (PHYSICAL DESIGN FAMILIES) */}
        <section
          id="collection"
          className="bg-[var(--paper)] px-6 md:px-12 py-24 md:py-32 space-y-14"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 items-end gap-6">
            <div className="md:col-span-7 space-y-2">
              <h2 className="text-[clamp(2.8rem,6vw,5.2rem)] leading-[0.90] font-bold tracking-[-0.03em]">
                The Moulding Library
              </h2>
            </div>
            <p className="md:col-span-5 font-sans-ui text-sm md:text-base text-[var(--ink-soft)] leading-relaxed">
              {families.length} architectural silhouettes across{" "}
              {catalog.skins.length}{" "}
              {catalog.skins.length === 1 ? "finish" : "finishes"}. Select any
              moulding to preview your own photograph or order an empty frame
              with front glass.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {families.map((family) => {
              const lead = family.variants[0];
              const inches = (lead.faceWidthMm / 25.4)
                .toFixed(1)
                .replace(/\.0$/, "");
              return (
                <Link
                  key={family.familyId}
                  href={`/studio?moulding=${encodeURIComponent(lead.slug)}`}
                  className="group block space-y-4"
                >
                  <div className="aspect-square bg-[var(--stone)] p-6 overflow-hidden transition-transform duration-500 group-hover:scale-[1.02]">
                    <FrameSwatch skin={lead} />
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex flex-col items-start gap-1">
                      <h3 className="text-2xl font-bold leading-tight group-hover:text-[var(--accent)] transition-colors">
                        {family.familyName}
                      </h3>
                      {family.urduName && (
                        <span
                          dir="rtl"
                          lang="ur"
                          className="font-urdu text-lg text-[var(--ink-soft)] leading-[1.6]"
                        >
                          {family.urduName}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between font-sans-ui text-xs text-[var(--ink-soft)] pt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span>{inches} in</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {family.variants.length}{" "}
                          {family.variants.length === 1 ? "finish" : "finishes"}
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {family.variants.map((v) => (
                          <span
                            key={v.id}
                            className="w-3 h-3 rounded-full border border-white shadow-sm"
                            style={{ backgroundColor: v.accentHex }}
                            title={v.finishTag}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 5. LAHORE CRAFT / PROCESS */}
        <section
          id="craft"
          className="bg-[var(--stone)] px-6 md:px-12 py-24 md:py-32 space-y-16"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 items-end gap-6">
            <h2 className="md:col-span-8 text-[clamp(2.6rem,5.2vw,4.4rem)] leading-[0.94] font-bold tracking-[-0.03em]">
              From memory to wall, finished in Lahore.
            </h2>
            <p
              dir="rtl"
              lang="ur"
              className="md:col-span-4 md:text-right font-urdu text-2xl md:text-3xl text-[var(--accent)]"
            >
              لاہور میں تیار کردہ
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <article className="space-y-5">
              <div className="aspect-[4/3] overflow-hidden bg-[var(--stone-deep)]">
                <img
                  src={samples[0]?.src ?? "/samples/lahore.jpg"}
                  alt={
                    samples[0]?.alt ||
                    "High-resolution archival artwork prepared for printing"
                  }
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-bold">On the first hour</h3>
                <p className="font-sans-ui text-sm leading-relaxed text-[#38342e]">
                  Upload your portrait or choose an empty frame in the Studio. We
                  check every edge and proportion carefully before printing in
                  6-color archival color.
                </p>
              </div>
            </article>

            <article className="space-y-5">
              <div className="aspect-[4/3] overflow-hidden bg-[var(--stone-deep)]">
                <img
                  src={samples[1]?.src ?? samples[0]?.src ?? "/samples/floral.webp"}
                  alt={
                    samples[1]?.alt ||
                    "Still life archival artwork printed in the Lahore atelier"
                  }
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-bold">In the Lahore workshop</h3>
                <p className="font-sans-ui text-sm leading-relaxed text-[#38342e]">
                  Every print cures before hand-assembly behind clear front
                  glass inside your chosen moulding, sealed cleanly against dust
                  and humidity.
                </p>
              </div>
            </article>

            <article className="space-y-5">
              <div className="aspect-[4/3] overflow-hidden bg-[var(--stone-deep)] p-6 flex items-center justify-center">
                {processSwatch ? <FrameSwatch skin={processSwatch} /> : null}
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-bold">Across Pakistan</h3>
                <p className="font-sans-ui text-sm leading-relaxed text-[#38342e]">
                  Packed in 4-layer glass-safe protection with corner guards and
                  5-ply cartons. Delivered by dedicated rider in Lahore and
                  tracked courier nationwide.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* 6. INVERTED CLOSING CTA */}
        <section className="bg-[var(--ink)] text-[var(--paper)] px-6 md:px-12 py-28 md:py-36 flex flex-col justify-between gap-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
            <h2 className="text-[clamp(3.2rem,8.5vw,7.4rem)] font-bold leading-[0.88] tracking-[-0.04em]">
              Frame what
              <br />
              remains.
            </h2>
            <img
              src="/brand/baaqi-mark-bone.png"
              alt="باقی"
              lang="ur"
              className="w-[clamp(8rem,18vw,16rem)] h-auto select-none"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-8">
            <p className="font-sans-ui text-base md:text-lg text-[#d6d0c4] max-w-[38ch] leading-relaxed">
              Preview your own photograph behind real ornate mouldings and front
              glass before you checkout. 100% prepaid via Raast or bank
              transfer, verified by our studio before we print.
            </p>
            <Link
              href="/studio"
              className="inline-flex items-center justify-center px-9 py-4 bg-[var(--paper)] text-[var(--ink)] font-sans-ui text-sm font-medium tracking-wide hover:bg-[var(--stone)] transition-colors shrink-0"
            >
              Open the Studio
            </Link>
          </div>
        </section>
      </main>

      {/* 7. MONUMENTAL FOOTER */}
      <footer className="bg-[var(--ink)] text-[var(--paper)] px-6 md:px-12 pt-10 pb-12 border-t border-[var(--paper)]/10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 font-sans-ui text-sm pb-16">
          <div className="space-y-2">
            <p className="font-semibold text-[var(--paper)]">Atelier</p>
            <p className="text-[#a8a194]">Lahore, Pakistan</p>
            <p className="text-[#a8a194]">Nationwide Delivery</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[var(--paper)]">Explore</p>
            <Link
              href="/studio"
              className="block text-[#a8a194] hover:text-[var(--paper)]"
            >
              Framing Studio
            </Link>
            <Link
              href="/#collection"
              className="block text-[#a8a194] hover:text-[var(--paper)]"
            >
              Moulding Library
            </Link>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[var(--paper)]">Sizes</p>
            <p className="text-[#a8a194]">{sizeLine}</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[var(--paper)]">Payment</p>
            <p className="text-[#a8a194]">100% Prepaid Only</p>
            <p className="text-[#a8a194]">Raast · Bank Transfer</p>
          </div>
        </div>

        <div className="flex items-end justify-between gap-6">
          <div className="text-[clamp(3.2rem,14vw,12rem)] font-bold leading-none tracking-[-0.045em] text-[var(--paper)]/95 select-none">
            BAAQI
          </div>
          <img
            src="/brand/baaqi-mark-bone.png"
            alt="باقی"
            lang="ur"
            className="w-[clamp(5.5rem,14vw,12rem)] h-auto opacity-90 select-none pb-2"
          />
        </div>
        <p className="mt-4 font-sans-ui text-xs text-[#a8a194]" dir="ltr">
          © 2026 BAAQI (<bdi dir="rtl" lang="ur" className="font-urdu text-sm">باقی</bdi>&#x200E;). Standalone bespoke framing studio, Lahore.
        </p>
      </footer>
    </div>
  );
}
