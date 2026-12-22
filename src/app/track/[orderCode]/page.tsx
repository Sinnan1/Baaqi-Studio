import { Suspense } from "react";
import { getPublicOrderByCode } from "@/lib/orders";
import TrackOrderClient from "./TrackOrderClient";

function TrackFallback() {
  return (
    <div className="min-h-screen bg-[var(--paper)] flex items-center justify-center font-sans-ui text-sm text-[var(--ink-soft)]">
      Loading order…
    </div>
  );
}

async function TrackOrderContent({
  params,
}: {
  params: Promise<{ orderCode: string }>;
}) {
  const { orderCode } = await params;
  const initialOrder = await getPublicOrderByCode(orderCode);
  return <TrackOrderClient orderCode={orderCode} initialOrder={initialOrder} />;
}

export default function TrackOrderPage({
  params,
}: {
  params: Promise<{ orderCode: string }>;
}) {
  return (
    <Suspense fallback={<TrackFallback />}>
      <TrackOrderContent params={params} />
    </Suspense>
  );
}
