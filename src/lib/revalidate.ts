import "server-only";
import { revalidateTag } from "next/cache";

/** Invalidate the cached storefront catalogue after admin edits. */
export function revalidateCatalog(): void {
  revalidateTag("catalog", "max");
}
