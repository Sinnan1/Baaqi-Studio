import assert from "node:assert/strict";
import test from "node:test";
import { FRAME_SIZES, DEFAULT_FRAME_SKINS } from "../src/lib/frames";
import { compose, room } from "../src/lib/sets/layout";

test("every bundled wall fits the hanging band at actual scale", () => {
  for (const skin of DEFAULT_FRAME_SKINS) {
    for (const count of [2, 3, 4, 5, 6]) {
      for (const alternate of [true, false]) {
        const wall = compose(skin, FRAME_SIZES, count, alternate);
        assert.ok(wall);
        assert.equal(wall.frames.length, count);
        for (const [index, frame] of wall.frames.entries()) {
          const { x, y, w, h, size } = frame;
          assert.equal(Math.min(w, h), size.innerWidthMm + 2 * skin.faceWidthMm);
          assert.equal(Math.max(w, h), size.innerHeightMm + 2 * skin.faceWidthMm);
          assert.ok(x >= room.margin && x + w <= room.width - room.margin);
          assert.ok(y >= room.top && y + h <= room.bottom);
          for (const other of wall.frames.slice(index + 1)) {
            assert.ok(x + w + 50 <= other.x || y + h + 50 <= other.y ||
              other.x + other.w + 50 <= x || other.y + other.h + 50 <= y);
          }
        }
      }
    }
  }
});

test("unavailable and oversized frames are excluded", () => {
  const skin = DEFAULT_FRAME_SKINS[0];
  assert.equal(compose({ ...skin, inStock: false }, FRAME_SIZES, 2, false), undefined);
  assert.equal(compose({ ...skin, inStockSizes: [] }, FRAME_SIZES, 2, false), undefined);
  assert.equal(compose({ ...skin, faceWidthMm: 400 }, FRAME_SIZES, 2, false), undefined);
});
