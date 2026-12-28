import type { Design } from "./curator";
import type { Wall } from "./layout";

export type Space = { width: number; height?: number };
export const units = { cm: 10, in: 25.4, ft: 304.8 };
export type Unit = keyof typeof units;
export const cm = (mm: number) => Number((mm / 10).toFixed(2));
export const dimensions = (s: Space) => cm(s.width) + (s.height ? " × " + cm(s.height) : "") + " cm";

export function fits(wall: Space, space?: Space) {
  return !space || (wall.width <= space.width && (!space.height || (wall.height ?? 0) <= space.height));
}

// Prefer a little space at each side without displacing the curator's crop and colour checks.
export function fitted(designs: Design[], space: Space) {
  return designs.filter(d => fits(d.wall, space)).map(d => {
    const fill = d.wall.width / space.width;
    const crowding = Math.max(fill, space.height ? d.wall.height / space.height : 0);
    return { ...d, score: d.score - 16 * Math.abs(fill - .85) - 30 * Math.max(0, crowding - .94) };
  }).sort((a, b) => b.score - a.score);
}

export function hangingPlan(wall: Pick<Wall, "name" | "width" | "height"> & { frames: { x: number; y: number; w: number; h: number; size: { label: string } }[] }, space?: Space) {
  const left = Math.min(...wall.frames.map(f => f.x));
  const top = Math.min(...wall.frames.map(f => f.y));
  const frames = wall.frames.map((f, index) => ({
    number: String(index + 1).padStart(2, "0"),
    x: f.x - left, y: f.y - top, w: f.w, h: f.h,
    print: f.size.label + (f.w > f.h ? " landscape" : f.w < f.h ? " portrait" : " square"),
  }));
  return { name: wall.name, width: wall.width, height: wall.height, frames,
    side: space ? (space.width - wall.width) / 2 : undefined,
    above: space?.height ? (space.height - wall.height) / 2 : undefined };
}

export type Plan = ReturnType<typeof hangingPlan>;
