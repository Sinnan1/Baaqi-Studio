import { finishBackground } from "@/lib/finish-background";
import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import SherDivider from "@/components/SherDivider";
import FrameSwatch from "@/components/FrameSwatch";
import { getCatalogSafe } from "@/lib/catalog";
import { getFrameFamilies, getSkinSizePrice } from "@/lib/frames";
import { SHERS } from "@/lib/shers";

export const metadata: Metadata = {
  title: "Moulding Library — BAAQI · باقی",
  description:
    "Browse handcrafted picture frame mouldings, finishes, and face widths from our Lahore workshop. Preview any frame in the studio.",
};

export default async function FramesPage() {
  const catalog = await getCatalogSafe();
  const families = getFrameFamilies(catalog.skins);

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col">
      <SiteHeader variant="solid" sectionLabel="Moulding Library" />

      <main className="flex-1 px-[7vw] pt-16 pb-16 md:pt-24 md:pb-20 space-y-16 md:space-y-24">
        <header className="max-w-3xl space-y-6">
          <p className="font-sans-ui text-xs uppercase tracking-[0.2em] text-[var(--accent)]">
            The Collection
          </p>
          <h1 className="text-[clamp(2.8rem,5.5vw,5.2rem)] leading-[1.02] tracking-tight">
            The Moulding Library
          </h1>
          <p className="font-sans-ui text-[var(--ink-soft)] leading-relaxed max-w-[58ch]">
            Every profile is finished by hand in Lahore. Select any corner to inspect its
            texture, proportions, and finish—then open it directly in the studio with your
            own photograph or artwork.
          </p>
        </header>

        <section className="space-y-20">
          {families.map((family) => {
            const lead = family.variants[0];
            const inches = (lead.faceWidthMm / 25.4).toFixed(1).replace(/\.0$/, "");
            return (
              <div
                key={family.familyId}
                className="border-t border-[var(--ink)]/12 pt-12 space-y-10"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
                      {family.familyName}
                    </h2>
                    <p className="font-sans-ui text-xs uppercase tracking-[0.16em] text-[var(--ink-soft)]">
                      {inches} in face width ({lead.faceWidthMm} mm) · {family.variants.length}{" "}
                      {family.variants.length === 1 ? "finish" : "finishes"}
                    </p>
                  </div>
                  {family.urduName && (
                    <span
                      dir="rtl"
                      lang="ur"
                      className="font-urdu text-2xl md:text-3xl text-[var(--accent)]"
                    >
                      {family.urduName}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                  {family.variants.map((skin) => (
                    <article key={skin.id} className="group space-y-5">
                      <Link
                        href={`/studio?moulding=${encodeURIComponent(skin.slug)}`}
                        className="block aspect-square bg-[var(--stone)] p-[10%] overflow-hidden transition-transform duration-500 group-hover:scale-[1.015]"
                      >
                        <FrameSwatch skin={skin} />
                      </Link>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="text-xl font-bold group-hover:text-[var(--accent)] transition-colors">
                            {skin.finishTag}
                          </h3>
                          <span
                            className="size-3 rotate-45 border border-black/15 shrink-0"
                            style={{ background: finishBackground(skin) }}
                            aria-hidden="true"
                          />
                        </div>
                        <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
                          {skin.name}
                        </p>
                        <div className="pt-2 flex items-center justify-between gap-3">
                          <Link
                            href={`/studio?moulding=${encodeURIComponent(skin.slug)}`}
                            className="inline-flex items-center gap-2 font-sans-ui text-xs uppercase tracking-[0.16em] text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            Try in Studio <span aria-hidden="true">↗</span>
                          </Link>
                          {catalog.sizes.length > 0 && (
                            <span className="font-sans-ui text-xs text-[var(--ink-soft)] tabular-nums">
                              From PKR{" "}
                              {Math.min(
                                ...catalog.sizes.map((s) =>
                                  getSkinSizePrice(skin, s, "framed")
                                )
                              ).toLocaleString("en-US")}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      </main>

      <SherDivider sher={SHERS.frames} className="pt-8 pb-24 md:pt-12 md:pb-32" />

      <SiteFooter />
    </div>
  );
}
