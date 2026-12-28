import { connection } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, parseJsonBody, requireAdminApi } from "@/lib/http";
import { readSettings, settingsSchema } from "@/lib/studio-settings";

const headers = {"Cache-Control":"private, no-store"};
export async function GET() {
  await connection();
  try {
    await requireAdminApi();
    return Response.json(await readSettings(),{headers});
  } catch (error) { return handleApiError(error); }
}

export async function PUT(request:Request) {
  try {
    const admin = await requireAdminApi();
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new ApiError("Expected JSON.",415);
    const {values,revision} = z.object({values:settingsSchema,revision:z.number().int().nonnegative()})
      .parse(await parseJsonBody(request));
    const current = await readSettings();
    const conflict = new ApiError("Settings changed in another tab. Reload before saving.",409);
    if (current.revision!==revision) throw conflict;
    const payment = values.payment;
    if (!payment.iban && !payment.raastId && (current.values.payment.iban || current.values.payment.raastId)) {
      throw new ApiError("Keep a Raast ID or IBAN for manual payments.");
    }
    const data = {values,updatedBy:admin.email,revision:revision+1};
    if (!revision) {
      const created = await prisma.studioSettings.createMany({data:[{id:"studio",...data}],skipDuplicates:true});
      if (!created.count) throw conflict;
    } else {
      const updated = await prisma.studioSettings.updateMany({where:{id:"studio",revision},data});
      if (!updated.count) throw conflict;
    }
    return Response.json(await readSettings(),{headers});
  } catch (error) { return handleApiError(error); }
}
