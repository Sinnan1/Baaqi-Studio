import assert from "node:assert/strict";
import { test, beforeEach, afterEach } from "node:test";
import { createCrop } from "../src/lib/crop";
import { addBagItem, addBagSet, hasBagSet, subscribeBag, removeBagItem, updateBagQty, getBag, updateBagCrop, type BagItem } from "../src/lib/store";

const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      localStorage: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
    }),
  });
});
afterEach(() => { Reflect.deleteProperty(globalThis, "window"); });

const frame: Omit<BagItem, "id" | "quantity"> = {
  mouldingId: "gold", mouldingName: "Gold", finishTag: "Gold",
  sizeCode: "A4", sizeLabel: "A4", dimensionsMm: "210 × 297 mm",
  mode: "framed", orientation: "portrait", unitPricePkr: 5000, uploadId: "photo",
};

function composition(focusX: number) {
  const dimensions = { width: 4000, height: 3000, widthMm: 210, heightMm: 297 };
  return { ...dimensions, crop: createCrop(dimensions, dimensions, { zoom: 2, focusX }) };
}

test("same printed pixels share a quantity but different crops remain independent", () => {
  addBagItem({ ...frame, composition: composition(0.5) });
  addBagItem({ ...frame, composition: composition(0.50000001) });
  const [first] = getBag();
  assert.equal(first.quantity, 2);
  addBagItem({ ...frame, composition: composition(1) });
  const [second] = getBag();
  assert.equal(getBag().length, 2);
  assert.equal(updateBagCrop(second.id, composition(0)), true);
  assert.deepEqual(getBag(), [{ ...second, composition: composition(0) }, first]);
  assert.equal(updateBagCrop(second.id, first.composition!), true);
  assert.deepEqual(getBag(), [{ ...second, composition: first.composition }, first]);
});

test("legacy and malformed crops preserve the line and allow a replacement", () => {
  const item = { ...frame, id: "old", quantity: 3 };
  for (const value of [undefined, { crop: {} }, { ...composition(0), crop: { version: 99 } }]) {
    storage.set("frame_atelier_bag_v2", JSON.stringify([{ ...item, composition: value }]));
    assert.equal(getBag()[0].composition, undefined);
    assert.equal(updateBagCrop(item.id, composition(0)), true);
    assert.deepEqual(getBag(), [{ ...item, composition: composition(0) }]);
  }
});

test("empty frames still combine and cannot receive photo edits", () => {
  const empty = { ...frame, mode: "empty" as const, uploadId: null };
  addBagItem(empty);
  addBagItem(empty);
  const [line] = getBag();
  assert.equal(line.quantity, 2);
  assert.equal(updateBagCrop(line.id, composition(0)), false);
  assert.equal(updateBagCrop("removed", composition(0)), false);
});

test("wall slots stay atomic and separate from matching Studio prints", () => {
  const id = crypto.randomUUID();
  const lines = [1,2].map(slot => ({
    ...frame, approval: { approvedAt: new Date().toISOString(), signature: "a".repeat(64) },
    composition: { ...composition(.5), wall: {
      id, slot, count: 2, name: "Pair", x: 400 * slot, y: 140, border: 0 as const,
      face: 40, price: 5000, fit: false,
    } },
  }));
  assert.equal(addBagSet(lines.slice(1)), false);
  assert.equal(getBag().length, 0);
  assert.equal(addBagSet(lines), true);
  const first = getBag()[0];
  updateBagQty(first.id, -1);
  assert.equal(updateBagCrop(first.id, composition(.2)), false);
  addBagItem({ ...frame, composition: composition(.5) });
  assert.equal(getBag().length, 3);
  const states: boolean[] = [];
  const unsubscribe = subscribeBag(() => states.push(hasBagSet(id, 2)));
  assert.equal(hasBagSet(id, 2), true);
  removeBagItem(first.id);
  assert.equal(getBag().length, 1);
  assert.equal(getBag()[0].composition?.wall, undefined);
  assert.equal(addBagSet(lines), true);
  unsubscribe();
  assert.deepEqual(states, [false, true]);
});
