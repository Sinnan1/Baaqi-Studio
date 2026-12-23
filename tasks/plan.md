# BAAQI launch plan

Baseline `b098a36` · [Implementation checklist](todo.md) · [Setup](../docs/SETUP.md) · [Operations](../docs/OPERATIONS.md) · [Safepay](../docs/SAFEPAY.md)

**Launch target** — A customer on a phone can choose exactly what gets printed, pay once, receive a tracking link and get a frame that matches the approved composition. Staff can fulfil the order without guessing at the crop or chasing payment details.

## Release sequence

| Milestone | Deliverable | Evidence to move on |
| --- | --- | --- |
| 1. Prove the print | Isolated test shop, crop editor, bag, final approval, workshop download | A physical print matches the approved image, including all four visible edges |
| 2. Make the studio dependable | Frame loading recovery, delivery expectations, genuine product photos | A phone on a slow connection can reach checkout and recover from an image failure |
| 3. Close the order loop | Order emails, staff alerts, payment reconciliation and accurate sales events | One manual transfer and each enabled hosted payment route yield one paid record and receipt each |
| 4. Rehearse release | Production-like staging, restore drill and workshop pilot | Customer and staff complete the same test order through dispatch. Recovery works and the launch checklist is signed off |
| 5. Improve after launch | Workshop paperwork, reporting, search visibility, reviews and private sharing | Prioritize by support requests, abandoned checkouts and fulfilment errors |

Start with tasks 01–03. Book the product shoot and confirm hosting and email options while building the editor. The studio reliability work can run independently after isolation. Keep crop editing off for public orders until the entire print path passes. No paid service, live payment activation or public deployment is assumed.

## Decisions that shape implementation

**One composition per item.** The current [canvas](../src/components/FrameCanvas.tsx) centers a cover crop. The [upload processor](../src/lib/image.ts) auto-orients and limits the stored image to 5,000 pixels per side. Use its returned dimensions as the coordinate system. Store a versioned rectangle in normalized image coordinates per bag and order line. Use one rounding rule when converting to source pixels. A shared upload can produce two different crops.

**Separate editing from viewing.** Provide an explicit Adjust photo mode in Gallery. Pinch, drag, keyboard controls and reset affect the print only in this mode. Room Wall and Corner Detail only change the camera. Show the final proof head-on without reflections or the corner zoom. Preserve the focal point when changing aspect ratio, clamp to bounds and require fresh approval. Empty frames skip artwork steps. Existing orders retain their original artwork and legacy treatment. Old bags must review their default crop before submission.

**Approval travels to the workshop.** Bind approval to the upload, crop, size, orientation and moulding per item. Validate on the server and save the approved snapshot with the order. Preserve the source. Export from that snapshot using the stored image, never a preview screenshot. Recalculate the existing 150 and 300 ppi warnings using the cropped pixels. Confirm visible opening, edge overlap, paper dimensions, colour workflow and minimum acceptable resolution with the printer before enabling sales.

**Order placed and paid are distinct.** The [checkout](../src/app/checkout/page.tsx) currently emits purchase on order creation. Move paid reporting to verified payment transitions in [manual orders](../src/lib/orders.ts) and [Safepay](../src/lib/safepay.ts). Persist notification work with each transition, deduplicate by order and event, and retry failed deliveries outside checkout. Tracking stays available during email outages. Start with manual transfer if it passes rehearsal. Keep sandbox payment methods out of the public checkout.

**Protect customer photos.** The [handoff](../docs/HANDOFF.md) describes a local app connected to live services. Use separate database, bucket, test inbox and payment sandbox. Agree retention periods for abandoned uploads, ordered photos, payment proofs and backups. Use synthetic photos for QA. Keep private media, tracking tokens and contact details out of analytics. Use only approved photography and permissioned customer stories.

## Inputs and owners

| Owner | Needed by | Decision or material |
| --- | --- | --- |
| Workshop | Before print test | Opening and trim measurements, export format, resolution policy and test print |
| Studio owner | Before publishing content | Confirm the FAQ's 3–5 working days after verification, delivery estimates by region, support contact and real photo set |
| Engineering and owner | Before pilot | Hosting runtime, domain, sender, staff inbox, job scheduler, retention periods, backup targets and enabled payment methods |
| Fulfilment lead | Before release | Accept the proof, payment review, dispatch and recovery procedures |

## Launch decision

Open sales only after tasks 01–24 pass. Record the tested revision, results and remaining limitations in the release log. If artwork differs, orders duplicate, payment status diverges, or private media is exposed, pause new orders and preserve tracking for existing ones. Reconcile outstanding payments and orders before reopening. Revert the application to the last compatible build without discarding new order data.

Defer accounts, wishlists, augmented reality, loyalty, AI suggestions and [Yarrow](../docs/YARROW.md) until customer demand warrants separate plans. No calendar promise is assumed. The physical print, photography and provider setup determine the earliest launch.
