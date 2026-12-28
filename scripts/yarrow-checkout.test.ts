import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { loadEnv } from "./load-env";

test("partner quotes, reservations and payment verification in disposable Postgres", async t => {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  await mkdir(".data", { recursive: true });
  const home = await mkdtemp(path.resolve(".data/yarrow-test-"));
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
    // Exercise the slow order commit on disposable Postgres only.
    if (process.env.TEST_SLOW_CHECKOUT === "1") {
      await client.query(`
        CREATE FUNCTION delay_order() RETURNS trigger LANGUAGE plpgsql AS $delay$
        BEGIN
          PERFORM pg_sleep(6);
          RETURN NEW;
        END; $delay$;
        CREATE TRIGGER delay_order BEFORE INSERT ON "Order"
          FOR EACH ROW EXECUTE FUNCTION delay_order();
      `);
    }
  } finally { await client.end(); }
  const liveSandbox = process.env.TEST_YARROW_SANDBOX === "1";
  if (liveSandbox) loadEnv();
  else Object.assign(process.env, { SAFEPAY_ENVIRONMENT: "sandbox", SAFEPAY_PUBLIC_KEY: "fixture",
    SAFEPAY_SECRET_KEY: "fixture", SAFEPAY_WEBHOOK_SECRET: "fixture" });
  Object.assign(process.env, { SHIPPING_LAHORE_PKR: "450", SAFEPAY_RETURN_ORIGIN: "http://localhost:3101" });
  const { partnerCheckout } = await import("../src/lib/yarrow-checkout");
  const { sandboxSession } = await import("../src/lib/safepay");
  const { getPublicOrderByCode } = await import("../src/lib/orders");
  const { FRAME_SIZES } = await import("../src/lib/frames");
  const size = await prisma.frameSize.create({ data: FRAME_SIZES[2] });
  const moulding = await prisma.frameMoulding.create({ data: {
    slug: "oak", name: "Oak", railKey: "/skins/oak.png", family: { create: { name: "Classic", slug: "classic" } }
  } });
  const items = [];
  for (const digit of ["1","2"]) {
    const art = await prisma.yarrowArtwork.create({ data: {
      reference: digit.repeat(64), key: "private/yarrow/" + digit, width: digit === "1" ? 1000 : 4000,
      height: 4500, bytes: 10000, state: "READY", expiresAt: new Date(Date.now()+60000),
    } });
    items.push({ artworkId: art.id, reference: art.reference, sizeId: size.id, mouldingId: moulding.id,
      landscape: false, fit: digit === "2", quantity: 1, zoom: 1, x: 50, y: 50 });
  }
  const key = randomUUID();
  const base = { items, key, action: "quote", delivery: { name: "Test Buyer", email: "buyer@example.test",
    phone: "03000000000", address: "Test address only", city: "Lahore" } };
  const run = (body: object) => partnerCheckout(body, "http://localhost:3101");
  const summary = await run(base);
  assert.ok("quote" in summary);
  const { defaults, settingsSchema } = await import("../src/lib/studio-settings");
  const values = settingsSchema.parse({...defaults(),shipping:{LAHORE:0,NATIONWIDE:900}});
  await prisma.studioSettings.create({data:{id:"studio",values,updatedBy:"test@shop.invalid"}});
  const free = await run(base);
  assert.ok("quote" in free);
  assert.equal(free.shipping,0);
  assert.notEqual(free.quote,summary.quote);
  await assert.rejects(run({...base,action:"pay",quote:summary.quote}));
  await prisma.studioSettings.delete({where:{id:"studio"}});
  await assert.rejects(run({...base, items:[{...items[0], zoom:3}]}), /100 PPI/);
  assert.deepEqual(summary.flagged, [true, false]);
  assert.equal(summary.total, size.framedPricePkr * 2 + 450);
  await assert.rejects(run({ ...base, items: [{ ...items[0], reference: items[1].reference }] }));
  await assert.rejects(run({ ...base, action: "pay", quote: "0".repeat(64) }));
  let captured = false;
  let trackers = 0;
  if (!liveSandbox) t.mock.method(globalThis, "fetch", async (url: string, options?: RequestInit) => {
    assert.equal(new URL(url).host, "sandbox.api.getsafepay.com");
    if (url.endsWith("/user/customers/v1/")) {
      const customer = JSON.parse(String(options?.body));
      assert.equal(customer.email, base.delivery.email);
      assert.equal(customer.phone_number, "3000000000");
      return Response.json({data:{token:"cus_fixture"}});
    }
    const tracker = { token: "track_fixture", environment: "sandbox", intent: "CYBERSOURCE" };
    if (url.endsWith("/order/payments/v3/")) {
      trackers++;
      return Response.json({ data: { tracker, capabilities: { CYBERSOURCE: true } } });
    }
    if (url.endsWith("/passport/v1/token")) return Response.json({ data: "fixture" });
    return Response.json({ data: { ...tracker, client: { api_key: "fixture" },
      state: captured ? "TRACKER_ENDED" : "TRACKER_STARTED",
      purchase_totals: { quote_amount: { currency: "PKR", amount: summary.total * 100 } } } });
  });
  const pay = { ...base, action: "pay", quote: summary.quote };
  const result = await run(pay);
  assert.ok("code" in result && "url" in result && result.url);
  const hosted = new URL(result.url);
  assert.ok(hosted.searchParams.get("user_id"));
  assert.ok(hosted.searchParams.get("redirect_url")?.includes("/framing-status?order="));
  assert.equal(await getPublicOrderByCode(result.code), null);
  await assert.rejects(sandboxSession(result.code, true, "http://localhost:3101"));
  assert.equal(await prisma.yarrowArtwork.count({ where: { reservedAt: { not: null } } }), 2);
  const duplicate = await run(pay);
  assert.ok("code" in duplicate && duplicate.code === result.code);
  const card = await run({ action: "card", key });
  assert.ok("url" in card && card.url && new URL(card.url).host === "sandbox.api.getsafepay.com");
  assert.equal(await prisma.order.count(), 1);
  if (liveSandbox) return; // Never submit a card or simulate capture against Safepay.
  assert.equal(trackers, 1);
  captured = true;
  await Promise.all([run({action:"status",key}), run({action:"status",key})]);
  const order = await prisma.order.findFirstOrThrow();
  assert.equal(order.status, "PAID");
  assert.equal(order.reviewRequired, true);
  assert.ok(order.confirmationQueuedAt);
  const { batch, recordEvents, authorized } = await import("../src/lib/partner-events");
  process.env.PARTNER_EVENTS_EXAMPLE = randomUUID();
  assert.ok(authorized("example", "Bearer " + process.env.PARTNER_EVENTS_EXAMPLE));
  assert.equal(authorized("other", "Bearer " + process.env.PARTNER_EVENTS_EXAMPLE), false);
  const signals = batch.parse({session_id:"a".repeat(64), account_ref:null, events:[
    {id:randomUUID(),event:"checkout_started",occurred_at:new Date().toISOString()},
    {id:randomUUID(),event:"checkout_submitted",checkout_hash:order.partnerCheckoutHash,occurred_at:new Date().toISOString()},
  ]});
  assert.equal(batch.safeParse({...signals,email:"private"}).success,false);
  assert.equal(await recordEvents(order.partnerSource!,signals),2);
  assert.equal(await recordEvents(order.partnerSource!,signals),0);
  assert.equal(await recordEvents("other",signals),2);
  await prisma.$executeRawUnsafe(`UPDATE "PartnerEvent" SET environment='unknown' WHERE partner='other'`);
  const sessions = await prisma.$queryRawUnsafe<Array<{partner:string;paid_orders:bigint}>>('SELECT * FROM "PartnerSession"');
  assert.equal(sessions.find(r=>r.partner==="other")?.paid_orders,BigInt(0));
  assert.equal(sessions.find(r=>r.partner===order.partnerSource)?.paid_orders,BigInt(1));
  const { partnerReport, filters } = await import("../src/lib/partner-report");
  const report = (mode="live") => partnerReport(filters.parse({mode}));
  const first = await report("sandbox");
  assert.equal(first.summary.sessions,1);
  assert.equal(first.labels.yarrowweddings,"Yarrow Weddings");
  assert.equal((await report()).summary.sessions,0);
  assert.equal((await report("unknown")).summary.sessions,1);
  assert.equal(first.summary.tests,1);
  assert.equal(first.summary.revenue,0);
  assert.equal(first.journeys.find(j=>j.partner===order.partnerSource)?.orders[0].code,order.orderCode);
  await prisma.$executeRaw`UPDATE "PartnerEvent" SET received_at=now()-interval '31 minutes' WHERE partner='other'`;
  const dropped = await partnerReport(filters.parse({partner:"other",stage:"inactive",mode:"unknown"}));
  assert.equal(dropped.matches,1);
  assert.equal(dropped.journeys[0].events.length,2);
  assert.equal(dropped.journeys[0].orders.length,0);
  await recordEvents(order.partnerSource!,{...signals,events:[{...signals.events[1],id:randomUUID()}]});
  await prisma.order.update({where:{id:order.id},data:{paymentProvider:"fixture"}});
  try {
    const paid = await report();
    assert.equal(paid.summary.orders,1);
    assert.equal(paid.summary.revenue,order.totalPkr);
    assert.equal(paid.summary.paid,1);
    assert.equal(paid.summary.tests,0);
  } finally {
    await prisma.order.update({where:{id:order.id},data:{paymentProvider:order.paymentProvider}});
  }
  const identity = { ...signals, account_ref:"b".repeat(64), events:[signals.events[0]] };
  assert.equal(batch.safeParse({...signals,client_name:"Guest name"}).success,false);
  await recordEvents("example", identity);
  await recordEvents("another", identity);
  await recordEvents("example", {...identity, client_name:"Test Client", events:[{...identity.events[0],id:randomUUID(),event:"preview_ready"}]});
  const accounts = await Promise.all(["sandbox","live","unknown"].map(report));
  const journeys = accounts.flatMap(r=>r.journeys);
  assert.equal(journeys.find(j=>j.partner==="example")?.clientName,"Test Client");
  assert.equal(journeys.find(j=>j.partner==="another")?.clientName,null);
  assert.equal(journeys.find(j=>j.partner==="other")?.clientName,null);
  const { updateAdminOrder, listAdminOrders } = await import("../src/lib/orders");
  const { orderPrint } = await import("../src/lib/fulfilment");
  const { putObject } = await import("../src/lib/storage");
  const { default: sharp } = await import("sharp");
  const { createHash } = await import("node:crypto");
  const admin = "staff@example.test";
  assert.equal((await listAdminOrders()).length, 0);
  await assert.rejects(updateAdminOrder(order.id, {action:"request_frames"}, admin), /Sandbox/);
  await assert.rejects(orderPrint(order.id, "test", true), /non-sandbox/);
  const line = await prisma.orderItem.findFirstOrThrow({where:{sourcePhotoKey:"private/yarrow/1"}});
  const ticket = randomUUID();
  const art = await prisma.yarrowArtwork.create({data:{
    reference:"3".repeat(64), key:"private/yarrow/3", width:1000,height:4500,bytes:10000,
    reservedAt:new Date(),state:"READY",expiresAt:new Date(Date.now()+60000)
  }});
  const job = await prisma.order.create({data:{
    ...order,manualInstructions:undefined,id:randomUUID(),orderCode:"FIXTURE",paymentProvider:"fixture",paymentVerifiedAt:new Date(),
    partnerCheckoutHash:createHash("sha256").update(ticket).digest("hex")
  }});
  const item = await prisma.orderItem.create({data:{
    ...line,id:randomUUID(),orderId:job.id,sourcePhotoKey:art.key,
    cropJson:{...(line.cropJson as object),artworkId:art.id}
  }});
  const step = (action:string, status?:string, extra={}) =>
    updateAdminOrder(job.id,{action,status,itemId:item.id,...extra},admin);
  const move = (status:string, extra={}) => step("set_status",status,extra);
  await putObject(art.key,await sharp({create:{width:1000,height:4500,channels:3,background:"red"}}).jpeg().toBuffer(),"image/jpeg");
  assert.equal((await sharp((await orderPrint(job.id,item.id,true)).bytes).metadata()).format,"jpeg");
  await assert.rejects(orderPrint(job.id,item.id,false), /review/);
  await assert.rejects(step("request_frames"), /review/);
  assert.equal((await step("approve_print")).reviewRequired,false);
  await assert.rejects(move("PRINT_READY"), /print file/);
  const meta = await sharp((await orderPrint(job.id,item.id,false)).bytes).metadata();
  assert.equal(meta.density,360);
  assert.equal(meta.width,Math.round(size.innerWidthMm*360/25.4));
  await move("PRINT_READY");
  await assert.rejects(move("IN_FRAMING"), /frames/);
  await assert.rejects(step("receive_frames"), /previous/);
  await step("request_frames");
  await step("receive_frames");
  await step("mark_printed");
  await move("IN_FRAMING");
  await move("PACKED");
  await assert.rejects(move("DISPATCHED"), /Courier/);
  await move("DISPATCHED",{courierName:"Test",trackingCode:"123"});
  const receipt = await run({action:"status",key:ticket});
  assert.ok("tracking" in receipt && receipt.tracking === "123" && !("customerName" in receipt));
  await move("DELIVERED");
  await assert.rejects(move("PACKED"), /steps/);
});
