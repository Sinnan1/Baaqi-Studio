import fs from "node:fs/promises";
import path from "node:path";
import { loadEnv } from "../scripts/load-env";

loadEnv();

async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const { putObject, getStorageDriver } = await import("../src/lib/storage");
  const {
    DEFAULT_FRAME_SKINS,
    FRAME_SIZES,
    SAMPLE_ARTWORKS,
    getFrameFamilies,
  } = await import("../src/lib/frames");
  const { buildDefaultPrompts } = await import("../src/lib/prompt-templates");
  const { hashPassword } = await import("../src/lib/auth");
  const sharp = (await import("sharp")).default;

  const prisma = new PrismaClient();

  type AssetSlot = {
    kind: "FRAME_RAIL" | "FRAME_DEPTH" | "FRAME_CORNER";
    sourceUrl?: string;
    targetKey: string;
  };

  async function ensureAsset(
    slot: AssetSlot,
    originalName: string
  ): Promise<{ key: string; width: number; height: number; bytes: number } | null> {
    if (!slot.sourceUrl) return null;
    const rel = slot.sourceUrl.replace(/^\//, "");
    const sourcePath = path.join(process.cwd(), "public", rel);
    const buffer = await fs.readFile(sourcePath);
    const meta = await sharp(buffer).metadata();
    await putObject(slot.targetKey, buffer, "image/png");
    await prisma.mediaAsset.upsert({
      where: { key: slot.targetKey },
      create: {
        key: slot.targetKey,
        kind: slot.kind,
        mime: "image/png",
        width: meta.width ?? 0,
        height: meta.height ?? 0,
        bytes: buffer.byteLength,
        originalName,
      },
      update: {
        kind: slot.kind,
        mime: "image/png",
        width: meta.width ?? 0,
        height: meta.height ?? 0,
        bytes: buffer.byteLength,
        originalName,
      },
    });
    return {
      key: slot.targetKey,
      width: meta.width ?? 0,
      height: meta.height ?? 0,
      bytes: buffer.byteLength,
    };
  }

  async function seedAdmin() {
    const email = (process.env.ADMIN_EMAIL || "studio@baaqi.pk")
      .trim()
      .toLowerCase();
    const password = process.env.ADMIN_PASSWORD || "baaqi-local-admin";
    const existing = await prisma.adminUser.findUnique({ where: { email } });
    const reset = process.env.SEED_RESET_ADMIN === "1";
    if (!existing) {
      await prisma.adminUser.create({
        data: {
          email,
          name: "Studio Admin",
          passwordHash: hashPassword(password),
        },
      });
      console.log(`  admin user created: ${email}`);
    } else if (reset) {
      await prisma.adminUser.update({
        where: { email },
        data: { passwordHash: hashPassword(password) },
      });
      console.log(`  admin password reset: ${email}`);
    } else {
      console.log(`  admin user kept: ${email}`);
    }
  }

  async function seedSizes() {
    for (const [idx, size] of FRAME_SIZES.entries()) {
      await prisma.frameSize.upsert({
        where: { code: size.code },
        create: {
          code: size.code,
          label: size.label,
          innerWidthMm: size.innerWidthMm,
          innerHeightMm: size.innerHeightMm,
          emptyPricePkr: size.emptyPricePkr,
          framedPricePkr: size.framedPricePkr,
          sortOrder: idx,
        },
        update: {
          label: size.label,
          innerWidthMm: size.innerWidthMm,
          innerHeightMm: size.innerHeightMm,
          sortOrder: idx,
        },
      });
    }
    console.log(`  sizes: ${FRAME_SIZES.length}`);
  }

  async function seedSamples() {
    for (const [idx, sample] of SAMPLE_ARTWORKS.entries()) {
      const filename = sample.src.split("/").pop() || `${sample.slug}.jpg`;
      const sourcePath = path.join(
        process.cwd(),
        "public",
        sample.src.replace(/^\//, "")
      );
      const buffer = await fs.readFile(sourcePath);
      const meta = await sharp(buffer).metadata();
      const key = `samples/${filename}`;
      const mime = filename.endsWith(".webp") ? "image/webp" : "image/jpeg";
      await putObject(key, buffer, mime);
      const asset = await prisma.mediaAsset.upsert({
        where: { key },
        create: {
          key,
          kind: "SAMPLE_ARTWORK",
          mime,
          width: meta.width ?? 0,
          height: meta.height ?? 0,
          bytes: buffer.byteLength,
          originalName: filename,
        },
        update: {
          kind: "SAMPLE_ARTWORK",
          mime,
          width: meta.width ?? 0,
          height: meta.height ?? 0,
          bytes: buffer.byteLength,
        },
      });
      await prisma.sampleArtwork.upsert({
        where: { slug: sample.slug },
        create: {
          slug: sample.slug,
          label: sample.label,
          alt: sample.alt,
          key: asset.key,
          sortOrder: idx,
        },
        update: {
          label: sample.label,
          alt: sample.alt,
          key: asset.key,
          sortOrder: idx,
        },
      });
    }
    console.log(`  sample artworks: ${SAMPLE_ARTWORKS.length}`);
  }

  async function seedCatalog() {
    const sizes = await prisma.frameSize.findMany({
      orderBy: { sortOrder: "asc" },
    });
    const families = getFrameFamilies(DEFAULT_FRAME_SKINS);
    let mouldingOrder = 0;

    for (const [familyIdx, family] of families.entries()) {
      const familyRow = await prisma.frameFamily.upsert({
        where: { slug: family.familyId },
        create: {
          slug: family.familyId,
          name: family.familyName,
          urduName: family.urduName || null,
          sortOrder: familyIdx,
        },
        update: {
          name: family.familyName,
          urduName: family.urduName || null,
          sortOrder: familyIdx,
        },
      });

      for (const skin of family.variants) {
        const railSlot: AssetSlot = {
          kind: "FRAME_RAIL",
          sourceUrl: skin.railUrl,
          targetKey: `frames/${skin.slug}/rail.png`,
        };
        const depthSlot: AssetSlot = {
          kind: "FRAME_DEPTH",
          sourceUrl: skin.depthUrl,
          targetKey: `frames/${skin.slug}/depth.png`,
        };
        const cornerSlot: AssetSlot = {
          kind: "FRAME_CORNER",
          sourceUrl: skin.cornerUrl,
          targetKey: `frames/${skin.slug}/corner.png`,
        };

        const rail = await ensureAsset(railSlot, `${skin.slug}-rail.png`);
        const depth = skin.depthUrl
          ? await ensureAsset(depthSlot, `${skin.slug}-depth.png`)
          : null;
        const corner = skin.cornerUrl
          ? await ensureAsset(cornerSlot, `${skin.slug}-corner.png`)
          : null;

        const moulding = await prisma.frameMoulding.upsert({
          where: { slug: skin.slug },
          create: {
            slug: skin.slug,
            sku: skin.sku ?? null,
            name: skin.name,
            subtitle: skin.subtitle,
            finishTag: skin.finishTag,
            familyId: familyRow.id,
            renderMode:
              skin.renderMode === "corner_cap" ? "CORNER_CAP" : "MITER_RAIL",
            railKey: rail?.key ?? null,
            depthKey: depth?.key ?? null,
            cornerKey: corner?.key ?? null,
            filterCss: skin.filterCss,
            faceWidthMm: skin.faceWidthMm,
            rabbetDepthMm: skin.rabbetDepthMm,
            accentHex: skin.accentHex,
            isActive: true,
            isInStock: skin.inStock !== false,
            sortOrder: mouldingOrder,
          },
          update: {
            name: skin.name,
            subtitle: skin.subtitle,
            finishTag: skin.finishTag,
            familyId: familyRow.id,
            railKey: rail?.key ?? undefined,
            depthKey: depth?.key ?? undefined,
            cornerKey: corner?.key ?? undefined,
            filterCss: skin.filterCss,
            faceWidthMm: skin.faceWidthMm,
            rabbetDepthMm: skin.rabbetDepthMm,
            accentHex: skin.accentHex,
            sortOrder: mouldingOrder,
          },
        });
        mouldingOrder += 1;

        for (const size of sizes) {
          const rule = skin.availableSizes
            ? skin.availableSizes.includes(size.code)
            : true;
          const inStock = skin.inStockSizes
            ? skin.inStockSizes.includes(size.code)
            : true;
          const prices = skin.priceOverrides?.[size.code];
          await prisma.mouldingSizeRule.upsert({
            where: {
              mouldingId_sizeId: { mouldingId: moulding.id, sizeId: size.id },
            },
            create: {
              mouldingId: moulding.id,
              sizeId: size.id,
              isAvailable: rule,
              isInStock: inStock,
              emptyPricePkr: prices?.emptyPricePkr ?? null,
              framedPricePkr: prices?.framedPricePkr ?? null,
            },
            update: {
              emptyPricePkr: prices?.emptyPricePkr ?? null,
              framedPricePkr: prices?.framedPricePkr ?? null,
            },
          });
        }

        const defaults = buildDefaultPrompts({
          name: skin.name,
          subtitle: skin.subtitle,
          finishTag: skin.finishTag,
          faceWidthMm: skin.faceWidthMm,
          rabbetDepthMm: skin.rabbetDepthMm,
        });
        for (const [kind, body] of Object.entries(defaults)) {
          await prisma.mouldingPrompt.upsert({
            where: {
              mouldingId_kind: {
                mouldingId: moulding.id,
                kind: kind as "RAIL" | "DEPTH" | "CORNER" | "NEGATIVE",
              },
            },
            create: {
              mouldingId: moulding.id,
              kind: kind as "RAIL" | "DEPTH" | "CORNER" | "NEGATIVE",
              body,
            },
            // Never overwrite prompts edited in the admin.
            update: {},
          });
        }
        console.log(`  moulding seeded: ${skin.slug}`);
      }
    }
  }

  const driver = getStorageDriver();
  console.log(`Seeding BAAQI database (storage driver: ${driver})`);
  try {
    await seedAdmin();
    await seedSizes();
    await seedSamples();
    await seedCatalog();
    console.log("Seed complete.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Seed failed:", error);
  process.exitCode = 1;
});
