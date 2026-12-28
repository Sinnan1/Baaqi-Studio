"use client";

import { finishBackground } from "@/lib/finish-background";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import WallGroup, { SetStatus } from "@/components/WallGroup";
import OrderGuides from "@/components/OrderGuides";
import { slotLabel } from "@/lib/sets/line";
import BagPhoto from "@/components/BagPhoto";
import PaymentInstructions from "@/components/PaymentInstructions";
import PaymentProofUpload from "@/components/PaymentProofUpload";
import { PaymentOptionLogos } from "@/components/PaymentLogos";
import {
  clearBag,
  pendingWall,
  getBag,
  removeBagItem,
  updateBagQty,
  type BagItem,
} from "@/lib/store";
import type {
  PaymentConfig,
  PublicOrder,
} from "@/lib/order-types";
import { calculatePromoDiscount, normalizePromoCode } from "@/lib/promos";
import { SUPPORT_EMAIL, WHATSAPP_NUMBER, getMailtoUrl, getWhatsAppUrl } from "@/lib/contact";
import { trackEvent } from "@/lib/analytics";

type FieldName = "name" | "email" | "phone" | "line1" | "city";

const FIELD_ORDER: FieldName[] = ["name", "email", "phone", "line1", "city"];

const PENDING_ORDER_KEY = "baaqi_pending_order_v1";
const SAVED_CUSTOMER_KEY = "baaqi_customer_v1";

const DEFAULT_RATES = { LAHORE: 450, NATIONWIDE: 850 } as const;

const inputClass =
  "w-full min-h-11 border border-[var(--ink)]/20 bg-white px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)]/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] disabled:opacity-50";

// Read the local bag before the first paint on the client so the order
// summary never paints empty and then jumps when items arrive.
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

function tierForCity(city: string): "LAHORE" | "NATIONWIDE" {
  const normalized = city.trim().toLowerCase();
  return normalized === "lahore" || normalized === "لاہور"
    ? "LAHORE"
    : "NATIONWIDE";
}

function Field({
  id,
  label,
  error,
  hint,
  input,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  input: React.InputHTMLAttributes<HTMLInputElement>;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-[var(--ink)]"
      >
        {label}
      </label>
      <input
        id={id}
        {...input}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={inputClass}
      />
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs font-medium text-[var(--accent)]"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-[var(--ink-soft)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function readSavedCustomer() {
  const empty = { name: "", email: "", phone: "", line1: "", line2: "", city: "Lahore" };
  if (typeof window === "undefined") return empty;
  try {
    const saved = JSON.parse(window.localStorage.getItem(SAVED_CUSTOMER_KEY) ?? "null");
    const details = { ...empty };
    for (const key of Object.keys(empty) as (keyof typeof empty)[]) {
      if (typeof saved?.[key] === "string" && saved[key]) details[key] = saved[key];
    }
    return details;
  } catch {
    return empty;
  }
}

export default function CheckoutPage() {
  const router = useRouter();
  const [items, setItems] = useState<BagItem[]>([]);
  const [ready, setReady] = useState(false);

  const [saved] = useState(readSavedCustomer);
  const [name, setName] = useState(saved.name);
  const [email, setEmail] = useState(saved.email);
  const [phone, setPhone] = useState(saved.phone);
  const [line1, setLine1] = useState(saved.line1);
  const [line2, setLine2] = useState(saved.line2);
  const [city, setCity] = useState(saved.city);
  const [orderNote, setOrderNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [hasSavedDetails, setHasSavedDetails] = useState(Boolean(saved.name || saved.email || saved.phone));

  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<FieldName, string>>
  >({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sandbox, setSandbox] = useState(false);
  const [method, setMethod] = useState("");
  const waiting = items.some(pendingWall);
  const [submitting, setSubmitting] = useState(false);

  const [createdOrder, setCreatedOrder] = useState<PublicOrder | null>(null);
  const [instructions, setInstructions] = useState<PaymentConfig | null>(null);

  const [business,setBusiness] = useState({email:SUPPORT_EMAIL,whatsapp:WHATSAPP_NUMBER});
  const [rates, setRates] = useState<{ LAHORE: number; NATIONWIDE: number }>({
    LAHORE: DEFAULT_RATES.LAHORE,
    NATIONWIDE: DEFAULT_RATES.NATIONWIDE,
  });

  useIsomorphicLayoutEffect(() => {
    const sync = () => setItems(getBag());
    sync();
    window.addEventListener("frame-atelier-store-update", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("frame-atelier-store-update", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  // Restore an unpaid order created in this tab so a refresh never leads to
  // a duplicate order. Completed orders clear the bag and jump to tracking.
  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      let raw: string | null = null;
      try {
        raw = window.sessionStorage.getItem(PENDING_ORDER_KEY);
      } catch {
        raw = null;
      }
      if (raw) {
        try {
          const saved = JSON.parse(raw) as {
            orderCode?: string;
            instructions?: PaymentConfig;
          };
          if (saved.orderCode) {
            const res = await fetch(
              `/api/orders/${encodeURIComponent(saved.orderCode)}`,
              { cache: "no-store" }
            );
            const payload = (await res.json().catch(() => null)) as {
              ok?: boolean;
              order?: PublicOrder;
            } | null;
            if (cancelled) return;
            if (res.ok && payload?.ok && payload.order) {
              const order = payload.order;
              const stillPayable =
                order.status === "PENDING_PAYMENT" ||
                order.status === "AWAITING_VERIFICATION";
              if (!stillPayable || order.screenshotSubmitted) {
                clearBag();
                try {
                  window.sessionStorage.removeItem(PENDING_ORDER_KEY);
                } catch {
                  // ignore
                }
                router.replace(`/track/${encodeURIComponent(order.orderCode)}`);
                return;
              }
              const config = order.paymentConfig ?? saved.instructions ?? null;
              if (config) {
                setCreatedOrder(order);
                setInstructions(config);
              } else {
                window.sessionStorage.removeItem(PENDING_ORDER_KEY);
              }
            } else {
              window.sessionStorage.removeItem(PENDING_ORDER_KEY);
            }
          }
        } catch {
          try {
            window.sessionStorage.removeItem(PENDING_ORDER_KEY);
          } catch {
            // ignore
          }
        }
      }
      if (!cancelled) setReady(true);
    };
    void restore();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // Pick up studio-configured shipping rates so the estimate matches the order.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/checkout/config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (payload: {
          ok?: boolean;
          sandbox?: boolean;
          business?: {email:string;whatsapp:string};
          shipping?: { LAHORE?: number; NATIONWIDE?: number };
        } | null) => {
          if (cancelled || !payload?.ok || !payload.shipping) return;
          if (payload.business) setBusiness(payload.business);
          setSandbox(Boolean(payload.sandbox));
          const nextLahore = payload.shipping.LAHORE;
          const nextNationwide = payload.shipping.NATIONWIDE;
          if (typeof nextLahore === "number" && typeof nextNationwide === "number") {
            setRates({ LAHORE: nextLahore, NATIONWIDE: nextNationwide });
          }
        }
      )
      .catch(() => {
        // keep default estimate if config cannot be reached
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tier = tierForCity(city);
  const subtotal = items.reduce(
    (sum, item) => sum + item.unitPricePkr * item.quantity,
    0
  );
  const promoResult = appliedPromo
    ? calculatePromoDiscount(appliedPromo, subtotal)
    : { rule: null, discountPkr: 0, error: null };
  const discountPkr = promoResult.discountPkr;
  const shipping = items.length > 0 ? rates[tier] : 0;
  const total = Math.max(0, subtotal - discountPkr + shipping);
  const unitCount = items.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    if (ready && items.length > 0 && !createdOrder) {
      trackEvent("begin_checkout", { value: total, items: unitCount, currency: "PKR" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const handleApplyPromo = () => {
    const code = normalizePromoCode(promoInput);
    if (!code) {
      setAppliedPromo("");
      setPromoError(null);
      return;
    }
    const result = calculatePromoDiscount(code, subtotal);
    if (result.error) {
      setAppliedPromo("");
      setPromoError(result.error);
      return;
    }
    setAppliedPromo(code);
    setPromoError(null);
  };

  const handleClearSavedDetails = () => {
    try {
      window.localStorage.removeItem(SAVED_CUSTOMER_KEY);
    } catch {
      // ignore
    }
    setName("");
    setEmail("");
    setPhone("");
    setLine1("");
    setLine2("");
    setCity("Lahore");
    setHasSavedDetails(false);
  };

  const clearFieldError = (field: FieldName) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const validate = useCallback((): Partial<Record<FieldName, string>> => {
    const next: Partial<Record<FieldName, string>> = {};
    if (name.trim().length < 2) next.name = "Enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address.";
    }
    if (phone.trim().replace(/[^\d]/g, "").length < 7) {
      next.phone = "Enter a valid phone number.";
    }
    if (line1.trim().length < 5) next.line1 = "Enter your street address.";
    if (city.trim().length < 2) next.city = "Enter your city.";
    return next;
  }, [name, email, phone, line1, city]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (waiting || getBag().some(pendingWall) || submitting || createdOrder) return;
    setSubmitError(null);

    const errors = validate();
    setFieldErrors(errors);
    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
    if (firstInvalid) {
      document.getElementById(`checkout-${firstInvalid}`)?.focus();
      return;
    }

    if (items.length === 0) {
      setSubmitError(
        "Your bag is empty. Return to the Studio to add a frame before checking out."
      );
      return;
    }

    const missingUpload = items.find(
      (item) => item.mode === "framed" && !item.uploadId
    );
    if (missingUpload) {
      setSubmitError(
        `${missingUpload.mouldingName} is a framed print without a photograph. Please remove it and re-add it in the Studio.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedShippingPkr: shipping,
          sandboxMethod: method || undefined,
          promoCode: appliedPromo || undefined,
          orderNote: orderNote.trim() || undefined,
          customer: {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
          },
          shipping: {
            line1: line1.trim(),
            line2: line2.trim(),
            city: city.trim(),
          },
          items: items.map((item) => ({
            mouldingId: item.mouldingId,
            sizeCode: item.sizeCode,
            mode: item.mode,
            orientation: item.orientation,
            quantity: item.quantity,
            approval: item.approval,
            uploadId: item.mode === "framed" ? item.uploadId ?? null : null,
            uploadToken: item.mode === "framed"
              ? new URLSearchParams(item.artworkPreviewUrl?.split("?")[1]).get("token") ?? undefined
              : undefined,
            composition: item.mode === "framed" ? item.composition : undefined,
          })),
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        order?: PublicOrder;
        instructions?: PaymentConfig;
        error?: string;
      } | null;
      if (res.ok && payload?.ok && payload.order?.payment?.provider === "safepay_sandbox") {
        router.push("/track/" + encodeURIComponent(payload.order.orderCode));
        return;
      }
      if (!res.ok || !payload?.ok || !payload.order || !payload.instructions) {
        setSubmitError(
          payload?.error ||
            "Could not reserve your order. Please check your bag and try again."
        );
        return;
      }
      const order = payload.order;
      const paymentConfig = payload.instructions;
      try {
        window.localStorage.setItem(
          SAVED_CUSTOMER_KEY,
          JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            line1: line1.trim(),
            line2: line2.trim(),
            city: city.trim(),
          })
        );
      } catch {
        // ignore storage errors
      }
      trackEvent("purchase", {
        transaction_id: order.orderCode,
        value: order.totalPkr,
        currency: "PKR",
      });
      try {
        window.sessionStorage.setItem(
          PENDING_ORDER_KEY,
          JSON.stringify({ orderCode: order.orderCode, instructions: paymentConfig })
        );
      } catch {
        // private mode or quota — the order still exists on the track page
      }
      setCreatedOrder(order);
      setInstructions(paymentConfig);
      window.scrollTo({ top: 0, behavior: "auto" });
    } catch {
      setSubmitError(
        "Network error while reserving your order. Check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleProofUploaded = (updated: PublicOrder) => {
    clearBag();
    try {
      window.sessionStorage.removeItem(PENDING_ORDER_KEY);
    } catch {
      // ignore
    }
    router.push(`/track/${encodeURIComponent(updated.orderCode)}`);
  };

  const skipLink = (
    <a
      href="#checkout-main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-[var(--ink)] focus:text-[var(--paper)] focus:px-4 focus:py-2 focus:text-sm font-sans-ui"
    >
      Skip to content
    </a>
  );

  if (!ready) {
    return (
      <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
        {skipLink}
        <SiteHeader variant="solid" sectionLabel="Checkout" />
        <main
          id="checkout-main"
          className="max-w-5xl mx-auto px-6 py-14 font-sans-ui text-sm text-[var(--ink-soft)]"
        >
          Loading your bag…
        </main>
      </div>
    );
  }

  if (createdOrder && instructions) {
    const payableTotal = createdOrder.totalPkr;
    return (
      <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
        {skipLink}
        <SiteHeader variant="solid" sectionLabel="Checkout" hideCta />
        <main
          id="checkout-main"
          className="max-w-[1440px] mx-auto px-[6vw] md:px-[7vw] py-8 md:py-10 space-y-8"
        >
          <div className="space-y-5">
            <ol
              aria-label="Checkout progress"
              className="flex items-center gap-3 font-sans-ui text-[11px] uppercase tracking-[0.16em]"
            >
              <li className="text-[var(--ink-soft)]">01 · Details</li>
              <li aria-hidden="true" className="h-px w-8 bg-[var(--ink)]/20" />
              <li className="font-semibold text-[var(--accent)]">02 · Payment</li>
            </ol>
            <div className="space-y-2.5">
              <h1 className="text-[clamp(2.4rem,4.8vw,3.8rem)] font-bold leading-[0.98] tracking-[-0.02em]">
                Complete your transfer.
              </h1>
              <p className="font-sans-ui text-sm md:text-base text-[var(--ink-soft)] max-w-[62ch] leading-relaxed">
                Order{" "}
                <strong className="text-[var(--ink)]">
                  {createdOrder.orderCode}
                </strong>{" "}
                is reserved. Send the exact total via Raast or bank transfer, then
                upload your payment screenshot so our studio can verify it.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-6">
              <PaymentInstructions
                orderCode={createdOrder.orderCode}
                amountPkr={createdOrder.totalPkr}
                config={instructions}
              />

              <section
                aria-labelledby="upload-proof-heading"
                className="bg-white border border-[var(--ink)]/10 p-6 space-y-4"
              >
                <div className="space-y-1">
                  <h2
                    id="upload-proof-heading"
                    className="text-xl font-bold"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Upload your payment screenshot
                  </h2>
                  <p className="font-sans-ui text-sm text-[var(--ink-soft)] leading-relaxed">
                    We match every transfer by hand before production begins —
                    usually within 2 hours during studio hours. Your screenshot
                    stays private to the BAAQI studio.
                  </p>
                </div>
                <PaymentProofUpload
                  orderCode={createdOrder.orderCode}
                  onUploaded={handleProofUploaded}
                />
              </section>

              <p className="font-sans-ui text-xs text-[var(--ink-soft)] flex flex-wrap gap-x-5 gap-y-2">
                <span>
                  Already uploaded?{" "}
                  <Link
                    href={`/track/${encodeURIComponent(createdOrder.orderCode)}`}
                    className="underline underline-offset-2 text-[var(--ink)] hover:text-[var(--accent)]"
                  >
                    View order tracking
                  </Link>
                  .
                </span>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      window.sessionStorage.removeItem(PENDING_ORDER_KEY);
                    } catch {
                      // ignore
                    }
                    setCreatedOrder(null);
                    setInstructions(null);
                  }}
                  className="underline underline-offset-2 text-[var(--ink-soft)] hover:text-[var(--accent)]"
                >
                  Edit details or add another frame
                </button>
                <a
                  href={getMailtoUrl(`Help with order ${createdOrder.orderCode}`,undefined,business.email)}
                  className="underline underline-offset-2 text-[var(--ink-soft)] hover:text-[var(--accent)]"
                >
                  Need help? Email {business.email}
                </a>
                {getWhatsAppUrl(`Hi BAAQI, I need help with order ${createdOrder.orderCode}.`,business.whatsapp) && (
                  <a
                    href={getWhatsAppUrl(`Hi BAAQI, I need help with order ${createdOrder.orderCode}.`,business.whatsapp)!}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-2 text-[var(--accent)] hover:opacity-80"
                  >
                    WhatsApp studio
                  </a>
                )}
              </p>
            </div>

            <aside className="lg:col-span-5 lg:sticky lg:top-24">
              <div className="border-t lg:border-t-0 lg:border-l border-[var(--ink)]/12 pt-6 lg:pt-0 lg:pl-10 space-y-5 font-sans-ui">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]">
                    Order summary
                  </p>
                  <p className="text-sm text-[var(--ink-soft)]">
                    Order{" "}
                    <strong className="text-[var(--ink)]">
                      {createdOrder.orderCode}
                    </strong>
                  </p>
                </div>

                <OrderGuides code={createdOrder.orderCode} items={createdOrder.items} />
                <ul className="space-y-4">
                  {createdOrder.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex gap-3 pb-4 border-b border-[var(--ink)]/10 last:border-b-0 last:pb-0"
                    >
                      <div className="w-16 h-20 shrink-0 bg-[var(--stone)] border border-[var(--ink)]/10 overflow-hidden flex items-center justify-center p-1">
                        {item.mode === "framed" && item.artworkPreviewUrl ? (
                          <BagPhoto thumbnail
                            src={item.artworkPreviewUrl}
                            alt={`Uploaded photograph for ${item.mouldingName}`}
                            composition={item.printSnapshot?.composition}
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="w-8 h-8 border-4 border-[var(--accent)]/70 bg-[var(--paper)]"
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex justify-between gap-2">
                          <p className="text-sm font-medium text-[var(--ink)] truncate">
                            {item.mouldingName}
                          </p>
                          <p className="text-sm font-semibold tabular-nums whitespace-nowrap">
                            PKR {item.lineTotalPkr.toLocaleString("en-US")}
                          </p>
                        </div>
                        <p className="text-xs text-[var(--ink-soft)]">
                          {item.printSnapshot?.composition.wall && <strong className="block">{slotLabel(item.printSnapshot.composition.wall)}</strong>}
                          {item.mode === "framed" ? "Framed Print" : "Empty Frame"}{" "}
                          · {item.sizeCode} · Qty {item.quantity}
                        </p>
                        <p className="text-xs text-[var(--ink-soft)]/80">
                          {item.dimensionsMm}
                          {item.finishTag ? ` · ${item.finishTag}` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>

                <dl className="space-y-2 text-sm pt-4 border-t border-[var(--ink)]/10">
                  <div className="flex justify-between text-[var(--ink-soft)]">
                    <dt>Subtotal</dt>
                    <dd className="tabular-nums text-[var(--ink)]">
                      PKR {createdOrder.subtotalPkr.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[var(--ink-soft)]">
                    <dt>
                      {createdOrder.shippingTier === "LAHORE"
                        ? "Lahore rider delivery"
                        : "Nationwide courier (5-ply box)"}
                    </dt>
                    <dd className="tabular-nums text-[var(--ink)]">
                      PKR {createdOrder.shippingPkr.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[var(--ink)]/10 text-base font-semibold text-[var(--ink)]">
                    <dt>Total due</dt>
                    <dd className="tabular-nums">
                      PKR {payableTotal.toLocaleString("en-US")}
                    </dd>
                  </div>
                </dl>

                <p className="text-xs text-[var(--ink-soft)] leading-relaxed">
                  Delivery to {createdOrder.shippingCity}. Production starts once
                  our studio verifies your transfer.
                </p>
              </div>
            </aside>
          </div>
        </main>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
        {skipLink}
        <SiteHeader variant="solid" sectionLabel="Checkout" />
        <main
          id="checkout-main"
          className="max-w-2xl mx-auto px-6 py-16 md:py-24"
        >
          <div className="bg-white border border-[var(--ink)]/10 p-8 md:p-10 text-center space-y-4">
            <p className="font-sans-ui text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">
              Prepaid checkout
            </p>
            <h1
              className="text-3xl md:text-4xl font-bold"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Your bag is empty.
            </h1>
            <p className="font-sans-ui text-sm text-[var(--ink-soft)] max-w-[46ch] mx-auto leading-relaxed">
              Configure a framed print with your own photograph or an empty
              ornate frame in the Studio, then return here to complete your
              Raast or bank transfer.
            </p>
            <div className="pt-2">
              <Link
                href="/studio"
                className="inline-flex items-center justify-center min-h-12 px-7 bg-[var(--accent)] text-[var(--paper)] font-sans-ui text-sm font-medium tracking-wide hover:bg-[var(--accent-soft)] transition-colors"
              >
                Open the Studio
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      {skipLink}
      <SiteHeader variant="solid" sectionLabel="Checkout" hideCta />
      <main
        id="checkout-main"
        className="max-w-[1440px] mx-auto px-[6vw] md:px-[7vw] py-8 md:py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start"
      >
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-7 space-y-6"
        >
          <div className="space-y-3">
            <ol
              aria-label="Checkout progress"
              className="flex items-center gap-3 font-sans-ui text-[11px] uppercase tracking-[0.16em]"
            >
              <li className="font-semibold text-[var(--accent)]">01 · Details</li>
              <li aria-hidden="true" className="h-px w-8 bg-[var(--ink)]/20" />
              <li className="text-[var(--ink-soft)]/70">02 · Payment</li>
            </ol>
            <div className="space-y-1.5">
              <h1 className="text-[clamp(2.2rem,4.2vw,3.4rem)] font-bold leading-[1.02] tracking-[-0.02em]">
                Checkout
              </h1>
              <p className="font-sans-ui text-sm text-[var(--ink-soft)] max-w-[54ch] leading-relaxed">
                Handcrafted in Lahore and delivered nationwide. Enter your delivery details below.
              </p>
            </div>
          </div>

          <section
            aria-labelledby="checkout-recipient-heading"
            className="bg-white/75 border-t border-b border-[var(--ink)]/12 px-5 py-6 md:px-7 md:py-6 space-y-4 font-sans-ui"
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="checkout-recipient-heading"
                className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]"
              >
                1 · Recipient &amp; shipping
              </h2>
              {hasSavedDetails && (
                <button
                  type="button"
                  onClick={handleClearSavedDetails}
                  className="text-[11px] text-[var(--ink-soft)] underline underline-offset-2 hover:text-[var(--accent)]"
                >
                  Clear saved details
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field
                id="checkout-name"
                label="Full name"
                error={fieldErrors.name}
                input={{
                  name: "name",
                  type: "text",
                  autoComplete: "name",
                  required: true,
                  minLength: 2,
                  maxLength: 120,
                  value: name,
                  disabled: submitting,
                  placeholder: "Ayesha Khan",
                  onChange: (e) => {
                    setName(e.target.value);
                    clearFieldError("name");
                  },
                }}
              />
              <Field
                id="checkout-phone"
                label="Phone (Pakistan)"
                error={fieldErrors.phone}
                input={{
                  name: "phone",
                  type: "tel",
                  inputMode: "tel",
                  autoComplete: "tel",
                  required: true,
                  maxLength: 30,
                  value: phone,
                  disabled: submitting,
                  placeholder: "+92 300 0000000",
                  onChange: (e) => {
                    setPhone(e.target.value);
                    clearFieldError("phone");
                  },
                }}
              />
            </div>
            <Field
              id="checkout-email"
              label="Email address (for order updates)"
              error={fieldErrors.email}
              input={{
                name: "email",
                type: "email",
                inputMode: "email",
                autoComplete: "email",
                required: true,
                maxLength: 160,
                value: email,
                disabled: submitting,
                placeholder: "ayesha@example.com",
                onChange: (e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                },
              }}
            />
            <Field
              id="checkout-line1"
              label="Street address"
              error={fieldErrors.line1}
              input={{
                name: "address-line1",
                type: "text",
                autoComplete: "address-line1",
                required: true,
                minLength: 5,
                maxLength: 200,
                value: line1,
                disabled: submitting,
                placeholder: "House, street, block or phase",
                onChange: (e) => {
                  setLine1(e.target.value);
                  clearFieldError("line1");
                },
              }}
            />
            <Field
              id="checkout-line2"
              label="Apartment, phase, or landmark (optional)"
              input={{
                name: "address-line2",
                type: "text",
                autoComplete: "address-line2",
                maxLength: 200,
                value: line2,
                disabled: submitting,
                placeholder: "Model Town, near…",
                onChange: (e) => setLine2(e.target.value),
              }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field
                id="checkout-city"
                label="City"
                error={fieldErrors.city}
                hint={
                  tier === "LAHORE"
                    ? `Lahore rider delivery · PKR ${rates.LAHORE.toLocaleString("en-US")}`
                    : `Nationwide courier · PKR ${rates.NATIONWIDE.toLocaleString("en-US")}`
                }
                input={{
                  name: "address-level2",
                  type: "text",
                  autoComplete: "address-level2",
                  required: true,
                  maxLength: 80,
                  value: city,
                  disabled: submitting,
                  placeholder: "Lahore",
                  onChange: (e) => {
                    setCity(e.target.value);
                    clearFieldError("city");
                  },
                }}
              />
            </div>
            {!showNote && !orderNote ? (
              <button
                type="button"
                onClick={() => setShowNote(true)}
                className="text-xs text-[var(--ink-soft)] underline underline-offset-4 hover:text-[var(--accent)]"
              >
                + Add a gift note or delivery instruction
              </button>
            ) : (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="checkout-note"
                    className="block text-xs font-medium text-[var(--ink)]"
                  >
                    Order note or gift message (optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderNote("");
                      setShowNote(false);
                    }}
                    className="text-[11px] text-[var(--ink-soft)] hover:text-[var(--accent)]"
                  >
                    Hide
                  </button>
                </div>
                <textarea
                  id="checkout-note"
                  rows={2}
                  maxLength={400}
                  value={orderNote}
                  disabled={submitting}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Delivery instructions or a short card note for a gift…"
                  className={`${inputClass} resize-y`}
                />
              </div>
            )}
          </section>

          <section
            aria-labelledby="checkout-payment-heading"
            className="bg-white/75 border-t border-b border-[var(--ink)]/12 px-5 py-6 md:px-7 md:py-6 space-y-3.5 font-sans-ui"
          >
            <h2
              id="checkout-payment-heading"
              className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]"
            >
              2 · Payment method
            </h2>
            {[
              ["", "Raast / Bank transfer", "Manual transfer with screenshot verification"],
              ...(sandbox ? [
                ["CYBERSOURCE", "Card or Apple Pay · Safepay sandbox", "Apple Pay appears on Safepay’s checkout when eligible."],
                ["RAAST", "Raast QR · Safepay sandbox", "Requires Raast access on the sandbox account"],
              ] : []),
            ].map(([value, label, hint]) => (
              <label key={value} className={`flex items-start justify-between gap-4 border p-4 cursor-pointer transition-colors ${method === value ? "border-[var(--accent)] bg-[var(--stone)]/45" : "border-[var(--ink)]/15 hover:border-[var(--ink)]/35"}`}>
                <span className="flex items-start gap-3.5 min-w-0">
                  <input type="radio" name="payment" checked={method === value} value={value}
                    disabled={submitting} onChange={() => setMethod(value)}
                    className="mt-1 accent-[var(--accent)] shrink-0" />
                  <span className="text-sm font-semibold text-[var(--ink)]">{label}
                    <span className="block text-xs font-normal text-[var(--ink-soft)] mt-1">{hint}</span>
                  </span>
                </span>
                <PaymentOptionLogos method={value} />
              </label>
            ))}
          </section>

          {waiting && Array.from(new Set(items.filter(pendingWall).map(l => l.transferJobId ?? l.composition?.wall?.id))).map(id =>
            <SetStatus key={id} checkout lines={items.filter(l => (l.transferJobId ?? l.composition?.wall?.id) === id)} />)}
          {submitError && (
            <div
              role="alert"
              className="px-4 py-3 text-sm font-medium bg-[var(--accent)]/[0.08] border border-[var(--accent)]/25 text-[var(--accent)] font-sans-ui"
            >
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={waiting || submitting || items.length === 0}
            className="w-full min-h-12 py-4 bg-[var(--accent)] text-[var(--paper)] font-sans-ui text-sm font-medium tracking-wide hover:bg-[var(--accent-soft)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            {submitting
              ? "Reserving your order…"
              : `Continue to payment · PKR ${total.toLocaleString("en-US")}`}
          </button>
          <p className="font-sans-ui text-xs text-center text-[var(--ink-soft)]">
            {method ? "Test only. No money moves and nothing will be shipped. Use fictional details." : "Transfer manually and upload your screenshot on the next step."}
          </p>
        </form>

        <aside className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="border-t lg:border-t-0 lg:border-l border-[var(--ink)]/12 pt-6 lg:pt-0 lg:pl-10 space-y-4 font-sans-ui">
            <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-[var(--ink)]/10">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]">
                Order summary
              </h2>
              <span className="text-xs text-[var(--ink-soft)] tabular-nums">
                {unitCount} {unitCount === 1 ? "item" : "items"}
              </span>
            </div>

            {items.length === 0 ? (
              <p className="text-sm text-[var(--ink-soft)]">
                Your bag is empty.{" "}
                <Link
                  href="/studio"
                  className="underline underline-offset-2 text-[var(--ink)]"
                >
                  Return to Studio
                </Link>
              </p>
            ) : (
              <ul className="divide-y divide-[var(--ink)]/10">
                {items.map((item) => item.composition?.wall ? (items.find(i => i.composition?.wall?.id === item.composition?.wall?.id) === item ?
                  <li key={item.id}><WallGroup hideStatus first={item} items={items} /></li> : null) : (
                  <li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="w-12 h-14 shrink-0 bg-[var(--stone)] border border-[var(--ink)]/10 overflow-hidden flex items-center justify-center p-0.5">
                      {item.mode === "framed" && item.artworkPreviewUrl ? (
                        brokenThumbs[item.id] ? (
                          <Link
                            href="/studio"
                            className="text-[8px] leading-tight text-center text-[var(--accent)] underline"
                          >
                            Re-upload
                          </Link>
                        ) : (
                          <BagPhoto thumbnail
                            src={item.artworkPreviewUrl}
                            alt={`Uploaded photograph for ${item.mouldingName}`}
                            onError={() =>
                              setBrokenThumbs((prev) => ({
                                ...prev,
                                [item.id]: true,
                              }))
                            }
                            composition={item.composition}
                          />
                        )
                      ) : (
                        <span
                          aria-hidden="true"
                          className="w-6 h-6 rounded-full border border-white/70"
                          style={{
                            background: finishBackground(item),
                          }}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex justify-between gap-2">
                        <p className="text-sm font-medium text-[var(--ink)] truncate">
                          {item.mouldingName}
                        </p>
                        <p className="text-sm font-semibold tabular-nums whitespace-nowrap">
                          PKR{" "}
                          {(item.unitPricePkr * item.quantity).toLocaleString(
                            "en-US"
                          )}
                        </p>
                      </div>
                      <p className="text-xs text-[var(--ink-soft)]">
                        {item.mode === "framed" ? "Framed" : "Empty"} ·{" "}
                        {item.sizeCode} · {item.orientation}
                        {item.finishTag ? ` · ${item.finishTag}` : ""}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1 text-xs">
                          <button
                            type="button"
                            onClick={() => updateBagQty(item.id, -1)}
                            aria-label={`Decrease quantity of ${item.mouldingName}`}
                            className="h-7 w-7 border border-[var(--ink)]/15 hover:bg-[var(--stone)] transition-colors"
                          >
                            −
                          </button>
                          <span className="inline-block w-6 text-center tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateBagQty(item.id, 1)}
                            disabled={item.quantity >= 20}
                            aria-label={`Increase quantity of ${item.mouldingName}`}
                            className="h-7 w-7 border border-[var(--ink)]/15 hover:bg-[var(--stone)] disabled:opacity-40 transition-colors"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeBagItem(item.id)}
                          className="text-xs text-[var(--ink-soft)] hover:text-[var(--accent)] underline underline-offset-2"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {items.length > 0 && (
              <div className="flex gap-2 pt-3 border-t border-[var(--ink)]/10">
                <input
                  id="checkout-promo"
                  aria-label="Discount code"
                  type="text"
                  value={promoInput}
                  onChange={(e) => {
                    setPromoInput(e.target.value);
                    if (promoError) setPromoError(null);
                  }}
                  placeholder="Discount code (e.g. BAAQI10)"
                  className="w-full min-h-10 border border-[var(--ink)]/18 bg-white px-3 text-xs text-[var(--ink)] placeholder:text-[var(--ink-soft)]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="min-h-10 px-4 border border-[var(--ink)]/20 bg-white text-[11px] uppercase tracking-[0.14em] font-medium hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors shrink-0"
                >
                  Apply
                </button>
              </div>
            )}
            {promoError && (
              <p role="alert" className="text-xs text-[var(--accent)] -mt-2">
                {promoError}
              </p>
            )}
            {appliedPromo && promoResult.rule && (
              <div className="flex items-center justify-between text-xs text-[var(--accent)] -mt-2">
                <span>
                  Applied: <strong>{promoResult.rule.code}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedPromo("");
                    setPromoInput("");
                  }}
                  className="underline underline-offset-2"
                >
                  Remove
                </button>
              </div>
            )}

            {items.length > 0 && (
              <dl className="space-y-2 text-sm pt-4 border-t border-[var(--ink)]/10">
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums text-[var(--ink)]">
                    PKR {subtotal.toLocaleString("en-US")}
                  </dd>
                </div>
                {discountPkr > 0 && (
                  <div className="flex justify-between text-[var(--accent)]">
                    <dt>Discount ({appliedPromo})</dt>
                    <dd className="tabular-nums">
                      −PKR {discountPkr.toLocaleString("en-US")}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <dt>
                    {tier === "LAHORE"
                      ? "Lahore rider delivery"
                      : "Nationwide courier (5-ply box)"}
                  </dt>
                  <dd className="tabular-nums text-[var(--ink)]">
                    PKR {shipping.toLocaleString("en-US")}
                  </dd>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--ink)]/10 text-base font-semibold text-[var(--ink)]">
                  <dt>Total</dt>
                  <dd className="tabular-nums">
                    PKR {total.toLocaleString("en-US")}
                  </dd>
                </div>
              </dl>
            )}

            {items.length > 0 && (
              <Link
                href="/studio"
                className="block text-center text-xs uppercase tracking-[0.14em] text-[var(--accent)] hover:underline underline-offset-4 pt-2"
              >
                + Add another frame
              </Link>
            )}

            <p className="text-[11px] leading-relaxed text-[var(--ink-soft)]">
              Shipping is calculated from your city. Lahore orders arrive by
              studio rider; all other cities ship by courier in a 5-ply
              glass-safe box.
            </p>
            <ul className="border-t border-[var(--ink)]/10 pt-4 space-y-2 text-[11px] text-[var(--ink-soft)]">
              <li className="flex items-center gap-2">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--accent)]" />
                Archival prints cured &amp; framed by hand in Lahore
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--accent)]" />
                48-hour free replacement if damaged in transit
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--accent)]" />
                Uploaded photos stay strictly private to your order
              </li>
            </ul>
          </div>
        </aside>
      </main>
    </div>
  );
}
