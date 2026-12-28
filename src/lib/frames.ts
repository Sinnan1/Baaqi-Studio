export type FrameRenderMode = "miter_rail" | "corner_cap";
export type ProductMode = "framed" | "empty";
export type Orientation = "portrait" | "landscape";

export interface SizePriceOverride {
  emptyPricePkr?: number;
  framedPricePkr?: number;
}

export interface FrameSkin {
  id: string;
  slug: string;
  sku?: string;
  familyId: string;
  familyName: string;
  familyUrduName?: string;
  name: string;
  nameUrdu?: string;
  subtitle: string;
  finishTag: string;
  renderMode: FrameRenderMode;
  railUrl: string;
  depthUrl?: string;
  cornerUrl?: string;
  filterCss: string;
  faceWidthMm: number;
  rabbetDepthMm: number;
  profileDepthMm?: number;
  accentHex: string;
  secondaryAccentHex?: string | null;
  /** Optional list of supported size codes (omit = all sizes supported) */
  availableSizes?: string[];
  /** Optional list of currently in-stock size codes (omit = all available sizes in stock) */
  inStockSizes?: string[];
  /** Whether this color finish is currently in stock (default true) */
  inStock?: boolean;
  /** Optional per-size PKR price overrides for this moulding */
  priceOverrides?: Record<string, SizePriceOverride>;
}

export function isSkinInStock(skin: FrameSkin): boolean {
  return skin.inStock !== false;
}

export function isSizeAvailableForSkin(skin: FrameSkin, sizeCode: string): boolean {
  if (!skin.availableSizes) return true;
  return skin.availableSizes.includes(sizeCode);
}

export function isSizeInStockForSkin(skin: FrameSkin, sizeCode: string): boolean {
  if (!isSkinInStock(skin)) return false;
  if (!isSizeAvailableForSkin(skin, sizeCode)) return false;
  if (!skin.inStockSizes) return true;
  return skin.inStockSizes.includes(sizeCode);
}

export function getSkinSizePrice(
  skin: FrameSkin,
  size: FrameSizeSpec,
  mode: ProductMode
): number {
  const override = skin.priceOverrides?.[size.code];
  if (mode === "framed") {
    return override?.framedPricePkr ?? size.framedPricePkr;
  }
  return override?.emptyPricePkr ?? size.emptyPricePkr;
}

export interface FrameFamily {
  familyId: string;
  familyName: string;
  urduName: string;
  variants: FrameSkin[];
}

const FAMILY_URDU: Record<string, string> = {
  "woven-tile": "بُناوٹ",
  "rounded-walnut": "اخروٹ",
  "filigree-bevel": "بیل بوٹا",
  "baroque-scroll": "نقشِ کہن",
  "distressed-pewter": "کہنہ چاندی",
};

export function getFrameFamilies(skins: FrameSkin[] = DEFAULT_FRAME_SKINS): FrameFamily[] {
  const map = new Map<string, FrameFamily>();
  for (const skin of skins) {
    const existing = map.get(skin.familyId);
    if (existing) {
      existing.variants.push(skin);
    } else {
      map.set(skin.familyId, {
        familyId: skin.familyId,
        familyName: skin.familyName,
        urduName: skin.familyUrduName ?? FAMILY_URDU[skin.familyId] ?? "",
        variants: [skin],
      });
    }
  }
  return Array.from(map.values());
}

export interface FrameSizeSpec {
  id: string;
  code: string;
  label: string;
  innerWidthMm: number;
  innerHeightMm: number;
  emptyPricePkr: number;
  framedPricePkr: number;
}

export const FRAME_SIZES: FrameSizeSpec[] = [
  {
    id: "sz-5x7",
    code: "5x7",
    label: "5 × 7 in",
    innerWidthMm: 127,
    innerHeightMm: 178,
    emptyPricePkr: 2400,
    framedPricePkr: 3600,
  },
  {
    id: "sz-8x10",
    code: "8x10",
    label: "8 × 10 in",
    innerWidthMm: 203,
    innerHeightMm: 254,
    emptyPricePkr: 3400,
    framedPricePkr: 5200,
  },
  {
    id: "sz-a4",
    code: "A4",
    label: "A4",
    innerWidthMm: 210,
    innerHeightMm: 297,
    emptyPricePkr: 3800,
    framedPricePkr: 5800,
  },
  {
    id: "sz-a3",
    code: "A3",
    label: "A3",
    innerWidthMm: 297,
    innerHeightMm: 420,
    emptyPricePkr: 5800,
    framedPricePkr: 8900,
  },
];

/**
 * Launch catalog powered by our verified Nano Banana 3 Frame Skin sprites
 * (`/skins/antique-bronze-scroll/{rail,depth,corner}.png`).
 * Additional variants demonstrate separating carving shape from surface finish.
 */
export const DEFAULT_FRAME_SKINS: FrameSkin[] = [
  {
    id: "m-woven-gold",
    slug: "woven-gold-tile",
    sku: "ZZ 26A-GL",
    familyId: "woven-tile",
    familyName: "Woven Tile",
    name: "Woven Gold Tile",
    subtitle: "Hand-textured embossed gold brick moulding with warm metallic grooves.",
    finishTag: "Woven Gold",
    renderMode: "miter_rail",
    railUrl: "/skins/woven-gold-tile/rail.png",
    depthUrl: "/skins/woven-gold-tile/depth.png",
    cornerUrl: "/skins/woven-gold-tile/corner.png",
    filterCss: "none",
    faceWidthMm: 38,
    rabbetDepthMm: 18,
    accentHex: "#b07a24",
  },
  {
    id: "m-woven-copper",
    slug: "woven-copper-tile",
    sku: "ZZ 26A-CO",
    familyId: "woven-tile",
    familyName: "Woven Tile",
    name: "Woven Copper Tile",
    subtitle: "Dark espresso-copper embossed brick moulding with brushed wood-grain relief.",
    finishTag: "Woven Copper",
    renderMode: "miter_rail",
    railUrl: "/skins/woven-copper-tile/rail.png",
    depthUrl: "/skins/woven-copper-tile/depth.png",
    filterCss: "none",
    faceWidthMm: 38,
    rabbetDepthMm: 18,
    accentHex: "#5c3422",
  },
  {
    id: "m-rounded-walnut",
    slug: "rounded-walnut-brown",
    sku: "ZZ 88-BR",
    familyId: "rounded-walnut",
    familyName: "Rounded Wood",
    name: "Rounded Walnut Brown",
    subtitle: "Smooth half-round dark walnut woodgrain moulding with a soft satin sheen.",
    finishTag: "Walnut Brown",
    renderMode: "miter_rail",
    railUrl: "/skins/rounded-walnut-brown/rail.png",
    depthUrl: "/skins/rounded-walnut-brown/depth.png",
    filterCss: "none",
    faceWidthMm: 38,
    rabbetDepthMm: 18,
    accentHex: "#4d2717",
  },
  {
    id: "m-white-gold",
    slug: "white-gold-filigree",
    sku: "ZZ 30A-WH",
    familyId: "filigree-bevel",
    familyName: "Filigree Bevel",
    name: "White & Gold Filigree",
    subtitle: "Crisp satin white bevelled moulding with an embossed gold filigree outer border.",
    finishTag: "White & Gold",
    renderMode: "miter_rail",
    railUrl: "/skins/white-gold-filigree/rail.png",
    depthUrl: "/skins/white-gold-filigree/depth.png",
    filterCss: "none",
    faceWidthMm: 25,
    rabbetDepthMm: 18,
    accentHex: "#d6c59e",
  },
  {
    id: "m-silver-charcoal",
    slug: "silver-charcoal-filigree",
    sku: "ZZ 30A-SL",
    familyId: "filigree-bevel",
    familyName: "Filigree Bevel",
    name: "Brushed Silver & Charcoal",
    subtitle: "Brushed champagne-silver bevelled moulding with an embossed charcoal-silver filigree border.",
    finishTag: "Silver & Charcoal",
    renderMode: "miter_rail",
    railUrl: "/skins/silver-charcoal-filigree/rail.png",
    depthUrl: "/skins/silver-charcoal-filigree/depth.png",
    filterCss: "none",
    faceWidthMm: 25,
    rabbetDepthMm: 18,
    accentHex: "#8d8a82",
  },
  {
    id: "m-bronze",
    slug: "antique-bronze-scroll",
    familyId: "baroque-scroll",
    familyName: "Baroque Scroll",
    name: "Antique Bronze Scroll",
    subtitle: "Hand-rubbed brown bronze with raised gilt baroque relief and beaded lip.",
    finishTag: "Antique Bronze",
    renderMode: "miter_rail",
    railUrl: "/skins/antique-bronze-scroll/rail.png",
    depthUrl: "/skins/antique-bronze-scroll/depth.png",
    cornerUrl: "/skins/antique-bronze-scroll/corner.png",
    filterCss: "none",
    faceWidthMm: 44,
    rabbetDepthMm: 18,
    accentHex: "#7b5a34",
  },
  {
    id: "m-pewter-gold",
    slug: "distressed-pewter-gold",
    sku: "ZZ 45-SL",
    familyId: "distressed-pewter",
    familyName: "Distressed Pewter",
    name: "Distressed Pewter & Gold",
    subtitle: "Antiqued silver-pewter moulding with warm rust patina and a burnished gilt inner lip.",
    finishTag: "Pewter & Gold",
    renderMode: "miter_rail",
    railUrl: "/skins/distressed-pewter-gold/rail.png",
    depthUrl: "/skins/distressed-pewter-gold/depth.png",
    cornerUrl: "/skins/distressed-pewter-gold/corner.png",
    filterCss: "none",
    faceWidthMm: 51,
    rabbetDepthMm: 18,
    accentHex: "#a88d68",
  },
  {
    id: "m-gold",
    slug: "imperial-gilt-gold",
    familyId: "baroque-scroll",
    familyName: "Baroque Scroll",
    name: "Imperial Gilt Gold",
    subtitle: "Luminous warm gold finish highlighting the stippled ground and floral crest.",
    finishTag: "Warm Gold",
    renderMode: "miter_rail",
    railUrl: "/skins/antique-bronze-scroll/rail.png",
    depthUrl: "/skins/antique-bronze-scroll/depth.png",
    cornerUrl: "/skins/antique-bronze-scroll/corner.png",
    filterCss: "brightness(1.24) saturate(1.18) hue-rotate(8deg) contrast(1.06)",
    faceWidthMm: 44,
    rabbetDepthMm: 18,
    accentHex: "#b68f40",
  },
  {
    id: "m-ivory",
    slug: "champagne-ivory-scroll",
    familyId: "baroque-scroll",
    familyName: "Baroque Scroll",
    name: "Champagne Ivory Scroll",
    subtitle: "A soft ivory patina that complements pencil sketches and black-and-white photographs.",
    finishTag: "Champagne Ivory",
    renderMode: "miter_rail",
    railUrl: "/skins/antique-bronze-scroll/rail.png",
    depthUrl: "/skins/antique-bronze-scroll/depth.png",
    cornerUrl: "/skins/antique-bronze-scroll/corner.png",
    filterCss: "brightness(1.52) saturate(0.32) contrast(0.92)",
    faceWidthMm: 44,
    rabbetDepthMm: 18,
    accentHex: "#c9c0b0",
  },
  {
    id: "m-obsidian",
    slug: "obsidian-brass-scroll",
    familyId: "baroque-scroll",
    familyName: "Baroque Scroll",
    name: "Obsidian & Brass Scroll",
    subtitle: "Deep charcoal bronze with quiet brass edge highlights for modern interiors.",
    finishTag: "Obsidian Brass",
    renderMode: "miter_rail",
    railUrl: "/skins/antique-bronze-scroll/rail.png",
    depthUrl: "/skins/antique-bronze-scroll/depth.png",
    cornerUrl: "/skins/antique-bronze-scroll/corner.png",
    filterCss: "brightness(0.68) saturate(0.45) contrast(1.24)",
    faceWidthMm: 44,
    rabbetDepthMm: 18,
    accentHex: "#2d2a26",
  },
];

export interface SampleArtwork {
  id: string;
  slug: string;
  label: string;
  alt: string;
  src: string;
}

export interface CatalogData {
  skins: FrameSkin[];
  sizes: FrameSizeSpec[];
  samples: SampleArtwork[];
}

export const SAMPLE_ARTWORKS: SampleArtwork[] = [
  {
    id: "lahore",
    slug: "lahore",
    label: "Shalimar Gardens, Lahore",
    alt: "Shalimar Gardens, Lahore in warm architectural light",
    src: "/samples/lahore.jpg",
  },
  {
    id: "floral",
    slug: "floral",
    label: "Still Life Floral",
    alt: "Still life floral painting in muted tones",
    src: "/samples/floral.webp",
  },
];
