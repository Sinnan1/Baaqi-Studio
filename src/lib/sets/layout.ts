import { isSizeInStockForSkin, type FrameSkin, type FrameSizeSpec } from "../frames";

export const room = { width: 2400, height: 1350, top: 108, bottom: 783, margin: 120 };
export const editions = ["The Pair", "The Triptych", "The Quartet", "The Heirloom", "The Archive"];
export type Placement = { x: number; y: number; w: number; h: number; size: FrameSizeSpec };

// Each column holds one portrait or two stacked landscapes. Work in mm
// throughout, including the physical face on both sides of each opening.
export function compose(skin: FrameSkin, sizes: FrameSizeSpec[], count: number, alternate: boolean) {
  const available = sizes.filter(s => isSizeInStockForSkin(skin, s.code))
    .sort((a, b) => b.innerHeightMm - a.innerHeightMm);
  const rows = Array<number>(count).fill(1);
  const patterns: Record<number, number[][]> = {
    2: [rows], 3: [rows, [1, 2]], 4: [[2, 2], rows],
    5: [[2, 1, 2], [1, 1, 1, 1, 1]], 6: [[2, 2, 2], [1, 2, 2, 1]],
  };
  const layouts = patterns[count] ?? [];
  const face = skin.faceWidthMm * 2;
  const gap = 50;
  const maxH = room.bottom - room.top;
  for (const columns of alternate ? [...layouts].reverse() : layouts) {
    for (const size of available) {
      const frames: Placement[] = [];
      let width = 0;
      let height = 0;
      for (const n of columns) {
        const landscape = n === 2 || (count === 2 && alternate);
        const slot = n === 2 && columns.includes(1)
          ? available.find(s => 2 * (s.innerWidthMm + face) + gap <= Math.min(maxH, size.innerHeightMm + face + 100))
          : size;
        if (!slot) break;
        const w = (landscape ? slot.innerHeightMm : slot.innerWidthMm) + face;
        const h = (landscape ? slot.innerWidthMm : slot.innerHeightMm) + face;
        const stack = n * h + (n - 1) * gap;
        height = Math.max(height, stack);
        for (let i = 0; i < n; i++) {
          frames.push({ x: width, y: i * (h + gap) - stack / 2, w, h, size: slot });
        }
        width += w + gap;
      }
      width -= gap;
      if (frames.length !== count || height > maxH || width > room.width - 2 * room.margin) continue;
      for (const f of frames) {
        f.x += (room.width - width) / 2;
        f.y += room.bottom - height / 2;
      }
      return { frames, width, height, skin };
    }
  }
}

export type Wall = NonNullable<ReturnType<typeof compose>>;
