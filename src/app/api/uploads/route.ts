import { PHOTO_MAX_BYTES } from "@/lib/photo-limit";
import { saveArtwork } from "@/lib/save-artwork";
import { ApiError, handleApiError } from "@/lib/http";

const MAX_REQUEST_BYTES = PHOTO_MAX_BYTES + 1024 * 1024;

export async function POST(request: Request) {
  try {
    const lengthHeader = request.headers.get("content-length");
    if (lengthHeader && Number(lengthHeader) > MAX_REQUEST_BYTES) {
      throw new ApiError("Photo upload is too large (maximum 30 MB).", 413);
    }

    const form = await request.formData().catch(() => {
      throw new ApiError("Upload the photo as multipart form data.", 400);
    });
    const file = form.get("photo");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      throw new ApiError("Choose a photograph to upload.", 400);
    }

    const originalName =
      typeof file.name === "string" && file.name.trim()
        ? file.name.trim().slice(0, 180)
        : "photo";
    const buffer = Buffer.from(await file.arrayBuffer());
    return await saveArtwork(buffer, originalName);
  } catch (error) {
    return handleApiError(error);
  }
}
