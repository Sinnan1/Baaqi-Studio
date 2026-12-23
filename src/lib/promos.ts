export interface PromoCodeRule {
  code: string;
  label: string;
  percentOff?: number;
  amountOffPkr?: number;
  minSubtotalPkr?: number;
}

const DEFAULT_PROMOS: PromoCodeRule[] = [
  {
    code: "BAAQI10",
    label: "10% off your frame order",
    percentOff: 10,
  },
  {
    code: "WELCOME500",
    label: "PKR 500 off orders above PKR 4,000",
    amountOffPkr: 500,
    minSubtotalPkr: 4000,
  },
];

export function normalizePromoCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function findPromoCode(raw: string): PromoCodeRule | null {
  const code = normalizePromoCode(raw);
  if (!code) return null;
  return DEFAULT_PROMOS.find((p) => p.code === code) ?? null;
}

export function calculatePromoDiscount(
  raw: string,
  subtotalPkr: number
): { rule: PromoCodeRule | null; discountPkr: number; error: string | null } {
  const code = normalizePromoCode(raw);
  if (!code) return { rule: null, discountPkr: 0, error: null };

  const rule = findPromoCode(code);
  if (!rule) {
    return {
      rule: null,
      discountPkr: 0,
      error: "Discount code not recognized.",
    };
  }
  if (rule.minSubtotalPkr && subtotalPkr < rule.minSubtotalPkr) {
    return {
      rule: null,
      discountPkr: 0,
      error: `Minimum subtotal for ${rule.code} is PKR ${rule.minSubtotalPkr.toLocaleString("en-US")}.`,
    };
  }

  let discount = 0;
  if (rule.percentOff) {
    discount = Math.round((subtotalPkr * rule.percentOff) / 100);
  } else if (rule.amountOffPkr) {
    discount = rule.amountOffPkr;
  }

  return {
    rule,
    discountPkr: Math.max(0, Math.min(subtotalPkr, discount)),
    error: null,
  };
}
