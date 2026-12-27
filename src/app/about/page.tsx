import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import SherDivider from "@/components/SherDivider";
import { SHERS } from "@/lib/shers";

export const metadata: Metadata = {
  title: "Our Craft — BAAQI · باقی",
  description:
    "The story of BAAQI in Lahore: archival prints, hand-joined mouldings, and quiet preservation for what remains.",
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col">
      <SiteHeader variant="solid" sectionLabel="Our Craft" />

      <main className="flex-1 px-[7vw] pt-16 pb-16 md:pt-24 md:pb-20 space-y-20">
        <header className="grid lg:grid-cols-[1.2fr_0.8fr] gap-12 items-end">
          <div className="space-y-6">
            <p className="font-sans-ui text-xs uppercase tracking-[0.2em] text-[var(--accent)]">
              Our Craft
            </p>
            <h1 className="text-[clamp(2.6rem,5.2vw,5rem)] leading-[1.04] tracking-tight">
              Made to keep what <em>remains.</em>
            </h1>
            <p
              dir="rtl"
              lang="ur"
              className="font-urdu text-3xl md:text-4xl text-[var(--accent)] pt-2"
            >
              لمحے گزر جاتے ہیں۔ تصویر رہ جاتی ہے۔
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-6 bg-[var(--stone)] p-8 font-sans-ui">
            <div>
              <dt className="text-xs uppercase tracking-[0.14em] text-[var(--ink-soft)]">Workshop</dt>
              <dd className="text-xl font-medium text-[var(--ink)] mt-1">Lahore</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.14em] text-[var(--ink-soft)]">Production</dt>
              <dd className="text-xl font-medium text-[var(--ink)] mt-1">Made to order</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.14em] text-[var(--ink-soft)]">Glazing</dt>
              <dd className="text-xl font-medium text-[var(--ink)] mt-1">Clear glass</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.14em] text-[var(--ink-soft)]">Delivery</dt>
              <dd className="text-xl font-medium text-[var(--ink)] mt-1">Nationwide</dd>
            </div>
          </dl>
        </header>

        <section className="grid md:grid-cols-2 gap-12 md:gap-20 border-t border-[var(--ink)]/12 pt-14 font-sans-ui text-[var(--ink-soft)] leading-relaxed">
          <div className="space-y-5">
            <h2 className="text-3xl text-[var(--ink)] [font-family:var(--font-display)] tracking-tight">
              The word BAAQI
            </h2>
            <p>
              In Urdu, <em>Baaqi</em> means what remains after the moment has passed. A
              photograph on a wall does something a phone gallery cannot—it asks you to
              pause, to remember, and to live with the people and places you love.
            </p>
            <p>
              Every piece that leaves our Lahore workshop is built one order at a time. We
              curate ornamental and classic mouldings that feel grounded, tactile, and
              quietly enduring rather than disposable.
            </p>
          </div>

          <div className="space-y-5">
            <h2 className="text-3xl text-[var(--ink)] [font-family:var(--font-display)] tracking-tight">
              Inside the Lahore Workshop
            </h2>
            <ul className="space-y-4">
              <li className="border-b border-[var(--ink)]/10 pb-4">
                <strong className="text-[var(--ink)] block mb-1">Archival Prints</strong>
                Printed with rich tonal depth and left to cure before glazing so inks settle
                cleanly behind glass.
              </li>
              <li className="border-b border-[var(--ink)]/10 pb-4">
                <strong className="text-[var(--ink)] block mb-1">Clean 45° Mitres</strong>
                Cut, joined, and inspected by hand for tight corners and balanced weight on
                the wall.
              </li>
              <li className="pb-1">
                <strong className="text-[var(--ink)] block mb-1">Sealed &amp; Ready to Hang</strong>
                Fitted behind clear front glass with a protective backing board and packed
                for safe delivery across Pakistan.
              </li>
            </ul>
          </div>
        </section>

        <div className="flex flex-wrap gap-4 pt-4">
          <Link
            href="/studio"
            className="inline-flex items-center gap-3 bg-[var(--accent)] hover:bg-[var(--accent-soft)] text-[var(--paper)] font-sans-ui text-xs uppercase tracking-[0.18em] px-7 py-4 transition-colors"
          >
            Frame a Photo <span aria-hidden="true">↗</span>
          </Link>
          <Link
            href="/frames"
            className="inline-flex items-center gap-3 border border-[var(--ink)]/20 hover:border-[var(--accent)] hover:text-[var(--accent)] font-sans-ui text-xs uppercase tracking-[0.18em] px-7 py-4 transition-colors"
          >
            Browse Mouldings
          </Link>
        </div>
      </main>

      <SherDivider sher={SHERS.about} className="pt-8 pb-24 md:pt-12 md:pb-32" />

      <SiteFooter />
    </div>
  );
}
