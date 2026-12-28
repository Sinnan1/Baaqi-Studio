import "server-only";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { SUPPORT_EMAIL, WHATSAPP_NUMBER } from "./contact";
import { shippingRates, getDefaultPaymentConfig } from "./payments";

const short = z.string().trim().max(100);
const required = short.min(1,"Complete all required fields.");
const rate = z.number().int().min(0).max(1000000);

export const manualSchema = z.object({
  recipientName:required,
  bankName:short,
  iban:z.string().trim().max(50),
  raastId:short,
  note:z.string().trim().min(1).max(1200),
});

export const settingsSchema = z.object({
  shipping:z.object({LAHORE:rate,NATIONWIDE:rate}),
  payment:manualSchema,
  business:z.object({
    name:required,
    address:z.string().trim().min(1).max(240),
    hours:required,
    email:z.string().trim().email().max(160),
    whatsapp:z.string().trim().regex(/^(?:[+]?[0-9]{7,15})?$/, "Use the international WhatsApp number without spaces."),
  }),
  invoice:z.object({
    wordmark:z.string().trim().min(1).max(40),
    accent:z.string().regex(/^#[0-9a-f]{6}$/i),
    footer:z.string().trim().max(360),
    logo:z.string().max(280000).regex(/^(?:data:image\/png;base64,[A-Za-z0-9+/]+={0,2})?$/),
  }),
});

export type Settings = z.infer<typeof settingsSchema>;
export type Branding = Pick<Settings,"business"|"invoice">;
export type SettingsResponse = {values:Settings;revision:number;updatedAt:string|null;updatedBy:string|null};

export function defaults():Settings {
  const config = getDefaultPaymentConfig();
  return {
    shipping:shippingRates(),
    payment:{ recipientName:config.recipientName,bankName:config.bankName || "",iban:config.iban || "",raastId:config.raastId || "",note:config.note },
    business:{ name:"BAAQI Studio",address:"Lahore, Pakistan",hours:"Monday – Saturday, 11:00 AM – 8:00 PM PKT",email:SUPPORT_EMAIL,whatsapp:WHATSAPP_NUMBER },
    invoice:{wordmark:"BAAQI",accent:"#25372f",footer:"",logo:""},
  };
}

export async function readSettings(db:Pick<Prisma.TransactionClient,"studioSettings">=prisma):Promise<SettingsResponse> {
  const row = await db.studioSettings.findUnique({where:{id:"studio"}});
  return {
    values:row ? settingsSchema.parse(row.values) : defaults(),
    revision:row?.revision ?? 0,
    updatedAt:row?.updatedAt.toISOString() ?? null,
    updatedBy:row?.updatedBy ?? null,
  };
}

export function manualConfig(payment:Settings["payment"]) {
  return {
    ...getDefaultPaymentConfig(), ...payment,
    raastId:payment.raastId || null, iban:payment.iban || null, bankName:payment.bankName || null,
  };
}
