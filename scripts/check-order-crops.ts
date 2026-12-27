import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { POST as submitOrder } from "../src/app/api/orders/route";
import { POST as approve } from "../src/app/api/orders/print-approval/route";
import { createCrop, resolvePrintCrop } from "../src/lib/crop";
import { prisma } from "../src/lib/db";
import { purchasedGuide } from "../src/lib/sets/purchased";
import { updateAdminOrder, getPublicOrderByCode, listAdminOrders } from "../src/lib/orders";

function post(data: unknown) {
  return new Request("http://127.0.0.1:3101", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
}

// Called only by the isolated launcher with its freshly generated upload.
export async function checkOrderCrops(uploadId: string, uploadToken: string) {
  const url = new URL(process.env.DATABASE_URL!);
  assert.equal(url.host, "127.0.0.1:55439");
  assert.equal(url.pathname, "/baaqi_test");
  const [moulding, alternative] = await prisma.frameMoulding.findMany({
    where: { isActive: true, isInStock: true, sizeRules: {
      some: { size: { code: "8x10" }, isAvailable: true, isInStock: true },
    } }, include: {sizeRules:{include:{size:true}}}, take: 2,
  });
  assert.ok(moulding && alternative, "Expected two available 8x10 test mouldings");
  const customer = { name: "Crop fixture", email: `crop-${randomUUID()}@shop.invalid`, phone: "03000000000" };
  const shipping = { line1: "Test workshop", city: "Lahore" };
  const submit = (...items: unknown[]) => submitOrder(post({ items, customer, shipping }));
  const source = { width: 360, height: 240, widthMm: 203, heightMm: 254 };
  const base = { mouldingId: moulding.id, sizeCode: "8x10", orientation: "portrait" };
  const empty = { ...base, mode: "empty" };
  const photo = { ...base, mode: "framed", uploadId, uploadToken };
  const left = { ...source, crop: createCrop(source, source, { focusX: 0 }) };
  const right = { ...source, crop: createCrop(source, source, { focusX: 1, zoom: 2 }) };
  const item = { ...photo, composition: left };
  try {
    assert.equal((await approve(post({ item, confirmed: false }))).status, 422);
    const approved = await approve(post({ item, confirmed: true }));
    assert.equal(approved.status, 200);
    const { approval } = await approved.json();
    const signed = { ...item, approval };
    for (const [invalid, status] of [
      [{ ...item, uploadToken: undefined }, 403],
      [{ ...item, uploadId: "other" }, 403],
      [{ ...item, uploadToken: "wrong" }, 403],
      [{ ...item, composition: { ...left, width: 999 } }, 409],
      [{ ...item, orientation: "landscape" }, 409],
      [{ ...item, composition: { ...left, crop: { ...left.crop, x: -1 } } }, 422],
      [{ ...item, composition: { ...left, crop: { ...left.crop, width: 0.1 } } }, 422],
      [{ ...signed, composition: right }, 409],
      [{ ...signed, mouldingId: alternative.id }, 409],
      [{ ...signed, approval: { ...approval, signature: "a".repeat(64) } }, 409],
      [{ ...empty, composition: left }, 400],
    ] as const) {
      assert.equal((await submit(empty, invalid)).status, status);
    }
    assert.equal(await prisma.order.count({ where: { customerEmail: customer.email } }), 0);

    const emptyResponse = await submit(empty);
    assert.equal(emptyResponse.status, 201);
    const emptyOrder = (await emptyResponse.json()).order;
    assert.equal(emptyOrder.items.length, 1);
    assert.equal(emptyOrder.items[0].printSnapshot, null);
    assert.equal(emptyOrder.items[0].artworkPreviewUrl, null);

    const response = await submit(signed, { ...item, composition: right }, empty);
    assert.equal(response.status, 201);
    const { order } = await response.json();
    const publicOrder = await getPublicOrderByCode(order.orderCode);
    const adminOrder = (await listAdminOrders()).find(o => o.orderCode === order.orderCode);
    assert.ok(publicOrder && adminOrder);
    for (const result of [publicOrder, adminOrder]) {
      assert.equal(result.items.length, 3);
      assert.equal(result.items.find(i => i.mode === "empty")?.printSnapshot, null);
      for (const composition of [left, right]) {
        const snapshot = result.items.find(i => i.printSnapshot?.composition.crop.x === composition.crop.x)?.printSnapshot;
        assert.deepEqual(snapshot?.composition, composition);
        assert.deepEqual(snapshot?.pixels, resolvePrintCrop(source, source, composition.crop).pixels);
        assert.equal(snapshot?.approvedAt, composition === left ? approval.approvedAt : null);
      }
    }

    const rule = moulding.sizeRules.find(r => r.size.code === "8x10")!;
    const price = rule.framedPricePkr ?? rule.size.framedPricePkr;
    const ids = [randomUUID(), randomUUID()];
    const sets = [];
    for (const id of ids) for (const slot of [1,2]) {
      const wall = { id, name:"The Pair", slot, count:2, x:700+(slot-1)*450, y:150,
        face:moulding.faceWidthMm, price, border:0, fit:false,
        ...(id === ids[0] && slot === 1 ? {guide:{version:1,space:{width:1200,height:550}}} : {}) };
      const line = {...photo, composition:{...left,wall}};
      const result = await approve(post({item:line,confirmed:true}));
      assert.equal(result.status,200);
      sets.push({...line,approval:(await result.json()).approval});
    }
    const mixed = await submit(empty,...sets);
    assert.equal(mixed.status,201);
    const placed = (await mixed.json()).order;
    assert.equal(placed.subtotalPkr,emptyOrder.subtotalPkr+4*price);
    const load = async () => (await getPublicOrderByCode(placed.orderCode))!.items;
    const items = await load();
    assert.equal(items.length,5);
    for (const id of ids) {
      const guide = purchasedGuide(items,id)!;
      assert.equal(guide.plan.frames[0].w,203+2*moulding.faceWidthMm);
      assert.deepEqual(guide.plan.frames.map(f=>f.number),["01","02"]);
      for (const i of guide.items) assert.deepEqual(i.printSnapshot!.pixels,resolvePrintCrop(source,source,left.crop).pixels);
    }
    const orderId = (await listAdminOrders()).find(o=>o.orderCode===placed.orderCode)!.id;
    const mounts = [{slot:1,kind:"Single",points:[{x:100,y:20}]},
      {slot:2,kind:"Pair",points:[{x:30,y:30},{x:170,y:30}]}];
    const verify = (revision:string|null, withdraw=false) => updateAdminOrder(orderId,{
      action:"verify_mounts", hardware:{setId:ids[0],confirmed:true,revision,mounts:withdraw?null:mounts}
    },"test@shop.invalid");
    await assert.rejects(verify(null));
    await prisma.order.update({where:{id:orderId},data:{status:"IN_FRAMING",paymentVerifiedAt:new Date(),
      reviewRequired:false,items:{updateMany:{where:{},data:{reviewedAt:new Date(),framesReceivedAt:new Date()}}}}});
    await verify(null);
    const verified = await load();
    const guide = purchasedGuide(verified,ids[0])!;
    assert.deepEqual(guide.mounts,mounts);
    assert.equal(purchasedGuide(verified,ids[1])!.mounts,undefined);
    await assert.rejects(verify(null));
    await verify(guide.items[0].printSnapshot!.hardware!.verifiedAt,true);
    assert.equal(purchasedGuide(await load(),ids[0])!.mounts,undefined);

    const legacyResponse = await submit(photo);
    assert.equal(legacyResponse.status, 201);
    const legacy = (await legacyResponse.json()).order;
    assert.deepEqual(legacy.items[0].printSnapshot.composition.crop, createCrop(source, source));
    await prisma.orderItem.update({ where: { id: legacy.items[0].id }, data: { cropJson: Prisma.DbNull } });
    const restored = await getPublicOrderByCode(legacy.orderCode);
    assert.ok(restored?.items[0].artworkPreviewUrl);
    assert.equal(restored.items[0].printSnapshot, null);
    console.log("PASS: invalid lines rejected before writes, separate crop snapshots, approval, empty and legacy lines.");
  } finally {
    await prisma.order.deleteMany({ where: { customerEmail: customer.email } });
  }
}
