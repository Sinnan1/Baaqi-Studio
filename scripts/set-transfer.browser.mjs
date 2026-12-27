
import { chromium } from "playwright";
import { build } from "esbuild";
import assert from "node:assert/strict";

const { outputFiles } = await build({
  stdin: { contents: `
    export * from "./src/lib/set-queue";
    export { getBag } from "./src/lib/store";
    export { optimize } from "./src/lib/photo-transfer";
    export { cache } from "./src/lib/photo-cache";
  `, resolveDir: process.cwd() },
  bundle: true, write: false, format: "iife", globalName: "queue",
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  let uploads = 0, started = 0, active = 0, peak = 0;
  await page.route("**/*", async route => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ contentType: "text/html", body: "<main></main>" });
    if (req.method() === "PUT") {
      uploads++;
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setTimeout(resolve, 100));
      active--;
      return route.fulfill({ json: {} });
    }
    const { action, size, ticket } = req.postDataJSON();
    if (action === "start") return route.fulfill({ json: { ticket: {
      id: String(++started), size, expires: Date.now()+60000,
    } } });
    if (action === "sign") return route.fulfill({ json: { url: null } });
    if (action === "finish") return route.fulfill({ json: { upload: {
      id: ticket.id, width: 4000, height: 3000, previewUrl: "/photo?token=test",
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
    canvas.width = 4000;
    canvas.height = 3000;
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg"));
    const file = new File([blob, new Uint8Array(600000)], "test.jpg", { type: "image/jpeg" });
    const small = await queue.optimize({ file, width: 4000, height: 3000 }, 127, 178, true);
    const bitmap = await createImageBitmap(small);
    const items = Array.from({length: 6}, () => ({ file: new File([new Uint8Array(100)], "sample.png", {type:"image/png"}) }));
    const design = { order: [0,1,2,3,4,5], border: 0, fit: items.map(() => false),
      wall: { name: "Salon", skin: { id: "gold", name: "Gold", finishTag: "Gold", faceWidthMm: 40 },
        frames: items.map((_, i) => ({ w: 207, h: 258, x: 400 + i%3*400, y: 140 + Math.floor(i/3)*320,
          size: { code: "5x7", label: "5x7", framedPricePkr: 5000 } })) } };
    return [bitmap.width, small.size < file.size, queue.enqueue(crypto.randomUUID(), design, items)];
  });
  assert.ok(result[0] >= 1525 && result[0] <= 1526 && result[1] && result[2]);
  await page.waitForFunction(async () => (await queue.cache("progress"))?.parts.filter(p => p.upload).length >= 2, null, {timeout: 8000});
  assert.equal(await page.evaluate(() => queue.getBag().length), 0);
  await load();
  await page.evaluate(() => queue.resume());
  await page.waitForFunction(() => queue.getBag().length === 6, null, { timeout: 8000 });
  assert.equal(started, 6);
  assert.ok(uploads < 10);
  assert.ok(peak >= 2);
  assert.equal(await page.evaluate(() => queue.cache("job")), undefined);
  console.log("Canvas resizing, two concurrent workers, reload, resume and atomic bag insertion passed.");
} finally { await browser.close(); }
