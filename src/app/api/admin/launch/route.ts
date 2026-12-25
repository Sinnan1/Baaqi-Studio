import { connection } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, parseJsonBody, requireAdminApi } from "@/lib/http";
import { launchTasks } from "@/lib/launch-tasks";

// Separate keys let two devices update different tasks independently.
const key = (user: string, task: string) => JSON.stringify(["launch", user, task]);

export async function GET() {
  await connection();
  try {
    const admin = await requireAdminApi();
    const ids = launchTasks.map(([task]) => key(admin.sub, task));
    const rows = await prisma.studioSettings.findMany({
      where: { id: { in: ids } },
      select: { id: true, values: true },
    });
    const done = launchTasks.flatMap(([task], index) =>
      rows.some(row => row.id === ids[index] && row.values === true) ? [task] : []
    );
    return Response.json({ done }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const admin = await requireAdminApi();
    const { task, done } = z.object({
      task: z.string().refine(value => launchTasks.some(([id]) => id === value)),
      done: z.boolean(),
    }).parse(await parseJsonBody(request));
    const id = key(admin.sub, task);
    const data = { values: done, updatedBy: admin.email };
    await prisma.studioSettings.upsert({
      where: { id },
      create: { id, ...data },
      update: { ...data, revision: { increment: 1 } },
    });
    return Response.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
