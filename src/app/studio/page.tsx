import { Suspense } from "react";
import { getCatalogSafe } from "@/lib/catalog";
import StudioClient from "./StudioClient";

export default async function StudioPage() {
  const catalog = await getCatalogSafe();
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--paper)] flex items-center justify-center font-sans-ui text-sm text-[var(--ink-soft)]">
          Loading Studio…
        </div>
      }
    >
      <StudioClient catalog={catalog} />
    </Suspense>
  );
}
