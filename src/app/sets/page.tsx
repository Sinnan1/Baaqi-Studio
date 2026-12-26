import SiteHeader from "@/components/SiteHeader";
import { getCatalogSafe } from "@/lib/catalog";
import { SAMPLE_ARTWORKS } from "@/lib/frames";
import WallSets from "./WallSets";
import { supportsWallSet } from "@/lib/sets/layout";

export const metadata = {
  title: "Wall Sets — BAAQI · باقی",
  description: "Explore two to six handcrafted frames together on a Lahore wall. Try different mouldings, arrangements and white print borders.",
};

export default async function SetsPage() {
  const { skins, sizes, samples } = await getCatalogSafe();
  // Seeded media can also appear under versioned /api/media URLs.
  const bySlug = new Map(SAMPLE_ARTWORKS.map(sample => [sample.slug, sample.src]));
  bySlug.set("portrait", "/samples/portrait.jpg");
  for (const sample of samples) {
    if (!bySlug.has(sample.slug)) bySlug.set(sample.slug, sample.src);
  }
  const photos = [...new Set(bySlug.values())];
  return <>
    <SiteHeader hideCta />
    <WallSets skins={skins.filter(supportsWallSet)} sizes={sizes} photos={photos} />
  </>;
}
