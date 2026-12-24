# BAAQI × Yarrow pilot

**Phase 6 implemented on separate branches. Phase 7 deferred.** This is the implementation record for the pilot. The [storefront roadmap](PHASED_PLAN.md) uses independent numbering. The [original proposal](YARROW.md) describes design intent.

## Work completed

| Stage | What changed | BAAQI · feature/yarrow-catalog | Yarrow · feature/baaqi-framing |
|---|---|---|---|
| Studio | Per-photo crops in the bag, approval snapshots and saved pixel boundaries. Gallery emphasizes the full design. Room Wall uses the Lahore console, a 2,400 mm wall, tabletop at 78% and directional shadows. Corner Detail isolates the join. Customer depth and sheen controls are off. | 45010b4, 4e89d22, a14706f, 4373409, 8b501db | — |
| 1 · Design | Mapped the existing lightbox and prototyped a separate framing action. Like and Favourite retain the studio’s meaning. Subtle BAAQI branding belongs inside framing. | Local walkthrough | Existing lightbox |
| 2 · Preview | Opt-in framing and simulated cart, preserving gallery navigation and photo selection. | — | 96fd2e2 |
| 3 · Catalog | Connected the framing SDK to Studio views and active catalog data. Sample pricing stays in the demo. | 1fa1c24 | 04f51da |
| 4 · Artwork | Added per-photo cart marks, total quantity and private original preparation. Recheck gallery access and photo membership server-side. Temporary imports have a renewable 24-hour lease. | 6e1451a | d71dd51 |
| 5 · Checkout | Added delivery, server quotes, crop and fit checks, order-wide review holds, artwork reservation, duplicate handling and sandbox card reconciliation. | e2ed12b | 635f0f6 |
| 6 · Fulfilment | Added staff proofs, review records, print export, frame checkpoints and dispatch validation. Yarrow can show progress and courier details on eligible receipts. | c3edb45 | c4b164f |

## How an order moves

Yarrow owns access to the gallery. BAAQI owns catalog prices, payment verification, production and customer communication. The BAAQI endpoints under `/api/yarrow/v1/` are `catalog`, `artwork` and `checkout`. See Yarrow’s `docs/BAAQI_FRAMING.md` for flags and setup. Keep original files, private keys and checkout grants out of browser logs and messages.

1. Verify payment. Sandbox orders stay outside the real admin queue. A payment confirmation timestamp alone does not send an email.
2. In Admin → Orders, inspect proofs. A print below 150 PPI holds the entire order. Check customer acceptance before approving a flagged print. Missing compositions require investigation.
3. Arrange frames per order. Share only **Download frame specifications without customer details**. The internal job ticket includes customer details. Record the request and receipt manually. Keep sourcing details internal.
4. Download each approved print as a 360 DPI sRGB PNG. Saved crops use the original pixel bounds. Fit retains the full image with white margins. Confirm physical printing separately. Empty frames skip printing.
5. Advance through Paid → Print ready → In framing → Packed → Dispatched → Delivered. Framing requires frame receipt and any required printing. Dispatch requires courier and tracking number. Yarrow exposes these only after dispatch.

## Pilot performance and outage handling

Yarrow isolates the optional framing UI and caps partner requests. The detailed limits and fallback checks are in Yarrow's docs/BAAQI_FRAMING.md. BAAQI serves a 144 × 96 WebP for catalog rail requests with the preview=swatch query parameter. Original PNG requests and private storage rules are unchanged. Deploy the BAAQI media route first.

Local results include nine passing Yarrow backend tests, including a simulated outage, plus a browser check with a failed texture. The initial demo requested 682,862 bytes of frame assets including the selected full texture. The 451,416-byte room image was deferred. These are development measurements. Confirm them against the staging catalog and verify gallery access during a real staging outage.

## Verification and release work

TypeScript passed in BAAQI and both Yarrow applications. Six Yarrow tests passed. The disposable PostgreSQL test in `scripts/yarrow-checkout.test.ts` exercised mocked payment reconciliation, sandbox exclusion, review holds, PNG output and dispatch through delivery using a separate synthetic order.

- [x] Applied BAAQI migrations through `20261226000100_fulfilment` on the owner-confirmed BAAQI staging endpoint. Verified five completed migrations, four partner indexes, one existing order, and 14 finishes across four sizes. Yarrow’s shared database remains unchanged.
- [x] Checked the per-gallery switch on disposable Yarrow PostgreSQL. Verified an unpaid Safepay sandbox URL using a disposable BAAQI database and fictional data. Capture and fulfilment used simulated payment responses.
- [ ] Verify private storage, expiry cleanup with `npm run prune:yarrow`, reserved originals and backup procedures.
- [ ] Check desktop and mobile with an authorized test gallery, two photos, guest access, disabled downloads, revoked access, Buy Now, cart and return to the same photo.
- [ ] Exercise sandbox payment success, decline, cancellation, duplicate callbacks and retry. Verify a physical print, frame fit, packing and dispatch with test data.
- [ ] Complete merchant approval and review [Safepay setup](SAFEPAY.md) before enabling live payments. No production deployment or live notification delivery was part of Phase 6.

## Phase 7 TODO · Customer notifications and tracking

**Deferred.** Start with transactional email and private tracking. Prepare a dedicated BAAQI WhatsApp number and business onboarding in parallel. Provider choices below are proposals.

| Event | WhatsApp | Email | Yarrow |
|---|---|---|---|
| Payment verified | Yes | Yes | Yes |
| Quality issue requiring customer input | Yes | Yes | Yes |
| In production | Yes | — | Yes |
| Dispatched with courier and tracking | Yes | Yes | Yes |
| Delivered | Yes | — | Yes |
| Cancelled or refunded | Yes | Yes | Yes |
| Optional review request after delivery | Yes | — | — |

- [ ] **7.1 · Queue** Record events durably in PostgreSQL alongside order changes. Deduplicate per event, order and channel. Add scheduled retries, failure alerts and sandbox isolation. Define cancellation and refund event sources.
- [ ] **7.2 · Email** Configure a verified sender and branded templates, provisionally Resend and React Email. Include order reference, total, support and tracking. Use “Ordered through Yarrow Weddings” only for Yarrow orders.
- [ ] **7.3 · Tracking** Build a private account-free order page for direct and Yarrow purchases with revocable links, customer-facing milestones and support. Exclude wedding images, private storage URLs and sourcing information from pages and previews.
- [ ] **7.4 · WhatsApp** Evaluate Meta Cloud API, record consent and opt-outs, approve templates and handle delivery receipts. Keep review requests separate from transactional updates.
- [ ] **7.5 · Admin** Show sent, delivered, failed and retried messages with audited resend. Alert the owner about paid orders, print reviews, pending frame receipts, approaching delivery dates and notification failures.
- [ ] **7.6 · Pilot QA** Map Yarrow milestones without changing lightbox structure. Test duplicate events, failures, retries, expired links, mixed-quality carts and channel preferences with test recipients. Confirm no sends for sandbox orders.

### Photo-first framing pilot
On the separate Yarrow and BAAQI branches, the gallery waits for visible photos before warming public catalog metadata and versioned WebPs. Data Saver and constrained connections skip speculative loading. Preview sizes are swatch, studio and on-demand corner detail. Deploy media support before enabling Yarrow. Use node backend/pilot/warm.cjs from the Yarrow root against the local pilot to regenerate the development cache. The 14 sampled finishes totalled 59,486 bytes for swatches, 618,392 for studio and 3,243,532 for detail. No private original is needed for prefetch.

Chrome touch emulation at 390 × 844 showed the three sample photos requested before the catalog and all finishes rendered. Offline reopen disabled purchasing and reconnect restored it. Tests used isolated Yarrow pilot data. Physical device and deployed cold start timings remain unverified.
