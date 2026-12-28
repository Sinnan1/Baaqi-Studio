import { orderPrint } from "@/lib/fulfilment";
import { handleApiError, requireAdminApi } from "@/lib/http";

type Context = { params: Promise<{ id: string; itemId: string }> };
async function file(ctx: Context, proof: boolean) {
  try {
    await requireAdminApi();
    const { id, itemId } = await ctx.params;
    const { bytes, filename } = await orderPrint(id, itemId, proof);
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": proof ? "image/jpeg" : "image/png",
      "Content-Disposition": proof ? "inline" : `attachment; filename="${filename}.png"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) { return handleApiError(error); }
}
export function GET(_request: Request, ctx: Context) { return file(ctx, true); }
export function POST(_request: Request, ctx: Context) { return file(ctx, false); }
