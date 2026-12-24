# Embedded partner analytics, phase 1

POST /api/partners/{partner}/events is a server-to-server endpoint. Use a lowercase alphanumeric partner slug matching Order.partnerSource and a distinct random bearer secret of at least 32 characters in PARTNER_EVENTS_<UPPERCASE_SLUG>. Keep it off the browser. Without configuration the endpoint returns 404. The pilot launcher injects a dedicated development key. New partners implement their own adapter. No vendor analytics service is involved.

The strict schema in src/lib/partner-events.ts accepts up to 20 signals per request and deduplicates by partner and UUID. Derive stable, scoped HMAC references for signed-in accounts, gallery, creator and photo. Guests have null account_ref. Session ID is an opaque digest scoped to the account, gallery and browser session. Never use a share link as an account. Key rotation changes pseudonyms. Event data is pseudonymous, restrict reporting access. No form values, image bytes, filenames, URLs, login credentials or raw checkout keys belong in analytics.

Browser events describe intent. The server adds checkout_submitted after partner authorization, with the SHA-256 digest of the checkout key. A submission may fail. Use the order join below for creation, payment and subsequent status changes. Only verified orders count as paid. Multiple Pay attempts can map to one order.

```sql
SELECT DISTINCT e.partner, e.session_id, e.account_ref, e.gallery_ref,
  o."orderCode", o."createdAt", o.status, o."paymentVerifiedAt"
FROM "PartnerEvent" e JOIN "Order" o
 ON o."partnerSource" = e.partner AND o."partnerCheckoutHash" = e.checkout_hash;
```

The PartnerSession view summarizes first and last events and linked order counts. Example review queue for possible pre-order drop-off (30 minutes is an analysis choice, no permanent abandoned flag).

```sql
SELECT * FROM "PartnerSession" WHERE started_checkout AND orders = 0
 AND last_received_at < now() - interval '30 minutes';
```

Counts are best effort. Early closes, failed authorization, lost batches or a cold or saturated service can leave partial sessions. Unpaid orders need separate review. Client clocks are approximate. No reminders, dashboard or automatic deletion job in this phase. Set a retention policy before wider rollout.

## Phase 2 — Admin → Analytics

The signed-in BAAQI admin page at /admin/analytics requests /api/admin/analytics on demand. No polling or partner calls. Choose a rolling 24-hour, 7-, 30- or 90-day period. Sessions qualify by their last server receipt. Metrics include the entire history of those sessions and linked orders, so gross revenue is a session cohort measure, not a cash ledger for the period. Times display in Asia/Karachi.

The partner selector filters cards, activity and journeys. The comparison table keeps all partners. The status selector filters only journeys. Each page lists 20 sessions with the latest 100 events each. The report shortens pseudonyms to 12 characters. A verified order is attributed once to the first matching server submission by receipt timestamp, with event UUID breaking ties. A session with multiple verified purchases converts once. Gross revenue includes delivery and excludes Safepay sandbox payments. It does not deduct refunds. The denominator includes all tracked sessions, including guest and pilot activity. Sandbox paid orders are counted separately.

An inactive checkout has no linked order and at least 30 minutes without server receipts. The status changes on refresh when activity resumes or an order arrives. Unverified linked orders are classified separately. No recovery messages are sent. Use npm run test:yarrow-checkout for disposable database coverage.
