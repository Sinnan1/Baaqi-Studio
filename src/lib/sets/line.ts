import { z } from "zod";
import { resolvePrintCrop, type PrintCrop } from "../crop";
import { room } from "./layout";

export const wallSchema = z.strictObject({
  id: z.uuid(), name: z.string().trim().min(1).max(60),
  slot: z.number().int().min(1).max(6), count: z.number().int().min(2).max(6),
  x: z.number().min(0).max(room.width), y: z.number().min(0).max(room.height),
  face: z.number().int().positive(), price: z.number().int().nonnegative(),
  border: z.union([z.literal(0), z.literal(10), z.literal(15), z.literal(25)]),
  fit: z.boolean(),
  guide: z.strictObject({
    version: z.literal(1),
    space: z.strictObject({
      width: z.number().positive().max(100000),
      height: z.number().positive().max(100000).optional(),
    }).optional(),
  }).optional(),
});
export type WallLine = z.infer<typeof wallSchema>;
export type Composition = {
  width: number; height: number; widthMm: number; heightMm: number;
  crop: PrintCrop; wall?: WallLine;
};

// widthMm/heightMm describe the full paper. Only the inset accepts ink.
export function imageArea(c: { widthMm: number; heightMm: number; wall?: WallLine }) {
  const inset = (c.wall?.border ?? 0) * 2;
  return { widthMm: c.widthMm - inset, heightMm: c.heightMm - inset };
}

export function resolveComposition(c: Composition) {
  const area = imageArea(c);
  if (c.wall && Math.min(area.widthMm, area.heightMm) < 65) throw RangeError("Border too large");
  if (c.wall?.fit) {
    if (c.crop.x || c.crop.y || c.crop.width !== 1 || c.crop.height !== 1)
      throw RangeError("Fit requires the entire photo");
    return { pixels: { left: 0, top: 0, width: c.width, height: c.height },
      ppi: 25.4 * Math.max(c.width / area.widthMm, c.height / area.heightMm) };
  }
  return resolvePrintCrop(c, area, c.crop);
}

export function validWall(lines: Composition[]) {
  const first = lines[0]?.wall;
  if (!first || lines.length !== first.count) return false;
  const seen = new Set<number>();
  const boxes = [];
  for (const line of lines) {
    const w = line.wall;
    if (!w || w.id !== first.id || w.name !== first.name || w.count !== first.count ||
        w.slot > w.count || seen.has(w.slot)) return false;
    seen.add(w.slot);
    const right = w.x + line.widthMm + 2 * w.face;
    const bottom = w.y + line.heightMm + 2 * w.face;
    if (w.x < room.margin || w.y < room.top || right > room.width - room.margin || bottom > room.bottom)
      return false;
    for (const other of boxes) {
      if (w.x < other.right + 50 && right + 50 > other.x &&
          w.y < other.bottom + 50 && bottom + 50 > other.y) return false;
    }
    boxes.push({ x: w.x, y: w.y, right, bottom });
  }
  if (lines.some(c => c.wall?.guide && c.wall.slot !== 1)) return false;
  const space = lines.find(c => c.wall?.slot === 1)?.wall?.guide?.space;
  if (space && (Math.max(...boxes.map(b => b.right)) - Math.min(...boxes.map(b => b.x)) > space.width ||
      Math.max(...boxes.map(b => b.bottom)) - Math.min(...boxes.map(b => b.y)) > (space.height ?? Infinity))) return false;
  return true;
}

export function slotLabel(w?: WallLine) {
  return w ? w.name + " · " + w.id.slice(0, 6).toUpperCase() + " · " + w.slot + "/" + w.count +
    " · " + w.border + " mm border · " + (w.fit ? "Fit" : "Crop") : "";
}
