import {
  connection,
  NextResponse,
} from "next/server";
import {
  createSampleArtwork,
  listAdminSamples,
} from "@/lib/admin-data";
import { processSampleArtwork } from "@/lib/image";
import { ApiError, handleApiError, requireAdminApi } from "@/lib/http";
import { revalidateCatalog } from "@/lib/revalidate";

const MAX_BYTES = 16 * 1024 * 1024;

export async function GET() {
  await connection();

  try {
    await requireAdminApi();
    return NextResponse.json({ ok: true, samples: await listAdminSamples() });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdminApi();
    const lengthHeader = request.headers.get("content-length");
    if (lengthHeader && Number(lengthHeader) > MAX_BYTES) {
      throw new ApiError("Sample image is too large (maximum 15 MB).", 413);
    }
    const form = await request.formData().catch(() => {
      throw new ApiError("Upload the sample as multipart form data.", 400);
    });
    const file = form.get("image");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      throw new ApiError("Choose a sample image to upload.", 400);
    }
    const label = form.get("label");
    const alt = form.get("alt");
    const slug = form.get("slug");
    const originalName =
      typeof file.name === "string" && file.name.trim()
        ? file.name.trim().slice(0, 180)
        : "sample.jpg";
    const processed = await processSampleArtwork(
      Buffer.from(await file.arrayBuffer())
    );
    const samples = await createSampleArtwork(
      {
        label: typeof label === "string" ? label : "",
        alt: typeof alt === "string" ? alt : undefined,
        slug: typeof slug === "string" ? slug : undefined,
      },
      processed,
      originalName
    );
    revalidateCatalog();
    return NextResponse.json({ ok: true, samples }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
