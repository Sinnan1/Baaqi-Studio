import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAdminFramesData } from "@/lib/admin-data";
import { ApiError, handleApiError, parseJsonBody, requireAdminApi } from "@/lib/http";
import { revalidateCatalog } from "@/lib/revalidate";

const schema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(500),
  sizeId: z.string().min(1).optional(),
  field: z.enum(["isInStock","isAvailable"]),
  value: z.boolean(),
});

export async function PATCH(request:Request) {
  try {
    await requireAdminApi();
    const {ids,sizeId,field,value} = schema.parse(await parseJsonBody(request));
    if (!sizeId && field==="isAvailable") throw new ApiError("Choose a size to change availability.");
    // The client sends only rows changing from the opposite state. Reject stale edits and undo atomically.
    await prisma.$transaction(async tx=>{
      if (sizeId && !value) {
        await tx.mouldingSizeRule.createMany({
          data:ids.map(mouldingId=>({mouldingId,sizeId})), skipDuplicates:true,
        });
      }
      const result = sizeId
        ? await tx.mouldingSizeRule.updateMany({
            where:{mouldingId:{in:ids},sizeId,[field]:!value}, data:{[field]:value},
          })
        : await tx.frameMoulding.updateMany({
            where:{id:{in:ids},isInStock:!value}, data:{isInStock:value},
          });
      if (result.count!==ids.length) throw new ApiError("Inventory changed. Refresh and review your selection.",409);
    });
    revalidateCatalog();
    return Response.json({ok:true,data:await getAdminFramesData()});
  } catch(error) {
    return handleApiError(error);
  }
}
