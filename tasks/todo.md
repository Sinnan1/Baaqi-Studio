# BAAQI delivery checklist

See the [launch plan](plan.md) for decisions and release criteria. Tasks 01–24 cover launch. Tasks 25–31 follow launch. Dependencies list task numbers. Paths are starting points, including proposed files. Split any change that expands beyond five files.

At every checkpoint run relevant focused tests, `npm run typecheck`, `npm run lint` and `npm run build` in isolation. Include `npm run test:storage` and `npm run test:safepay` when those paths change. Record results and review the milestone before advancing. Never seed the live catalog.

## Print geometry

### 01 · Isolate the test shop

Depends on no earlier task · Medium · `docs/SETUP.md`, `.env.example`, `scripts/`

- [x] Configure a [local test shop](../docs/SETUP.md#isolated-test-shop-in-this-checkout) with its own PostgreSQL, media, reserved file inbox and disabled external payments. Reject conflicting shell overrides.
- [x] Verify — Synthetic upload and local object readback passed. HTTP preview returned 200 with a signature and 403 without one. A conflicting direct database URL stopped startup. Restart preserved the catalog and cleared the disposable snapshot.

Local isolation substitutes for a hosted staging bucket here. Provider credentials, real email delivery and hosted storage verification remain for tasks 16, 19 and 22.

### 02 · Define the print rectangle

Depends on 01 · Medium · `src/lib/image.ts`, `src/lib/crop.ts`, `scripts/crop.test.ts`

- [x] Convert versioned crop bounds to an integer rectangle on the saved, oriented photo. Use the lower of the two unrounded axis resolutions to determine print quality.
- [x] Verify — `npm run test:crop` passed all six tests, including portrait, landscape, rotated EXIF, the upload size cap, extreme ratios, invalid crops and 149/150/299/300 ppi boundaries. TypeScript and focused ESLint passed.

### 03 · Render the selected crop

Depends on 02 · Small · `src/components/FrameCanvas.tsx`, `src/app/studio/StudioClient.tsx`

- [x] Draw the same source rectangle across all three views. Preserve existing centered previews when no crop is set.
- [x] Verify — Chrome at 1366 and 390 px drew identical source pixels across all six transitions and an interrupted zoom. A 1200 px square numbered grid produced a centered 959 × 1200 crop and a 480 × 600 top-right crop at 2× in a temporary fixture. Rotation and reduced motion passed.

- [x] **Checkpoint** — Six crop tests, TypeScript and the isolated production build passed. Lint reported 21 warnings and two existing React effect errors in `src/app/checkout/page.tsx:155` and `src/components/BagDrawer.tsx:40`. Neither file changed in this milestone.

## Editing and persistence

### 04 · Add accessible photo adjustment

Depends on 03 · Medium · `src/app/studio/StudioClient.tsx`, `src/components/PhotoEditor.tsx`, `src/app/globals.css`

- [x] Add drag, pinch, a zoom slider and buttons, keyboard pan, reset, save and cancel. The Studio preview retains the focal point and zoom, with a live resolution rating. Bag persistence starts in Task 05.
- [x] Verify — Chrome at 1366 and 390 px passed touch pinch, four-corner dragging, edge limits, keyboard controls, Save, Reset, Cancel, Escape, focus restoration and rotation. Checked layouts at 320, 390, 768, 844 and 1366 px, plus page scrolling after dismissal. Seven crop tests, TypeScript and focused lint passed.

### 05 · Keep distinct bag compositions

Depends on 04 · Medium · `src/lib/store.ts`, `src/components/BagDrawer.tsx`, `src/app/studio/StudioClient.tsx`

- [x] Persist a normalized crop per framed line. Show matching Studio, bag and checkout thumbnails. Restore edits after refresh and let older bag items start with a centered crop.
- [x] Verify — Chrome confirmed independent edits, matching quantity increments, mobile reload, Escape and focus restoration, storage failures and legacy recovery. All three bag tests, TypeScript and the isolated build passed. Lint reported 0 errors and 18 warnings. Order storage follows in Task 06.

### 06 · Store approved order snapshots

Depends on 02, 05 · Medium · `prisma/schema.prisma`, `prisma/migrations/`, `src/lib/order-types.ts`, `src/lib/orders.ts`, `src/app/api/orders/route.ts`

- [x] Save versioned per-item snapshots in the existing nullable `cropJson` field. Verify upload access, crop bounds, physical dimensions and optional approval. Unreviewed items keep a null approval timestamp until Task 07.
- [x] Verify — Isolated PostgreSQL tests rejected invalid requests before writes and covered two distinct crops, an empty-only order and historical rows. Chrome verified exact source pixels after checkout and both thumbnails on the tracking page.

- [x] **Checkpoint** — Isolated build, typecheck, focused lint, shop, bag, crop, storage and Safepay tests passed. Repository lint still flags two unrelated errors in NanoBananaPipeline and NewMouldingClient. The missing catalog profile depth migration was applied to the test database only.

## Workshop proof

### 07 · Require final print review

Depends on 06 · Medium · `src/app/checkout/page.tsx`, `src/components/PrintProof.tsx`, `src/lib/orders.ts`

- [ ] Show flat proof, finish, dimensions, orientation and quality per print. Require explicit approval before submission. Invalidate on edits and block missing previews.
- [ ] Verify — Change size after approval and confirm checkout requires review again. Empty frames bypass approval. Verify server rejection of missing approvals.

### 08 · Export approved artwork

Depends on 07 · Medium · `src/lib/image.ts`, `src/app/api/admin/orders/`, `src/app/admin/orders/page.tsx`, `src/lib/orders.ts`

- [ ] Add an admin-only print download per order item using the agreed paper and trim settings. Keep the existing upload download distinct.
- [ ] Verify — Compare export edges to the grid proof within one source pixel before bleed. Verify anonymous access fails and legacy orders remain accessible.

### 09 · Approve physical samples

Depends on 08 · Small · `docs/OPERATIONS.md`

- [ ] Record printer settings, acceptable edge tolerance and workshop approval for portrait and landscape samples.
- [ ] Verify — Print, mount and measure both samples against the proofs. Repeat after any trim adjustment.

- [ ] **Checkpoint** — Record workshop proof results and complete the checks above.

## Studio reliability

### 10 · Diagnose media delays

Depends on 01 · Medium · `src/app/api/media/`, `src/lib/storage.ts`, `docs/OPERATIONS.md`

- [ ] Measure cold and warm texture requests, decoding and first Room Wall transition separately. Record a mobile baseline and agree a performance budget.
- [ ] Verify — Capture timings on throttled desktop and a phone for cold load, repeat visit and interrupted zoom.

### 11 · Recover from missing textures

Depends on 10 · Medium · `src/components/FrameCanvas.tsx`, `src/app/studio/StudioClient.tsx`, `src/app/globals.css`

- [ ] Expose loading, timeout and retry. Show the rail without waiting on optional depth. Never show a previous finish as the current selection.
- [ ] Verify — Simulate slow depth, failed rail, rapid switches and recovery. Confirm no blank or misleading proof and compare timings with the budget.

### 12 · Show delivery expectations

Depends on 01 · Medium · `src/app/studio/StudioClient.tsx`, `src/app/checkout/page.tsx`, `src/app/faq/page.tsx`, `src/lib/delivery.ts`

- [ ] Share confirmed workshop lead time from payment verification. Show transit separately when known and retain damage reporting guidance.
- [ ] Verify — Compare Lahore and nationwide flows with the FAQ. Verify no unsupported arrival date appears.

- [ ] **Checkpoint** — Record studio reliability results and complete the checks above.

## Photography and event recording

### 13 · Capture real product photos

Depends on no earlier task · Small · `docs/`, `public/`

- [ ] Collect approved finished frames, corner details, scale in a room, packaging and workshop images. Record rights and finish names.
- [ ] Verify — Match each asset to a physical sample and verify permission for all visible artwork.

### 14 · Publish the photo set

Depends on 10, 12, 13 · Medium · `src/app/page.tsx`, `src/app/frames/page.tsx`, `src/app/studio/StudioClient.tsx`, `public/`

- [ ] Use responsive images with descriptive alternatives. Separate physical examples from interactive previews.
- [ ] Verify — Inspect phone crops, keyboard access, layout stability and transfer size against the baseline.

### 15 · Record order events reliably

Depends on 01 · Medium · `prisma/schema.prisma`, `prisma/migrations/`, `src/lib/orders.ts`, `src/lib/safepay.ts`, `src/lib/order-events.ts`

- [ ] Write durable events for placement, proof review, verified payment, dispatch and cancellation alongside successful state changes.
- [ ] Verify — Replay a payment callback and manual verification. Confirm one paid event per order and none on rollback.

- [ ] **Checkpoint** — Record photography and event recording results and complete the checks above.

## Order communication

### 16 · Deliver customer updates

Depends on 15 · Medium · `src/lib/email.ts`, `src/lib/email-templates.ts`, `scripts/send-updates.ts`, `docs/OPERATIONS.md`

- [ ] Send pending payment instructions, verified receipt, dispatch details and cancellation updates with tracking links. Configure retries and failed-delivery review.
- [ ] Verify — Use a test inbox, simulate a provider outage and retry. Confirm order creation succeeds and no duplicate receipts arrive.

### 17 · Notify the workshop

Depends on 16 · Medium · `src/lib/email-templates.ts`, `scripts/send-updates.ts`, `src/app/admin/orders/page.tsx`

- [ ] Alert staff to new orders, submitted proofs and paid jobs. Link to authenticated admin views without attaching private images.
- [ ] Verify — Test each transition and verify unpaid orders are distinguishable from jobs ready to print.

### 18 · Correct purchase reporting

Depends on 15 · Medium · `src/app/checkout/page.tsx`, `src/lib/analytics.ts`, `src/lib/order-events.ts`, `scripts/`

- [ ] Replace premature purchase with order placement. Count confirmed payments once, using order ID and final PKR total.
- [ ] Verify — Compare pending, cancelled, discounted and verified orders with the payment ledger after duplicate callbacks.

- [ ] **Checkpoint** — Record notification and revenue results and complete the checks above.

## Hosting and recovery

### 19 · Deploy a staging build

Depends on 01, 11, 14, 17, 18 · Medium · `next.config.ts`, `docs/SETUP.md`, `docs/OPERATIONS.md`

- [ ] Verify the target runtime supports Sharp, Prisma, private storage and scheduled email delivery. Configure a test domain, sender, error alerts and sandbox-only checkout.
- [ ] Verify — Run the built app on the target host with maximum supported uploads and verify cache isolation, logs and delivery jobs.

### 20 · Rehearse recovery

Depends on 09, 19 · Small · `docs/OPERATIONS.md`, `scripts/`

- [ ] Document backup schedule and retention. Implement dry-run cleanup for expired data with exclusions for active orders. Review dependency audit findings.
- [ ] Verify — Restore database and objects to a separate environment. Open a restored order and export its approved print. Record recovery time and cleanup candidates.

### 21 · Exercise customer journeys

Depends on 09, 19 · Medium · `tests/`, `playwright.config.ts`, `docs/OPERATIONS.md`

- [ ] Automate print and empty-frame journeys covering both shipping tiers, refresh, interrupted upload, expired photo, mixed bag and cancellation.
- [ ] Verify — Run at mobile and desktop sizes. Verify totals, preserved crops, one order per submission and working tracking links.

- [ ] **Checkpoint** — Record hosting and recovery results and complete the checks above.

## Launch rehearsal

### 22 · Reconcile payments

Depends on 21 · Medium · `scripts/safepay.test.ts`, `tests/`, `docs/SAFEPAY.md`

- [ ] Exercise manual proof rejection, resubmission and verification. Exercise success, failure, abandonment and duplicate callbacks for enabled hosted methods.
- [ ] Verify — Match customer status, admin, payment records, emails and revenue. Verify sandbox methods are hidden in public configuration.

### 23 · Run the workshop pilot

Depends on 20, 22 · Small · `docs/OPERATIONS.md`

- [ ] Take a synthetic order from phone through payment, printing, packing, dispatch and tracking with the actual operator.
- [ ] Verify — Check the physical frame, courier code, customer inbox and tracking page against the same order. Resolve discrepancies.

### 24 · Release the storefront

Depends on 23 · Small · `docs/HANDOFF.md`, `docs/OPERATIONS.md`

- [ ] Record owner approval, deployment revision, domain, support contacts, live payment configuration, monitoring and rollback procedure. Publish in a separate authorized release.
- [ ] Verify — Smoke-test public catalog, studio and tracking. Reconcile the first authorized sale and verify staff alerts.

- [ ] **Checkpoint** — Record launch rehearsal results and complete the checks above.

## Operations and analytics

### 25 · Print workshop paperwork

Depends on 24 · Medium · `src/app/admin/orders/page.tsx`, `src/components/admin/`, `src/app/globals.css`

- [ ] Provide a production sheet with approved crop and dimensions plus a packing slip with quantities and gift note.
- [ ] Verify — Print a mixed order. Check page breaks and ensure the customer slip excludes internal notes and payment proofs.

### 26 · Summarize daily operations

Depends on 24 · Medium · `src/app/api/admin/overview/route.ts`, `src/app/admin/page.tsx`, `src/lib/admin-data.ts`

- [ ] Show paid sales, outstanding proofs and jobs awaiting dispatch by Pakistan business day.
- [ ] Verify — Reconcile against fixtures spanning midnight and cancelled orders.

### 27 · Connect funnel analytics

Depends on 18, 24 · Medium · `src/lib/analytics.ts`, `src/app/layout.tsx`, `scripts/`

- [ ] Connect an agreed provider to product view, upload, bag, checkout and verified purchase events with appropriate consent handling.
- [ ] Verify — Inspect test events for duplicates, photo URLs, tokens and personal data. Confirm checkout works with tracking blocked.

- [ ] **Checkpoint** — Record operations and analytics results and complete the checks above.

## Search and customer stories

### 28 · Improve search visibility

Depends on 24 · Medium · `src/app/layout.tsx`, `src/app/frames/page.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts`

- [ ] Add canonical metadata, accurate product details and a sitemap of public pages. Exclude private and test pages from indexing.
- [ ] Verify — Inspect rendered metadata, validate structured data and check sitemap links and private page directives.

### 29 · Publish genuine reviews

Depends on 24 · Medium · `src/app/page.tsx`, `src/components/`, `docs/OPERATIONS.md`

- [ ] Collect permissioned feedback from fulfilled orders. Publish selected installations with approval and a removal process.
- [ ] Verify — Trace every quote and image to permission. Verify removal and hide the section when empty.

- [ ] **Checkpoint** — Record search and customer stories results and complete the checks above.

## Private sharing

### 30 · Save private designs

Depends on 24 · Medium · `prisma/schema.prisma`, `prisma/migrations/`, `src/app/api/designs/`, `src/app/studio/StudioClient.tsx`

- [ ] Save a revocable, expiring design snapshot on explicit request. Generate only a reduced preview for sharing.
- [ ] Verify — Restore a saved design and verify expiry and revocation prevent future access. Confirm no original media link is exposed.

### 31 · Share a preview

Depends on 30 · Medium · `src/app/share/`, `src/app/studio/StudioClient.tsx`, `src/lib/contact.ts`

- [ ] Offer copy link and WhatsApp sharing with a clear audience warning. Use a read-only, unindexed page and generic link metadata.
- [ ] Verify — Open on a second phone. Check expiry, revocation, unavailable finishes and absence of order or customer details.

- [ ] **Checkpoint** — Record private sharing results and complete the checks above.
