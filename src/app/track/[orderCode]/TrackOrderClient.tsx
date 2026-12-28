"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import SandboxPayment from "@/components/SandboxPayment";
import SiteHeader from "@/components/SiteHeader";
import OrderGuides from "@/components/OrderGuides";
import { slotLabel } from "@/lib/sets/line";
import BagPhoto from "@/components/BagPhoto";
import PaymentInstructions from "@/components/PaymentInstructions";
import PaymentProofUpload from "@/components/PaymentProofUpload";
import {
  ORDER_STATUS_LABELS,
  type OrderStatusValue,
  type PublicOrder,
} from "@/lib/order-types";
import { getMailtoUrl, getWhatsAppUrl } from "@/lib/contact";

const PROGRESS_STEPS: OrderStatusValue[] = [
  "PENDING_PAYMENT",
  "AWAITING_VERIFICATION",
  "PAID",
  "PRINT_READY",
  "IN_FRAMING",
  "PACKED",
  "DISPATCHED",
  "DELIVERED",
];

const TERMINAL_STATUSES: OrderStatusValue[] = ["DELIVERED", "CANCELLED"];

const STATUS_DESCRIPTIONS: Record<OrderStatusValue, string> = {
  PENDING_PAYMENT:
    "Awaiting your transfer. Send the exact total via Raast or bank transfer, then upload your payment screenshot below.",
  AWAITING_VERIFICATION:
    "We are matching your payment screenshot against our account. Production begins as soon as the transfer is verified.",
  PAID: "Payment verified. Your order is queued for 6-color archival printing.",
  PRINT_READY: "Your print is cured and ready for hand-framing.",
  IN_FRAMING:
    "Your moulding is being assembled behind clear front glass in the Lahore workshop.",
  PACKED:
    "Sealed in 4-layer glass-safe protection with EPE corner guards and a 5-ply carton.",
  DISPATCHED: "On its way. Follow delivery with the courier details below.",
  DELIVERED: "Delivered. Thank you for framing what remains with BAAQI.",
  CANCELLED:
    "This order has been cancelled. If you have already sent a transfer, contact the studio with your order code.",
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending transfer",
  AWAITING_VERIFICATION: "Awaiting verification",
  PAID: "Verified",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

function asStatus(status: string): OrderStatusValue {
  if (status === "CANCELLED") return "CANCELLED";
  return (PROGRESS_STEPS as string[]).includes(status)
    ? (status as OrderStatusValue)
    : "PENDING_PAYMENT";
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-PK", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Karachi",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function TrackOrderClient({
  orderCode,
  initialOrder,
  business,
}: {
  orderCode: string;
  business: {email:string;whatsapp:string};
  initialOrder: PublicOrder | null;
}) {
  const [order, setOrder] = useState<PublicOrder | null>(initialOrder);
  const [notFound, setNotFound] = useState(initialOrder === null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const refresh = useCallback(
    async (silent = false) => {
      if (!silent) {
        setRefreshing(true);
        setRefreshError(null);
      }
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderCode)}`,
          { cache: "no-store" }
        );
        if (res.status === 404) {
          setOrder(null);
          setNotFound(true);
          setRefreshError(null);
          return;
        }
        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          order?: PublicOrder;
          error?: string;
        } | null;
        if (!res.ok || !payload?.ok || !payload.order) {
          if (!silent) {
            setRefreshError(
              payload?.error || "Could not refresh this order right now."
            );
          }
          return;
        }
        setOrder(payload.order);
        setNotFound(false);
        setRefreshError(null);
      } catch {
        if (!silent) {
          setRefreshError(
            "Network error while refreshing. Check your connection and try again."
          );
        }
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [orderCode]
  );

  const handleCancelOrder = useCallback(async () => {
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderCode)}/cancel`,
        { method: "POST" }
      );
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !payload?.ok) {
        setCancelError(
          payload?.error || "Could not cancel this order. Please contact the studio."
        );
        return;
      }
      setConfirmCancel(false);
      await refresh(false);
    } catch {
      setCancelError("Network error while cancelling. Please try again.");
    } finally {
      setCancelling(false);
    }
  }, [orderCode, refresh]);

  const currentStatus = order ? asStatus(order.status) : null;
  const isTerminal = currentStatus
    ? TERMINAL_STATUSES.includes(currentStatus)
    : true;

  // Poll while the order is active so verification and production updates appear
  // without a manual reload. Pauses while the tab is in the background.
  useEffect(() => {
    if (!currentStatus || isTerminal || order?.payment?.provider === "safepay_sandbox") return;
    const tick = () => {
      if (document.visibilityState === "visible") void refresh(true);
    };
    const intervalId = window.setInterval(tick, 20000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [currentStatus, isTerminal, refresh, order?.payment?.provider]);

  const skipLink = (
    <a
      href="#track-main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-[var(--ink)] focus:text-[var(--paper)] focus:px-4 focus:py-2 focus:text-sm font-sans-ui"
    >
      Skip to content
    </a>
  );

  const shell = (content: React.ReactNode) => (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      {skipLink}
      <SiteHeader variant="solid" sectionLabel="Track Order" />
      <main
        id="track-main"
        className="max-w-4xl mx-auto px-6 py-10 md:py-14 space-y-8"
      >
        {content}
      </main>
    </div>
  );

  if (notFound || !order) {
    return shell(
      <div className="bg-white border border-[var(--ink)]/10 p-8 md:p-12 text-center space-y-4">
        <p className="font-sans-ui text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">
          Order tracking
        </p>
        <h1
          className="text-3xl md:text-4xl font-bold"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Order not found
        </h1>
        <p className="font-sans-ui text-sm text-[var(--ink-soft)] max-w-[48ch] mx-auto leading-relaxed">
          No order matched code{" "}
          <strong className="text-[var(--ink)] break-all">{orderCode}</strong>.
          Check the code on your confirmation and try again.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 font-sans-ui text-sm">
          <Link
            href="/track"
            className="inline-flex items-center justify-center min-h-12 px-7 w-full sm:w-auto bg-[var(--accent)] text-[var(--paper)] font-medium tracking-wide hover:bg-[var(--accent-soft)] transition-colors"
          >
            Try another code
          </Link>
          <Link
            href="/studio"
            className="inline-flex items-center justify-center min-h-12 px-7 w-full sm:w-auto border border-[var(--ink)]/20 text-[var(--ink)] font-medium hover:bg-[var(--stone)] transition-colors"
          >
            Open the Studio
          </Link>
        </div>
        {refreshError && (
          <p
            role="alert"
            className="font-sans-ui text-xs text-[var(--accent)]"
          >
            {refreshError}
          </p>
        )}
      </div>
    );
  }

  if (order.payment?.provider === "safepay_sandbox") {
    return shell(<SandboxPayment order={order} />);
  }

  const status = asStatus(order.status);
  const statusLabel = ORDER_STATUS_LABELS[status];
  const currentIdx = PROGRESS_STEPS.indexOf(status);
  const unitCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

  const showPaymentAction =
    (status === "PENDING_PAYMENT" || status === "AWAITING_VERIFICATION") &&
    !order.screenshotSubmitted &&
    Boolean(order.paymentConfig);
  const showUnderReview =
    order.screenshotSubmitted &&
    (status === "AWAITING_VERIFICATION" || status === "PENDING_PAYMENT");
  const showVerified = Boolean(order.payment?.verifiedAt);
  const showCourier = Boolean(order.courierName || order.trackingCode);

  const badgeLabel =
    status === "CANCELLED"
      ? "Cancelled"
      : status === "PENDING_PAYMENT" ||
        (status === "AWAITING_VERIFICATION" && !order.screenshotSubmitted)
      ? "Action needed"
      : status === "AWAITING_VERIFICATION"
      ? "Under review"
      : status === "DELIVERED"
      ? "Complete"
      : "In progress";

  const badgeClass =
    status === "CANCELLED"
      ? "bg-[var(--accent)] text-[var(--paper)]"
      : status === "PENDING_PAYMENT" || status === "AWAITING_VERIFICATION"
      ? "bg-[var(--accent)]/[0.1] text-[var(--accent)]"
      : "bg-[var(--ink)] text-[var(--paper)]";

  return shell(
    <>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <p className="font-sans-ui text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">
            Order confirmation &amp; tracking
          </p>
          <h1 className="text-[clamp(2.4rem,6vw,3.8rem)] font-bold leading-[0.95] tracking-[-0.02em] break-all">
            {order.orderCode}
          </h1>
          <p className="font-sans-ui text-sm text-[var(--ink-soft)] leading-relaxed">
            Placed {formatDateTime(order.createdAt)} for {order.customerName} ·
            Delivery to {order.shippingCity}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void refresh(false)}
            disabled={refreshing}
            className="inline-flex items-center justify-center min-h-11 px-5 border border-[var(--ink)]/20 bg-white font-sans-ui text-xs font-medium text-[var(--ink)] hover:bg-[var(--stone)] disabled:opacity-50 transition-colors"
          >
            {refreshing ? "Refreshing status…" : "Refresh status"}
          </button>
          <a
            href={getMailtoUrl(`Question about order ${order.orderCode}`,undefined,business.email)}
            className="inline-flex items-center justify-center min-h-11 px-4 font-sans-ui text-xs text-[var(--ink-soft)] underline underline-offset-4 hover:text-[var(--accent)]"
          >
            Email {business.email}
          </a>
          {getWhatsAppUrl(`Hi BAAQI, I have a question about order ${order.orderCode}.`,business.whatsapp) && (
            <a
              href={getWhatsAppUrl(`Hi BAAQI, I have a question about order ${order.orderCode}.`,business.whatsapp)!}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center min-h-11 px-4 bg-[var(--accent)] text-[var(--paper)] font-sans-ui text-xs uppercase tracking-[0.12em] hover:bg-[var(--accent-soft)] transition-colors"
            >
              WhatsApp
            </a>
          )}
        </div>
      </div>

      <div aria-live="polite" className="font-sans-ui">
        {refreshError && (
          <div
            role="alert"
            className="px-4 py-3 text-sm font-medium bg-[var(--accent)]/[0.08] border border-[var(--accent)]/25 text-[var(--accent)] flex flex-wrap items-center justify-between gap-3"
          >
            <span>{refreshError}</span>
            <button
              type="button"
              onClick={() => void refresh(false)}
              className="underline font-medium min-h-9"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      <section
        aria-labelledby="order-status-heading"
        className="bg-white border border-[var(--ink)]/10 p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <p className="font-sans-ui text-[11px] uppercase tracking-[0.16em] text-[var(--ink-soft)]">
            Current status
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h2
              id="order-status-heading"
              className="text-2xl md:text-3xl font-bold leading-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {statusLabel}
            </h2>
            <span
              className={`font-sans-ui text-[10px] font-semibold uppercase tracking-[0.14em] px-2.5 py-1 ${badgeClass}`}
            >
              {badgeLabel}
            </span>
          </div>
          <p className="font-sans-ui text-sm text-[var(--ink-soft)] leading-relaxed max-w-[60ch]">
            {STATUS_DESCRIPTIONS[status]}
          </p>
          <p role="status" className="sr-only">
            {`Order status: ${statusLabel}`}
          </p>
          {status === "PENDING_PAYMENT" && !order.screenshotSubmitted && (
            <div className="pt-2 font-sans-ui text-xs space-y-2">
              {!confirmCancel ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="text-[var(--ink-soft)] underline underline-offset-4 hover:text-[var(--accent)]"
                >
                  Cancel this unpaid order
                </button>
              ) : (
                <div className="inline-flex flex-wrap items-center gap-3 bg-[var(--stone)]/60 border border-[var(--ink)]/12 px-4 py-2.5">
                  <span className="text-[var(--ink)]">
                    Cancel order {order.orderCode}?
                  </span>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => void handleCancelOrder()}
                    className="font-semibold text-[var(--accent)] underline underline-offset-2 disabled:opacity-50"
                  >
                    {cancelling ? "Cancelling…" : "Yes, cancel"}
                  </button>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => setConfirmCancel(false)}
                    className="text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  >
                    Keep order
                  </button>
                </div>
              )}
              {cancelError && (
                <p role="alert" className="text-[var(--accent)] font-medium">
                  {cancelError}
                </p>
              )}
            </div>
          )}
        </div>

        {status !== "CANCELLED" && (
          <ol
            className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-x-3 gap-y-4 pt-1"
            aria-label="Order progress"
          >
            {PROGRESS_STEPS.map((step, idx) => {
              const done = idx <= currentIdx;
              const isCurrent = idx === currentIdx;
              return (
                <li
                  key={step}
                  aria-current={isCurrent ? "step" : undefined}
                  className="space-y-2"
                >
                  <div
                    aria-hidden="true"
                    className={`h-1.5 ${
                      done
                        ? isCurrent
                          ? "bg-[var(--accent)]"
                          : "bg-[var(--ink)]"
                        : "bg-[var(--ink)]/15"
                    }`}
                  />
                  <p
                    className={`font-sans-ui text-[11px] leading-snug ${
                      isCurrent
                        ? "font-semibold text-[var(--ink)]"
                        : done
                        ? "text-[var(--ink)]"
                        : "text-[var(--ink-soft)]/75"
                    }`}
                  >
                    {ORDER_STATUS_LABELS[step]}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {showPaymentAction && order.paymentConfig && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <PaymentInstructions
              orderCode={order.orderCode}
              amountPkr={order.totalPkr}
              config={order.paymentConfig}
            />
          </div>
          <section
            aria-labelledby="track-upload-heading"
            className="lg:col-span-5 bg-white border border-[var(--ink)]/10 p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2
                id="track-upload-heading"
                className="text-xl font-bold"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Upload payment screenshot
              </h2>
              <p className="font-sans-ui text-sm text-[var(--ink-soft)] leading-relaxed">
                Attach a clear screenshot of your transfer confirmation from
                your banking app.
              </p>
            </div>
            <PaymentProofUpload
              orderCode={order.orderCode}
              onUploaded={(updated) => {
                setOrder(updated);
                setRefreshError(null);
                window.scrollTo({ top: 0, behavior: "auto" });
              }}
            />
          </section>
        </div>
      )}

      {showUnderReview && (
        <section className="bg-[var(--stone)] border border-[var(--ink)]/10 p-6 space-y-2.5">
          <p className="font-sans-ui text-[11px] uppercase tracking-[0.16em] text-[var(--ink-soft)]">
            Payment proof received
          </p>
          <h2
            className="text-2xl font-bold"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Under studio review
          </h2>
          <p className="font-sans-ui text-sm text-[var(--ink-soft)] leading-relaxed max-w-[62ch]">
            Your payment screenshot is with our studio team. We match every
            Raast and bank transfer by hand before releasing your order to
            print — this page updates automatically once it&apos;s verified.
          </p>
        </section>
      )}

      {showVerified && order.payment?.verifiedAt && (
        <section className="bg-[var(--stone)] border border-[var(--ink)]/10 px-6 py-4 flex flex-wrap items-center justify-between gap-2 font-sans-ui">
          <p className="text-sm text-[var(--ink)]">
            Payment verified by the studio on{" "}
            <strong>{formatDateTime(order.payment.verifiedAt)}</strong>.
          </p>
          <span className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">
            {order.payment.methodLabel}
          </span>
        </section>
      )}

      {showCourier && (
        <section
          aria-labelledby="courier-heading"
          className="bg-white border border-[var(--ink)]/10 p-6 space-y-3 font-sans-ui"
        >
          <h2
            id="courier-heading"
            className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]"
          >
            Courier &amp; tracking
          </h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {order.courierName && (
              <div>
                <dt className="text-xs text-[var(--ink-soft)]">Courier</dt>
                <dd className="font-medium text-[var(--ink)] mt-0.5">
                  {order.courierName}
                </dd>
              </div>
            )}
            {order.trackingCode && (
              <div>
                <dt className="text-xs text-[var(--ink-soft)]">
                  Tracking number
                </dt>
                <dd className="font-medium text-[var(--ink)] mt-0.5 break-all">
                  {order.trackingCode}
                </dd>
              </div>
            )}
          </dl>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-labelledby="order-items-heading"
          className="lg:col-span-7 bg-white border border-[var(--ink)]/10 p-6 space-y-4"
        >
          <h2
            id="order-items-heading"
            className="font-sans-ui text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]"
          >
            Items ({unitCount})
          </h2>
          <OrderGuides code={order.orderCode} items={order.items} />
          <ul className="divide-y divide-[var(--ink)]/10">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="py-4 first:pt-0 last:pb-0 flex gap-4"
              >
                <div className="w-16 h-20 shrink-0 bg-[var(--stone)] border border-[var(--ink)]/10 overflow-hidden flex items-center justify-center p-1">
                  {item.mode === "framed" && item.artworkPreviewUrl ? (
                    <BagPhoto
                      src={item.artworkPreviewUrl}
                      alt={`Uploaded photograph for ${item.mouldingName}`}
                      composition={item.printSnapshot?.composition}
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="w-9 h-9 border-[6px] border-[var(--accent)]/70 bg-[var(--paper)]"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex justify-between gap-3">
                    <p className="text-sm font-medium text-[var(--ink)]">
                      {item.mouldingName}
                      <span className="block whitespace-normal">{slotLabel(item.printSnapshot?.composition.wall)}</span>
                    </p>
                    <p className="text-sm font-semibold tabular-nums whitespace-nowrap">
                      PKR {item.lineTotalPkr.toLocaleString("en-US")}
                    </p>
                  </div>
                  <p className="font-sans-ui text-xs text-[var(--ink-soft)] leading-relaxed">
                    {item.mode === "framed" ? "Framed Print" : "Empty Frame"} ·{" "}
                    {item.sizeLabel} ({item.sizeCode}) ·{" "}
                    {item.orientation === "landscape"
                      ? "Landscape"
                      : "Portrait"}{" "}
                    · Qty {item.quantity}
                  </p>
                  {(item.dimensionsMm || item.finishTag) && (
                    <p className="font-sans-ui text-xs text-[var(--ink-soft)]/80">
                      {item.dimensionsMm}
                      {item.finishTag ? ` · ${item.finishTag}` : ""}
                    </p>
                  )}
                  {item.mode === "framed" && (
                    <p className="font-sans-ui text-[11px] inline-block bg-[var(--stone)] text-[var(--ink-soft)] px-2 py-0.5">
                      {item.hasUpload
                        ? "Custom uploaded photo"
                        : "Studio artwork"}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <aside className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[var(--ink)]/10 p-6 space-y-4 font-sans-ui">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]">
              Payment summary
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between text-[var(--ink-soft)]">
                <dt>Subtotal</dt>
                <dd className="tabular-nums text-[var(--ink)]">
                  PKR {order.subtotalPkr.toLocaleString("en-US")}
                </dd>
              </div>
              <div className="flex justify-between text-[var(--ink-soft)]">
                <dt>
                  Shipping ·{" "}
                  {order.shippingTier === "LAHORE"
                    ? "Lahore rider"
                    : "Nationwide courier"}
                </dt>
                <dd className="tabular-nums text-[var(--ink)]">
                  PKR {order.shippingPkr.toLocaleString("en-US")}
                </dd>
              </div>
              <div className="flex justify-between pt-2 border-t border-[var(--ink)]/10 text-base font-semibold text-[var(--ink)]">
                <dt>Total</dt>
                <dd className="tabular-nums">
                  PKR {order.totalPkr.toLocaleString("en-US")}
                </dd>
              </div>
            </dl>
            <div className="pt-3 border-t border-[var(--ink)]/10 space-y-1 text-xs text-[var(--ink-soft)]">
              <p>
                Method:{" "}
                <span className="text-[var(--ink)] font-medium">
                  {order.payment?.methodLabel || "Raast / Bank Transfer"}
                </span>
              </p>
              {order.payment && (
                <p>
                  Payment status:{" "}
                  <span className="text-[var(--ink)] font-medium">
                    {PAYMENT_STATUS_LABELS[order.payment.status] ||
                      order.payment.status}
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="bg-white border border-[var(--ink)]/10 p-6 space-y-2 font-sans-ui text-sm">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]">
              Delivery details
            </h2>
            <p className="text-[var(--ink)]">
              <span className="text-[var(--ink-soft)]">Recipient:</span>{" "}
              {order.customerName}
            </p>
            <p className="text-[var(--ink)]">
              <span className="text-[var(--ink-soft)]">City:</span>{" "}
              {order.shippingCity}
            </p>
            <p className="text-[var(--ink)]">
              <span className="text-[var(--ink-soft)]">Placed:</span>{" "}
              {formatDateTime(order.createdAt)}
            </p>
          </div>
        </aside>
      </div>

      <p className="font-sans-ui text-xs text-[var(--ink-soft)] text-center">
        Checking another order?{" "}
        <Link
          href="/track"
          className="underline underline-offset-2 text-[var(--ink)] hover:text-[var(--accent)]"
        >
          Track by order code
        </Link>
        . Questions? Quote{" "}
        <strong className="text-[var(--ink)]">{order.orderCode}</strong> when
        you contact the studio.
      </p>
    </>
  );
}
