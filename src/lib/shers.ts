export interface Sher {
  lines: readonly string[];
  poet: string;
  translation?: string;
}

export const SHERS = {
  home: {
    lines: ["صرف تصویر رہ گئی باقی", "جس میں ہم ایک ساتھ بیٹھے ہیں"],
    poet: "Ataul Hasan",
    translation:
      "Only the photograph remains — the one in which we sit together.",
  },
  frames: {
    lines: ["اور کیا دیکھنے کو باقی ہے", "آپ سے دل لگا کے دیکھ لیا"],
    poet: "Faiz Ahmad Faiz",
    translation:
      "What else remains to be seen, now that I have given my heart to you?",
  },
  about: {
    lines: [
      "باقی جہاں میں قیس نہ فرہاد رہ گیا",
      "افسانہ عاشقوں کا فقط یاد رہ گیا",
    ],
    poet: "Daagh Dehlvi",
    translation:
      "Neither Qais nor Farhad remains in this world; only the story of lovers stayed behind.",
  },
  guide: {
    lines: ["حسین راتوں، جمیل تاروں کی یاد سی رہ گئی ہے باقی"],
    poet: "Saifuddin Saif",
    translation:
      "Only a faint memory of lovely nights and radiant stars remains.",
  },
} satisfies Record<string, Sher>;

export type SherKey = keyof typeof SHERS;
