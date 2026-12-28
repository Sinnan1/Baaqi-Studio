import Link from "next/link";

const DEFAULT_SIZE_LINE = "5 × 7 · 8 × 10 · A4 · A3";

export default function SiteFooter({
  sizeLine = DEFAULT_SIZE_LINE,
}: {
  sizeLine?: string;
} = {}) {
  return (
    <footer className="bg-[var(--ink)] text-[var(--paper)] px-[7vw] pt-20 md:pt-24 pb-12">
      <div className="flex flex-wrap gap-9 justify-between items-center border-b border-white/15 pb-12 mb-12 md:pb-16 md:mb-16">
        <h2 className="text-[clamp(2.2rem,4.5vw,4.5rem)] leading-tight tracking-tight">
          Frame what <em>remains.</em>
        </h2>
        <Link
          className="inline-flex gap-5 bg-[var(--paper)] hover:bg-[var(--stone)] text-[var(--ink)] font-sans-ui px-7 py-3 transition-colors"
          href="/studio"
        >
          Enter the Studio <span aria-hidden="true">↗</span>
        </Link>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-12 font-sans-ui text-sm pb-16">
        <div className="space-y-3">
          <p className="font-semibold text-[var(--paper)]">Atelier</p>
          <p className="text-[#a8a194]">Lahore, Pakistan</p>
          <p className="text-[#a8a194]">Lahore rider · Tracked courier nationwide</p>
          <Link href="/about" className="block text-[#a8a194] hover:text-[var(--paper)]">
            Our Craft
          </Link>
        </div>
        <div className="space-y-3">
          <p className="font-semibold text-[var(--paper)]">Explore</p>
          <Link href="/frames" className="block text-[#a8a194] hover:text-[var(--paper)]">
            Moulding Library
          </Link>
          <Link href="/sets" className="block text-[#a8a194] hover:text-[var(--paper)]">
            Wall Sets
          </Link>
          <Link href="/guide" className="block text-[#a8a194] hover:text-[var(--paper)]">
            Size &amp; Framing Guide
          </Link>
          <Link href="/track" className="block text-[#a8a194] hover:text-[var(--paper)]">
            Track an order
          </Link>
        </div>
        <div className="space-y-3">
          <p className="font-semibold text-[var(--paper)]">Help</p>
          <Link href="/faq" className="block text-[#a8a194] hover:text-[var(--paper)]">
            Shipping, Care &amp; FAQ
          </Link>
          <Link href="/contact" className="block text-[#a8a194] hover:text-[var(--paper)]">
            Custom Order Inquiry
          </Link>
          <Link href="/policies" className="block text-[#a8a194] hover:text-[var(--paper)]">
            Privacy &amp; Terms
          </Link>
        </div>
        <div className="space-y-3">
          <p className="font-semibold text-[var(--paper)]">Payment</p>
          <p className="text-[#a8a194]">100% Prepaid Only</p>
          <p className="text-[#a8a194]">Raast · Bank Transfer</p>
          {sizeLine && (
            <p className="text-[#a8a194] text-xs pt-1">{sizeLine}</p>
          )}
        </div>
      </div>
      <p className="font-sans-ui text-xs tracking-widest text-[#a8a194]">© 2026 BAAQI</p>
    </footer>
  );
}
