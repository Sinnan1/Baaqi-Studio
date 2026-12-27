"use client";

import type { Orientation, ProductMode } from "@/lib/frames";
import { resolvePrintCrop } from "@/lib/crop";
import { resolveComposition, validWall, wallSchema, type Composition } from "./sets/line";

export type BagComposition = Composition;

function validComposition(value?: BagComposition) {
  if (!value?.crop) return undefined;
  try {
    if (value.wall) wallSchema.parse(value.wall);
    resolveComposition(value);
    return value;
  } catch {
    // Keep the rest of the bag usable if stored crop data is unreadable.
    return undefined;
  }
}

function sameComposition(a?: BagComposition, b?: BagComposition) {
  if (!a || !b) return a === b;
  if (a.width !== b.width || a.height !== b.height ||
      a.widthMm !== b.widthMm || a.heightMm !== b.heightMm) return false;
  const first = resolvePrintCrop(a, a, a.crop).pixels;
  const second = resolvePrintCrop(b, b, b.crop).pixels;
  return first.left === second.left && first.top === second.top &&
    first.width === second.width && first.height === second.height;
}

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
  composition?: BagComposition;
  approval?: { approvedAt: string; signature: string } | null;
  transferJobId?: string;
  transferStatus?: "ready" | "uploading" | "verifying" | "error";
  /** Swatch colour for compact empty-frame previews. */
  accentHex?: string;
  secondaryAccentHex?: string | null;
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
      composition: item.mode === "framed" ? validComposition(item.composition) : undefined,
      quantity: Math.max(1, Math.min(MAX_QTY, Math.round(item.quantity))),
    }));
  } catch {
    return [];
  }
}

function safeWrite(items: BagItem[]) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(BAG_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(STORE_EVENT));
    return true;
  } catch {
    return false;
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
): BagItem[] | null {
  const bag = getBag();
  const existing = bag.find(
    (b) =>
      !b.composition?.wall && !item.composition?.wall && b.mouldingId === item.mouldingId &&
      b.sizeCode === item.sizeCode &&
      b.mode === item.mode &&
      b.orientation === item.orientation &&
      (b.uploadId ?? null) === (item.uploadId ?? null) &&
      sameComposition(b.composition, item.composition)
  );
  if (existing) {
    const next = bag.map((b) =>
      b.id === existing.id
        ? { ...b, quantity: Math.min(MAX_QTY, b.quantity + 1) }
        : b
    );
    return safeWrite(next) ? next : null;
  }
  const newItem: BagItem = {
    ...item,
    id: newBagId(),
    quantity: 1,
  };
  const next = [newItem, ...bag];
  return safeWrite(next) ? next : null;
}

export function updateBagCrop(id: string, composition: BagComposition): boolean {
  const bag = getBag();
  const item = bag.find(line => line.id === id);
  if (item?.mode !== "framed" || item.composition?.wall || !validComposition(composition)) return false;
  // Preserve identity and quantity, even when an edit matches another line.
  return safeWrite(bag.map(line => line.id === id ? { ...line, composition } : line));
}

export function updateBagQty(id: string, delta: number): BagItem[] {
  const next = getBag()
    .map((item) =>
      item.id === id && !item.composition?.wall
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
  const bag = getBag();
  const group = bag.find(item => item.id === id)?.composition?.wall?.id;
  const next = bag.filter(item => group ? item.composition?.wall?.id !== group : item.id !== id);
  safeWrite(next);
  return next;
}

export function subscribeBag(sync: () => void) {
  window.addEventListener(STORE_EVENT, sync);
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener(STORE_EVENT, sync);
    window.removeEventListener("storage", sync);
  };
}

export function hasBagSet(id: string, count: number) {
  return count > 0 && getBag().filter(line => line.composition?.wall?.id === id).length === count;
}

export function addBagSet(lines: Omit<BagItem, "id" | "quantity">[]) {
  const bag = getBag();
  if (bag.length + lines.length > 20 || !lines.every(l => l.mode === "framed" &&
      validComposition(l.composition)?.wall && (l.transferStatus && l.transferStatus !== "ready"
        ? l.transferJobId === l.composition?.wall?.id && l.artworkPreviewUrl
        : l.approval && l.uploadId)) ||
      !validWall(lines.map(l => l.composition!))) return false;
  return safeWrite([...lines.map(line => ({ ...line, quantity: 1, id: newBagId() })), ...bag]);
}

export function patchSetLine(job: string, slot: number, patch: Partial<Omit<BagItem, "id" | "quantity">>) {
  const bag = getBag();
  const line = bag.find(l => l.transferJobId === job && l.composition?.wall?.slot === slot);
  if (!line || line.transferStatus === "ready") return false;
  Object.assign(line, patch);
  return safeWrite(bag);
}

export function pendingWall(line: BagItem) {
  if (!line.composition?.wall && !line.transferJobId) return false;
  const token = new URLSearchParams(line.artworkPreviewUrl?.split("?")[1]).get("token");
  return (line.transferStatus ?? "ready") !== "ready" || !line.composition?.wall ||
    !line.uploadId || !/^[a-f0-9]{64}$/.test(line.approval?.signature ?? "") ||
    !Number.isFinite(Date.parse(line.approval?.approvedAt ?? "")) || !/^[a-f0-9]{32}$/.test(token ?? "");
}

export function clearBag(): void {
  safeWrite([]);
}
