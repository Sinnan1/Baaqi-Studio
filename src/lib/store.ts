"use client";

import type { Orientation, ProductMode } from "@/lib/frames";

export interface BagItem {
  id: string;
  mouldingId: string;
  mouldingName: string;
  finishTag: string;
  sizeCode: string;
  sizeLabel: string;
  dimensionsMm: string;
  mode: ProductMode;
  orientation: Orientation;
  unitPricePkr: number;
  quantity: number;
  /** Uploaded customer artwork id (required when mode === "framed"). */
  uploadId?: string | null;
  /** Tokenised preview URL for the uploaded artwork. */
  artworkPreviewUrl?: string | null;
  /** Swatch colour for compact empty-frame previews. */
  accentHex?: string;
}

const BAG_KEY = "frame_atelier_bag_v2";
const STORE_EVENT = "frame-atelier-store-update";
const MAX_QTY = 20;

function isBagItem(value: unknown): value is BagItem {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.mouldingId === "string" &&
    typeof v.mouldingName === "string" &&
    typeof v.sizeCode === "string" &&
    (v.mode === "framed" || v.mode === "empty") &&
    (v.orientation === "portrait" || v.orientation === "landscape") &&
    typeof v.unitPricePkr === "number" &&
    Number.isFinite(v.unitPricePkr) &&
    typeof v.quantity === "number" &&
    Number.isFinite(v.quantity)
  );
}

function safeRead(): BagItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BAG_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isBagItem).map((item) => ({
      ...item,
      quantity: Math.max(1, Math.min(MAX_QTY, Math.round(item.quantity))),
    }));
  } catch {
    return [];
  }
}

function safeWrite(items: BagItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BAG_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(STORE_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

function newBagId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `bi-${crypto.randomUUID()}`;
  }
  return `bi-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getBag(): BagItem[] {
  return safeRead();
}

export function addBagItem(
  item: Omit<BagItem, "id" | "quantity">
): BagItem[] {
  const bag = getBag();
  const existing = bag.find(
    (b) =>
      b.mouldingId === item.mouldingId &&
      b.sizeCode === item.sizeCode &&
      b.mode === item.mode &&
      b.orientation === item.orientation &&
      (b.uploadId ?? null) === (item.uploadId ?? null)
  );
  if (existing) {
    const next = bag.map((b) =>
      b.id === existing.id
        ? { ...b, quantity: Math.min(MAX_QTY, b.quantity + 1) }
        : b
    );
    safeWrite(next);
    return next;
  }
  const newItem: BagItem = {
    ...item,
    id: newBagId(),
    quantity: 1,
  };
  const next = [newItem, ...bag];
  safeWrite(next);
  return next;
}

export function updateBagQty(id: string, delta: number): BagItem[] {
  const next = getBag()
    .map((item) =>
      item.id === id
        ? {
            ...item,
            quantity: Math.min(MAX_QTY, item.quantity + delta),
          }
        : item
    )
    .filter((item) => item.quantity > 0);
  safeWrite(next);
  return next;
}

export function removeBagItem(id: string): BagItem[] {
  const next = getBag().filter((item) => item.id !== id);
  safeWrite(next);
  return next;
}

export function clearBag(): void {
  safeWrite([]);
}
