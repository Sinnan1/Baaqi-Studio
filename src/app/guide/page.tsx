import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import SherDivider from "@/components/SherDivider";
import { getCatalogSafe } from "@/lib/catalog";
import { SHERS } from "@/lib/shers";

const BEST_FOR_BY_SIZE: Record<string, string> = {
  "5x7": "Desks, bedside tables & intimate portraits",
  "8x10": "Sideboards, gifting & paired portraits",
  a4: "Feature portraits, certificates & wall sets",
  a3: "Gallery walls, consoles & statement pieces",
};

export const metadata: Metadata = {
  title: "Size & Framing Guide — BAAQI · باقی",
  description:
    "How to choose the right frame size, measure your artwork, and prepare photographs for archival printing.",
};

export default async function GuidePage() {
  const catalog = await getCatalogSafe();

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col">
      <SiteHeader variant="solid" sectionLabel="Sizing Guide" />

      <main className="flex-1 px-[7vw] pt-16 pb-16 md:pt-24 md:pb-20 space-y-20">
        <header className="grid lg:grid-cols-[1.2fr_0.8fr] gap-12 items-end">
          <div className="space-y-6">
            <p className="font-sans-ui text-xs uppercase tracking-[0.2em] text-[var(--accent)]">
              Size &amp; Framing Guide
            </p>
            <h1 className="text-[clamp(2.6rem,5vw,4.8rem)] leading-[1.04] tracking-tight">
              Proportion, paper &amp; fit.
            </h1>
            <p className="font-sans-ui text-[var(--ink-soft)] leading-relaxed max-w-[58ch]">
              Every BAAQI frame is built to the exact inner opening listed below. Add twice the
              moulding face width to estimate the final outer dimensions on your wall.
            </p>
          </div>
          <div className="bg-[var(--stone)] p-8 space-y-4 font-sans-ui text-sm">
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
              At a glance
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="block text-2xl font-medium text-[var(--ink)] tabular-nums">
                  {catalog.sizes.length}
                </span>
                <span className="text-[var(--ink-soft)] text-xs">Standard sizes</span>
              </div>
              <div>
                <span className="block text-2xl font-medium text-[var(--ink)]">2</span>
                <span className="text-[var(--ink-soft)] text-xs">Framed or empty</span>
              </div>
            </div>
            <Link
              href="/studio"
              className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-[var(--accent)] hover:underline underline-offset-4 pt-1"
            >
              Preview in Studio <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </header>

        <section className="space-y-8">
          <h2 className="text-3xl tracking-tight">Standard Sizes</h2>
          <div className="overflow-x-auto border border-[var(--ink)]/12 bg-white/40">
            <table className="w-full text-left font-sans-ui text-sm">
              <thead className="border-b border-[var(--ink)]/12 bg-[var(--stone)]/60 text-xs uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                <tr>
                  <th className="px-6 py-4">Size</th>
                  <th className="px-6 py-4">Inner Opening (mm)</th>
                  <th className="px-6 py-4">Best For</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ink)]/10">
                {catalog.sizes.map((size) => {
                  const area = size.innerWidthMm * size.innerHeightMm;
                  const codeKey = size.code.toLowerCase().replace(/\s+/g, "");
                  const use =
                    BEST_FOR_BY_SIZE[codeKey] ??
                    (area < 30000
                      ? "Desks, bedside tables & intimate portraits"
                      : area < 60000
                        ? "Sideboards, gifting & paired portraits"
                        : area < 90000
                          ? "Feature portraits, certificates & wall sets"
                          : "Gallery walls, consoles & statement pieces");
                  return (
                    <tr key={size.id}>
                      <td className="px-6 py-4 font-medium text-[var(--ink)]">{size.label}</td>
                      <td className="px-6 py-4 text-[var(--ink-soft)] tabular-nums">
                        {size.innerWidthMm} × {size.innerHeightMm} mm
                      </td>
                      <td className="px-6 py-4 text-[var(--ink-soft)]">{use}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid md:grid-cols-3 gap-10 border-t border-[var(--ink)]/12 pt-14">
          <div className="space-y-3">
            <p className="font-sans-ui text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
              01 · Measuring Artwork
            </p>
            <h3 className="text-2xl font-bold">Empty Frame Orders</h3>
            <p className="font-sans-ui text-sm text-[var(--ink-soft)] leading-relaxed">
              Measure your existing print, certificate, or artwork from edge to edge. Order the
              matching inner size; the rabbet lip overlaps by a few millimetres to hold your
              piece flat behind clear glass.
            </p>
          </div>
          <div className="space-y-3">
            <p className="font-sans-ui text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
              02 · Photo Resolution
            </p>
            <h3 className="text-2xl font-bold">Framed Print Orders</h3>
            <p className="font-sans-ui text-sm text-[var(--ink-soft)] leading-relaxed">
              Upload the original file rather than a compressed chat screenshot. For sharp
              archival prints, aim for at least 1500 px on the short edge for smaller frames
              and 2500 px+ for larger wall sizes.
            </p>
          </div>
          <div className="space-y-3">
            <p className="font-sans-ui text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
              03 · Orientation
            </p>
            <h3 className="text-2xl font-bold">Portrait or Landscape</h3>
            <p className="font-sans-ui text-sm text-[var(--ink-soft)] leading-relaxed">
              Every frame can be hung in either orientation. Toggle between portrait and
              landscape inside the studio to preview how your photo fills the opening before
              adding to your bag.
            </p>
          </div>
        </section>

        <div className="bg-[var(--stone)] p-8 md:p-12 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl md:text-3xl tracking-tight">Need a custom dimension?</h2>
            <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
              Send us your exact measurements for oversized artwork, calligraphy, or gallery
              sets.
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex items-center gap-3 bg-[var(--accent)] hover:bg-[var(--accent-soft)] text-[var(--paper)] font-sans-ui text-xs uppercase tracking-[0.18em] px-6 py-3.5 transition-colors"
          >
            Request a Custom Size <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </main>

      <SherDivider sher={SHERS.guide} className="pt-8 pb-24 md:pt-12 md:pb-32" />

      <SiteFooter />
    </div>
  );
}
