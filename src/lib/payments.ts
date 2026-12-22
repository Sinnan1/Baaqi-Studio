import "server-only";
import type { PaymentConfig } from "@/lib/order-types";

/**
 * Provider-agnostic payment adapter layer.
 *
 * Phase A ships the manual Raast / bank-transfer provider. Additional
 * gateways (JazzCash, Easypaisa, cards, etc.) can implement the same
 * PaymentProvider interface and be registered without changing orders.
 */

export interface PaymentInstructions {
  provider: string;
  providerLabel: string;
  methodLabel: string;
  status: "PENDING_PAYMENT" | "AWAITING_VERIFICATION";
  reference: string;
  amountPkr: number;
  recipientName: string;
  raastId?: string;
  iban?: string;
  bankName?: string;
  note: string;
  requiresProofUpload: boolean;
}

export interface PaymentProvider {
  id: string;
  label: string;
  /** Whether customers must upload a payment screenshot before verification. */
  requiresProof: boolean;
  getInstructions(input: {
    orderCode: string;
    amountPkr: number;
  }): PaymentInstructions;
}

export function shippingRates(): { LAHORE: number; NATIONWIDE: number } {
  const lahore = Number.parseInt(process.env.SHIPPING_LAHORE_PKR ?? "", 10);
  const nationwide = Number.parseInt(
    process.env.SHIPPING_NATIONWIDE_PKR ?? "",
    10
  );
  return {
    LAHORE: Number.isFinite(lahore) && lahore >= 0 ? lahore : 450,
    NATIONWIDE: Number.isFinite(nationwide) && nationwide >= 0 ? nationwide : 850,
  };
}

export function shippingTierForCity(city: string): "LAHORE" | "NATIONWIDE" {
  const normalized = city.trim().toLowerCase();
  return normalized === "lahore" || normalized === "لاہور"
    ? "LAHORE"
    : "NATIONWIDE";
}

const raastProvider: PaymentProvider = {
  id: "raast_manual",
  label: "Raast / Bank Transfer",
  requiresProof: true,
  getInstructions({ orderCode, amountPkr }) {
    return {
      provider: "raast_manual",
      providerLabel: "Raast / Bank Transfer",
      methodLabel: "Raast / Bank Transfer",
      status: "PENDING_PAYMENT",
      reference: orderCode,
      amountPkr,
      recipientName: process.env.RAAST_ACCOUNT_TITLE || "BAAQI Studio",
      raastId: process.env.RAAST_ID || undefined,
      iban: process.env.RAAST_IBAN || undefined,
      bankName: process.env.BANK_NAME || undefined,
      note:
        process.env.PAYMENT_INSTRUCTIONS ||
        "Send the exact total via Raast or IBAN using your order code as the payment reference, then upload your payment screenshot. Orders enter production once our studio verifies the transfer.",
      requiresProofUpload: true,
    };
  },
};

const providers = new Map<string, PaymentProvider>([
  [raastProvider.id, raastProvider],
]);

export function getDefaultPaymentProvider(): PaymentProvider {
  return raastProvider;
}

export function getPaymentProvider(id: string): PaymentProvider | null {
  return providers.get(id) ?? null;
}

export function listPaymentProviders(): PaymentProvider[] {
  return Array.from(providers.values());
}

/** Public payment details (no order-specific fields) for checkout pages. */
export function getDefaultPaymentConfig(): PaymentConfig {
  const provider = getDefaultPaymentProvider();
  const instr = provider.getInstructions({ orderCode: "", amountPkr: 0 });
  return {
    provider: instr.provider,
    providerLabel: instr.providerLabel,
    methodLabel: instr.methodLabel,
    recipientName: instr.recipientName,
    raastId: instr.raastId ?? null,
    iban: instr.iban ?? null,
    bankName: instr.bankName ?? null,
    note: instr.note,
    requiresProofUpload: instr.requiresProofUpload,
  };
}

export function instructionsToConfig(
  instr: PaymentInstructions
): PaymentConfig {
  return {
    provider: instr.provider,
    providerLabel: instr.providerLabel,
    methodLabel: instr.methodLabel,
    recipientName: instr.recipientName,
    raastId: instr.raastId ?? null,
    iban: instr.iban ?? null,
    bankName: instr.bankName ?? null,
    note: instr.note,
    requiresProofUpload: instr.requiresProofUpload,
  };
}
