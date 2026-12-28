CREATE TABLE "PartnerEvent" (
  partner text NOT NULL,
  id uuid NOT NULL,
  session_id text NOT NULL,
  account_ref text,
  gallery_ref text,
  creator_ref text,
  photo_ref text,
  event text NOT NULL,
  device text,
  moulding text,
  size text,
  quantity integer,
  checkout_hash text,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (partner, id)
);
CREATE INDEX partner_session_time ON "PartnerEvent" (partner, session_id, occurred_at);
CREATE INDEX partner_event_time ON "PartnerEvent" (partner, event, received_at);
CREATE INDEX partner_account_time ON "PartnerEvent" (partner, account_ref, received_at) WHERE account_ref IS NOT NULL;

-- One row per session. Payment truth lives on the order, including late webhooks.
CREATE VIEW "PartnerSession" AS
SELECT e.partner, e.session_id, e.account_ref, e.gallery_ref, e.creator_ref,
  min(e.occurred_at) AS started_at, max(e.occurred_at) AS last_event_at,
  max(e.received_at) AS last_received_at,
  (array_agg(e.event ORDER BY e.occurred_at DESC, e.received_at DESC))[1] AS last_event,
  bool_or(e.event = 'checkout_started') AS started_checkout,
  count(DISTINCT o."orderCode") AS orders,
  count(DISTINCT o."orderCode") FILTER (WHERE o."paymentVerifiedAt" IS NOT NULL) AS paid_orders
FROM "PartnerEvent" e LEFT JOIN "Order" o
  ON o."partnerSource" = e.partner AND o."partnerCheckoutHash" = e.checkout_hash
GROUP BY e.partner, e.session_id, e.account_ref, e.gallery_ref, e.creator_ref;
