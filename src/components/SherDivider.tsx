"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Sher } from "@/lib/shers";

const BRAND_WORD = "باقی";
const BRAND_WORD_PATTERN = /(باقی)/g;

function renderHighlightedLine(line: string, lineIndex: number) {
  const accentDelay = lineIndex === 0 ? "550ms" : "750ms";
  return line.split(BRAND_WORD_PATTERN).map((part, index) => {
    if (!part) return null;
    if (part === BRAND_WORD) {
      return (
        <span
          key={index}
          className="sher-accent"
          style={{ "--sher-accent-delay": accentDelay } as CSSProperties}
        >
          {part}
        </span>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

export default function SherDivider({
  sher,
  className,
}: {
  sher: Sher;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      const frame = requestAnimationFrame(() => setRevealed(true));
      return () => cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25, rootMargin: "0px 0px -8% 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const metaDelay = sher.lines.length === 1 ? "500ms" : "700ms";

  return (
    <aside
      ref={ref}
      data-revealed={revealed ? "true" : "false"}
      aria-label={`Urdu poetry by ${sher.poet}`}
      className={`sher-divider bg-[var(--paper)] ${className ?? "py-14 md:py-20"}`}
    >
      <div className="max-w-3xl mx-auto text-center px-[7vw]">
        {/* Restrained centered ornament echoing rotated moulding finish diamonds */}
        <div
          className="flex items-center justify-center gap-3"
          aria-hidden="true"
        >
          <span className="sher-hairline origin-right w-10 h-px bg-[var(--stone-deep)]" />
          <span className="sher-diamond size-1.5 rotate-45 bg-[var(--accent)]/65 shrink-0" />
          <span className="sher-hairline origin-left w-10 h-px bg-[var(--stone-deep)]" />
        </div>

        {/* Urdu verse — inline lineHeight overrides unlayered .font-urdu rule */}
        <div
          dir="rtl"
          lang="ur"
          className="font-urdu text-[var(--ink)]/75 text-lg sm:text-xl md:text-2xl py-2 mt-5 md:mt-6 overflow-visible"
          style={{ lineHeight: 2.45 }}
        >
          {sher.lines.map((line, index) => (
            <p
              key={index}
              className="sher-line px-3 py-2 -my-2 overflow-visible"
              style={
                {
                  textWrap: "balance",
                  lineHeight: 2.45,
                  "--sher-line-delay": index === 0 ? "120ms" : "340ms",
                } as CSSProperties
              }
            >
              {renderHighlightedLine(line, index)}
            </p>
          ))}
        </div>

        {/* Optional English gloss and poet attribution */}
        <div
          className="sher-meta mt-3 md:mt-4 space-y-2"
          style={{ "--sher-meta-delay": metaDelay } as CSSProperties}
        >
          {sher.translation && (
            <p className="font-sans-ui text-[13px] md:text-sm italic text-[var(--ink-soft)] leading-relaxed text-balance">
              {sher.translation}
            </p>
          )}
          <p className="font-sans-ui text-[11px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">
            — {sher.poet}
          </p>
        </div>
      </div>
    </aside>
  );
}
