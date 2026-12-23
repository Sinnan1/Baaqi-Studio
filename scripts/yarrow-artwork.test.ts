import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";

test("private partner import and expiry in disposable Postgres", async t => {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  await mkdir(".data", { recursive: true });
  const home = await mkdtemp(path.resolve(".data/yarrow-test-"));
  const port = 55448;
  const password = randomUUID();
  const url = `postgresql://arttest:${password}@127.0.0.1:${port}/postgres`;
  Object.assign(process.env, {
    DATABASE_URL: url, DATABASE_URL_UNPOOLED: url, LOCAL_STORAGE_DIR: path.join(home, "storage"),
    STORAGE_DRIVER: "local", YARROW_IMPORT_TOKEN: randomUUID(), YARROW_B2_REGION: "us-east-005",
    YARROW_B2_BUCKET: "test-originals",
  });
  const pg = new EmbeddedPostgres({
    databaseDir: path.join(home, "db"), user: "arttest", password, port,
    persistent: false, autoRehydrateSymlinks: true, initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-h", "127.0.0.1"], onLog: () => {}, onError: () => {},
  });
  await pg.initialise();
  await pg.start();
  const { prisma } = await import("../src/lib/db");
  t.after(async () => {
    await prisma.$disconnect();
    await pg.stop();
  });
  const client = pg.getPgClient("postgres", "127.0.0.1");
  await client.connect();
  try {
    await client.query(await readFile("prisma/migrations/20261224000100_yarrow_artwork/migration.sql", "utf8"));
  } finally { await client.end(); }
  const { POST } = await import("../src/app/api/yarrow/v1/artwork/route");
  const { readObjectBuffer, isCatalogKey } = await import("../src/lib/storage");
  const { pruneArtwork } = await import("../src/lib/yarrow-artwork");
  const image = await sharp({ create: { width: 5500, height: 640, channels: 3, background: "#794332" } })
    .jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const grant = "https://s3.us-east-005.backblazeb2.com/test-originals/test.jpg?X-Amz-Signature=fixture";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (source: URL, options: RequestInit) => {
    assert.equal(source.href, grant);
    assert.equal(options.redirect, "error");
    calls++;
    return new Response(new Uint8Array(image), { headers: {
      "content-length": String(image.length), etag: '"one"',
    } });
  });
  const body = { reference: "a".repeat(64), bytes: image.length, grant, etag: '"one"' };
  const send = (data = body, token = process.env.YARROW_IMPORT_TOKEN) => POST(new Request("http://localhost", {
    method: "POST", headers: { authorization: "Bearer " + token }, body: JSON.stringify(data),
  }));
  assert.equal((await send(body, "wrong")).status, 401);
  assert.equal((await send({ ...body, grant: "https://invalid.example/test" })).status, 503);
  assert.equal(calls, 0);
  assert.equal((await send({ ...body, etag: '"other"' })).status, 503);
  const result = await send();
  assert.equal(result.status, 200);
  const item = await result.json();
  assert.deepEqual([item.width, item.height], [640, 5500]);
  assert.equal(item.key, undefined);
  const row = await prisma.yarrowArtwork.findUniqueOrThrow({ where: { id: item.id } });
  assert.equal(isCatalogKey(row.key), false);
  assert.deepEqual(await readObjectBuffer(row.key), image);
  assert.equal((await (await send()).json()).id, item.id);
  assert.equal(calls, 2);
  assert.equal(await pruneArtwork(), 0);
  await prisma.yarrowArtwork.update({ where: { id: item.id }, data: { expiresAt: new Date(0), reservedAt: new Date() } });
  assert.equal(await pruneArtwork(), 0);
  await prisma.yarrowArtwork.update({ where: { id: item.id }, data: { reservedAt: null } });
  assert.equal(await pruneArtwork(), 1);
  assert.equal(await readObjectBuffer(row.key), null);
});
