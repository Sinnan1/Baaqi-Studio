import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import { getCatalogSafe } from "@/lib/catalog";
import WallSets from "./WallSets";
import { supportsWallSet } from "@/lib/sets/layout";

export const metadata = {
  title: "Wall Sets — BAAQI · باقی",
  description: "Explore two to six handcrafted frames together on a Lahore wall. Try different mouldings, arrangements and white print borders.",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function SetsPage(props: Props) {
  return <>
    <SiteHeader hideCta />
    <Suspense fallback={<main className="p-10 text-center" role="status">Arranging the wall…</main>}>
      <SetsWorkspace {...props} />
    </Suspense>
  </>;
}

async function SetsWorkspace({ searchParams }: Props) {
  const { layout, moulding, border } = await searchParams;
  const shared = typeof layout === "string" && typeof moulding === "string" && typeof border === "string"
    ? { layout, moulding, border } : undefined;
  const { skins, sizes } = await getCatalogSafe();
  const photos = [
    "/samples/sets/maxim-kovalev-77351469-8647264.webp",
    "/samples/sets/filirovska-8128846.webp",
    "/samples/sets/lukas-rodriguez-1845331-5241395.webp",
    "/samples/sets/le-john-75311609-10016635.webp",
    "/samples/sets/chris-clark-1933184-5604853.webp",
    "/samples/sets/eva-bronzini-6569195.webp",
  ];
  return <WallSets key={JSON.stringify(shared)} shared={shared} skins={skins.filter(supportsWallSet)} sizes={sizes} photos={photos} />;
}
