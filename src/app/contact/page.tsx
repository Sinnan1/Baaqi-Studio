import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { connection } from "next/server";
import { readSettings } from "@/lib/studio-settings";
import { getMailtoUrl, getWhatsAppUrl } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Custom Orders & Contact — BAAQI · باقی",
  description:
    "Reach the BAAQI workshop in Lahore for custom-sized frames, calligraphy, gallery wall sets, and bulk orders.",
};

export default function ContactPage() {
  return <Suspense fallback={<p className="p-8">Loading contact details…</p>}><ContactContent/></Suspense>;
}

async function ContactContent() {
  await connection();
  const {values:{business}} = await readSettings();
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col">
      <SiteHeader variant="solid" sectionLabel="Contact" />

      <main className="flex-1 px-[7vw] py-16 md:py-24 space-y-16">
        <header className="max-w-3xl space-y-6">
          <p className="font-sans-ui text-xs uppercase tracking-[0.2em] text-[var(--accent)]">
            Custom Orders &amp; Contact
          </p>
          <h1 className="text-[clamp(2.6rem,5vw,4.8rem)] leading-[1.04] tracking-tight">
            Talk to the workshop.
          </h1>
          <p className="font-sans-ui text-[var(--ink-soft)] leading-relaxed max-w-[58ch]">
            Framing an oversized painting, original calligraphy, a family heirloom, or a
            multi-frame gallery wall? Share your dimensions and preferred moulding—we will
            confirm a quote and timeline directly.
          </p>
        </header>

        <section className="grid md:grid-cols-2 gap-10 border-t border-[var(--ink)]/12 pt-14 font-sans-ui">
          <div className="bg-[var(--stone)] p-8 md:p-10 space-y-5">
            <p className="text-xs uppercase tracking-[0.18em] text-[var(--accent)]">
              {business.name}
            </p>
            <h2 className="text-3xl [font-family:var(--font-display)] text-[var(--ink)]">
              Direct Inquiries
            </h2>
            <p className="text-sm text-[var(--ink-soft)] leading-relaxed">
              For custom dimensions, trade/interior designer orders, or damaged-parcel
              support, include your order code (if you have one) and approximate inner size
              in inches or millimetres.
            </p>
            <div className="space-y-3 pt-2 text-sm">
              <div>
                <span className="text-[var(--ink-soft)] block text-xs uppercase tracking-[0.14em]">
                  Location
                </span>
                <span className="text-[var(--ink)] font-medium">{business.address}</span>
              </div>
              <div>
                <span className="text-[var(--ink-soft)] block text-xs uppercase tracking-[0.14em]">
                  Delivery
                </span>
                <span className="text-[var(--ink)] font-medium">
                  Same-city rider in Lahore · Tracked courier nationwide
                </span>
              </div>
              <div>
                <span className="text-[var(--ink-soft)] block text-xs uppercase tracking-[0.14em]">
                  Hours
                </span>
                <span className="text-[var(--ink)] font-medium">
                  {business.hours}
                </span>
              </div>
              <div className="pt-3 flex flex-wrap gap-3">
                <a
                  href={getMailtoUrl("BAAQI Custom Order Inquiry",undefined,business.email)}
                  className="inline-flex items-center justify-center min-h-11 px-5 bg-[var(--ink)] text-[var(--paper)] text-xs uppercase tracking-[0.16em] hover:opacity-90 transition-opacity"
                >
                  Email {business.email}
                </a>
                {getWhatsAppUrl("Hi BAAQI, I'd like to ask about a custom frame.",business.whatsapp) && (
                  <a
                    href={getWhatsAppUrl("Hi BAAQI, I'd like to ask about a custom frame.",business.whatsapp)!}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center min-h-11 px-5 bg-[var(--accent)] text-[var(--paper)] text-xs uppercase tracking-[0.16em] hover:bg-[var(--accent-soft)] transition-colors"
                  >
                    Message on WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="border border-[var(--ink)]/12 p-8 md:p-10 space-y-5 bg-white/40">
            <p className="text-xs uppercase tracking-[0.18em] text-[var(--accent)]">
              What to Include
            </p>
            <h2 className="text-3xl [font-family:var(--font-display)] text-[var(--ink)]">
              Custom Quote Checklist
            </h2>
            <ul className="space-y-3 text-sm text-[var(--ink-soft)] leading-relaxed list-disc pl-5">
              <li>Exact inner dimensions of your artwork or desired print size</li>
              <li>Frame moulding name from the Moulding Library</li>
              <li>Whether you need a framed archival print or an empty frame</li>
              <li>Your city (Lahore rider or nationwide courier)</li>
              <li>Quantity, if ordering a gallery set or corporate/event batch</li>
            </ul>
            <div className="pt-4 flex flex-wrap gap-4">
              <Link
                href="/studio"
                className="inline-flex items-center gap-2 bg-[var(--accent)] hover:bg-[var(--accent-soft)] text-[var(--paper)] text-xs uppercase tracking-[0.16em] px-5 py-3 transition-colors"
              >
                Open Studio <span aria-hidden="true">↗</span>
              </Link>
              <Link
                href="/track"
                className="inline-flex items-center gap-2 border border-[var(--ink)]/20 hover:border-[var(--accent)] hover:text-[var(--accent)] text-xs uppercase tracking-[0.16em] px-5 py-3 transition-colors"
              >
                Track an Order
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
