import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import { getCatalogSafe } from "@/lib/catalog";
import StudioClient from "./StudioClient";

async function StudioWorkspace() {
  const catalog = await getCatalogSafe();
  return <StudioClient catalog={catalog} />;
}

export default function StudioPage() {
  return (
    <>
      <a
        href="#studio-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-[var(--ink)] focus:text-[var(--paper)] focus:px-4 focus:py-2 focus:text-sm font-sans-ui"
      >
        Skip to content
      </a>
      <SiteHeader variant="studio" />
      <Suspense
        fallback={
          <main id="studio-main" className="min-h-screen bg-[var(--paper)] flex items-center justify-center font-sans-ui text-sm text-[var(--ink-soft)]">
            Loading Studio…
          </main>
        }
      >
        <StudioWorkspace />
      </Suspense>
    </>
  );
}
