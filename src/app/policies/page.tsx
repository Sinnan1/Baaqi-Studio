import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Privacy & Terms — BAAQI · باقی",
  description:
    "How BAAQI handles uploaded photographs, payment proofs, order details, and custom framing terms.",
};

export default function PoliciesPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col">
      <SiteHeader variant="solid" sectionLabel="Policies" />

      <main className="flex-1 px-[7vw] py-16 md:py-24">
        <div className="grid lg:grid-cols-[minmax(0,300px)_1fr] gap-12 lg:gap-20 items-start">
          <aside className="lg:sticky lg:top-28 space-y-8">
            <div className="space-y-4">
              <p className="font-sans-ui text-xs uppercase tracking-[0.2em] text-[var(--accent)]">
                Privacy &amp; Terms
              </p>
              <h1 className="text-[clamp(2.4rem,4vw,3.8rem)] leading-[1.06] tracking-tight">
                Policies
              </h1>
              <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
                Last updated: December 2026
              </p>
            </div>

            <nav aria-label="Policy sections" className="border-t border-[var(--ink)]/12 pt-6 space-y-3 font-sans-ui text-sm">
              <a href="#photos" className="block text-[var(--ink-soft)] hover:text-[var(--accent)]">
                01 · Uploaded Photographs
              </a>
              <a href="#payments" className="block text-[var(--ink-soft)] hover:text-[var(--accent)]">
                02 · Payment Proofs &amp; Data
              </a>
              <a href="#returns" className="block text-[var(--ink-soft)] hover:text-[var(--accent)]">
                03 · Custom Orders &amp; Returns
              </a>
              <a href="#colour" className="block text-[var(--ink-soft)] hover:text-[var(--accent)]">
                04 · Colour &amp; Screen Variation
              </a>
            </nav>
          </aside>

          <div className="divide-y divide-[var(--ink)]/12 border-t border-b border-[var(--ink)]/12">
            <section id="photos" className="scroll-mt-28 py-10 space-y-3 font-sans-ui text-[var(--ink-soft)] leading-relaxed">
              <p className="text-xs uppercase tracking-[0.16em] text-[var(--accent)]">01</p>
              <h2 className="text-2xl md:text-3xl text-[var(--ink)] [font-family:var(--font-display)]">
                Uploaded Photographs
              </h2>
              <p className="max-w-[68ch]">
                Photos you upload in the BAAQI studio are used solely to preview and print your
                order. We do not publish, resell, or share customer photographs with third
                parties.
              </p>
            </section>

            <section id="payments" className="scroll-mt-28 py-10 space-y-3 font-sans-ui text-[var(--ink-soft)] leading-relaxed">
              <p className="text-xs uppercase tracking-[0.16em] text-[var(--accent)]">02</p>
              <h2 className="text-2xl md:text-3xl text-[var(--ink)] [font-family:var(--font-display)]">
                Payment Proofs &amp; Order Data
              </h2>
              <p className="max-w-[68ch]">
                Payment screenshots and contact details submitted at checkout are used strictly
                to verify your bank or Raast transfer, fulfil your frame, and coordinate
                delivery.
              </p>
            </section>

            <section id="returns" className="scroll-mt-28 py-10 space-y-3 font-sans-ui text-[var(--ink-soft)] leading-relaxed">
              <p className="text-xs uppercase tracking-[0.16em] text-[var(--accent)]">03</p>
              <h2 className="text-2xl md:text-3xl text-[var(--ink)] [font-family:var(--font-display)]">
                Custom Orders &amp; Returns
              </h2>
              <p className="max-w-[68ch]">
                Because framed prints and custom mouldings are made to order, orders cannot be
                cancelled or returned for change of mind once production begins. If your frame
                arrives damaged in transit, report it with clear photos within 48 hours of
                delivery so we can replace it at no extra cost.
              </p>
            </section>

            <section id="colour" className="scroll-mt-28 py-10 space-y-3 font-sans-ui text-[var(--ink-soft)] leading-relaxed">
              <p className="text-xs uppercase tracking-[0.16em] text-[var(--accent)]">04</p>
              <h2 className="text-2xl md:text-3xl text-[var(--ink)] [font-family:var(--font-display)]">
                Colour &amp; Screen Variation
              </h2>
              <p className="max-w-[68ch]">
                Natural wood, metallic leaf, and archival inks may vary slightly from backlit
                screen previews due to display calibration and lighting.
              </p>
            </section>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
