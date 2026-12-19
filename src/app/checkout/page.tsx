"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createOrder, getBag, type BagItem } from "@/lib/store";

const SHIPPING_RATES = {
  LAHORE: 450,
  NATIONWIDE: 850,
};

// Read the local bag before the first paint on the client so the order
// summary never paints empty and then jumps when items arrive.
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

export default function CheckoutPage() {
  const router = useRouter();
  const [items, setItems] = useState<BagItem[]>([]);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Lahore");
  const [tier, setTier] = useState<"LAHORE" | "NATIONWIDE">("LAHORE");
  const [paymentMethod, setPaymentMethod] = useState<
    "CARD" | "RAAST" | "APPLE_PAY"
  >("RAAST");
  const [submitting, setSubmitting] = useState(false);

  useIsomorphicLayoutEffect(() => {
    setItems(getBag());
    setReady(true);
  }, []);

  const subtotal = items.reduce(
    (sum, item) => sum + item.unitPricePkr * item.quantity,
    0
  );
  const shipping = items.length > 0 ? SHIPPING_RATES[tier] : 0;
  const total = subtotal + shipping;

  const handleCityChange = (val: string) => {
    setCity(val);
    setTier(val.trim().toLowerCase() === "lahore" ? "LAHORE" : "NATIONWIDE");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    setSubmitting(true);
    const order = createOrder({
      paymentMethod,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      shippingAddress: address,
      shippingCity: city,
      shippingTier: tier,
      subtotalPkr: subtotal,
      shippingPkr: shipping,
      totalPkr: total,
      items,
    });
    router.push(`/track/${order.orderCode}`);
  };

  return (
    <div className="min-h-screen bg-[#f6f5f1] text-[#141413] font-sans-ui">
      <header className="flex items-center justify-between px-6 md:px-10 py-4 border-b border-[#141413]/10 bg-white text-sm">
        <Link href="/" className="font-bold tracking-[0.2em] uppercase">
          BAAQI <span className="font-urdu font-normal text-[#5a5349] ml-1">باقی</span>
        </Link>
        <Link href="/studio" className="text-[#5b564e] hover:text-[#141413]">
          Back to Studio
        </Link>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-6">
          <div>
            <h1 className="font-serif text-4xl font-bold">Prepaid Checkout</h1>
            <p className="text-sm text-[#5b564e] mt-1">
              100% prepaid orders only (no COD). Safepay sandbox integration ready for live keys.
            </p>
          </div>

          <div className="bg-white p-6 border border-[#141413]/10 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5b564e]">
              1. Recipient &amp; Shipping
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs space-y-1">
                <span>Full Name</span>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ayesha Khan"
                  className="w-full border border-[#141413]/20 px-3 py-2.5 text-sm"
                />
              </label>
              <label className="block text-xs space-y-1">
                <span>Phone (Pakistan)</span>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className="w-full border border-[#141413]/20 px-3 py-2.5 text-sm"
                />
              </label>
            </div>
            <label className="block text-xs space-y-1">
              <span>Email Address (for order updates)</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ayesha@example.com"
                className="w-full border border-[#141413]/20 px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block text-xs space-y-1">
              <span>Street Address</span>
              <input
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House, Street, Phase / Sector"
                className="w-full border border-[#141413]/20 px-3 py-2.5 text-sm"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs space-y-1">
                <span>City</span>
                <input
                  required
                  value={city}
                  onChange={(e) => handleCityChange(e.target.value)}
                  className="w-full border border-[#141413]/20 px-3 py-2.5 text-sm"
                />
              </label>
              <label className="block text-xs space-y-1">
                <span>Delivery Tier (Placeholder Rates)</span>
                <select
                  value={tier}
                  onChange={(e) =>
                    setTier(e.target.value as "LAHORE" | "NATIONWIDE")
                  }
                  className="w-full border border-[#141413]/20 px-3 py-2.5 text-sm bg-white"
                >
                  <option value="LAHORE">Lahore Rider — PKR 450</option>
                  <option value="NATIONWIDE">
                    Nationwide 5-Ply Box — PKR 850
                  </option>
                </select>
              </label>
            </div>
          </div>

          <div className="bg-white p-6 border border-[#141413]/10 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5b564e]">
              2. Safepay Prepaid Method (Demo Mode)
            </h2>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: "RAAST", label: "Raast" },
                  { id: "CARD", label: "Visa / Mastercard" },
                  { id: "APPLE_PAY", label: "Apple Pay" },
                ] as const
              ).map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setPaymentMethod(m.id)}
                  className={`py-3 text-xs font-medium border transition-colors ${
                    paymentMethod === m.id
                      ? "bg-[#141413] text-white border-[#141413]"
                      : "border-[#141413]/20 text-[#141413] hover:border-[#141413]/40"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#5b564e]">
              Local demo: submits directly as a simulated PAID order so you can test Order Tracking and the Admin Workshop Queue without Safepay keys.
            </p>
          </div>

          <button
            type="submit"
            disabled={items.length === 0 || submitting}
            className="w-full py-4 bg-[#141413] text-[#f6f5f1] text-sm font-medium tracking-wide hover:bg-[#2a2824] disabled:opacity-40 transition-colors"
          >
            {submitting ? (
              <span key="confirming" className="inline-block">
                Confirming Order...
              </span>
            ) : (
              <span key="pay" className="inline-block tabular-nums">
                Pay PKR {total.toLocaleString()} (Demo Prepaid)
              </span>
            )}
          </button>
        </form>

        {/* Order summary */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="bg-white p-6 border border-[#141413]/10 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5b564e]">
              Order Summary{ready ? ` (${items.length})` : ""}
            </h2>

            {/* Totals sit above the item list so hydrating the local bag
                never pushes them down (items only grow below). */}
            <div className="pt-3 border-t border-[#141413]/10 space-y-2 text-sm">
              <div className="flex justify-between text-[#5b564e]">
                <span>Subtotal</span>
                <span className="w-[104px] shrink-0">
                  {ready ? (
                    <span className="block text-right tabular-nums">
                      PKR {subtotal.toLocaleString()}
                    </span>
                  ) : (
                    <span
                      className="block invisible text-right tabular-nums"
                      aria-hidden
                    >
                      PKR 00,000
                    </span>
                  )}
                </span>
              </div>
              <div className="flex justify-between text-[#5b564e]">
                <span>Shipping ({tier === "LAHORE" ? "Lahore" : "Nationwide"})</span>
                <span className="w-[104px] shrink-0">
                  {ready ? (
                    <span className="block text-right tabular-nums">
                      PKR {shipping.toLocaleString()}
                    </span>
                  ) : (
                    <span
                      className="block invisible text-right tabular-nums"
                      aria-hidden
                    >
                      PKR 00,000
                    </span>
                  )}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-base pt-2 border-t border-[#141413]/10">
                <span>Total</span>
                <span className="w-[104px] shrink-0">
                  {ready ? (
                    <span className="block text-right tabular-nums">
                      PKR {total.toLocaleString()}
                    </span>
                  ) : (
                    <span
                      className="block invisible text-right tabular-nums"
                      aria-hidden
                    >
                      PKR 00,000
                    </span>
                  )}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[#141413]/10 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5b564e]">
                {ready ? `Items (${items.length})` : "Items"}
              </h3>
              {!ready ? (
                <div className="space-y-3" aria-hidden>
                  <div className="h-9 bg-[#f6f5f1] border border-[#141413]/5" />
                  <div className="h-9 bg-[#f6f5f1] border border-[#141413]/5" />
                </div>
              ) : items.length === 0 ? (
                <p className="text-sm text-[#5b564e]">
                  Your bag is empty.{" "}
                  <Link href="/studio" className="underline text-[#141413]">
                    Return to Studio
                  </Link>
                </p>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between gap-3 text-sm pb-3 border-b border-[#141413]/10 last:border-b-0 last:pb-0"
                    >
                      <div>
                        <p className="font-medium">{item.mouldingName}</p>
                        <p className="text-xs text-[#5b564e]">
                          {item.mode === "framed" ? "Framed Print" : "Empty Frame"}{" "}
                          · {item.sizeCode} × {item.quantity}
                        </p>
                      </div>
                      <span className="font-medium whitespace-nowrap">
                        PKR {(item.unitPricePkr * item.quantity).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
