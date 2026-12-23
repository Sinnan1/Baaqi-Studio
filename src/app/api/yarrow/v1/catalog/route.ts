import { timingSafeEqual } from "node:crypto";
import { getCatalog } from "@/lib/catalog";

// The partner may read active product metadata only. Never substitute demo stock.
export async function GET(request: Request) {
  const token = process.env.YARROW_CATALOG_TOKEN?.trim();
  if (!token) return new Response(null, { status: 404 });
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${token}`);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return new Response(null, { status: 401 });
  }
  try {
    const { sizes, skins } = await getCatalog({ allowDefaults: false });
    return Response.json({ version: 1, currency: "PKR", sizes, skins }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
