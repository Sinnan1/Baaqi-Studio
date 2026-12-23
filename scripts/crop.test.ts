import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { createCrop, maxPhotoZoom, resolvePrintCrop } from "../src/lib/crop";
import { FRAME_SIZES } from "../src/lib/frames";
import { processArtworkUpload } from "../src/lib/image";

const photo = { width: 4000, height: 3000 };
const portrait = { widthMm: 150, heightMm: 200 };
const landscape = { widthMm: 200, heightMm: 150 };

test("editor zoom cannot shrink a narrow saved panorama below one pixel", () => {
  const panorama = { width: 5000, height: 3 };
  assert.equal(maxPhotoZoom(photo, portrait), 4);
  for (const opening of [portrait, landscape]) {
    const zoom = maxPhotoZoom(panorama, opening);
    const crop = createCrop(panorama, opening, { zoom });
    const { pixels } = resolvePrintCrop(panorama, opening, crop);
    assert.equal(Math.min(pixels.width, pixels.height), 1);
    assert.throws(() => createCrop(panorama, opening, { zoom: zoom + 0.01 }));
  }
});

test("default cover centers portrait and preserves matching landscape", () => {
  assert.deepEqual(resolvePrintCrop(photo, portrait).pixels,
    { left: 875, top: 0, width: 2250, height: 3000 });
  assert.deepEqual(resolvePrintCrop(photo, landscape).pixels,
    { left: 0, top: 0, width: 4000, height: 3000 });
});

test("a saved zoomed crop survives a JSON round trip at the bottom right", () => {
  const crop = createCrop(photo, portrait, { zoom: 2, focusX: 1, focusY: 1 });
  assert.deepEqual(crop, { version: 1, x: 0.71875, y: 0.5, width: 0.28125, height: 0.5 });
  const result = resolvePrintCrop(photo, portrait, JSON.parse(JSON.stringify(crop)));
  assert.deepEqual(result.pixels, { left: 2875, top: 1500, width: 1125, height: 1500 });
  assert.equal(result.ppi, 190.5);
});

test("database decimal drift preserves half-pixel boundaries and flush edges", () => {
  const crop = createCrop(photo, portrait, { zoom: 2 });
  const expected = resolvePrintCrop(photo, portrait, crop).pixels;
  const drifted = { ...crop, x: crop.x - Number.EPSILON };
  assert.deepEqual(resolvePrintCrop(photo, portrait, drifted).pixels, expected);
  const edge = createCrop(photo, portrait, { focusX: 1 });
  const right = { ...edge, x: edge.x + Number.EPSILON };
  assert.deepEqual(resolvePrintCrop(photo, portrait, right).pixels,
    resolvePrintCrop(photo, portrait, edge).pixels);
});

test("all catalog openings stay inside extreme photos and panning preserves resolution", () => {
  for (const { innerWidthMm: w, innerHeightMm: h } of FRAME_SIZES) {
    for (const print of [{ widthMm: w, heightMm: h }, { widthMm: h, heightMm: w }]) {
      for (const source of [{ width: 5000, height: 201 }, { width: 201, height: 5000 }]) {
        const at = (focus: number) => resolvePrintCrop(source, print,
          createCrop(source, print, { zoom: 2.37, focusX: focus, focusY: focus }));
        const start = at(0);
        assert.equal(start.pixels.left, 0);
        assert.equal(start.pixels.top, 0);
        for (const f of [0.13, 0.5, 0.87, 1]) {
          const { pixels, ppi } = at(f);
          assert.equal(ppi, start.ppi);
          assert.ok(pixels.left >= 0 && pixels.left + pixels.width <= source.width);
          assert.ok(pixels.top >= 0 && pixels.top + pixels.height <= source.height);
          if (f === 1) {
            assert.equal(pixels.left + pixels.width, source.width);
            assert.equal(pixels.top + pixels.height, source.height);
          }
        }
      }
    }
  }
});

test("resolution uses cropped pixels and the weaker axis at both thresholds", () => {
  const square = { widthMm: 254, heightMm: 254 };
  for (const [ppi, quality] of [[149, "low"], [150, "good"], [299, "good"], [300, "high"]] as const) {
    const source = { width: ppi * 10, height: ppi * 10 };
    const result = resolvePrintCrop(source, square);
    assert.equal(result.ppi, ppi);
    assert.equal(result.quality, quality);
  }
  const source = { width: 3000, height: 3000 };
  const zoomed = createCrop(source, square, { zoom: 2.001 });
  assert.equal(resolvePrintCrop(source, square, zoomed).quality, "low");
  // Rounding the short side down must affect the rating in either orientation.
  for (const print of [{ widthMm: 127.02, heightMm: 254 }, { widthMm: 254, heightMm: 127.02 }]) {
    const result = resolvePrintCrop(source, print);
    assert.ok(result.ppi < 300 && result.ppi > 299);
    assert.equal(result.quality, "good");
  }
});

test("EXIF rotation and the upload cap are applied before cropping", async () => {
  const original = await sharp({
    create: { width: 6000, height: 300, channels: 3, background: "#602b28" },
  }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const saved = await processArtworkUpload(original);
  assert.deepEqual([saved.width, saved.height], [250, 5000]);
  const { pixels } = resolvePrintCrop(saved, landscape);
  assert.deepEqual(pixels, { left: 0, top: 2406, width: 250, height: 188 });
  const extracted = await sharp(saved.buffer).extract(pixels).toBuffer({ resolveWithObject: true });
  assert.deepEqual([extracted.info.width, extracted.info.height], [250, 188]);
});

test("invalid source, opening, focus, zoom and serialized crops fail closed", () => {
  const crop = createCrop(photo, portrait);
  for (const bad of [0, -1, Infinity, NaN]) {
    assert.throws(() => createCrop({ ...photo, width: bad }, portrait));
    assert.throws(() => createCrop(photo, { ...portrait, heightMm: bad }));
    assert.throws(() => createCrop(photo, portrait, { zoom: bad }));
  }
  assert.throws(() => createCrop(photo, portrait, { zoom: 0.99 }));
  assert.throws(() => createCrop(photo, portrait, { focusX: NaN }));
  for (const edit of [{ version: 2 }, { x: -0.1 }, { y: 0.1 }, { width: 0 },
    { width: 0.4 }, { height: NaN }, { x: "0" }, { width: 1e-8, height: 1e-8 }]) {
    assert.throws(() => resolvePrintCrop(photo, portrait, JSON.parse(JSON.stringify({ ...crop, ...edit }))));
  }
});
