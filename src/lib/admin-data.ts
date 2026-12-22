import "server-only";
import crypto from "node:crypto";
import { z } from "zod";
import type {
  FrameFamily,
  FrameMoulding,
  FrameSize,
  MouldingPrompt,
  MouldingSizeRule,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/http";
import { deleteObject, getPublicUrl, putObject } from "@/lib/storage";
import {
  mapMouldingToSkin,
  mapSize,
} from "@/lib/catalog";
import {
  buildDefaultPrompts,
  LIBRARY_PROMPT_KINDS,
  type PromptKind,
} from "@/lib/prompt-templates";
import type {
  AdminFamily,
  AdminFramesData,
  AdminMediaDTO,
  AdminMoulding,
  AdminSampleDTO,
  AdminSizeRule,
} from "@/lib/order-types";

type MouldingFull = FrameMoulding & {
  sizeRules: MouldingSizeRule[];
  prompts: MouldingPrompt[];
  _count?: { orderItems: number };
};

export function slugify(value: string): string {
  const slug = value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "moulding";
}

function defaultPromptsFor(moulding: {
  name: string;
  subtitle?: string | null;
  finishTag?: string | null;
  faceWidthMm: number;
  rabbetDepthMm: number;
}): Record<PromptKind, string> {
  return buildDefaultPrompts({
    name: moulding.name,
    subtitle: moulding.subtitle,
    finishTag: moulding.finishTag,
    faceWidthMm: moulding.faceWidthMm,
    rabbetDepthMm: moulding.rabbetDepthMm,
  });
}

function assetUrl(key: string | null, updatedAt: Date): string | null {
  if (!key) return null;
  return getPublicUrl(key, updatedAt.getTime().toString(36));
}

export function mapAdminMoulding(
  moulding: MouldingFull,
  family: Pick<FrameFamily, "slug" | "name" | "urduName">,
  sizes: FrameSize[]
): AdminMoulding {
  const defaults = defaultPromptsFor(moulding);
  const prompts = { ...defaults };
  for (const row of moulding.prompts) {
    prompts[row.kind as PromptKind] = row.body;
  }

  const ruleBySizeId = new Map(moulding.sizeRules.map((r) => [r.sizeId, r]));
  const sizeRules: AdminSizeRule[] = sizes.map((size) => {
    const rule = ruleBySizeId.get(size.id);
    return {
      sizeId: size.id,
      sizeCode: size.code,
      sizeLabel: size.label,
      isAvailable: rule ? rule.isAvailable : true,
      isInStock: rule ? rule.isInStock : true,
      emptyPricePkr: rule?.emptyPricePkr ?? null,
      framedPricePkr: rule?.framedPricePkr ?? null,
      baseEmptyPricePkr: size.emptyPricePkr,
      baseFramedPricePkr: size.framedPricePkr,
    };
  });

  const previewSkin = mapMouldingToSkin(
    { ...moulding, sizeRules: moulding.sizeRules },
    family,
    sizes.map(mapSize)
  );

  return {
    id: moulding.id,
    slug: moulding.slug,
    sku: moulding.sku,
    name: moulding.name,
    nameUrdu: moulding.nameUrdu,
    subtitle: moulding.subtitle ?? "",
    finishTag: moulding.finishTag,
    familyId: moulding.familyId,
    familyName: family.name,
    renderMode:
      moulding.renderMode === "CORNER_CAP" ? "CORNER_CAP" : "MITER_RAIL",
    railKey: moulding.railKey,
    depthKey: moulding.depthKey,
    cornerKey: moulding.cornerKey,
    railUrl: assetUrl(moulding.railKey, moulding.updatedAt),
    depthUrl: assetUrl(moulding.depthKey, moulding.updatedAt),
    cornerUrl: assetUrl(moulding.cornerKey, moulding.updatedAt),
    filterCss: moulding.filterCss || "none",
    faceWidthMm: moulding.faceWidthMm,
    rabbetDepthMm: moulding.rabbetDepthMm,
    accentHex: moulding.accentHex,
    isActive: moulding.isActive,
    isInStock: moulding.isInStock,
    sortOrder: moulding.sortOrder,
    updatedAt: moulding.updatedAt.toISOString(),
    sizeRules,
    prompts,
    previewSkin,
    orderItemCount: moulding._count?.orderItems ?? 0,
  };
}

export async function getAdminFramesData(): Promise<AdminFramesData> {
  const [families, sizes] = await Promise.all([
    prisma.frameFamily.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        mouldings: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          include: {
            sizeRules: true,
            prompts: true,
            _count: { select: { orderItems: true } },
          },
        },
      },
    }),
    prisma.frameSize.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
  ]);

  const adminFamilies: AdminFamily[] = families.map((f) => ({
    id: f.id,
    slug: f.slug,
    name: f.name,
    urduName: f.urduName,
    sortOrder: f.sortOrder,
    mouldingCount: f.mouldings.length,
  }));

  const mouldings: AdminMoulding[] = [];
  for (const family of families) {
    for (const m of family.mouldings) {
      mouldings.push(mapAdminMoulding(m, family, sizes));
    }
  }

  return {
    families: adminFamilies,
    mouldings,
    sizes: sizes.map(mapSize),
  };
}

async function uniqueMouldingSlug(base: string, excludeId?: string) {
  const root = slugify(base);
  let candidate = root;
  for (let i = 2; i <= 200; i += 1) {
    const existing = await prisma.frameMoulding.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing || existing.id === excludeId) return candidate;
    candidate = `${root}-${i}`;
  }
  return `${root}-${crypto.randomBytes(3).toString("hex")}`;
}

const sizeRuleInputSchema = z.object({
  sizeId: z.string().trim().min(1),
  isAvailable: z.boolean().optional(),
  isInStock: z.boolean().optional(),
  emptyPricePkr: z.number().int().min(0).max(10_000_000).nullable().optional(),
  framedPricePkr: z.number().int().min(0).max(10_000_000).nullable().optional(),
});

const mouldingBaseSchema = z.object({
  name: z.string().trim().min(2, "Moulding name is required.").max(120),
  nameUrdu: z.string().trim().max(120).optional(),
  slug: z.string().trim().max(80).optional(),
  sku: z.string().trim().max(60).optional(),
  subtitle: z.string().trim().max(280).optional(),
  finishTag: z.string().trim().min(1, "Finish name is required.").max(60),
  familyId: z.string().trim().min(1).optional(),
  newFamilyName: z.string().trim().max(80).optional(),
  newFamilyUrdu: z.string().trim().max(80).optional(),
  renderMode: z.enum(["MITER_RAIL", "CORNER_CAP"]).optional(),
  filterCss: z.string().trim().max(200).optional(),
  faceWidthMm: z.number().int().min(5).max(300),
  rabbetDepthMm: z.number().int().min(1).max(200),
  accentHex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Accent color must be a hex value like #7b5a34.")
    .optional(),
  isActive: z.boolean().optional(),
  isInStock: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  sizeRules: z.array(sizeRuleInputSchema).optional(),
});

const createMouldingSchema = mouldingBaseSchema.extend({
  familyId: z.string().trim().min(1).optional(),
  newFamilyName: z.string().trim().min(1, "Choose a family or name a new one.").max(80).optional(),
});

const updateMouldingSchema = mouldingBaseSchema.partial().extend({
  familyId: z.string().trim().min(1).optional(),
});

export async function createMoulding(raw: unknown): Promise<AdminFramesData> {
  const input = createMouldingSchema.parse(raw);
  if (!input.familyId && !input.newFamilyName) {
    throw new ApiError("Choose a frame family or enter a new family name.", 400);
  }

  let familyId = input.familyId;
  if (familyId) {
    const family = await prisma.frameFamily.findUnique({ where: { id: familyId } });
    if (!family) throw new ApiError("The selected frame family no longer exists.", 404);
  } else if (input.newFamilyName) {
    const famSlug = slugify(input.newFamilyName);
    const existing = await prisma.frameFamily.findUnique({ where: { slug: famSlug } });
    if (existing) {
      familyId = existing.id;
    } else {
      const maxOrder = await prisma.frameFamily.aggregate({ _max: { sortOrder: true } });
      const created = await prisma.frameFamily.create({
        data: {
          slug: famSlug,
          name: input.newFamilyName,
          urduName: input.newFamilyUrdu?.trim() || null,
          sortOrder: (maxOrder._max.sortOrder ?? -1) + 1,
        },
      });
      familyId = created.id;
    }
  }
  if (!familyId) throw new ApiError("Frame family is required.", 400);

  const sizes = await prisma.frameSize.findMany({ orderBy: { sortOrder: "asc" } });
  const slug = await uniqueMouldingSlug(input.slug || input.name);
  const finishTag = input.finishTag;
  const subtitle = input.subtitle || "";
  const faceWidthMm = input.faceWidthMm;
  const rabbetDepthMm = input.rabbetDepthMm;

  const maxOrder = await prisma.frameMoulding.aggregate({ _max: { sortOrder: true } });
  const ruleInputBySize = new Map(
    (input.sizeRules ?? []).map((rule) => [rule.sizeId, rule])
  );
  const defaults = defaultPromptsFor({
    name: input.name,
    subtitle,
    finishTag,
    faceWidthMm,
    rabbetDepthMm,
  });

  await prisma.frameMoulding.create({
    data: {
      slug,
      sku: input.sku?.trim() || null,
      name: input.name,
      nameUrdu: input.nameUrdu?.trim() || null,
      subtitle,
      finishTag,
      familyId,
      renderMode: input.renderMode ?? "MITER_RAIL",
      filterCss: input.filterCss?.trim() || "none",
      faceWidthMm,
      rabbetDepthMm,
      accentHex: input.accentHex || "#7b5a34",
      isActive: input.isActive ?? true,
      isInStock: input.isInStock ?? true,
      sortOrder: input.sortOrder ?? (maxOrder._max.sortOrder ?? -1) + 1,
      sizeRules: {
        create: sizes.map((size) => {
          const r = ruleInputBySize.get(size.id);
          return {
            sizeId: size.id,
            isAvailable: r?.isAvailable ?? true,
            isInStock: r?.isInStock ?? true,
            emptyPricePkr: r?.emptyPricePkr ?? null,
            framedPricePkr: r?.framedPricePkr ?? null,
          };
        }),
      },
      prompts: {
        create: LIBRARY_PROMPT_KINDS.map((kind) => ({
          kind,
          body: defaults[kind],
        })),
      },
    },
  });

  return getAdminFramesData();
}

export async function updateMoulding(
  id: string,
  raw: unknown
): Promise<AdminFramesData> {
  const input = updateMouldingSchema.parse(raw);
  const existing = await prisma.frameMoulding.findUnique({ where: { id } });
  if (!existing) throw new ApiError("Moulding not found.", 404);

  const data: Prisma.FrameMouldingUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.nameUrdu !== undefined) data.nameUrdu = input.nameUrdu || null;
  if (input.sku !== undefined) data.sku = input.sku.trim() || null;
  if (input.subtitle !== undefined) data.subtitle = input.subtitle;
  if (input.finishTag !== undefined) data.finishTag = input.finishTag;
  if (input.renderMode !== undefined) data.renderMode = input.renderMode;
  if (input.filterCss !== undefined) data.filterCss = input.filterCss.trim() || "none";
  if (input.faceWidthMm !== undefined) data.faceWidthMm = input.faceWidthMm;
  if (input.rabbetDepthMm !== undefined) data.rabbetDepthMm = input.rabbetDepthMm;
  if (input.accentHex !== undefined) data.accentHex = input.accentHex;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  if (input.isInStock !== undefined) data.isInStock = input.isInStock;
  if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
  if (input.familyId !== undefined && input.familyId !== existing.familyId) {
    const family = await prisma.frameFamily.findUnique({ where: { id: input.familyId } });
    if (!family) throw new ApiError("The selected frame family no longer exists.", 404);
    data.family = { connect: { id: family.id } };
  }
  if (input.slug !== undefined) {
    const requested = slugify(input.slug);
    if (requested !== existing.slug) {
      data.slug = await uniqueMouldingSlug(requested, id);
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.frameMoulding.update({ where: { id }, data });
    for (const rule of input.sizeRules ?? []) {
      await tx.mouldingSizeRule.upsert({
        where: { mouldingId_sizeId: { mouldingId: id, sizeId: rule.sizeId } },
        create: {
          mouldingId: id,
          sizeId: rule.sizeId,
          isAvailable: rule.isAvailable ?? true,
          isInStock: rule.isInStock ?? true,
          emptyPricePkr: rule.emptyPricePkr ?? null,
          framedPricePkr: rule.framedPricePkr ?? null,
        },
        update: {
          ...(rule.isAvailable !== undefined ? { isAvailable: rule.isAvailable } : {}),
          ...(rule.isInStock !== undefined ? { isInStock: rule.isInStock } : {}),
          ...(rule.emptyPricePkr !== undefined
            ? { emptyPricePkr: rule.emptyPricePkr }
            : {}),
          ...(rule.framedPricePkr !== undefined
            ? { framedPricePkr: rule.framedPricePkr }
            : {}),
        },
      });
    }
  });

  return getAdminFramesData();
}

export async function deleteMoulding(id: string): Promise<AdminFramesData> {
  const existing = await prisma.frameMoulding.findUnique({
    where: { id },
    include: { _count: { select: { orderItems: true } } },
  });
  if (!existing) throw new ApiError("Moulding not found.", 404);
  if (existing._count.orderItems > 0) {
    throw new ApiError(
      "This moulding is part of existing orders and cannot be deleted. Deactivate it instead.",
      409
    );
  }
  const keys = [existing.railKey, existing.depthKey, existing.cornerKey].filter(
    (k): k is string => Boolean(k)
  );
  await prisma.frameMoulding.delete({ where: { id } });
  await prisma.mediaAsset.deleteMany({ where: { key: { in: keys } } });
  for (const key of keys) {
    await deleteObject(key).catch(() => undefined);
  }
  return getAdminFramesData();
}

export type FrameAssetKindInput = "rail" | "depth" | "corner";

const ASSET_FIELD: Record<FrameAssetKindInput, "railKey" | "depthKey" | "cornerKey"> = {
  rail: "railKey",
  depth: "depthKey",
  corner: "cornerKey",
};

const ASSET_MEDIA_KIND = {
  rail: "FRAME_RAIL",
  depth: "FRAME_DEPTH",
  corner: "FRAME_CORNER",
} as const;

export async function saveMouldingAsset(
  id: string,
  kind: FrameAssetKindInput,
  processed: {
    buffer: Buffer;
    mime: string;
    ext: string;
    width: number;
    height: number;
  },
  originalName: string
): Promise<AdminFramesData> {
  const existing = await prisma.frameMoulding.findUnique({ where: { id } });
  if (!existing) throw new ApiError("Moulding not found.", 404);

  const key = `frames/${existing.slug}/${kind}.png`;
  await putObject(key, processed.buffer, processed.mime);

  await prisma.$transaction(async (tx) => {
    await tx.mediaAsset.upsert({
      where: { key },
      create: {
        key,
        kind: ASSET_MEDIA_KIND[kind],
        mime: processed.mime,
        width: processed.width,
        height: processed.height,
        bytes: processed.buffer.byteLength,
        originalName,
      },
      update: {
        kind: ASSET_MEDIA_KIND[kind],
        mime: processed.mime,
        width: processed.width,
        height: processed.height,
        bytes: processed.buffer.byteLength,
        originalName,
      },
    });
    await tx.frameMoulding.update({
      where: { id },
      data: { [ASSET_FIELD[kind]]: key },
    });
  });

  return getAdminFramesData();
}

export async function removeMouldingAsset(
  id: string,
  kind: FrameAssetKindInput
): Promise<AdminFramesData> {
  const existing = await prisma.frameMoulding.findUnique({ where: { id } });
  if (!existing) throw new ApiError("Moulding not found.", 404);
  const field = ASSET_FIELD[kind];
  const key = existing[field];
  await prisma.frameMoulding.update({
    where: { id },
    data: { [field]: null },
  });
  if (key) {
    await prisma.mediaAsset.deleteMany({ where: { key } });
    await deleteObject(key).catch(() => undefined);
  }
  return getAdminFramesData();
}

const promptUpdateSchema = z.object({
  prompts: z.record(z.string(), z.string().max(8000)),
});

export async function saveMouldingPrompts(
  id: string,
  raw: unknown
): Promise<AdminFramesData> {
  const input = promptUpdateSchema.parse(raw);
  const existing = await prisma.frameMoulding.findUnique({ where: { id } });
  if (!existing) throw new ApiError("Moulding not found.", 404);

  const updates: { kind: PromptKind; body: string }[] = [];
  for (const kind of LIBRARY_PROMPT_KINDS) {
    const body = input.prompts[kind];
    if (typeof body === "string") updates.push({ kind, body: body.trim() });
  }
  if (updates.length === 0) throw new ApiError("No prompt text was provided.", 400);

  await prisma.$transaction(
    updates.map((u) =>
      prisma.mouldingPrompt.upsert({
        where: { mouldingId_kind: { mouldingId: id, kind: u.kind } },
        create: { mouldingId: id, kind: u.kind, body: u.body },
        update: { body: u.body },
      })
    )
  );
  return getAdminFramesData();
}

export async function updateFamily(
  id: string,
  raw: unknown
): Promise<AdminFramesData> {
  const input = z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      urduName: z.string().trim().max(80).nullable().optional(),
      sortOrder: z.number().int().min(0).max(10_000).optional(),
    })
    .parse(raw);
  const existing = await prisma.frameFamily.findUnique({ where: { id } });
  if (!existing) throw new ApiError("Frame family not found.", 404);
  await prisma.frameFamily.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.urduName !== undefined
        ? { urduName: input.urduName ? input.urduName : null }
        : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });
  return getAdminFramesData();
}

// ---------------------------------------------------------------------------
// Sample artworks + media library
// ---------------------------------------------------------------------------

export async function listAdminSamples(): Promise<AdminSampleDTO[]> {
  const samples = await prisma.sampleArtwork.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const keys = samples.map((s) => s.key);
  const assets = keys.length
    ? await prisma.mediaAsset.findMany({ where: { key: { in: keys } } })
    : [];
  const assetByKey = new Map(assets.map((a) => [a.key, a]));
  return samples.map((s) => {
    const asset = assetByKey.get(s.key);
    return {
      id: s.id,
      slug: s.slug,
      label: s.label,
      alt: s.alt,
      key: s.key,
      src: getPublicUrl(s.key, asset?.updatedAt.getTime().toString(36)),
      sortOrder: s.sortOrder,
      isActive: s.isActive,
      width: asset?.width ?? null,
      height: asset?.height ?? null,
    };
  });
}

async function uniqueSampleSlug(base: string) {
  const root = slugify(base);
  let candidate = root;
  for (let i = 2; i <= 200; i += 1) {
    const existing = await prisma.sampleArtwork.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    candidate = `${root}-${i}`;
  }
  return `${root}-${crypto.randomBytes(3).toString("hex")}`;
}

export async function createSampleArtwork(
  raw: { label: string; alt?: string; slug?: string },
  processed: {
    buffer: Buffer;
    mime: string;
    ext: string;
    width: number;
    height: number;
  },
  originalName: string
): Promise<AdminSampleDTO[]> {
  const input = z
    .object({
      label: z.string().trim().min(2, "Sample label is required.").max(120),
      alt: z.string().trim().max(240).optional(),
      slug: z.string().trim().max(80).optional(),
    })
    .parse(raw);

  const key = `samples/${crypto.randomUUID()}.${processed.ext}`;
  const slug = await uniqueSampleSlug(input.slug || input.label);
  await putObject(key, processed.buffer, processed.mime);
  const maxOrder = await prisma.sampleArtwork.aggregate({ _max: { sortOrder: true } });

  await prisma.$transaction(async (tx) => {
    await tx.mediaAsset.create({
      data: {
        key,
        kind: "SAMPLE_ARTWORK",
        mime: processed.mime,
        width: processed.width,
        height: processed.height,
        bytes: processed.buffer.byteLength,
        originalName,
      },
    });
    await tx.sampleArtwork.create({
      data: {
        slug,
        label: input.label,
        alt: input.alt || input.label,
        key,
        sortOrder: (maxOrder._max.sortOrder ?? -1) + 1,
      },
    });
  });

  return listAdminSamples();
}

const updateSampleSchema = z.object({
  label: z.string().trim().min(2).max(120).optional(),
  alt: z.string().trim().max(240).optional(),
  slug: z.string().trim().max(80).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  isActive: z.boolean().optional(),
});

export async function updateSampleArtwork(
  id: string,
  raw: unknown
): Promise<AdminSampleDTO[]> {
  const input = updateSampleSchema.parse(raw);
  const existing = await prisma.sampleArtwork.findUnique({ where: { id } });
  if (!existing) throw new ApiError("Sample artwork not found.", 404);
  let slug: string | undefined;
  if (input.slug && input.slug !== existing.slug) {
    slug = await uniqueSampleSlug(input.slug);
  } else if (input.slug === undefined && input.label && input.label !== existing.label) {
    slug = existing.slug;
  }
  await prisma.sampleArtwork.update({
    where: { id },
    data: {
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.alt !== undefined ? { alt: input.alt || input.label || existing.label } : {}),
      ...(slug !== undefined ? { slug } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
  return listAdminSamples();
}

export async function deleteSampleArtwork(id: string): Promise<AdminSampleDTO[]> {
  const existing = await prisma.sampleArtwork.findUnique({ where: { id } });
  if (!existing) throw new ApiError("Sample artwork not found.", 404);
  await prisma.sampleArtwork.delete({ where: { id } });
  const otherRefs = await prisma.sampleArtwork.count({ where: { key: existing.key } });
  if (otherRefs === 0) {
    await prisma.mediaAsset.deleteMany({ where: { key: existing.key } });
    await deleteObject(existing.key).catch(() => undefined);
  }
  return listAdminSamples();
}

export async function listAdminMedia(): Promise<AdminMediaDTO[]> {
  const assets = await prisma.mediaAsset.findMany({
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return assets.map((a) => ({
    id: a.id,
    key: a.key,
    kind: a.kind,
    mime: a.mime,
    width: a.width,
    height: a.height,
    bytes: a.bytes,
    originalName: a.originalName,
    url: getPublicUrl(a.key, a.updatedAt.getTime().toString(36)),
    createdAt: a.createdAt.toISOString(),
  }));
}

export async function deleteUnusedMediaAsset(id: string): Promise<AdminMediaDTO[]> {
  const asset = await prisma.mediaAsset.findUnique({ where: { id } });
  if (!asset) throw new ApiError("Media asset not found.", 404);
  const [frameRef, sampleRef] = await Promise.all([
    prisma.frameMoulding.count({
      where: {
        OR: [
          { railKey: asset.key },
          { depthKey: asset.key },
          { cornerKey: asset.key },
        ],
      },
    }),
    prisma.sampleArtwork.count({ where: { key: asset.key } }),
  ]);
  if (frameRef > 0 || sampleRef > 0) {
    throw new ApiError(
      "This file is still used by a moulding or sample artwork. Replace or remove it there first.",
      409,
    );
  }
  await prisma.mediaAsset.delete({ where: { id } });
  await deleteObject(asset.key).catch(() => undefined);
  return listAdminMedia();
}
