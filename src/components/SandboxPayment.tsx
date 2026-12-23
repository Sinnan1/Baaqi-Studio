"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import type { PublicOrder } from "@/lib/order-types";

export default function SandboxPayment({ order }: { order: PublicOrder }) {
  const [paid, setPaid] = useState(order.status === "PAID");
  const [qr, setQr] = useState<{ code: string; expires: number }>();
  const [expired, setExpired] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const [paused, setPaused] = useState(false);
  const [cancelled, setCancelled] = useState(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).has("cancelled")
      : false
  );
  const checking = useRef(false);
  const card = order.payment?.methodLabel.startsWith("Card");

  const check = useCallback(async (openCard = false) => {
    if (checking.current && !openCard) return;
    checking.current = true;
    if (openCard) setOpening(true);
    try {
      const res = await fetch("/api/safepay/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderCode: order.orderCode, openCard }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to check payment.");
        return;
      }
      setError("");
      if (data.paid) setPaid(true);
      else if (data.url && openCard) window.location.assign(data.url);
      else if (data.expired) setExpired(true);
      else if (data.qr) setQr(data.qr);
    } catch {
      setError("Could not reach the studio. Please check your connection.");
    } finally {
      checking.current = false;
      setOpening(false);
    }
  }, [order.orderCode]);

  useEffect(() => {
    if (paid || expired || paused || cancelled) return;
    const start = Date.now();
    const tick = () => {
      if (Date.now() - start > (card ? 120000 : 910000)) return setPaused(true);
      if (document.visibilityState === "visible") void check();
    };
    const first = window.setTimeout(() => {
      tick();
    }, 0);
    const timer = window.setInterval(tick, 6000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [check, card, paid, expired, paused, cancelled]);

  return (
    <section className="mx-auto max-w-lg bg-white p-8 text-center space-y-5 font-sans-ui border border-black/10">
      <p className="text-xs tracking-widest uppercase">{order.payment?.methodLabel}</p>
      <h1 className="font-serif text-3xl" aria-live="polite">
        {paid
          ? "Test payment verified"
          : expired
            ? "QR code expired"
            : cancelled
              ? "Payment cancelled"
              : "PKR " + order.totalPkr.toLocaleString("en-US")}
      </h1>
      <p className="text-sm">{order.orderCode} · Test only. No charge or shipment.</p>
      {!paid && !expired && (card ? (
        <>
          <p className="text-sm text-[var(--ink-soft)]">
            {cancelled
              ? `You cancelled checkout for PKR ${order.totalPkr.toLocaleString("en-US")}. No payment was taken — you can try again below.`
              : "Choose Apple Pay if offered or use a Safepay test card. We’ll verify the payment when you return."}
          </p>
          <button
            className="w-full bg-[var(--accent)] text-white p-4 disabled:opacity-50"
            disabled={opening}
            onClick={() => {
              setCancelled(false);
              setPaused(false);
              void check(true);
            }}
          >
            {opening ? "Opening…" : cancelled ? "Try again with Safepay" : "Continue to Safepay"}
          </button>
        </>
      ) : qr ? (
        <>
          <QRCodeSVG className="mx-auto max-w-full h-auto" size={260} marginSize={4} value={qr.code} />
          <p className="text-sm">Sandbox QR valid until {new Date(qr.expires).toLocaleTimeString()}. Use test tools only.</p>
        </>
      ) : <p>Loading Raast QR…</p>)}
      {!paid && (
        <div className="space-y-3 text-sm">
          {error && <p role="alert">{error}</p>}
          {!cancelled && (
            <p>{paused || expired ? "Automatic checks paused." : "Checking payment automatically…"}</p>
          )}
          <button
            className="underline"
            onClick={() => {
              setCancelled(false);
              setPaused(false);
              void check();
            }}
          >
            Check payment now
          </button>
        </div>
      )}
      <Link className="inline-block text-sm underline" href="/checkout">Return to checkout</Link>
    </section>
  );
}
