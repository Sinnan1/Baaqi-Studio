"use client";

import type { Orientation, ProductMode } from "@/lib/frames";

export type OrderStatus =
  | "PAID"
  | "PRINT_READY"
  | "IN_FRAMING"
  | "PACKED"
  | "DISPATCHED"
  | "DELIVERED";

export const ORDER_STATUS_STEPS: { key: OrderStatus; label: string }[] = [
  { key: "PAID", label: "Paid" },
  { key: "PRINT_READY", label: "Print Ready" },
  { key: "IN_FRAMING", label: "In Framing" },
  { key: "PACKED", label: "Packed" },
  { key: "DISPATCHED", label: "Dispatched" },
  { key: "DELIVERED", label: "Delivered" },
];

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
  artworkSrc?: string | null;
  cornerUrl?: string;
}

export interface LocalOrder {
  orderCode: string;
  createdAt: string;
  status: OrderStatus;
  paymentMethod: "CARD" | "RAAST" | "APPLE_PAY";
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingTier: "LAHORE" | "NATIONWIDE";
  subtotalPkr: number;
  shippingPkr: number;
  totalPkr: number;
  courierName?: string;
  trackingCode?: string;
  items: BagItem[];
}

const BAG_KEY = "frame_atelier_bag_v1";
const ORDERS_KEY = "frame_atelier_orders_v1";

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event("frame-atelier-store-update"));
  } catch {
    // ignore storage quota errors
  }
}

export function getBag(): BagItem[] {
  return safeRead<BagItem[]>(BAG_KEY, []);
}

export function addBagItem(item: Omit<BagItem, "id" | "quantity">): BagItem[] {
  const bag = getBag();
  const newItem: BagItem = {
    ...item,
    id: `bi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    quantity: 1,
  };
  const next = [newItem, ...bag];
  safeWrite(BAG_KEY, next);
  return next;
}

export function updateBagQty(id: string, delta: number): BagItem[] {
  const next = getBag()
    .map((item) =>
      item.id === id ? { ...item, quantity: item.quantity + delta } : item
    )
    .filter((item) => item.quantity > 0);
  safeWrite(BAG_KEY, next);
  return next;
}

export function removeBagItem(id: string): BagItem[] {
  const next = getBag().filter((item) => item.id !== id);
  safeWrite(BAG_KEY, next);
  return next;
}

export function clearBag() {
  safeWrite<BagItem[]>(BAG_KEY, []);
}

export function getOrders(): LocalOrder[] {
  return safeRead<LocalOrder[]>(ORDERS_KEY, []);
}

export function getOrderByCode(code: string): LocalOrder | undefined {
  return getOrders().find(
    (o) => o.orderCode.toLowerCase() === code.toLowerCase()
  );
}

export function createOrder(
  input: Omit<LocalOrder, "orderCode" | "createdAt" | "status">
): LocalOrder {
  const randomPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  const orderCode = `FA-${new Date().getFullYear()}-${randomPart}`;
  const order: LocalOrder = {
    ...input,
    orderCode,
    createdAt: new Date().toISOString(),
    status: "PAID",
  };
  const next = [order, ...getOrders()];
  safeWrite(ORDERS_KEY, next);
  clearBag();
  return order;
}

export function updateOrder(
  orderCode: string,
  patch: Partial<Pick<LocalOrder, "status" | "courierName" | "trackingCode">>
): LocalOrder[] {
  const next = getOrders().map((o) =>
    o.orderCode === orderCode ? { ...o, ...patch } : o
  );
  safeWrite(ORDERS_KEY, next);
  return next;
}
