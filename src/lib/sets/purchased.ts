import { z } from "zod";
import { hangingPlan, type Plan } from "./dimensions";
import type { PrintSnapshot } from "../print-snapshot";

// Hardware is workshop metadata, never part of customer print approval input.
const point = z.strictObject({ x: z.number().positive(), y: z.number().positive() });
export const mountsSchema = z.array(z.strictObject({
  slot: z.number().int().min(1).max(6),
  kind: z.enum(["Single", "Pair", "Wire"]),
  points: z.array(point).min(1).max(2),
})).min(2).max(6);
export const verificationSchema = z.strictObject({
  verifiedAt: z.iso.datetime(),
  mounts: mountsSchema,
});
export type Mounts = z.infer<typeof mountsSchema>;
export type GuideItem = { id: string; sizeLabel: string; quantity: number; printSnapshot: PrintSnapshot | null };
export type OrderGuide = { id: string; plan: Plan; items: GuideItem[]; mounts?: Mounts };

export function validMounts(plan: Plan, mounts: Mounts) {
  return mounts.length === plan.frames.length && mounts.every(({slot,kind,points},i) => {
    const f = plan.frames[i];
    return slot === i+1 && points.length === (kind === "Pair" ? 2 : 1) &&
      points.every(p => p.x > 0 && p.y > 0 && p.x < f.w && p.y < f.h) &&
      (points.length === 1 || points[0].x < points[1].x);
  });
}

// Historical orders use purchased dimensions only. No catalogue or room defaults.
export function purchasedGuide(items: GuideItem[], id: string): OrderGuide | null {
  const lines = items.filter(i => i.printSnapshot?.composition.wall?.id === id)
    .sort((a,b) => a.printSnapshot!.composition.wall!.slot - b.printSnapshot!.composition.wall!.slot);
  const first = lines[0]?.printSnapshot?.composition.wall;
  if (!first || lines.length !== first.count) return null;
  const frames = lines.map(item => {
    const c = item.printSnapshot!.composition, wall = c.wall!;
    return { x: wall.x, y: wall.y, w: c.widthMm + 2*wall.face, h: c.heightMm + 2*wall.face,
      size: { label: item.sizeLabel || c.widthMm + " × " + c.heightMm + " mm" } };
  });
  for (const [i,f] of frames.entries()) {
    const wall = lines[i].printSnapshot!.composition.wall!;
    if (lines[i].quantity !== 1 || wall.slot !== i+1 || wall.count !== lines.length ||
        wall.name !== first.name || (i && wall.guide)) return null;
    if (frames.slice(0,i).some(g => f.x < g.x+g.w && g.x < f.x+f.w && f.y < g.y+g.h && g.y < f.y+f.h)) return null;
  }
  const width = Math.max(...frames.map(f => f.x+f.w)) - Math.min(...frames.map(f => f.x));
  const height = Math.max(...frames.map(f => f.y+f.h)) - Math.min(...frames.map(f => f.y));
  const space = first.guide?.space;
  if (space && (width > space.width || height > (space.height ?? Infinity))) return null;
  const plan = hangingPlan({ name: first.name, frames, width, height }, space);
  const mounts = lines[0].printSnapshot?.hardware?.mounts;
  return { id, plan, items: lines, mounts: mounts && validMounts(plan, mounts) ? mounts : undefined };
}

export function guideIds(items: GuideItem[]) {
  return [...new Set(items.flatMap(i => i.printSnapshot?.composition.wall ? [i.printSnapshot.composition.wall.id] : []))];
}
