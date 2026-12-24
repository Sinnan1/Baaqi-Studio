import { connection } from "next/server";
import { filters, partnerReport } from "@/lib/partner-report";
import { ApiError, handleApiError, requireAdminApi } from "@/lib/http";

export async function GET(request: Request) {
  await connection();
  try {
    await requireAdminApi();
    const parsed = filters.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) throw new ApiError("Invalid analytics filters.");
    return Response.json(await partnerReport(parsed.data), {headers:{"Cache-Control":"private, no-store"}});
  } catch (error) {
    return handleApiError(error);
  }
}
