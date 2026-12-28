import type { Photo } from "./analyze";
import { type Wall } from "./layout";

export const borders = [0, 10, 15, 25] as const;
export type Design = { wall: Wall; border: number; order: number[]; score: number; fit: boolean[] };
export const minRetention = .82;

export function retained(ratio: number, opening: number) {
  return Math.min(ratio / opening, opening / ratio);
}

function permutations(values: number[]): number[][] {
  if (values.length < 2) return [values];
  return values.flatMap(i => permutations(values.filter(j => i !== j)).map(rest => [i, ...rest]));
}

const mean = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0) / numbers.length;

function finishScore(wall: Wall, photos: Photo[], border: number) {
  const { skin } = wall;
  const hex = parseInt(skin.accentHex.slice(1), 16);
  const r = (hex >> 16) / 255, g = ((hex >> 8) & 255) / 255, b = (hex & 255) / 255;
  const brightness = .213 * r + .715 * g + .072 * b;
  const neutral = mean(photos.map(p => p.saturation)) < .08;
  const warm = mean(photos.map(p => p.warmth));
  const tone = neutral ? Math.abs(r - b) : Math.abs((r - b) - Math.max(-.4, Math.min(.45, warm * 2)));
  const separation = mean(photos.map(p => Math.abs(p.light - brightness)));
  const detail = mean(photos.map(p => p.contrast + p.saturation));
  const ideal = (separation < .22 ? 12 : 0) + (detail > .4 ? 12 : neutral ? 8 : 0);
  const ornate = /scroll|filigree|ornate/i.test(skin.name + skin.familyName);
  return 100 - 18 * tone - Math.abs(ideal - border) * .42
    - (ornate && detail > .45 ? 6 : 0) - (border === 0 && separation < .14 ? 6 : 0);
}

// Compare at most 720 assignments per treatment. Cache each slot/photo cost
// outside the permutation loop so a shuffle never needs to repeat analysis.
export function curate(walls: Wall[], photos: Photo[]): Design[] {
  if (photos.length < 2 || photos.length > 6) return [];
  const orders = permutations(photos.map((_, i) => i));
  const designs: Design[] = [];
  for (const wall of walls) {
    if (wall.frames.length !== photos.length) continue;
    const landscape = wall.frames.filter(f => f.w > f.h).length;
    const required = photos.filter(p => p.width > p.height).length;
    const square = photos.filter(p => p.width === p.height).length;
    if (landscape < required || landscape > required + square) continue;
    const center = wall.frames[0].x + wall.width / 2;
    for (const border of borders) {
      const inset = 2 * (wall.skin.faceWidthMm + border);
      if (wall.frames.some(f => Math.min(f.w, f.h) - inset < 65)) continue;
      const slots = wall.frames.map(f => {
        const w = f.w - inset, h = f.h - inset;
        const offset = (f.x + f.w / 2 - center) / wall.width;
        return photos.map(p => {
          const fraction = retained(p.width / p.height, w / h);
          const incompatible = (p.width - p.height) * (w - h) < 0;
          const dpi = 25.4 * Math.min(p.width / w, p.height / h);
          const weight = (.4 + 1 - p.light + p.contrast) * f.w * f.h / (wall.width * wall.height);
          const cost = incompatible ? Infinity : (1 - fraction) * 48 + (fraction < minRetention ? 12 : 0)
            + Math.max(0, 180 - dpi) / 10;
          return { cost, moment: offset * weight };
        });
      });
      let best = Infinity, order = orders[0];
      const penalties: number[] = [];
      for (const candidate of orders) {
        let cost = 0, moment = 0, worst = 0;
        for (let i = 0; i < candidate.length; i++) {
          const pair = slots[i][candidate[i]];
          cost += pair.cost;
          worst = Math.max(worst, pair.cost);
          moment += pair.moment;
        }
        const penalty = .6 * cost / photos.length + .4 * worst + Math.abs(moment) * 50;
        penalties.push(penalty);
        if (penalty < best) {
          best = penalty;
          order = candidate;
        }
      }
      if (!Number.isFinite(best)) continue;
      const base = finishScore(wall, photos, border);
      function add(placement: number[], cost: number) {
        designs.push({ wall, border, order: placement, score: base - cost, fit: placement.map(() => false) });
      }
      add(order, best);
      // Favor a genuinely different placement within three points of best.
      let alternative = -1, mostChanges = 0;
      for (let i = 0; i < orders.length; i++) {
        if (penalties[i] > best + 3) continue;
        const changes = orders[i].reduce((n, id, j) => n + Number(id !== order[j]), 0);
        if (changes > mostChanges) {
          mostChanges = changes;
          alternative = i;
        }
      }
      if (alternative >= 0) add(orders[alternative], penalties[alternative]);
    }
  }
  return designs.sort((a, b) => b.score - a.score);
}

export function nextDesign(ranked: Design[], recent: Design[]) {
  if (!ranked.length) return;
  const eligible = ranked.filter(d => d.score >= ranked[0].score - 12);
  const unseen = eligible.filter(d => !recent.includes(d));
  const pool = unseen.length ? unseen : eligible.filter(d => d !== recent[0]);
  // Penalize repeated compositions and finishes, strongest for the last wall.
  const variety = (d: Design) => recent.reduce((cost, last, i) => cost + (
    (last.wall.pattern === d.wall.pattern ? 12 : 0) +
    (last.wall.skin === d.wall.skin ? 7 : 0) +
    (last.border === d.border ? 3 : 0) +
    (last.order === d.order ? 3 : 0)
  ) / (i + 1), 0);
  return pool.map(d => ({ d, rank: d.score - variety(d) + Math.random() * 3 }))
    .sort((a, b) => b.rank - a.rank)[0]?.d;
}
