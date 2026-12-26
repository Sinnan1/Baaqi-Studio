import { isSizeInStockForSkin, type FrameSkin, type FrameSizeSpec } from "../frames";

export const room = { width: 2400, height: 1350, top: 108, bottom: 783, margin: 120, plantClearance: 650, plantTop: 550 };

// Coordinates arrive relative to the left edge and vertical centre of the set.
// Keep equal side margins. If raising the set cannot clear the plant, try a smaller size.
export function placeWall(frames: Placement[], width: number, height: number) {
  const left = (room.width - width) / 2;
  if (left < room.margin || height > room.bottom - room.top) return false;
  const minY = room.top + height / 2;
  let centerY = Math.max(minY, room.height * .30);

  for (const f of frames) {
    if (left + f.x >= room.plantClearance) continue;
    const limit = room.plantTop - f.y - f.h;
    if (limit < minY) return false;
    centerY = Math.min(centerY, limit);
  }

  for (const f of frames) {
    f.x += left;
    f.y += centerY;
  }
  return true;
}
export type Placement = { x: number; y: number; w: number; h: number; size: FrameSizeSpec; skin?: FrameSkin; border?: number; zoom?: number; focusX?: number; focusY?: number };
export type Wall = { frames: Placement[]; width: number; height: number; skin: FrameSkin; pattern: string; name: string };

// Each letter is a column. P/L are single portraits/landscapes, D/S are
// double portraits/landscapes. Lowercase wings use the next smaller size.
const patterns: Record<number, Record<string, string>> = {
  2: { PP: "The Pair", LL: "The Panorama", PL: "The Duet", LP: "The Duet", S: "The Stack" },
  3: { PPP: "The Triptych", LLL: "The Horizon", pLp: "The Centrepiece", lPl: "The Portrait", PS: "The Salon", SP: "The Salon", pPp: "The Feature" },
  4: { PLPP: "The Accent", PSL: "The Corner", LSP: "The Corner", SS: "The Quartet", DD: "The Grid", PPPP: "The Line", PSp: "The Folio", pSP: "The Folio", PLLP: "The Passage", LLLL: "The Horizon" },
  5: { DLD: "The Centrepiece", PPSP: "The Folio", SPS: "The Heirloom", SLS: "The Vista", DPD: "The Collection", ppPpp: "The Procession", PSPL: "The Salon", LPSP: "The Salon", LLLLL: "The Horizon" },
  6: { DPLD: "The Centrepiece", DSPL: "The Salon", LPSD: "The Salon", SPSL: "The Vista", LSPS: "The Vista", SSS: "The Archive", DDD: "The Gallery", PSSP: "The Library", LDDL: "The Album", SPPS: "The Double Portrait", PPPPPP: "The Line", LLLLLL: "The Horizon" },
};

export function arrangements(skin: FrameSkin, sizes: FrameSizeSpec[], count: number, includeSmaller = false): Wall[] {
  const available = sizes.filter(s => isSizeInStockForSkin(skin, s.code))
    .sort((a, b) => b.innerHeightMm - a.innerHeightMm);
  const face = skin.faceWidthMm * 2;
  const gap = 50;
  const maxH = room.bottom - room.top;
  const walls: Wall[] = [];
  const templates = { ...patterns[count] };
  // A compact row keeps mixed orientations available when stacks would hit the plant.
  if (count === 6) {
    Object.assign(templates, {
      PPLPPP: "The Accent", PLPPLP: "The Passage", LPLPLP: "The Rhythm",
      LPLLPL: "The Vista", LLPLLL: "The Portrait",
    });
  }
  for (const [pattern, name] of Object.entries(templates)) {
    const mixed = /[DS]/.test(pattern) && /[PL]/.test(pattern);
    const stacks = includeSmaller && mixed ? available : [undefined];
    sizes: for (const [index, size] of available.entries()) {
      for (const stackSize of stacks) {
        const frames: Placement[] = [];
        let width = 0, height = 0;
        for (const column of pattern) {
          const stacked = column === "D" || column === "S";
          const landscape = column === "S" || column.toUpperCase() === "L";
          const n = stacked ? 2 : 1;
          let slot: FrameSizeSpec | undefined = size;
          if (column === column.toLowerCase()) slot = available[index + 1];
          if (stacked && /[PL]/.test(pattern)) {
            slot = (stackSize ? [stackSize] : available).find(s => {
              const stack = 2 * ((landscape ? s.innerWidthMm : s.innerHeightMm) + face) + gap;
              return stack <= Math.min(maxH, size.innerHeightMm + face + 110);
            });
          }
          if (!slot) break;
          const w = (landscape ? slot.innerHeightMm : slot.innerWidthMm) + face;
          const h = (landscape ? slot.innerWidthMm : slot.innerHeightMm) + face;
          const stack = n * h + (n - 1) * gap;
          height = Math.max(height, stack);
          for (let i = 0; i < n; i++)
            frames.push({ x: width, y: i * (h + gap) - stack / 2, w, h, size: slot });
          width += w + gap;
        }
        width -= gap;
        if (frames.length !== count || !placeWall(frames, width, height)) continue;
        walls.push({ frames, width, height, skin, pattern, name });
        if (!includeSmaller) break sizes;
      }
    }
  }
  return walls;
}
// Four-inch rails are too wide for the print sizes offered in Wall Sets.
export function supportsWallSet({ faceWidthMm }: { faceWidthMm: number }) {
  return faceWidthMm < 4 * 25.4;
}
