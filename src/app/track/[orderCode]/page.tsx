"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  getOrderByCode,
  ORDER_STATUS_STEPS,
  type LocalOrder,
} from "@/lib/store";

// Hydrate the local order before the first paint after a client-side
// navigation so the loading placeholder never flashes and shifts the page.
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

function TrackOrderContent() {
  const params = useParams<{ orderCode: string }>();
  const orderCode = params?.orderCode ?? "";
  const [order, setOrder] = useState<LocalOrder | undefined>(undefined);
  const [checked, setChecked] = useState(false);

  useIsomorphicLayoutEffect(() => {
    const sync = () => {
      setOrder(getOrderByCode(orderCode));
      setChecked(true);
    };
    sync();
    window.addEventListener("frame-atelier-store-update", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("frame-atelier-store-update", sync);
      window.removeEventListener("storage", sync);
    };
  }, [orderCode]);

  const currentIdx = order
    ? ORDER_STATUS_STEPS.findIndex((s) => s.key === order.status)
    : -1;

  return (
    <div className="min-h-screen bg-[#f6f5f1] text-[#141413] font-sans-ui">
      <header className="flex items-center justify-between px-6 md:px-10 py-4 border-b border-[#141413]/10 bg-white text-sm">
        <Link href="/" className="font-bold tracking-[0.2em] uppercase">
          BAAQI <span className="font-urdu font-normal text-[#5a5349] ml-1">باقی</span>
        </Link>
        <div className="flex items-center gap-6">
          <Link href="/studio" className="font-medium border-b border-[#141413]">
            Studio
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12 space-y-8">
        {!checked ? (
          <p className="text-sm text-[#5b564e]">Loading order…</p>
        ) : !order ? (
          <div className="bg-white p-10 border border-[#141413]/10 text-center space-y-3">
            <h1 className="font-serif text-3xl font-bold">Order Not Found</h1>
            <p className="text-sm text-[#5b564e]">
              No local order matched code <strong>{orderCode}</strong>.
            </p>
            <Link
              href="/studio"
              className="inline-block mt-2 px-6 py-3 bg-[#141413] text-white text-sm"
            >
              Start a Frame Order
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.16em] text-[#5b564e]">
                Order Confirmation &amp; Tracking
              </p>
              <h1 className="font-serif text-4xl font-bold">{order.orderCode}</h1>
              <p className="text-sm text-[#5b564e]">
                Placed for {order.customerName} · {order.shippingCity} · Paid via{" "}
                {order.paymentMethod.replace("_", " ")}
              </p>
            </div>

            {/* Progress bar */}
            <div className="bg-white p-6 border border-[#141413]/10">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {ORDER_STATUS_STEPS.map((step, idx) => {
                  const done = idx <= currentIdx;
                  return (
                    <div key={step.key} className="space-y-2">
                      <div
                        className={`h-1.5 ${
                          done ? "bg-[#141413]" : "bg-[#141413]/15"
                        }`}
                      />
                      <p
                        className={`text-[11px] font-medium ${
                          done ? "text-[#141413]" : "text-[#5b564e]"
                        }`}
                      >
                        {step.label}
                      </p>
                    </div>
                  );
                })}
              </div>
              {order.trackingCode && (
                <div className="mt-5 pt-4 border-t border-[#141413]/10 text-xs flex justify-between">
                  <span className="text-[#5b564e]">
                    Courier: <strong className="text-[#141413]">{order.courierName || "Assigned"}</strong>
                  </span>
                  <span className="text-[#5b564e]">
                    Tracking: <strong className="text-[#141413]">{order.trackingCode}</strong>
                  </span>
                </div>
              )}
            </div>

            {/* Items */}
            <div className="bg-white p-6 border border-[#141413]/10 space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5b564e]">
                Items in Production
              </h2>
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between items-center text-sm pb-3 border-b border-[#141413]/10 last:border-b-0"
                >
                  <div>
                    <p className="font-medium">{item.mouldingName}</p>
                    <p className="text-xs text-[#5b564e]">
                      {item.mode === "framed" ? "Framed Print" : "Empty Frame"} ·{" "}
                      {item.sizeCode} ({item.orientation}) · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="font-medium">
                    PKR {(item.unitPricePkr * item.quantity).toLocaleString()}
                  </span>
                </div>
              ))}
              <div className="pt-3 border-t border-[#141413]/10 flex justify-between font-semibold">
                <span>Total Paid</span>
                <span>PKR {order.totalPkr.toLocaleString()}</span>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f6f5f1] flex items-center justify-center font-sans-ui text-sm text-[#5b564e]">
          Loading order…
        </div>
      }
    >
      <TrackOrderContent />
    </Suspense>
  );
}
