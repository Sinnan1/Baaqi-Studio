import SiteHeader from "@/components/SiteHeader";
import { getCatalogSafe } from "@/lib/catalog";
import WallSets from "./WallSets";
import { supportsWallSet } from "@/lib/sets/layout";

export const metadata = {
  title: "Wall Sets — BAAQI · باقی",
  description: "Explore two to six handcrafted frames together on a Lahore wall. Try different mouldings, arrangements and white print borders.",
};

export default async function SetsPage() {
  const { skins, sizes } = await getCatalogSafe();
  const photos = [
    "/samples/sets/maxim-kovalev-77351469-8647264.webp",
    "/samples/sets/filirovska-8128846.webp",
    "/samples/sets/lukas-rodriguez-1845331-5241395.webp",
    "/samples/sets/le-john-75311609-10016635.webp",
    "/samples/sets/chris-clark-1933184-5604853.webp",
    "/samples/sets/eva-bronzini-6569195.webp",
  ];
  return <>
    <SiteHeader hideCta />
    <WallSets skins={skins.filter(supportsWallSet)} sizes={sizes} photos={photos} />
  </>;
}
