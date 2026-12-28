
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { PART, printScale } from "../src/lib/transfer-size";
import { createPresignedPutUrl, readObjectBuffer } from "../src/lib/storage";

test("fit, fill and zoom budget pixels for the actual paper", () => {
  const fit = printScale(8000,4000,127,178,true);
  const fill = printScale(8000,4000,127,178,false);
  assert.ok(fit < fill && fit * 8000 >= 1500 && fill * 4000 >= 2100);
  assert.equal(printScale(8000,4000,127,178,false,2),1);
  assert.equal(printScale(500,400,127,178,false),1);
});

test("local parts verify ownership, recover missing data and retain large print dimensions", async t => {
  const root = await mkdtemp(join(tmpdir(), "frame-transfer-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  process.env.STORAGE_DRIVER = "local";
  process.env.LOCAL_STORAGE_DIR = root;
  let stored: Record<string, unknown> | null = null;
  Object.assign(globalThis, { prisma: { uploadedArtwork: {
    findUnique: () => stored,
    create: ({ data }: { data: object }) => (stored = { ...data, id: "test-photo" }),
  } } });
  const { POST, PUT } = await import("../src/app/api/uploads/parts/route");
  const url = "http://localhost/api/uploads/parts";
  const post = (data: object) => POST(new Request(url, { method: "POST", body: JSON.stringify(data) }));
  const bytes = await sharp({ create: { width: 5100, height: 250, channels: 3, background: "white" } })
    .png({ compressionLevel: 0 }).toBuffer();
  assert.ok(bytes.length > PART);
  const { ticket } = await (await post({ action: "start", size: bytes.length })).json();
  const put = (i: number, data: Buffer) => PUT(new Request(url, { method: "PUT", body: new Uint8Array(data),
    headers: { "x-part": String(i), "x-transfer": JSON.stringify(ticket), "content-length": String(data.length) } }));
  const finish = { action: "finish", ticket, name: "large.png" };
  assert.equal((await post({ ...finish, ticket: { ...ticket, size: 1 } })).status,403);
  assert.equal((await put(0,bytes.subarray(0,5))).status,400);
  assert.equal((await put(0,bytes.subarray(0,PART))).status,200);
  assert.equal((await (await post(finish)).json()).missing,1);
  assert.equal((await put(1,bytes.subarray(PART))).status,200);
  const { upload } = await (await post(finish)).json();
  assert.equal(upload.width,5100);
  const files = () => readdir(join(root, "uploads"), { recursive: true });
  const before = await files();
  const repeated = await post(finish);
  assert.deepEqual((await repeated.json()).upload, upload);
  assert.deepEqual(await files(), before);
  assert.equal((await post({ action: "start", size: 1, padding: "x".repeat(8192) })).status, 413);
  for (let i = 1; i < 36; i++) assert.equal((await post({action:"start", size:1})).status,200);
  assert.equal((await post({action:"start", size:1})).status,429);
  const { prisma } = await import("../src/lib/db");
  const { saveArtwork } = await import("../src/lib/save-artwork");
  t.mock.method(prisma.uploadedArtwork, "create", async () => { throw new Error("insert failed"); });
  await assert.rejects(saveArtwork(bytes, "test.png"), /insert failed/);
  assert.deepEqual(await files(), before);
  assert.equal(await readObjectBuffer("private/transfers/" + ticket.id + "/0"),null);
});

test("direct B2 URLs bind the part length and MIME type", async () => {
  Object.assign(process.env, { STORAGE_DRIVER: "b2", B2_REGION: "us-west-004", B2_BUCKET: "test-bucket",
    B2_ENDPOINT: "", B2_KEY_ID: "test", B2_APPLICATION_KEY: "test" });
  const url = new URL(await createPresignedPutUrl("private/transfers/test/0", "application/octet-stream", 600, PART));
  const headers = url.searchParams.get("X-Amz-SignedHeaders")!;
  assert.match(headers, /content-length/);
  assert.match(headers, /content-type/);
});
