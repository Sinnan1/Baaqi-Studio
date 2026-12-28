import { cleanupExpiredArtwork } from "@/lib/artwork-cleanup";
import { handleApiError, requireAdminApi } from "@/lib/http";

export async function POST() {
  try {
    await requireAdminApi();
    const result = await cleanupExpiredArtwork();
    return Response.json({ ok: !result.failed, ...result }, { status: result.failed ? 503 : 200 });
  } catch (error) { return handleApiError(error); }
}
