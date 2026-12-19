"use client";

import {
  DEFAULT_FRAME_SKINS,
  FRAME_SIZES,
  type FrameSkin,
  type SizePriceOverride,
} from "@/lib/frames";

export interface SkinInventoryOverride {
  inStock?: boolean;
  availableSizes?: string[];
  inStockSizes?: string[];
  priceOverrides?: Record<string, SizePriceOverride>;
}

export type InventoryOverrideMap = Record<string, SkinInventoryOverride>;

const INVENTORY_KEY = "frame_atelier_inventory_v1";

export function readInventoryOverrides(): InventoryOverrideMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(INVENTORY_KEY);
    return raw ? (JSON.parse(raw) as InventoryOverrideMap) : {};
  } catch {
    return {};
  }
}

export function writeInventoryOverrides(map: InventoryOverrideMap) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(INVENTORY_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event("frame-atelier-inventory-update"));
  } catch {
    // ignore quota errors
  }
}

export function resetInventoryOverrides() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(INVENTORY_KEY);
    window.dispatchEvent(new Event("frame-atelier-inventory-update"));
  } catch {
    // ignore
  }
}

export function getEffectiveSkins(): FrameSkin[] {
  const overrides = readInventoryOverrides();
  const allCodes = FRAME_SIZES.map((s) => s.code);

  return DEFAULT_FRAME_SKINS.map((skin) => {
    const ov = overrides[skin.id];
    if (!ov) return skin;
    return {
      ...skin,
      inStock: ov.inStock ?? skin.inStock ?? true,
      availableSizes: ov.availableSizes ?? skin.availableSizes ?? allCodes,
      inStockSizes: ov.inStockSizes ?? skin.inStockSizes ?? allCodes,
      priceOverrides: ov.priceOverrides ?? skin.priceOverrides,
    };
  });
}

export function updateSkinInventory(
  skinId: string,
  patch: Partial<SkinInventoryOverride>
): InventoryOverrideMap {
  const current = readInventoryOverrides();
  const next: InventoryOverrideMap = {
    ...current,
    [skinId]: {
      ...current[skinId],
      ...patch,
    },
  };
  writeInventoryOverrides(next);
  return next;
}
