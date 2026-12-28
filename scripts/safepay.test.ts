import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { checkReport, validSignature } from "../src/lib/safepay-validation";
import { preparePayment, receiveWebhook, configured, hostedCardUrl } from "../src/lib/safepay";

const expected = { tracker: "track_fixture", merchant: "test", method: "CYBERSOURCE", amountPkr: 500 };
const report = {
  token: expected.tracker, intent: expected.method, environment: "sandbox", state: "TRACKER_ENDED",
  client: { api_key: expected.merchant }, purchase_totals: { quote_amount: { amount: 50000, currency: "PKR" } },
};

test("only a matching sandbox capture passes", () => {
  assert.equal(checkReport(report, expected), "paid");
  for (const state of ["TRACKER_STARTED", "TRACKER_AUTHORIZED", "TRACKER_FAILED"]) {
    assert.equal(checkReport({ ...report, state }, expected), "pending");
  }
  for (const change of [
    { token: "track_other" }, { environment: "production" }, { client: { api_key: "other" } },
    { intent: "RAAST" }, { purchase_totals: { quote_amount: { amount: 50000, currency: "USD" } } },
    { purchase_totals: { quote_amount: { amount: 500, currency: "PKR" } } },
  ]) assert.equal(checkReport({ ...report, ...change }, expected), "mismatch");
});

test("webhooks authenticate the exact raw bytes", async () => {
  const body = Buffer.from('{"type": "payment.succeeded"}');
  const signature = createHmac("sha512", "secret").update(body).digest("hex");
  assert.ok(validSignature(body, signature, "secret"));
  assert.ok(!validSignature(Buffer.from(body.toString().replace(" ", "")), signature, "secret"));
  for (const invalid of [null, "x", "f".repeat(128)]) assert.ok(!validSignature(body, invalid, "secret"));
});

test("hosted card checkout links delivery contacts through a guest token", async t => {
  Object.assign(process.env, { SAFEPAY_ENVIRONMENT: "sandbox", SAFEPAY_PUBLIC_KEY: "test",
    SAFEPAY_SECRET_KEY: "dummy", SAFEPAY_WEBHOOK_SECRET: "fixture" });
  const email = "buyer@example.test";
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    if (url.endsWith("/user/customers/v1/")) {
      assert.deepEqual(body, { first_name: "Test", last_name: "Buyer", email,
        phone_number: "3000000000", country: "PK", is_guest: true });
      return Response.json({ data: { token: "cus_fixture" } });
    }
    assert.equal(body.user_id, "cus_fixture");
    return Response.json({ data: { tracker: report, capabilities: { CYBERSOURCE: true } } });
  });
  for (const phone of ["03000000000", "+92 300 0000000", "923000000000", "0092-300-0000000"]) {
    const payment = await preparePayment("CYBERSOURCE", "test", 500, { name: "Test Buyer", email, phone });
    const guest = payment.rawPayload;
    assert.ok(guest && "customer" in guest);
    const url = await hostedCardUrl("test", payment.providerRef, "http://localhost:3047", false, guest.customer, "dummy");
    assert.equal(new URL(url).searchParams.get("user_id"), "cus_fixture");
    assert.ok(!decodeURIComponent(url).includes(email) && !url.includes("3000000000"));
  }
});

test("sandbox gate, server pricing, Raast capability and dynamic QR", async (t) => {
  Object.assign(process.env, { SAFEPAY_ENVIRONMENT: "production", SAFEPAY_PUBLIC_KEY: "test",
    SAFEPAY_SECRET_KEY: "dummy", SAFEPAY_WEBHOOK_SECRET: "fixture" });
  assert.equal(configured(), false);
  await assert.rejects(preparePayment("CYBERSOURCE", "test", 500), /unavailable/);
  process.env.SAFEPAY_ENVIRONMENT = "sandbox";
  await assert.rejects(receiveWebhook(new Request("https://example.com", { method: "POST", body: "{}" })), /signature/);
  let enabled = false;
  const tracker = { ...report, intent: "RAAST", state: "TRACKER_STARTED" };
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    calls.push(url);
    const body = JSON.parse(String(options.body));
    if (url.endsWith("/v3/")) {
      assert.equal(body.amount, 50000);
      assert.equal(body.currency, "PKR");
      assert.equal(body.intent, "RAAST");
      return Response.json({ data: { tracker, capabilities: { RAAST: enabled } } });
    }
    if (url.endsWith("/token")) return Response.json({ data: "test-token" });
    assert.equal(body.payload.raast.kind, "DYNAMIC_QR");
    assert.equal(new Headers(options.headers).get("Authorization"), "Bearer test-token");
    return Response.json({ data: { tracker, raast_payment: {
      qr_code: { code: "000201 ... exact" }, expires_at: { seconds: 1900000000 },
    } } });
  });
  await assert.rejects(preparePayment("RAAST", "test", 500), /disabled/);
  assert.equal(calls.length, 1);
  enabled = true;
  const result = await preparePayment("RAAST", "test", 500);
  assert.deepEqual(result.rawPayload, { code: "000201 ... exact", expires: 1900000000000 });
  assert.ok(calls.every(url => new URL(url).host === "sandbox.api.getsafepay.com"));
});
