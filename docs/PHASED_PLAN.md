# BAAQI — Remaining Work: Phased Plan

> **Historical planning record.** The database, migration and verification notes below predate the Neon setup. Use the [current handoff](HANDOFF.md) and [setup guide](SETUP.md) before running any commands. The remaining design backlog is preserved here for reference.

- **Date:** 2026-12-22
- **Baseline commit:** `886ef46` (backend, storefront and admin wiring committed)
- **Companion docs:** `docs/IMPECCABLE_CRITIQUE.md`, `docs/superpowers/plans/2026-12-22-baaqi-admin-redesign.md`

## Yarrow pilot backlog

- [ ] [Phase 7 · Customer notifications and private tracking](YARROW_PROGRESS.md#phase-7-todo--customer-notifications-and-tracking) is deferred. Pilot phases are tracked separately from the storefront work below.

## Where we are

**Done and committed**
- `1e63e9b` — Prisma schema (orders, payments, uploads, frame assets, prompts, media, admin), seed, local Postgres script, `.env.example`.
- `dd97dc0` — Admin auth + proxy, R2/local storage driver, sharp image processing, cached catalog, manual Raast payment adapter, order service.
- `8685144` — Public and admin route handlers (uploads, media, orders, payment proof, checkout config, admin CRUD).
- `b17ad20` — Storefront wiring: home catalog, `/studio` upload flow, `/checkout`, `/track`, shared payment components.
- `886ef46` — Admin wiring: login, frames/prompts manager, media library, inventory, orders.
- Admin redesign Tasks 1–3 (shell, dashboard, orders workflow) were committed earlier: `9fa4068`, `408bfb8`, `7ee2b6a`, `68a8729`.

**Verified at baseline**
- `npm run typecheck` passes.
- `npm run lint` passes with 0 errors and 19 warnings (`<img>`, custom fonts).
- `npm run build` passes; all API routes are dynamic; no prerender warnings.

**Known gaps (checked in code)**
- Local runtime is stopped: embedded Postgres on port 5433 and the app server are not running. No end-to-end smoke test has been run since the restart.
- No `prisma/migrations/` directory yet — local DB uses `db push`.
- Admin redesign Tasks 4–7 are not done (inventory rewrite is committed but not validated against Task 4 acceptance).
- `BagDrawer` has `Escape` + `role="dialog"` but no focus trap or focus restore.
- Touch targets below 44px remain in `BagDrawer` and `StudioClient` (`py-1.5` quantity buttons, `min-h-8`/`min-h-9`, `w-8 h-8` swatches).
- `globals.css` has no `prefers-reduced-motion` handling; one hardcoded `#f6f5f1` remains in `StudioClient`.
- No trust/reassurance strip on the storefront.
- `npm audit` reports 4 high advisories, all in the Prisma CLI tooling chain; the fix requires a Prisma 7 major upgrade.

---

## Phase 0 — Runtime verification (blocker, do first)

**Goal:** prove the full Phase A flow works end to end on the local stack.

1. **Start stack:** run `npm run db:local` (keep alive) and `npm run dev`. Confirm seeded catalog and `studio@baaqi.pk` admin.
2. **Customer flow (desktop + 390px):**
   - Home renders catalog from DB; Studio sample artwork and frame sprites load.
   - `/studio`: upload valid photo; reject wrong MIME, oversized, too-small image; add framed + empty frames to bag; refresh keeps bag.
   - `/checkout`: inline validation focuses first error; order creates; Raast instructions render and copy; proof upload works; redirect lands on `/track/<code>`.
   - `/track/<code>` shows `AWAITING_VERIFICATION`, survives refresh, polls; `/track` lookup finds the order.
3. **Admin flow:** unauthenticated `/admin` redirects to `/admin/login`; login works; overview counts; orders verify → `PAID`, reject → `PENDING_PAYMENT`, advance through `PRINT_READY` → `IN_FRAMING` → `PACKED` → `DISPATCHED` (courier + tracking required) → `DELIVERED`; proof image loads; frames create/edit/asset upload/prompts; media sample upload; inventory stock toggle.
4. **API boundary checks:** `/api/admin/orders` returns `401` unauthenticated; unknown order code returns `404`; public order hides `paymentConfig` after verification; upload preview rejects missing/bad token.

**Exit criteria:** every check passes; defects fixed in focused `fix:` commits. Record the result in this doc.

**Result (2026-12-22): PASS.** Verified on the local stack (embedded Postgres on 5433 + `next dev` on 3000) through the OpenCode in-app browser. Test orders `BQ-2026-TU289E`, `BQ-2026-S7ERUP`, `BQ-2026-TKCAFT` remain in the local DB; a temporary test moulding and sample image were created and deleted, and inventory toggles were reverted.

- **Stack & seed:** catalog renders (5 families, 10 mouldings, 4 sizes); seeded `studio@baaqi.pk` admin works.
- **Customer flow:** home catalog and `/api/media/*` assets return 200. `/studio` rejects `.txt` (client), `tiny.png` (400, too small) and >15 MB files (client-side, no request), accepts a 1200×1500 JPEG; framed + empty A4 items add to bag; bag survives reload. `/checkout` inline errors focus the first invalid field; order `BQ-2026-TU289E` is created; Raast instructions render and Copy shows "Copied" plus the live-region announcement (verified with a clipboard stub — the automated browser blocks the Clipboard API). Proof upload moves the order to `AWAITING_VERIFICATION` and redirects to `/track/<code>`; tracking survives refresh, auto-polls every 20 s (observed updating from Awaiting Verification to Paid without reload), and `/track` lookup normalizes case/whitespace and shows not-found for unknown codes.
- **Admin flow:** unauthenticated `/admin` redirects to `/admin/login`; bad password shows inline error; login succeeds; overview counts match. Proof screenshot loads (1200×1500). Verify → `PAID`; reject → `PENDING_PAYMENT` with proof cleared, then customer re-upload succeeds. `PRINT_READY` → `IN_FRAMING` → `PACKED` → `DISPATCHED` (courier + tracking required inline) → `DELIVERED` all work. Frame create / edit / rail + depth upload / prompt save persist across reload. Sample upload publishes and delete removes the stored file. Inventory colour-stock and size-stock toggles persist across reload.
- **API boundaries:** unauthenticated `/api/admin/orders` and `/api/admin/overview` → 401; unknown order → 404; upload preview with missing/bad token → 403; empty proof → 400; proof submission after `PAID` → 409; oversized upload → 413; public order hides `paymentConfig` once verified (`PAID`).
- **Responsive:** no horizontal overflow at 390 px (390 px iframe viewport) on `/`, `/studio`, `/checkout` (with 2 bag items), `/track/<code>`, `/admin`, `/admin/orders`, `/admin/frames`, `/admin/inventory`, `/admin/media`.
- **Defect fixed:** `7594732` — `<html>` was missing `data-scroll-behavior="smooth"` while `globals.css` declares smooth scrolling, producing a Next.js warning on route transitions.
- **Deferred to Phase 2:** BagDrawer focus trap, sub-44px touch targets, reduced-motion handling and remaining polish. `.data/test-fixtures/` holds untracked upload fixtures.

---

## Phase 1 — Finish admin redesign (Tasks 4–7)

**Goal:** close the open items in `docs/superpowers/plans/2026-12-22-baaqi-admin-redesign.md` without changing API contracts.

1. **Task 4 — Inventory:** validate the committed inventory rewrite against Task 4 acceptance: rows show finish/stock/sizes, unavailable sizes have no in-stock toggle, successful PATCH updates the row, failed PATCH leaves state unchanged with inline error, no overflow at 375px. Fix gaps only.
2. **Task 5 — Products:** default `/admin/frames` to a searchable product list; focused edit state with ordinary fields first; move rail/depth/corner assets and prompts into advanced sections; preserve create/delete.
3. **Task 6 — Media:** upload-first ordering, required label + file, inline failure handling, search and kind filter for stored media, confirm-before-delete.
4. **Task 7 — Final validation:** typecheck, lint, build, protected-route checks, full admin browser workflow desktop + 375px, diff check. Update checkboxes in the existing plan.

**Exit criteria:** Tasks 4–7 checked off; one commit per task (`feat: simplify admin inventory management`, etc.).

---

## Phase 2 — Launch polish & accessibility

**Goal:** close `docs/IMPECCABLE_CRITIQUE.md` items and the accessibility requirements.

1. **Audit first:** walk the critique checklist against current code and mark each item done / missing. Already present: BagDrawer Escape + dialog role, size buttons with prices, upload validation + low-res warning, bidi footer fix, most color tokens.
2. **Trust strip on `/`:** breakage replacement, Lahore vs nationwide dispatch ETA, WhatsApp concierge; add a delivery/help block with real contact details.
3. **BagDrawer:** focus trap, focus restore on close, ≥44px quantity/remove controls.
4. **Touch targets:** audit `/`, `/studio`, `/checkout`, `/track` and admin mobile; raise remaining sub-44px controls (`min-h-8`, `min-h-9`, `py-1.5`, swatches).
5. **Reduced motion:** add a `@media (prefers-reduced-motion: reduce)` rule covering `baaqi-rise` animations and smooth scrolling; verify JS scroll respect.
6. **Token cleanup:** replace remaining `#f6f5f1` in `StudioClient`; check micro-label sizes and contrast.
7. **Upload UX verification:** filename, resolution status, Replace/Remove, error recovery on failed upload.
8. **Browser QA:** 1440px and 390/375px, zero console errors, no horizontal overflow, keyboard-only pass through bag, checkout, track, admin login/forms.

**Exit criteria:** every critique item marked fixed or explicitly deferred; final QA notes committed.

---

## Phase 3 — Production readiness & hardening

**Goal:** deploy Phase A on Vercel + Postgres + R2 safely.

1. **Migrations:** create baseline migration (`prisma migrate dev --name init`), switch deploy flow to `prisma migrate deploy`, verify on an empty database.
2. **Deployment runbook (`docs/DEPLOYMENT.md`):** Vercel env matrix (`DATABASE_URL`, `SESSION_SECRET`, `ADMIN_EMAIL`/`ADMIN_PASSWORD_HASH`, `R2_*`, `RAAST_*`, `SHIPPING_*`, `NEXT_PUBLIC_SITE_URL`); R2 bucket setup (private uploads, public frames/samples); admin password rotation; DB/R2 backup notes.
3. **Security hardening:** rate limits/abuse controls for `/api/uploads`, `/api/orders`, `/api/orders/[code]`, `/api/orders/[code]/payment-proof`; confirm production fail-fast for secrets; review upload orphan cleanup/retention.
4. **Dependency audit decision:** 4 high advisories in the Prisma CLI tooling chain — evaluate Prisma 7 upgrade or document acceptance with compensating controls.
5. **Preview smoke:** run Phase 0 checks on a preview deployment with real Postgres + R2.

**Exit criteria:** preview deployment passes Phase 0 flow; runbook committed.

---

## Phase 4 — Phase B payments (post-launch)

1. Implement JazzCash and/or Easypaisa as `PaymentProvider` adapters behind `src/lib/payments.ts` (initiation, callback verification, status mapping).
2. Admin reconciliation visibility; keep manual Raast/bank transfer as fallback.
3. Sandbox → production rollout with audit trail.

**Exit criteria:** provider verified in sandbox, then production; manual flow unaffected.

---

## Deferred unless requested

- Undo on bag removal; finish memory across family switches.
- Real workshop/packaging photography.
- Automated browser test suite (Playwright) replacing manual QA.

---

## Shipped outside the phases (2026-12-22)

- **Nano Banana guided frame pipeline** (`a7d0a8c`, refined in `4556e3c`): the
  "New moulding" panel on `/admin/frames` includes a 4-step guided workflow —
  1) raw reference photo (client-side preview only), 2) universal straight-rail
  prompt + result upload, 3) universal grayscale depth prompt + result upload,
  4) names-and-details prompt whose returned JSON auto-fills the create form
  (English + Urdu name, family, finish, subtitle, SKU, face width). Sprites
  attached in the panel upload automatically on create so the moulding goes
  live immediately. The three prompts are the studio defaults in
  `src/lib/prompt-templates.ts`, shown read-only with a Copy button — there is
  no prompt-editing UI. `MouldingMetadata` JSON parsing lives alongside.
- **Per-moulding prompt library removed** (`4556e3c`): the "AI image prompt
  library" section, `MouldingPrompt` table/`PromptKind` enum, the
  `/api/admin/frames/[id]/prompts` route and `Save prompt library` / `Copy AI
  kit` are gone. Rails and depth maps are generated solely from the universal
  prompts; corner sprites stay optional uploads only.
- **Render-mode control hidden** (`9b7e358`): the "Render mode" selects did not
  change any renderer, so they are removed from both create and edit forms; the
  column remains at `MITER_RAIL`. The corner-sprite asset card is explicitly
  labelled "optional · stored for future corner-detail views" because the
  Studio's Corner Detail zoom magnifies the rail, not `corner.png`.
- **Mouldings Urdu display name** (`a7d0a8c`): nullable `nameUrdu` column,
  admin create/edit forms, library sidebar + editor header, and the public
  `FrameSkin` payload.

## Working agreement

- One task per commit; conventional commit messages.
- After each phase: `npm run typecheck && npm run lint && npm run build`.
- Never commit `.env`, `.data/`, `.next/`; keep `npm run db:local` running only during local verification.
