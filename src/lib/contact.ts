export const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "studio@baaqi.pk";

export const WHATSAPP_NUMBER = (
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || ""
).replace(/[^\d]/g, "");

export function getWhatsAppUrl(message?: string, number = WHATSAPP_NUMBER): string | null {
  if (!number) return null;
  const query = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${number.replace(/[^0-9]/g,"")}${query}`;
}

export function getMailtoUrl(subject?: string, body?: string, email = SUPPORT_EMAIL): string {
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  if (body) params.set("body", body);
  const query = params.toString();
  return `mailto:${email}${query ? `?${query}` : ""}`;
}
