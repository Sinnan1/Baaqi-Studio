import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Shipping, Care & FAQ — BAAQI · باقی",
  description:
    "Answers about Lahore delivery, nationwide courier packaging, payment proof verification, frame care, and damaged-in-transit replacements.",
};

const FAQS = [
  {
    q: "How do I pay for my order?",
    a: "We accept 100% prepaid orders via Raast or bank transfer. After placing your order at checkout, you will receive transfer instructions and can upload your payment screenshot directly on the confirmation or tracking page.",
  },
  {
    q: "How long does crafting and delivery take?",
    a: "Each frame is printed, cured, glazed, and sealed by hand in our Lahore workshop. Once payment is verified, orders are typically ready within 3–5 working days. Lahore orders go out by dedicated rider; nationwide orders travel via tracked courier.",
  },
  {
    q: "How are glass frames protected during shipping?",
    a: "Every frame is corner-guarded, wrapped in high-density foam, and packed inside a rigid double-walled box so it arrives ready to hang.",
  },
  {
    q: "What if a frame arrives damaged?",
    a: "If anything is broken or scratched in transit, send clear photos of the box and frame within 48 hours of delivery. We will arrange a replacement at no extra cost.",
  },
  {
    q: "Can I order an empty frame without a print?",
    a: "Yes. Inside the studio, switch the product mode to Empty Frame to order just the handcrafted frame, front glass, and backing board.",
  },
  {
    q: "How should I clean and hang my frame?",
    a: "Dust the moulding gently with a dry, soft microfibre cloth. Avoid spraying cleaner directly onto the glass—apply it to the cloth first. Keep prints out of direct harsh midday sunlight for longest colour life.",
  },
];

export default function FaqPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col">
      <SiteHeader variant="solid" sectionLabel="FAQ" />

      <main className="flex-1 px-[7vw] py-16 md:py-24">
        <div className="grid lg:grid-cols-[minmax(0,340px)_1fr] gap-12 lg:gap-20 items-start">
          <aside className="lg:sticky lg:top-28 space-y-8">
            <div className="space-y-5">
              <p className="font-sans-ui text-xs uppercase tracking-[0.2em] text-[var(--accent)]">
                Shipping, Care &amp; FAQ
              </p>
              <h1 className="text-[clamp(2.4rem,4vw,3.8rem)] leading-[1.06] tracking-tight">
                Frequently asked questions.
              </h1>
              <p className="font-sans-ui text-sm md:text-base text-[var(--ink-soft)] leading-relaxed">
                Everything you need to know about ordering, payment verification, fragile
                delivery across Pakistan, and caring for your framed piece.
              </p>
            </div>

            <div className="bg-[var(--stone)] p-6 space-y-4 font-sans-ui text-sm">
              <p className="text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
                Need help with an order?
              </p>
              <p className="text-[var(--ink-soft)] leading-relaxed">
                Check live status with your order code or reach our Lahore workshop for
                custom requests.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <Link
                  href="/track"
                  className="text-[var(--ink)] font-medium hover:text-[var(--accent)] underline-offset-4 hover:underline"
                >
                  Track an existing order →
                </Link>
                <Link
                  href="/contact"
                  className="text-[var(--ink)] font-medium hover:text-[var(--accent)] underline-offset-4 hover:underline"
                >
                  Contact the workshop →
                </Link>
              </div>
            </div>
          </aside>

          <section className="divide-y divide-[var(--ink)]/12 border-t border-b border-[var(--ink)]/12">
            {FAQS.map((item) => (
              <details key={item.q} className="group py-7">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-xl md:text-2xl font-medium">
                  <span>{item.q}</span>
                  <span className="font-sans-ui text-xl text-[var(--accent)] transition-transform group-open:rotate-45 shrink-0">
                    +
                  </span>
                </summary>
                <p className="mt-4 font-sans-ui text-sm md:text-base text-[var(--ink-soft)] leading-relaxed max-w-[68ch]">
                  {item.a}
                </p>
              </details>
            ))}
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
