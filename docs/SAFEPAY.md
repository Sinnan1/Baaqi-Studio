# Safepay Payments 2.0 sandbox

## Yarrow checkout pilot

Apply the artwork and checkout migrations to an isolated test database. Configure YARROW_CHECKOUT_TOKEN and the matching BAAQI_CHECKOUT_TOKEN on Yarrow Express. Use a separate secret from the catalog and import credentials. Configure SAFEPAY_RETURN_ORIGIN as the trusted BAAQI staging origin. Keep both customer gallery flags off until approved for testing.

Yarrow rechecks photo access and source identity for quote and payment. BAAQI computes prices, quality flags and shipping. It validates the approved quote again while reserving artwork. One private checkout key maps to one order. A repeated request must resume that order. Card checkout opens in a separate tab and returns to /yarrow-return. The original gallery checks the payment report on focus and while visible. Closing Safepay does not cancel the order. Keep the private status link for recovery. Order codes alone cannot open these sessions.

Use fictional contact details only. Sandbox orders are excluded from fulfilment. A captured payment records confirmationQueuedAt once. No mail worker is enabled. Before production, implement email dispatch and retries, enforce staff review in production tools and reconcile expired or declined trackers before releasing reservations. Reserved files intentionally survive temporary artwork cleanup. The current sandbox merchant supports hosted cards. Raast returned disabled during the Phase 5 capability check.

Run `npm run test:yarrow-checkout` with disposable localhost PostgreSQL on port 55449. Provider calls are mocked by default. Setting TEST_YARROW_SANDBOX=1 creates an unpaid test tracker and verifies the hosted URL without opening it. This optional test needs sandbox credentials and network access. Never run it against a production merchant.

## Standalone shop

BAAQI checkout offers hosted cards and dynamic Raast QR alongside the default manual transfer. This covers the standalone storefront. Yarrow's lightbox and mobile Raast Request to Pay are separate work.

## Configuration

1. Use a test database and fictional customer details. Sandbox orders use the same tables and configured database as manual orders. The app excludes `safepay_sandbox` orders from admin lists, totals, proof submission and fulfilment. Keep this exclusion in downstream exports and future jobs. No schema change is required.
2. Set `SAFEPAY_ENVIRONMENT=sandbox`, `SAFEPAY_PUBLIC_KEY`, `SAFEPAY_SECRET_KEY` and `SAFEPAY_WEBHOOK_SECRET` in the server environment. Use the sandbox merchant API key, merchant secret and webhook signing secret respectively. Never log checkout URLs or commit secrets. The gateway host is fixed to sandbox. Missing keys or a different environment disable checkout.
3. Restart the app. Local card returns use the loopback origin by default. For staging set `SAFEPAY_RETURN_ORIGIN` to the trusted HTTPS origin, for example `https://staging.example.com`, without a path or trailing slash.
4. In the **sandbox** dashboard open Developer → Endpoints and enable webhooks. Register `https://staging.example.com/api/safepay/webhook` with your actual staging hostname. Select Payments 2.0 and `payment.succeeded`. Check the endpoint signing secret and Webhook Logs v2. Safepay cannot deliver to localhost. Local testing uses status polling.
5. Ask Safepay to enable Raast on the sandbox merchant if the tracker reports `capabilities.RAAST=false`. The app checks the capability before requesting a QR or storing an order. No new API keys are needed if the same merchant is enabled.

## Verification

- Run `npm run test:safepay`, `npm run typecheck` and `npm run build`. Run `npm run start` with your test database. Use the Studio to add an empty frame and enter fictional delivery details.
- Select Card or Apple Pay and continue to Safepay. Use [Safepay test cards](https://safepay-docs.netlify.app/developers/safepay/test-cards/). Cancellation returns to the same order. On success confirm that tracking shows a verified test payment. The bag remains available for another test.
- [Apple Pay](https://safepay-docs.netlify.app/concepts/payment-methods/apple-pay/) is conditional on the hosted page. The combined label describes checkout options and does not identify the wallet used. With an eligible Apple sandbox tester and test card in Wallet, confirm the Apple Pay button appears, authorize a test payment and verify that tracking shows a paid order. Ordinary card success does not validate this flow.
- For enabled Raast accounts, select Raast QR and use the sandbox simulator. The code is valid for 15 minutes. For an expired code return to checkout to start again. Never pay from a real bank app.
- To prove webhook-only delivery on staging, close the tracking tab before it polls, check the provider delivery log and inspect the database. Replay the same event. Both records should stay paid with unchanged verification timestamps. An unsigned POST should return HTTP 401.

## What changes state

The server prices the bag and stores a tracker on the pending payment. The browser polls `POST /api/safepay/session` while visible. Checks pause after two minutes for cards and about fifteen for QR. Reopen tracking or use Check payment now to resume. Query parameters never authorize payment.

The webhook verifies the raw bytes with HMAC-SHA512, checks merchant, tracker, currency and minor-unit amount, then runs the same server-side lookup as polling. Only a matching sandbox report in `TRACKER_ENDED` can atomically mark the payment and order paid. A signed success arriving before capture returns 503 so delivery can retry. Unrelated events are ignored. Declines and cancellations leave the order unpaid. Refunds and disputes are outside this sandbox flow.

See [Express Checkout](https://safepay-docs.netlify.app/build-your-integration/express-checkout/), [dynamic QR](https://safepay-docs.netlify.app/build-your-integration/raast/dynamic-qr/) and [webhook types](https://safepay-docs.netlify.app/developers/webhooks/webhook-types/).
