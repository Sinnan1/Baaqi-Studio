import React from "react";

const FONTS = [
  {
    id: "aref-ruqaa",
    name: "Aref Ruqaa",
    vibe: "Dramatic Ruq'ah calligraphy — sharp, fashion-house edge (best for Hero & Logo mark)",
    family: "'Aref Ruqaa', serif",
    weight: 700,
    lineHeight: 1.5,
  },
  {
    id: "amiri",
    name: "Amiri",
    vibe: "Classical literary manuscript serif — refined, timeless, high-contrast elegance",
    family: "'Amiri', serif",
    weight: 700,
    lineHeight: 1.55,
  },
  {
    id: "reem-kufi",
    name: "Reem Kufi",
    vibe: "Architectural geometric Kufic — modern museum poster edge, bold & unexpected",
    family: "'Reem Kufi', sans-serif",
    weight: 600,
    lineHeight: 1.4,
  },
  {
    id: "gulzar",
    name: "Gulzar",
    vibe: "Contemporary literary Nastaliq — sharp terminals, paired natively for bilingual layouts",
    family: "'Gulzar', serif",
    weight: 400,
    lineHeight: 1.85,
  },
  {
    id: "rakkas",
    name: "Rakkas",
    vibe: "Bold hand-painted display poster — dramatic thick/thin contrast, huge personality",
    family: "'Rakkas', serif",
    weight: 400,
    lineHeight: 1.5,
  },
  {
    id: "katibeh",
    name: "Katibeh",
    vibe: "Tall sculptural magazine display — elegant vertical strokes & luxury flair",
    family: "'Katibeh', serif",
    weight: 400,
    lineHeight: 1.55,
  },
  {
    id: "vibes",
    name: "Vibes",
    vibe: "Flowing signature calligraphy — expressive, romantic accent for hero/footer stamp",
    family: "'Vibes', serif",
    weight: 400,
    lineHeight: 1.55,
  },
  {
    id: "scheherazade-new",
    name: "Scheherazade New",
    vibe: "Royal literary book serif — classic heritage warmth with full Urdu glyph coverage",
    family: "'Scheherazade New', serif",
    weight: 700,
    lineHeight: 1.65,
  },
  {
    id: "lateef",
    name: "Lateef",
    vibe: "Slender traditional Urdu/Sindhi hand — soft, airy, restrained museum plaque feel",
    family: "'Lateef', serif",
    weight: 700,
    lineHeight: 1.65,
  },
  {
    id: "noto-nastaliq",
    name: "Noto Nastaliq Urdu (Current)",
    vibe: "Traditional standard digital Nastaliq — readable baseline, softer editorial edge",
    family: "'Noto Nastaliq Urdu', serif",
    weight: 700,
    lineHeight: 2.0,
  },
];

const PLAQUES = ["بُناوٹ", "اخروٹ", "نقشِ کہن", "کہنہ چاندی"];

export default function FontLabPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] font-sans-ui">
      <link
        href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Aref+Ruqaa:wght@400;700&family=Gulzar&family=Katibeh&family=Lateef:wght@400;700&family=Rakkas&family=Reem+Kufi:wght@400;600;700&family=Scheherazade+New:wght@400;700&family=Vibes&display=swap"
        rel="stylesheet"
      />

      <div className="max-w-6xl mx-auto px-6 md:px-10 py-12 space-y-12">
        <header className="space-y-2 border-b border-[var(--ink)]/15 pb-6">
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--brass)]">
            Internal Typography Exploration
          </p>
          <h1 className="text-4xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
            BAAQI Urdu Font Lab
          </h1>
          <p className="text-sm text-[var(--ink-soft)]">
            Compare 5 distinct calligraphic &amp; architectural Urdu typefaces side-by-side next to Boska <strong>BAAQI</strong>.
          </p>
        </header>

        <div className="space-y-10">
          {FONTS.map((f, idx) => (
            <section
              key={f.id}
              className="border border-[var(--ink)]/15 bg-white overflow-hidden"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 py-4 border-b border-[var(--ink)]/10 bg-[var(--paper)]">
                <div className="flex items-baseline gap-3">
                  <span className="text-xs font-mono text-[var(--brass)]">0{idx + 1}</span>
                  <h2 className="text-lg font-bold">{f.name}</h2>
                </div>
                <p className="text-xs text-[var(--ink-soft)]">{f.vibe}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12">
                {/* 1. Hero lockup */}
                <div className="md:col-span-5 bg-[var(--stone)] p-8 flex flex-col justify-between gap-6">
                  <span
                    style={{ fontFamily: "var(--font-display)" }}
                    className="text-6xl font-bold leading-none tracking-[-0.04em]"
                  >
                    BAAQI
                  </span>
                  <div className="text-right">
                    <span
                      dir="rtl"
                      style={{
                        fontFamily: f.family,
                        fontWeight: f.weight,
                        lineHeight: f.lineHeight,
                      }}
                      className="text-7xl md:text-8xl text-[var(--brass)] block"
                    >
                      باقی
                    </span>
                  </div>
                </div>

                {/* 2. Poem + plaques */}
                <div className="md:col-span-5 p-8 flex flex-col justify-between gap-6 bg-[var(--paper)]">
                  <p
                    dir="rtl"
                    style={{
                      fontFamily: f.family,
                      fontWeight: f.weight,
                      lineHeight: f.lineHeight,
                    }}
                    className="text-3xl md:text-4xl text-[var(--ink)]"
                  >
                    لمحے گزر جاتے ہیں۔
                    <br />
                    تصویر رہ جاتی ہے۔
                  </p>
                  <div className="flex flex-wrap justify-end gap-5 pt-3 border-t border-[var(--ink)]/10">
                    {PLAQUES.map((p) => (
                      <span
                        key={p}
                        dir="rtl"
                        style={{
                          fontFamily: f.family,
                          fontWeight: 400,
                          lineHeight: f.lineHeight,
                        }}
                        className="text-xl text-[var(--ink-soft)]"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 3. Dark stamp */}
                <div className="md:col-span-2 bg-[var(--ink)] p-6 flex items-center justify-center">
                  <span
                    dir="rtl"
                    style={{
                      fontFamily: f.family,
                      fontWeight: f.weight,
                      lineHeight: f.lineHeight,
                    }}
                    className="text-5xl text-[#c9a86a]"
                  >
                    باقی۔
                  </span>
                </div>
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
