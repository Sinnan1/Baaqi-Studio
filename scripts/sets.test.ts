import assert from "node:assert/strict";
import test from "node:test";
import { FRAME_SIZES, DEFAULT_FRAME_SKINS } from "../src/lib/frames";
import { arrangements, room } from "../src/lib/sets/layout";

test("every bundled wall fits the hanging band at actual scale", () => {
  for (const skin of DEFAULT_FRAME_SKINS) {
    for (const count of [2, 3, 4, 5, 6]) {
      const walls = arrangements(skin, FRAME_SIZES, count);
      assert.ok(walls.length);
      for (const wall of walls) {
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
  assert.equal(arrangements({ ...skin, inStock: false }, FRAME_SIZES, 2).length, 0);
  assert.equal(arrangements({ ...skin, inStockSizes: [] }, FRAME_SIZES, 2).length, 0);
  assert.equal(arrangements({ ...skin, faceWidthMm: 400 }, FRAME_SIZES, 2).length, 0);
});

import { analyze, type Photo } from "../src/lib/sets/analyze";
import { curate, nextDesign, retained, minRetention } from "../src/lib/sets/curator";

function photo(width: number, height: number): Photo {
  return { src: "", width, height, light: .5, contrast: .2, saturation: .2, warmth: .1 };
}

test("pixel analysis distinguishes warm, cool, neutral and contrast", () => {
  const warm = analyze(new Uint8ClampedArray([220,120,10,255]), 400, 600);
  const cool = analyze(new Uint8ClampedArray([10,120,220,255]), 600, 400);
  const bw = analyze(new Uint8ClampedArray([0,0,0,255,255,255,255,255]), 400, 400);
  assert.ok(warm.warmth > 0 && cool.warmth < 0);
  assert.equal(bw.saturation, 0);
  assert.ok(bw.contrast > .49 && warm.contrast < .01);
});

test("choose matching openings and preserve extreme aspect ratios", () => {
  const walls = arrangements(DEFAULT_FRAME_SKINS[0], FRAME_SIZES, 2);
  const pair = [photo(4200,2970), photo(2970,4200)];
  const [first] = curate(walls, pair);
  assert.ok(first.wall.pattern === "PL" || first.wall.pattern === "LP");
  assert.ok(!first.fit.includes(true));
  const wide = curate(walls, [photo(5000,300), pair[1]])[0];
  assert.equal(wide.fit[wide.order.indexOf(0)], true);
});

test("each shuffle respects the quality band, recent history and unique photo assignments", () => {
  for (let n = 2; n <= 6; n++) {
    const walls = DEFAULT_FRAME_SKINS.flatMap(s => arrangements(s, FRAME_SIZES, n));
    const photos = Array.from({length: n}, (_, i) => i % 2 ? photo(2500,1800) : photo(2000,3000));
    const ranked = curate(walls, photos);
    assert.ok(ranked.length);
    for (const d of ranked) {
      assert.equal(new Set(d.order).size, n);
      assert.ok(Number.isFinite(d.score));
      d.order.forEach((id, i) => {
        const p = photos[id], f = d.wall.frames[i];
        const inset = 2 * (d.wall.skin.faceWidthMm + d.border);
        assert.equal(d.fit[i], retained(p.width / p.height, (f.w - inset) / (f.h - inset)) < minRetention);
      });
    }
    const recent = [ranked[0]];
    for (let i = 0; i < 5; i++) {
      const next = nextDesign(ranked, recent);
      assert.ok(next && !recent.includes(next));
      assert.ok(next.score >= ranked[0].score - 12);
      recent.unshift(next);
    }
  }
});

test("warmth and contrast guide the automatic finish and border", () => {
  const base = DEFAULT_FRAME_SKINS[0];
  const warm = { ...base, accentHex: "#bb8855" };
  const cool = { ...base, accentHex: "#5588bb" };
  const walls = [warm, cool].flatMap(skin => arrangements(skin, FRAME_SIZES, 2));
  const bright = { ...photo(2970,4200), light: .9, warmth: .2, contrast: .03 };
  const dark = { ...bright, warmth: -.2, light: .45, contrast: .4 };
  const a = curate(walls, [bright, bright])[0];
  const b = curate(walls, [dark, dark])[0];
  assert.equal(a.wall.skin, warm);
  assert.equal(b.wall.skin, cool);
  assert.ok(a.border < b.border);
});
