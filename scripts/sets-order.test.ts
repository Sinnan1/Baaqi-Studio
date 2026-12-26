import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";

test("Wall Set approval, grouped order and print production in disposable Postgres", async t => {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  await mkdir(".data", { recursive: true });
  const home = await mkdtemp(path.resolve(".data/wall-test-"));
  // Let the OS skip occupied and reserved Windows ports.
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  listener.close();
  await once(listener, "close");
  assert.ok(address && typeof address !== "string");
  const port = address.port;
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
    postgresFlags: ["-h", "127.0.0.1"], onLog: () => {}, onError: message => t.diagnostic(String(message).replaceAll(password, "[redacted]")),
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
    for (const migration of ["20261222000100_initial", "20261223000100_moulding_profile_depth",
      "20261224000100_yarrow_artwork", "20261225000100_yarrow_checkout", "20261226000100_fulfilment", "20261227000100_partner_events", "20261228000100_partner_activity", "20261229000100_partner_client_names",
      "20261230000100_order_events", "20261231000100_studio_settings", "20270101000100_secondary_accent"]) {
      await client.query(await readFile("prisma/migrations/" + migration + "/migration.sql", "utf8"));
    }
  } finally { await client.end(); }
  const { POST } = await import("../src/app/api/uploads/route");
  const { approvePrint, createOrderFromBag } = await import("../src/lib/orders");
  const { orderPrint, printPlan } = await import("../src/lib/fulfilment");
  const { DEFAULT_FRAME_SKINS, FRAME_SIZES } = await import("../src/lib/frames");
  const { arrangements } = await import("../src/lib/sets/layout");
  const { makeLine, approvalInput } = await import("../src/lib/sets/shop");
  const size = await prisma.frameSize.create({ data: FRAME_SIZES[0] });
  const skin = DEFAULT_FRAME_SKINS[0];
  const { id, name, slug, faceWidthMm } = skin;
  await prisma.frameMoulding.create({ data: { id, name, slug, faceWidthMm, railKey: skin.railUrl,
    family: { create: { name: "Classic", slug: "classic" } } } });
  const wall = arrangements(skin, [size], 2)[0];
  const design = { wall, order: [0,1], fit: [false,true], border: 15, score: 100 };
  const group = randomUUID();
  const items = [];
  for (const i of design.order) {
    const bytes = await sharp({ create: { width: 1800, height: 1500, channels: 3, background: "#124788" } }).jpeg().toBuffer();
    const form = new FormData();
    form.set("photo", new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }), "test.jpg");
    const response = await POST(new Request("http://localhost/api/uploads", { method: "POST", body: form }));
    const { upload, error } = await response.json();
    assert.ok(upload, error);
    const input = approvalInput(makeLine(design, i, group, upload));
    items.push({ ...input.item, approval: await approvePrint(input) });
  }
  const payload = { customer: { name: "Test Buyer", email: "buyer@example.test", phone: "03000000000" },
    shipping: { line1: "Fixture address", city: "Lahore" }, items };
  await assert.rejects(createOrderFromBag({ ...payload, items: items.slice(1) }), /Incomplete/);
  const changed = structuredClone(payload);
  changed.items[0].composition.wall!.border = 10;
  await assert.rejects(createOrderFromBag(changed), /changed after approval/);
  const { order } = await createOrderFromBag(payload);
  assert.equal(order.subtotalPkr, 2 * size.framedPricePkr);
  assert.ok(order.items.every(i => i.printSnapshot?.composition.wall?.id === group));
  const job = await prisma.order.update({ where: { orderCode: order.orderCode },
    data: { paymentVerifiedAt: new Date(), status: "PAID" }, include: { items: true } });
  for (const line of job.items) {
    const plan = printPlan(line)!;
    assert.equal(plan.borderMm, 15);
    const { bytes, filename } = await orderPrint(job.id, line.id, false);
    assert.ok(filename.includes(group.slice(0,6)));
    const meta = await sharp(bytes).metadata();
    assert.equal(meta.density, 360);
    assert.equal(meta.width, Math.round(127 * 360 / 25.4));
    assert.equal(meta.height, Math.round(178 * 360 / 25.4));
    const edge = await sharp(bytes).extract({ left: Math.floor(meta.width / 2), top: 0, width: 1, height: meta.height }).raw().toBuffer();
    assert.ok(edge[0] > 245);
    assert.equal(edge[230 * 3] > 245, plan.fit);
    assert.ok(edge[1000 * 3] < 100);
  }
});
