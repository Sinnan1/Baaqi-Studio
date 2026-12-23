"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import PaymentInstructions from "@/components/PaymentInstructions";
import PaymentProofUpload from "@/components/PaymentProofUpload";
import {
  clearBag,
  getBag,
  removeBagItem,
  updateBagQty,
  type BagItem,
} from "@/lib/store";
import type {
  PaymentConfig,
  PublicOrder,
} from "@/lib/order-types";

type FieldName = "name" | "email" | "phone" | "line1" | "city";

const FIELD_ORDER: FieldName[] = ["name", "email", "phone", "line1", "city"];

const PENDING_ORDER_KEY = "baaqi_pending_order_v1";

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

export default function CheckoutPage() {
  const router = useRouter();
  const [items, setItems] = useState<BagItem[]>([]);
  const [ready, setReady] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("Lahore");

  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<FieldName, string>>
  >({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sandbox, setSandbox] = useState(false);
  const [method, setMethod] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [createdOrder, setCreatedOrder] = useState<PublicOrder | null>(null);
  const [instructions, setInstructions] = useState<PaymentConfig | null>(null);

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
          shipping?: { LAHORE?: number; NATIONWIDE?: number };
        } | null) => {
          if (cancelled || !payload?.ok || !payload.shipping) return;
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
  const shipping = items.length > 0 ? rates[tier] : 0;
  const total = subtotal + shipping;
  const unitCount = items.reduce((sum, item) => sum + item.quantity, 0);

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
    if (submitting || createdOrder) return;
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
          sandboxMethod: method || undefined,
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
            uploadId: item.mode === "framed" ? item.uploadId ?? null : null,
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
        <SiteHeader variant="solid" sectionLabel="Checkout" />
        <main
          id="checkout-main"
          className="max-w-5xl mx-auto px-6 py-10 md:py-14 space-y-8"
        >
          <div className="space-y-2.5">
            <p className="font-sans-ui text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">
              Step 2 of 2 · Payment
            </p>
            <h1 className="text-[clamp(2.4rem,5vw,3.6rem)] font-bold leading-[0.95] tracking-[-0.02em]">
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
              </p>
            </div>

            <aside className="lg:col-span-5">
              <div className="bg-white border border-[var(--ink)]/10 p-6 space-y-5 font-sans-ui lg:sticky lg:top-24">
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

                <ul className="space-y-4">
                  {createdOrder.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex gap-3 pb-4 border-b border-[var(--ink)]/10 last:border-b-0 last:pb-0"
                    >
                      <div className="w-16 h-20 shrink-0 bg-[var(--stone)] border border-[var(--ink)]/10 overflow-hidden flex items-center justify-center p-1">
                        {item.mode === "framed" && item.artworkPreviewUrl ? (
                          <img
                            src={item.artworkPreviewUrl}
                            alt={`Uploaded photograph for ${item.mouldingName}`}
                            className="w-full h-full object-cover"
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
      <SiteHeader variant="solid" sectionLabel="Checkout" />
      <main
        id="checkout-main"
        className="max-w-5xl mx-auto px-6 py-10 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
      >
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-7 space-y-6"
        >
          <div className="space-y-2.5">
            <p className="font-sans-ui text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">
              Step 1 of 2 · Delivery details
            </p>
            <h1 className="text-[clamp(2.4rem,5vw,3.6rem)] font-bold leading-[0.95] tracking-[-0.02em]">
              Prepaid Checkout
            </h1>
            <p className="font-sans-ui text-sm md:text-base text-[var(--ink-soft)] max-w-[56ch] leading-relaxed">
              Prepaid only. Choose your payment method below.
              </p>
          </div>

          <section
            aria-labelledby="checkout-recipient-heading"
            className="bg-white border border-[var(--ink)]/10 p-6 space-y-4 font-sans-ui"
          >
            <h2
              id="checkout-recipient-heading"
              className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]"
            >
              1 · Recipient &amp; shipping
            </h2>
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
          </section>

          <section
            aria-labelledby="checkout-payment-heading"
            className="bg-white border border-[var(--ink)]/10 p-6 space-y-3 font-sans-ui"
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
              <label key={value} className={`flex items-center gap-3 border p-4 cursor-pointer ${method === value ? "border-current bg-[var(--stone)]/40" : "border-black/15"}`}>
                <input type="radio" name="payment" checked={method === value} value={value}
                  disabled={submitting} onChange={() => setMethod(value)} />
                <span className="text-sm font-semibold">{label}
                  <span className="block text-xs font-normal mt-1">{hint}</span>
                </span>
              </label>
            ))}
          </section>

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
            disabled={submitting || items.length === 0}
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

        <aside className="lg:col-span-5">
          <div className="bg-white border border-[var(--ink)]/10 p-6 space-y-5 font-sans-ui lg:sticky lg:top-24">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]">
                Order summary
              </h2>
              <span className="text-xs text-[var(--ink-soft)]">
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
              <ul className="space-y-4">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex gap-3 pb-4 border-b border-[var(--ink)]/10 last:border-b-0 last:pb-0"
                  >
                    <div className="w-16 h-20 shrink-0 bg-[var(--stone)] border border-[var(--ink)]/10 overflow-hidden flex items-center justify-center p-1">
                      {item.mode === "framed" && item.artworkPreviewUrl ? (
                        <img
                          src={item.artworkPreviewUrl}
                          alt={`Uploaded photograph for ${item.mouldingName}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="w-8 h-8 rounded-full border border-white/70 shadow-sm"
                          style={{
                            backgroundColor: item.accentHex || "#7b5a34",
                          }}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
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
                        {item.mode === "framed" ? "Framed Print" : "Empty Frame"}{" "}
                        · {item.sizeCode} · {item.orientation}
                        {item.finishTag ? ` · ${item.finishTag}` : ""}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="inline-flex items-center border border-[var(--ink)]/15 text-xs">
                          <button
                            type="button"
                            onClick={() => updateBagQty(item.id, -1)}
                            aria-label={`Decrease quantity of ${item.mouldingName}`}
                            className="min-h-11 min-w-11 px-2.5 hover:bg-[var(--stone)] transition-colors"
                          >
                            −
                          </button>
                          <span className="inline-block w-8 text-center tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateBagQty(item.id, 1)}
                            disabled={item.quantity >= 20}
                            aria-label={`Increase quantity of ${item.mouldingName}`}
                            className="min-h-11 min-w-11 px-2.5 hover:bg-[var(--stone)] disabled:opacity-40 transition-colors"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeBagItem(item.id)}
                          className="min-h-11 px-2 text-xs text-[var(--ink-soft)] underline underline-offset-2 hover:text-[var(--accent)]"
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
              <dl className="space-y-2 text-sm pt-4 border-t border-[var(--ink)]/10">
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums text-[var(--ink)]">
                    PKR {subtotal.toLocaleString("en-US")}
                  </dd>
                </div>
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
          </div>
        </aside>
      </main>
    </div>
  );
}
