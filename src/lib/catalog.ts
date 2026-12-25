import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type {
  FrameMoulding,
  FrameFamily,
  MouldingSizeRule,
  FrameSize,
  SampleArtwork as PrismaSampleArtwork,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { getPublicUrl } from "@/lib/storage";
import {
  DEFAULT_FRAME_SKINS,
  FRAME_SIZES,
  SAMPLE_ARTWORKS,
  type CatalogData,
  type FrameRenderMode,
  type FrameSkin,
  type FrameSizeSpec,
  type SampleArtwork,
  type SizePriceOverride,
} from "@/lib/frames";

type MouldingWithRules = FrameMoulding & { sizeRules: MouldingSizeRule[] };

function mapRenderMode(mode: FrameMoulding["renderMode"]): FrameRenderMode {
  return mode === "CORNER_CAP" ? "corner_cap" : "miter_rail";
}

export function mapSize(size: FrameSize): FrameSizeSpec {
  return {
    id: size.id,
    code: size.code,
    label: size.label,
    innerWidthMm: size.innerWidthMm,
    innerHeightMm: size.innerHeightMm,
    emptyPricePkr: size.emptyPricePkr,
    framedPricePkr: size.framedPricePkr,
  };
}

export function mapMouldingToSkin(
  moulding: MouldingWithRules,
  family: Pick<FrameFamily, "slug" | "name" | "urduName">,
  sizes: FrameSizeSpec[]
): FrameSkin | null {
  if (!moulding.railKey) return null;
  const ruleBySizeId = new Map(moulding.sizeRules.map((r) => [r.sizeId, r]));
  const hasRules = moulding.sizeRules.length > 0;

  const availableSizes: string[] = [];
  const inStockSizes: string[] = [];
  const priceOverrides: Record<string, SizePriceOverride> = {};

  for (const size of sizes) {
    const rule = ruleBySizeId.get(size.id);
    if (!hasRules || rule?.isAvailable) {
      availableSizes.push(size.code);
      if (!hasRules || rule?.isInStock) {
        inStockSizes.push(size.code);
      }
    }
    if (rule && (rule.emptyPricePkr != null || rule.framedPricePkr != null)) {
      priceOverrides[size.code] = {
        emptyPricePkr: rule.emptyPricePkr ?? undefined,
        framedPricePkr: rule.framedPricePkr ?? undefined,
      };
    }
  }

  const version = moulding.updatedAt.getTime().toString(36);

  return {
    id: moulding.id,
    slug: moulding.slug,
    sku: moulding.sku ?? undefined,
    familyId: family.slug,
    familyName: family.name,
    familyUrduName: family.urduName ?? undefined,
    name: moulding.name,
    nameUrdu: moulding.nameUrdu ?? undefined,
    subtitle: moulding.subtitle ?? "",
    finishTag: moulding.finishTag,
    renderMode: mapRenderMode(moulding.renderMode),
    railUrl: getPublicUrl(moulding.railKey, version),
    depthUrl: moulding.depthKey
      ? getPublicUrl(moulding.depthKey, version)
      : undefined,
    cornerUrl: moulding.cornerKey
      ? getPublicUrl(moulding.cornerKey, version)
      : undefined,
    filterCss: moulding.filterCss || "none",
    faceWidthMm: moulding.faceWidthMm,
    rabbetDepthMm: moulding.rabbetDepthMm,
    profileDepthMm: moulding.profileDepthMm ?? undefined,
    accentHex: moulding.accentHex,
    secondaryAccentHex: moulding.secondaryAccentHex,
    inStock: moulding.isInStock,
    availableSizes,
    inStockSizes,
    priceOverrides:
      Object.keys(priceOverrides).length > 0 ? priceOverrides : undefined,
  };
}

function mapSample(sample: PrismaSampleArtwork): SampleArtwork {
  return {
    id: sample.id,
    slug: sample.slug,
    label: sample.label,
    alt: sample.alt || sample.label,
    src: getPublicUrl(sample.key, sample.updatedAt.getTime().toString(36)),
  };
}

export function fallbackCatalog(): CatalogData {
  return {
    skins: DEFAULT_FRAME_SKINS,
    sizes: FRAME_SIZES,
    samples: SAMPLE_ARTWORKS,
  };
}

export async function getCatalog({ allowDefaults = true } = {}): Promise<CatalogData> {
  const [families, sizeRows, sampleRows] = await Promise.all([
    prisma.frameFamily.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        mouldings: {
          where: { isActive: true, railKey: { not: null } },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          include: { sizeRules: true },
        },
      },
    }),
    prisma.frameSize.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    prisma.sampleArtwork.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  const sizes = sizeRows.map(mapSize);
  const skins: FrameSkin[] = [];
  for (const family of families) {
    for (const moulding of family.mouldings) {
      const skin = mapMouldingToSkin(moulding, family, sizes);
      if (skin) skins.push(skin);
    }
  }

  const samples = sampleRows.map(mapSample);

  return {
    skins: skins.length > 0 || !allowDefaults ? skins : DEFAULT_FRAME_SKINS,
    sizes: sizes.length > 0 || !allowDefaults ? sizes : FRAME_SIZES,
    samples: samples.length > 0 ? samples : SAMPLE_ARTWORKS,
  };
}

export async function getPartnerCatalog() {
  "use cache";
  cacheTag("catalog");
  cacheLife({ stale: 0, revalidate: 30, expire: 120 });
  return getCatalog({ allowDefaults: false });
}

async function getCatalogCached(): Promise<CatalogData> {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return getCatalog();
}

/**
 * Catalogue read for public pages: uses Postgres when available and falls back
 * to the bundled launch catalogue during local preview or before seeding.
 */
export async function getCatalogSafe(): Promise<CatalogData> {
  try {
    const catalog = await getCatalogCached();
    if (catalog.skins.length === 0) return fallbackCatalog();
    return catalog;
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.warn(
        "[catalog] Postgres unavailable, serving bundled fallback catalogue:",
        error instanceof Error ? error.message : error
      );
    }
    return fallbackCatalog();
  }
}
