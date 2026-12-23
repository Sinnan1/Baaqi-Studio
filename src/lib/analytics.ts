"use client";

export type AnalyticsEventName =
  | "view_item"
  | "upload_photo"
  | "add_to_cart"
  | "begin_checkout"
  | "purchase";

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
  }
}

/**
 * Lightweight funnel event dispatcher.
 * Pushes standard GA4/Shopify-compatible events onto `window.dataLayer`
 * and dispatches a `baaqi:analytics` DOM event so any analytics pixel
 * (GA4, Meta Pixel, PostHog) can subscribe without changing UI code.
 */
export function trackEvent(
  event: AnalyticsEventName,
  payload: Record<string, unknown> = {}
): void {
  if (typeof window === "undefined") return;
  const entry = { event, ...payload, ts: Date.now() };
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(entry);
    window.dispatchEvent(new CustomEvent("baaqi:analytics", { detail: entry }));
  } catch {
    // never let analytics break shopping flow
  }
}
