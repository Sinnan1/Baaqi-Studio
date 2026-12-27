import { finishBackground } from "@/lib/finish-background";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import HomeShowcase from "@/components/HomeShowcase";
import SherDivider from "@/components/SherDivider";
import FrameSwatch from "@/components/FrameSwatch";
import { getCatalogSafe } from "@/lib/catalog";
import { getFrameFamilies } from "@/lib/frames";
import { SHERS } from "@/lib/shers";

export default async function HomePage() {
  const catalog = await getCatalogSafe();
  const families = getFrameFamilies(catalog.skins);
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
        <section className="signature-hero">
          <div className="signature-lockup">
            <h1 className="sr-only">BAAQI — Archival prints and bespoke framing, printed &amp; framed in Lahore.</h1>
            <img src="/brand/baaqi-signature.svg" lang="ur" alt="باقی" width="520" height="296" />
            <p className="hero-edition-label font-sans-ui">Lahore · Editions</p>
            <p className="hero-tagline font-sans-ui">Archival prints and bespoke framing, printed &amp; framed in Lahore.</p>
            <Link
              href="/studio"
              className="inline-flex items-center gap-2.5 font-sans-ui bg-[var(--accent)] hover:bg-[var(--accent-soft)] text-[var(--paper)] px-8 py-4 transition-colors"
            >
              <span>Frame a Photo</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <a href="#collection" className="hero-explore font-sans-ui text-sm text-[var(--accent)] underline-offset-4 hover:underline">
            Explore Mouldings <span aria-hidden="true">↓</span>
          </a>
        </section>
        <section className="meaning-spread" aria-labelledby="meaning-title">
          <div className="verse">
            <p className="font-urdu" dir="rtl" lang="ur">
              <span>لمحے گزر جاتے ہیں۔</span>{" "}
              <span>تصویر رہ جاتی ہے۔</span>
            </p>
            <svg viewBox="0 0 560 70" aria-hidden="true">
              <path d="M550 3C515 54 213 88 5 21C208 75 479 46 550 3Z" />
            </svg>
          </div>
          <div className="meaning-copy">
            <h2 id="meaning-title" className="font-sans-ui text-xs uppercase tracking-[.2em] text-[var(--accent)]">
              The meaning of BAAQI
            </h2>
            <p className="my-8 md:my-10 text-[clamp(2.2rem,3.7vw,4.5rem)] leading-[1.16] text-balance">
              The moment passes. <em>The photograph stays.</em>
            </p>
            <p className="font-sans-ui max-w-[40ch] text-[var(--ink-soft)] leading-relaxed">
              In Urdu, Baaqi means “what remains.” It might be a graduation portrait,
              a sketch from a trip, or a photograph of friends around the table on an ordinary Sunday.
            </p>
          </div>
        </section>

        <HomeShowcase catalog={catalog} />

        <SherDivider sher={SHERS.home} className="pt-16 pb-12 md:pt-32 md:pb-16" />

        <section id="collection" className="px-[7vw] pt-12 pb-28 md:pt-16 md:pb-36 space-y-14 md:space-y-20">
          <div className="grid md:grid-cols-2 items-end gap-8 md:gap-[7vw]">
            <h2 className="text-[clamp(2.6rem,5vw,5rem)] leading-none tracking-tight">
              The Moulding Library
            </h2>
            <p id="craft" className="scroll-mt-32 font-sans-ui max-w-[55ch] text-[var(--ink-soft)] leading-relaxed md:justify-self-end">
              Choose a corner to see its finishes. In our Lahore workshop,
              we let each archival print cure, fit it behind clear glass
              and seal the frame by hand. You can also order the frame empty.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-x-6 md:gap-x-[2.5vw] gap-y-16">
            {families.map((family) => {
              const lead = family.variants[0];
              const inches = (lead.faceWidthMm / 25.4)
                .toFixed(1)
                .replace(/\.0$/, "");
              return (
                <Link
                  key={family.familyId}
                  href={`/studio?moulding=${encodeURIComponent(lead.slug)}`}
                  className="group block space-y-6"
                >
                  <div className="aspect-square bg-[var(--stone)] p-[10%] overflow-hidden transition-transform duration-500 group-hover:scale-[1.02]">
                    <FrameSwatch skin={lead} />
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex flex-col items-start gap-1">
                      <h3 className="text-lg sm:text-2xl font-bold leading-tight group-hover:text-[var(--accent)] transition-colors">
                        {family.familyName}
                      </h3>
                      {family.urduName && (
                        <span
                          dir="rtl"
                          lang="ur"
                          className="font-urdu self-end text-xl text-[var(--accent)] py-1"
                        >
                          {family.urduName}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 items-center justify-between font-sans-ui text-xs text-[var(--ink-soft)] pt-1">
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span>{inches} in</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {family.variants.length}{" "}
                          {family.variants.length === 1 ? "finish" : "finishes"}
                        </span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {family.variants.map((v) => (
                          <span
                            key={v.id}
                            className="size-2 rotate-45 border border-black/10"
                            style={{ background: finishBackground(v) }}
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
      </main>

      <footer className="bg-[var(--ink)] text-[var(--paper)] px-[7vw] pt-20 md:pt-24 pb-12">
        <div className="flex flex-wrap gap-9 justify-between items-center border-b border-white/15 pb-12 mb-12 md:pb-16 md:mb-16">
          <h2 className="text-[clamp(2.4rem,5vw,5rem)] leading-tight tracking-tight">
            Frame what <em>remains.</em>
          </h2>
          <Link className="inline-flex gap-5 bg-[var(--paper)] hover:bg-[var(--stone)] text-[var(--ink)] font-sans-ui px-7 py-3" href="/studio">
            Enter the Studio <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-12 font-sans-ui text-sm pb-16">
          <div className="space-y-3">
            <p className="font-semibold text-[var(--paper)]">Atelier</p>
            <p className="text-[#a8a194]">Lahore, Pakistan</p>
            <p className="text-[#a8a194]">Lahore rider · Tracked courier nationwide</p>
            <Link
              href="/about"
              className="block text-[#a8a194] hover:text-[var(--paper)]"
            >
              Our Craft
            </Link>
          </div>
          <div className="space-y-3">
            <p className="font-semibold text-[var(--paper)]">Explore</p>
            <Link
              href="/frames"
              className="block text-[#a8a194] hover:text-[var(--paper)]"
            >
              Moulding Library
            </Link>
            <Link
              href="/guide"
              className="block text-[#a8a194] hover:text-[var(--paper)]"
            >
              Size &amp; Framing Guide
            </Link>
            <Link
              href="/track"
              className="block text-[#a8a194] hover:text-[var(--paper)]"
            >
              Track an order
            </Link>
          </div>
          <div className="space-y-3">
            <p className="font-semibold text-[var(--paper)]">Help</p>
            <Link
              href="/faq"
              className="block text-[#a8a194] hover:text-[var(--paper)]"
            >
              Shipping, Care &amp; FAQ
            </Link>
            <Link
              href="/contact"
              className="block text-[#a8a194] hover:text-[var(--paper)]"
            >
              Custom Order Inquiry
            </Link>
            <Link
              href="/policies"
              className="block text-[#a8a194] hover:text-[var(--paper)]"
            >
              Privacy &amp; Terms
            </Link>
          </div>
          <div className="space-y-3">
            <p className="font-semibold text-[var(--paper)]">Payment</p>
            <p className="text-[#a8a194]">100% Prepaid Only</p>
            <p className="text-[#a8a194]">Raast · Bank Transfer</p>
            <p className="text-[#a8a194] text-xs pt-1">{sizeLine}</p>
          </div>
        </div>

        <p className="font-sans-ui text-xs tracking-widest text-[#a8a194]">© 2026 BAAQI</p>
      </footer>
    </div>
  );
}
