
import { chromium } from "playwright";
import { build } from "esbuild";
import assert from "node:assert/strict";

const { outputFiles } = await build({
  stdin: { contents: `
    export * from "./src/lib/set-queue";
    export { getBag, removeBagItem, addBagItem, pendingWall } from "./src/lib/store";
    export { optimize } from "./src/lib/photo-transfer";
    export { cache } from "./src/lib/photo-cache";
  `, resolveDir: process.cwd() },
  bundle: true, write: false, format: "iife", globalName: "queue",
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  let fail = "3", cancelled = 0;
  let uploads = 0, started = 0, active = 0, peak = 0;
  await page.route("**/*", async route => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ contentType: "text/html", body: "<main></main>" });
    if (req.method() === "PUT") {
      uploads++;
      if (JSON.parse(req.headers()["x-transfer"]).id === fail) return route.fulfill({ status: 503 });
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setTimeout(resolve, 100));
      active--;
      return route.fulfill({ json: {} });
    }
    const { action, size, ticket } = req.postDataJSON();
    if (action === "cancel") { cancelled++; return route.fulfill({ json: { ok: true } }); }
    if (action === "start") return route.fulfill({ json: { ticket: {
      id: String(++started), size, expires: Date.now()+60000,
    } } });
    if (action === "sign") return route.fulfill({ json: { url: null } });
    if (action === "finish") return route.fulfill({ json: { upload: {
      id: ticket.id, width: 4000, height: 3000, previewUrl: "/photo?token=" + "b".repeat(32),
    } } });
    return route.fulfill({ json: { approval: { approvedAt: new Date().toISOString(), signature: "a".repeat(64) } } });
  });
  async function load() {
    await page.goto("http://localhost/sets");
    await page.addScriptTag({ content: outputFiles[0].text });
    await page.evaluate(() => queue.restore());
  }
  await load();
  const result = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 6000;
    canvas.height = 3000;
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg"));
    const file = new File([blob, new Uint8Array(600000)], "test.jpg", { type: "image/jpeg" });
    const small = await queue.optimize({ file, width: 6000, height: 3000 });
    const bitmap = await createImageBitmap(small);
    const items = Array.from({length: 6}, () => ({ width: 4000, height: 3000, fingerprint: crypto.randomUUID(), thumb: "data:image/jpeg;base64,AA==", file: new File([new Uint8Array(100)], "sample.png", {type:"image/png"}) }));
    const design = { order: [0,1,2,3,4,5], border: 0, fit: items.map(() => false),
      wall: { name: "Salon", skin: { id: "gold", name: "Gold", finishTag: "Gold", faceWidthMm: 40 },
        frames: items.map((_, i) => ({ w: 207, h: 258, x: 400 + i%3*400, y: 140 + Math.floor(i/3)*320,
          size: { code: "5x7", label: "5x7", framedPricePkr: 5000 } })) } };
    await queue.cache("fixture", { design, items });
    queue.preload(items);
    queue.preload(items);
    return [bitmap.width, small.size < file.size, queue.enqueue(crypto.randomUUID(), design, items)];
  });
  assert.deepEqual(result, [4960, true, true]);
  assert.equal(await page.evaluate(() => queue.getBag().length), 6);
  await page.waitForFunction(() => queue.getBag().filter(l => !queue.pendingWall(l)).length >= 2);
  await load();
  await page.waitForFunction(() => queue.getBag().filter(l => !queue.pendingWall(l)).length === 5 &&
    queue.getBag().some(l => l.transferStatus === "error"));
  assert.equal(started, 6);
  fail = "";
  const before = uploads;
  await page.evaluate(() => queue.resume(queue.getBag()[0].transferJobId));
  await page.waitForFunction(() => queue.getBag().every(l => !queue.pendingWall(l)));
  assert.equal(uploads - before, 1);
  assert.equal(peak, 2);
  assert.equal(started, 6);
  await page.evaluate(async () => {
    const { design, items } = await queue.cache("fixture");
    queue.removeBagItem(queue.getBag()[0].id);
    queue.addBagItem({ mode:"framed", orientation:"portrait", mouldingId:"gold", mouldingName:"Gold",
      sizeCode:"A4", unitPricePkr:5000, uploadId:"studio" });
    queue.enqueue(crypto.randomUUID(), design, items.map(photo => ({
      ...photo, fingerprint: crypto.randomUUID(), receipt: undefined,
    })));
  });
  await page.waitForFunction(() => queue.getBag().some(queue.pendingWall));
  for (let n = 0; n < 100 && started < 8; n++) await page.waitForTimeout(5);
  await page.evaluate(() => queue.removeBagItem(queue.getBag()[0].id));
  await page.waitForTimeout(450);
  assert.ok(cancelled >= 1);
  assert.equal(started, 8);
  assert.deepEqual(await page.evaluate(() => queue.getBag().map(l => [l.uploadId, queue.pendingWall(l)])), [["studio", false]]);
  await page.evaluate(async () => {
    const { design, items } = await queue.cache("fixture");
    const photos = await Promise.all(items.map(async photo => {
      const { receipt } = await queue.cache("photo:" + photo.fingerprint);
      return { ...photo, width: 8000, height: 6000, receipt };
    }));
    design.wall.frames[2].zoom = 2;
    queue.enqueue(crypto.randomUUID(), design, photos);
  });
  await page.waitForFunction(() => queue.getBag().length === 7 && queue.getBag().every(l => !queue.pendingWall(l)));
  assert.equal(started, 9, "Only the zoomed slot should request an original");
  assert.equal(await page.evaluate(() => queue.getBag()[2].uploadId), "9");
  const formats = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 800; c.height = 600;
    const result = [];
    for (const fill of [false, true]) {
      if (fill) c.getContext("2d").fillRect(0,0,800,600);
      const blob = await new Promise(resolve => c.toBlob(resolve,"image/png"));
      const file = new File([blob,new Uint8Array(600000)], "photo.png", {type:"image/png"});
      result.push((await queue.optimize({ file, width:800, height:600 })).type);
    }
    return result;
  });
  assert.deepEqual(formats, ["image/png","image/jpeg"]);
  console.log("Cancellation, Studio isolation, opacity and conversion passed.");
  console.log("A3 sizing, instant Bag, shared workers, reload, sibling isolation and single-photo retry passed.");
} finally { await browser.close(); }
