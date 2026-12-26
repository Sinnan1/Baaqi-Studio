import { createCrop } from "../crop";
import { getSkinSizePrice, isSizeInStockForSkin } from "../frames";
import type { BagItem } from "../store";
import { borders, type Design } from "./curator";
import { room, wallLeft, type Placement } from "./layout";
import { imageArea, type Composition, type WallLine } from "./line";

export function priceOf(design: Design, frame: Placement) {
  return getSkinSizePrice(frame.skin ?? design.wall.skin, frame.size, "framed");
}

// Preserve column membership while centering unequal frame widths in each stack.
export function editFrame(design: Design, index: number, patch: Partial<Placement>, rotate = false): Design | null {
  const wall = design.wall;
  const frames = wall.frames.map(f => ({ ...f }));
  const frame = Object.assign(frames[index], patch);
  const skin = frame.skin ?? wall.skin;
  if (!isSizeInStockForSkin(skin, frame.size.code)) return null;
  const wide = (frame.w > frame.h) !== rotate;
  const { innerWidthMm: w, innerHeightMm: h } = frame.size;
  if (Math.min(w,h) - 2 * (frame.border ?? design.border) < 65) return null;
  frame.w = (wide ? h : w) + skin.faceWidthMm * 2;
  frame.h = (wide ? w : h) + skin.faceWidthMm * 2;
  let start = 0, width = 0, height = 0;
  for (const column of wall.pattern) {
    const group = frames.slice(start, start + (/[DS]/.test(column) ? 2 : 1));
    const span = Math.max(...group.map(f => f.w));
    const stack = group.reduce((sum, f) => sum + f.h + 50, -50);
    let y = -stack / 2;
    for (const f of group) {
      f.x = width + (span - f.w) / 2;
      f.y = y;
      y += f.h + 50;
    }
    start += group.length;
    width += span + 50;
    height = Math.max(height, stack);
  }
  width -= 50;
  if (wallLeft(width) + width > room.width - room.margin || height > room.bottom - room.top) return null;
  for (const f of frames) {
    f.x += wallLeft(width);
    f.y += room.bottom - height / 2;
  }
  return { ...design, wall: { ...wall, frames, width, height } };
}

export type Upload = { id: string; previewUrl: string; width: number; height: number };

export function makeLine(design: Design, index: number, id: string, upload: Upload) {
  const frame = design.wall.frames[index];
  const skin = frame.skin ?? design.wall.skin;
  const widthMm = frame.w - skin.faceWidthMm * 2;
  const heightMm = frame.h - skin.faceWidthMm * 2;
  const price = priceOf(design, frame);
  const border = borders.find(b => b === (frame.border ?? design.border));
  if (border == null) throw Error("Select a valid border.");
  const wall: WallLine = {
    id, name: design.wall.name, slot: index + 1, count: design.order.length,
    x: frame.x, y: frame.y, face: skin.faceWidthMm, price, border, fit: design.fit[index],
  };
  const opening = { widthMm, heightMm, wall };
  const composition: Composition = {
    ...opening, width: upload.width, height: upload.height,
    crop: wall.fit ? { version: 1, x: 0, y: 0, width: 1, height: 1 } :
      createCrop(upload, imageArea(opening), frame),
  };
  return {
    mouldingId: skin.id, mouldingName: skin.name, finishTag: skin.finishTag,
    sizeCode: frame.size.code, sizeLabel: frame.size.label, dimensionsMm: widthMm + " × " + heightMm + " mm",
    orientation: widthMm > heightMm ? "landscape" : "portrait", mode: "framed",
    unitPricePkr: price, artworkPreviewUrl: upload.previewUrl, uploadId: upload.id, composition,
  } satisfies Omit<BagItem, "id" | "quantity">;
}

export function approvalInput(line: ReturnType<typeof makeLine>) {
  const { mouldingId, sizeCode, mode, orientation, uploadId, composition } = line;
  return { confirmed: true, item: { mouldingId, sizeCode, mode, orientation, uploadId, composition,
    uploadToken: new URL(line.artworkPreviewUrl, "https://localhost").searchParams.get("token") } };
}
