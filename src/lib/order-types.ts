import type { FrameSkin, FrameSizeSpec } from "@/lib/frames";
import type { PrintSnapshot } from "@/lib/print-snapshot";

export interface PaymentConfig {
  provider: string;
  providerLabel: string;
  methodLabel: string;
  recipientName: string;
  raastId: string | null;
  iban: string | null;
  bankName: string | null;
  note: string;
  requiresProofUpload: boolean;
}

export interface PublicOrderItem {
  printSnapshot: PrintSnapshot | null;
  id: string;
  mouldingName: string;
  finishTag: string | null;
  sizeCode: string;
  sizeLabel: string;
  dimensionsMm: string;
  mode: "framed" | "empty";
  orientation: string;
  quantity: number;
  unitPricePkr: number;
  lineTotalPkr: number;
  hasUpload: boolean;
  artworkPreviewUrl: string | null;
}

export interface PublicOrder {
  orderCode: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  customerName: string;
  shippingCity: string;
  shippingTier: string;
  subtotalPkr: number;
  shippingPkr: number;
  totalPkr: number;
  payment: {
    provider: string | null;
    methodLabel: string;
    status: string;
    verifiedAt: string | null;
  } | null;
  paymentConfig: PaymentConfig | null;
  screenshotSubmitted: boolean;
  courierName: string | null;
  trackingCode: string | null;
  items: PublicOrderItem[];
}

export interface CreateOrderResponse {
  order: PublicOrder;
  instructions: PaymentConfig | null;
}

/** Client-safe status metadata (mirrors Prisma OrderStatus). */
export type OrderStatusValue =
  | "PENDING_PAYMENT"
  | "AWAITING_VERIFICATION"
  | "PAID"
  | "PRINT_READY"
  | "IN_FRAMING"
  | "PACKED"
  | "DISPATCHED"
  | "DELIVERED"
  | "CANCELLED";

export const ORDER_STATUS_LABELS: Record<OrderStatusValue, string> = {
  PENDING_PAYMENT: "Pending Payment",
  AWAITING_VERIFICATION: "Awaiting Verification",
  PAID: "Paid",
  PRINT_READY: "Print Ready",
  IN_FRAMING: "In Framing",
  PACKED: "Packed",
  DISPATCHED: "Dispatched",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export interface AdminSizeRule {
  sizeId: string;
  sizeCode: string;
  sizeLabel: string;
  isAvailable: boolean;
  isInStock: boolean;
  emptyPricePkr: number | null;
  framedPricePkr: number | null;
  baseEmptyPricePkr: number;
  baseFramedPricePkr: number;
}

export interface AdminFamily {
  id: string;
  slug: string;
  name: string;
  urduName: string | null;
  sortOrder: number;
  mouldingCount: number;
}

export interface AdminMoulding {
  id: string;
  slug: string;
  sku: string | null;
  name: string;
  nameUrdu: string | null;
  subtitle: string;
  finishTag: string;
  familyId: string;
  familyName: string;
  renderMode: "MITER_RAIL" | "CORNER_CAP";
  railKey: string | null;
  depthKey: string | null;
  cornerKey: string | null;
  railUrl: string | null;
  depthUrl: string | null;
  cornerUrl: string | null;
  filterCss: string;
  faceWidthMm: number;
  rabbetDepthMm: number;
  profileDepthMm: number | null;
  accentHex: string;
  secondaryAccentHex?: string | null;
  isActive: boolean;
  isInStock: boolean;
  sortOrder: number;
  updatedAt: string;
  sizeRules: AdminSizeRule[];
  previewSkin: FrameSkin | null;
  orderItemCount: number;
}

export interface AdminFramesData {
  families: AdminFamily[];
  mouldings: AdminMoulding[];
  sizes: FrameSizeSpec[];
}

export interface AdminOrderItemDTO {
  quality: { ppi: number; fit: boolean } | null;
  needsReview: boolean;
  reviewedBy: string | null;
  framesRequested: boolean;
  framesReceived: boolean;
  printed: boolean;
  fileReady: boolean;
  printSnapshot: PrintSnapshot | null;
  id: string;
  mouldingName: string;
  finishTag: string | null;
  sizeCode: string;
  sizeLabel: string;
  dimensionsMm: string;
  mode: "framed" | "empty";
  orientation: string;
  quantity: number;
  unitPricePkr: number;
  lineTotalPkr: number;
  uploadedArtworkId: string | null;
  artworkUrl: string | null;
}

export interface AdminOrderDTO {
  history: { at: string; label: string; actor?: string | null }[];
  reviewRequired: boolean;
  partnerSource: string | null;
  id: string;
  orderCode: string;
  status: OrderStatusValue;
  createdAt: string;
  updatedAt: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingLine1: string;
  shippingLine2: string | null;
  shippingCity: string;
  shippingTier: string;
  subtotalPkr: number;
  shippingPkr: number;
  totalPkr: number;
  paymentMethod: string | null;
  paymentProvider: string | null;
  paymentVerifiedAt: string | null;
  paymentVerifiedBy: string | null;
  courierName: string | null;
  trackingCode: string | null;
  screenshotKey: string | null;
  proofUrl: string | null;
  payment: {
    id: string;
    provider: string;
    methodLabel: string;
    amountPkr: number;
    status: string;
    screenshotKey: string | null;
    verifiedAt: string | null;
    verifiedBy: string | null;
    createdAt: string;
  } | null;
  items: AdminOrderItemDTO[];
}

export interface AdminSampleDTO {
  id: string;
  slug: string;
  label: string;
  alt: string;
  key: string;
  src: string;
  sortOrder: number;
  isActive: boolean;
  width: number | null;
  height: number | null;
}

export interface AdminMediaDTO {
  usedBy: string[];
  id: string;
  key: string;
  kind: string;
  mime: string;
  width: number;
  height: number;
  bytes: number;
  originalName: string | null;
  url: string;
  createdAt: string;
}
