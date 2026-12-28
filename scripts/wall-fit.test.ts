import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { DEFAULT_FRAME_SKINS, FRAME_SIZES } from "../src/lib/frames";
import { arrangements, room } from "../src/lib/sets/layout";
import { fits, fitted, hangingPlan } from "../src/lib/sets/dimensions";
import { purchasedGuide, validMounts, type Mounts } from "../src/lib/sets/purchased";
import { labelPdf, guidePdf } from "../src/lib/sets/hanging-pdf";
import { makeLine, editFrame } from "../src/lib/sets/shop";
import type { Design } from "../src/lib/sets/curator";

const skin = DEFAULT_FRAME_SKINS.find(s => s.slug === "rounded-walnut-brown")!;
function designs(count: number): Design[] {
  return arrangements(skin, FRAME_SIZES, count, true).map(wall => ({
    wall, score: 100, border: 10, order: wall.frames.map((_,i) => i), fit: wall.frames.map(() => false),
  }));
}

test("fit uses smaller stocked prints and respects exact clearance", () => {
  const pool = designs(2).filter(d => d.wall.pattern === "PP");
  const small = pool.at(-1)!.wall;
  assert.ok(pool[0].wall.width > small.width);
  assert.equal(fitted(pool, small)[0].wall, small);
  assert.equal(fitted(pool, { width: small.width - 1 }).length, 0);
  assert.equal(fitted(pool, { width: small.width, height: small.height - 1 }).length, 0);
  assert.ok(fits(small, { width: small.width }));
  const restricted = { ...skin, availableSizes: [small.frames[0].size.code], inStockSizes: [small.frames[0].size.code] };
  for (const w of arrangements(restricted, FRAME_SIZES, 2, true))
    assert.ok(w.frames.every(f => f.size.code === small.frames[0].size.code));
});

test("all layouts keep calibrated geometry, numbering, spacing and plant clearance", () => {
  for (let count = 2; count <= 6; count++) {
    const pool = designs(count);
    assert.ok(pool.length);
    for (const { wall } of pool) {
      const plan = hangingPlan(wall, { width: wall.width + 101, height: wall.height + 99 });
      assert.equal(plan.side, 50.5);
      assert.equal(plan.above, 49.5);
      assert.equal(Math.min(...plan.frames.map(f => f.x)), 0);
      assert.equal(Math.min(...plan.frames.map(f => f.y)), 0);
      assert.equal(Math.max(...plan.frames.map(f => f.x + f.w)), wall.width);
      assert.equal(Math.max(...plan.frames.map(f => f.y + f.h)), wall.height);
      plan.frames.forEach((f, i) => {
        assert.equal(Number(f.number), i + 1);
        const src = wall.frames[i];
        assert.ok(src.x >= room.plantClearance || src.y + src.h <= room.plantTop);
        for (const g of plan.frames.slice(0,i))
          assert.ok(f.x >= g.x + g.w + 50 || g.x >= f.x + f.w + 50 ||
            f.y >= g.y + g.h + 50 || g.y >= f.y + f.h + 50);
      });
    }
  }
});

test("edited layouts export the new frame edges in a readable A4 PDF", async () => {
  const pair = designs(2).filter(d => d.wall.pattern === "PP").at(-1)!;
  const rotated = editFrame(pair, 0, {}, true)!;
  assert.equal(fits(rotated.wall, pair.wall), false);
  const plan = hangingPlan(rotated.wall);
  assert.equal(plan.frames[0].w, pair.wall.frames[0].h);
  const pdf = await PDFDocument.load(await guidePdf(plan));
  assert.equal(pdf.getPageCount(), 1);
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 595, height: 842 });
  assert.match(pdf.getTitle()!, /BAAQI/);
});

test("purchased guides keep set geometry and require complete hardware for page two", async () => {
  const design = designs(6).at(-1)!;
  const id = crypto.randomUUID();
  const items = design.order.map((_,i)=>{
    const line = makeLine(design,i,id,{id:"test",previewUrl:"test",width:2400,height:3000},{width:3000});
    return {id:String(i),sizeLabel:line.sizeLabel,quantity:1,printSnapshot:{
      version:1 as const,approvedAt:null,composition:line.composition,pixels:{left:0,top:0,width:1,height:1}
    }};
  });
  assert.equal(purchasedGuide(items.slice(1),id),null);
  assert.equal(purchasedGuide([...items.slice(1),items[1]],id),null);
  const {plan} = purchasedGuide([...items].reverse(),id)!;
  const mounts: Mounts = items.map((_,i)=>({slot:i+1,kind:"Wire",points:[{x:20,y:20}]}));
  assert.ok(validMounts(plan,mounts));
  const ref = {id,code:"BAAQI-TEST",mounts};
  const pages = async (file:Promise<Uint8Array>) => (await PDFDocument.load(await file)).getPageCount();
  assert.equal(await pages(labelPdf(plan,ref)),1);
  assert.equal(await pages(guidePdf(plan,ref)),2);
  mounts[0].points[0].x = plan.frames[0].w;
  assert.equal(await pages(guidePdf(plan,ref)),1);
});
