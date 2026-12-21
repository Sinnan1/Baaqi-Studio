# BAAQI Admin Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the BAAQI admin into a Shopify-style, task-first operating interface while preserving existing APIs and Prisma data.

**Architecture:** Reuse the existing Next.js App Router pages and admin API endpoints. Replace the shared shell and the five current admin surfaces with one consistent sidebar/list/detail pattern, keeping server-side validation and authorization unchanged.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS, Prisma, existing BAAQI admin APIs, Playwright browser validation.

**Spec:** `docs/superpowers/specs/2026-12-22-baaqi-admin-redesign.md`

## Global Constraints

- Preserve the existing Prisma data model and admin API contracts.
- Preserve the existing admin authorization proxy and all server-side validation.
- Keep advanced image prompts and technical frame assets available, but secondary to ordinary product operations.
- Never imply that an inventory or order mutation succeeded until the API confirms success.
- Use one primary action per page or detail panel.
- Keep loading, success, error, empty, and confirmation states visible and accessible.
- Desktop tables become stacked cards or horizontally scrollable data tables on small screens.

## Review Focus

- Failed API mutations must leave the existing status, stock, or media state unchanged and show an inline error. Owned by Tasks 3-6.
- Rejected payments must require confirmation and return the order to Pending Payment. Owned by Task 3.
- A size that is not offered must not show an in-stock toggle. Owned by Task 4.
- Failed or too-large sample uploads must not insert a media record or show a false success state. Owned by Task 6.
- Unauthorized `/admin` and `/api/admin` requests must remain redirect/401 protected. Owned by Task 7.

---

### Task 1: Replace the Admin Shell with a Shopify-Style Sidebar

**Files:**
- Modify: `src/components/admin/AdminShell.tsx`
- Modify: `src/app/admin/page.tsx`
- Modify: `src/app/admin/orders/page.tsx`
- Modify: `src/app/admin/inventory/page.tsx`
- Modify: `src/app/admin/frames/page.tsx`
- Modify: `src/app/admin/media/page.tsx`

**Interfaces:**
- Consumes: existing `AdminShell` props `heading`, `description`, `actions`, and `children`.
- Produces: no new public interfaces; routes remain `/admin`, `/admin/orders`, `/admin/frames`, `/admin/inventory`, and `/admin/media`.
- Navigation labels are: `Home`, `Orders`, `Products`, `Inventory`, `Media`.

- [ ] **Step 1: Write a browser-level shell acceptance check**

Open `/admin` after login and assert:
- The sidebar is visible on desktop.
- Navigation contains exactly `Home`, `Orders`, `Products`, `Inventory`, `Media`.
- `View store`, account/sign-out, and page heading remain available.

On a viewport below `768px`, assert:
- Sidebar items remain reachable through a compact horizontal or drawer navigation.
- No primary action is clipped.

- [ ] **Step 2: Implement the persistent desktop sidebar in `src/components/admin/AdminShell.tsx`**

Replace the current wrapped top navigation with:
- left sidebar on `md` and larger;
- compact horizontal navigation below `md`;
- main content area with bounded width;
- `Storefront`, sign-out, and page actions in the header.

Do not change `AdminShell` prop names or route URLs.

- [ ] **Step 3: Update navigation labels in `AdminShell.tsx`**

Map routes to `Home`, `Orders`, `Products`, `Inventory`, and `Media`. Preserve active-route matching for `/admin/frames`.

- [ ] **Step 4: Run browser shell check**

Run: `npm run dev`

Expected:
- `/admin` renders the sidebar layout.
- Existing admin pages retain their content and remain reachable.
- Mobile navigation is usable at `375px` width.

- [ ] **Step 5: Commit**

```bash
git add src/components/admin/AdminShell.tsx
git commit -m "feat: add Shopify-style admin shell"
```

### Task 2: Make the Dashboard a Task Queue

**Files:**
- Modify: `src/app/admin/page.tsx`
- Reuse: `src/app/api/admin/overview/route.ts`
- Reuse: `src/lib/order-types.ts`

**Interfaces:**
- Consumes: existing `Counts` fields from `/api/admin/overview`.
- Produces: no new API contracts.
- Primary cards link to existing filters or sections: awaiting verification -> `/admin/orders`, paid -> `/admin/orders`, in production -> `/admin/orders`, inventory -> `/admin/inventory`.

- [ ] **Step 1: Write the failing dashboard acceptance check**

Open `/admin` and assert:
- A `Needs attention` section appears.
- Awaiting verification, paid, in production, and out-of-stock counts are visible.
- Every card links to the appropriate existing admin page/filter.
- Technical frame/media counts are absent from the primary dashboard.

- [ ] **Step 2: Replace the dashboard's catalogue-summary cards in `src/app/admin/page.tsx`**

Keep the existing overview fetch. Render the task cards only, grouped under `Needs attention`, and add a compact recent-work section only if existing order data can be displayed without adding a new endpoint.

- [ ] **Step 3: Make dashboard cards direct task links**

Awaiting verification and paid cards link to `/admin/orders`. In-production cards link to `/admin/orders`. Stock cards link to `/admin/inventory`.

- [ ] **Step 4: Run browser dashboard check**

Run: `npm run dev`

Expected:
- Empty counts do not show `—` after loading.
- Loading and API errors use existing inline patterns.
- All primary links resolve.

- [ ] **Step 5: Commit**

```bash
git add src/app/admin/page.tsx
git commit -m "feat: simplify admin dashboard task queue"
```

### Task 3: Simplify the Orders Page and Verification Workflow

**Files:**
- Modify: `src/app/admin/orders/page.tsx`
- Reuse: `src/app/api/admin/orders/[id]/route.ts`
- Reuse: `src/lib/order-types.ts`

**Interfaces:**
- Consumes: existing `AdminOrderDTO`, `PATCH /api/admin/orders/[id]`, and actions `verify_payment`, `reject_payment`, and status updates.
- Produces: no new order API fields.
- Status tabs use the existing `STATUS_FILTERS`.

- [ ] **Step 1: Write failing browser acceptance checks**

Assert:
- Orders render in a searchable table or stacked mobile cards.
- Tabs show `All`, `To verify`, `Paid`, `In production`, `Dispatched`, `Completed`, `Cancelled`.
- Opening an order shows customer, delivery, items, payment screenshot, and one primary next action.
- Verify payment updates status to Paid only after a successful API response.
- Reject payment requires confirmation and returns status to Pending Payment.
- A network/API failure leaves status unchanged and shows an inline error.

- [ ] **Step 2: Convert the order list in `src/app/admin/orders/page.tsx`**

Preserve existing search and status filtering. Replace the current long full cards with:
- summary table rows;
- status badge;
- customer name;
- item count and summary;
- total;
- age/date;
- open detail action.

- [ ] **Step 3: Replace each card's primary status controls with one next-action**

Keep existing status transitions from `NEXT_STATUS`. Show courier and tracking fields only for the dispatch transition or dispatched/delivered detail state.

- [ ] **Step 4: Keep payment actions explicit and confirmation-backed**

Verify payment uses a green primary button. Reject uses a confirmation dialog and a destructive secondary action. Both actions remain disabled while the existing `busyId` matches the order.

- [ ] **Step 5: Run browser order checks**

Run: use the existing browser and create or seed a disposable awaiting-verification order.

Expected:
- Verify, reject, status progression, and failed API mutation states behave as specified.

- [ ] **Step 6: Commit**

```bash
git add src/app/admin/orders/page.tsx
git commit -m "feat: simplify admin orders workflow"
```

### Task 4: Create a Simple Inventory Table

**Files:**
- Modify: `src/app/admin/inventory/page.tsx`
- Reuse: `src/app/api/admin/frames/[id]/route.ts`
- Reuse: `src/lib/admin-client-types.ts`

**Interfaces:**
- Consumes: existing `AdminFramesData`, `AdminMoulding`, and size-rule PATCH payload.
- Produces: no new API fields.
- A size rule PATCH remains `{ sizeRules: [{ sizeId, isAvailable?: boolean, isInStock?: boolean }] }`.

- [ ] **Step 1: Write failing browser acceptance checks**

Assert:
- Each row shows finish, overall stock, offered sizes, and size stock.
- An unavailable size shows no in-stock toggle.
- A successful stock PATCH updates the row.
- A failed stock PATCH leaves the switch/button unchanged and shows an inline error.

- [ ] **Step 2: Remove technical summary overload from `src/app/admin/inventory/page.tsx`**

Retain the useful four counts, then make the family matrix the primary surface. Add `Search products` and direct `Edit product` links.

- [ ] **Step 3: Confirm inline stock mutations handle API success first**

Reuse `patchMoulding`. Set pending state while saving, apply returned `data` only after `res.ok && payload.ok`, and retain the previous UI state on failure.

- [ ] **Step 4: Add mobile behavior**

Below `768px`, preserve the table in a horizontally scrollable region or render compact product cards. No offer or stock action may overflow the viewport.

- [ ] **Step 5: Run browser inventory checks**

Run: `npm run dev`

Expected:
- Successful toggles update without refresh.
- Failed/timed-out mutations show an error and do not change the visible stock.
- Unavailable sizes have no in-stock control.

- [ ] **Step 6: Commit**

```bash
git add src/app/admin/inventory/page.tsx
git commit -m "feat: simplify admin inventory management"
```

### Task 5: Split Product Management from Advanced Frame Editing

**Files:**
- Modify: `src/app/admin/frames/page.tsx`
- Modify: `src/components/admin/FrameAdminClient.tsx`
- Reuse: `src/app/api/admin/frames/route.ts`
- Reuse: `src/app/api/admin/frames/[id]/route.ts`
- Reuse: `src/app/api/admin/frames/[id]/assets/[kind]/route.ts`
- Reuse: `src/app/api/admin/frames/[id]/prompts/route.ts`

**Interfaces:**
- Consumes: existing `AdminFramesData`, `AdminMoulding`, frame assets, prompt endpoints, and frame PATCH.
- Produces: product list and edit page states inside the existing route; no new route is required unless implementation discovers a need during browser testing.

- [ ] **Step 1: Write failing browser acceptance checks**

Assert:
- `/admin/frames` opens to a searchable product list.
- A product row shows preview, name, finish, store status, and Edit.
- Edit mode shows ordinary fields before technical assets and prompts.
- Saving ordinary fields uses existing frame PATCH and shows success/error inline.
- Technical prompts remain collapsed or placed in an advanced section.

- [ ] **Step 2: Add a product-list state to `FrameAdminClient.tsx`**

Keep `selectedId`, `draft`, and `prompts`, but make the default state a list. Add search over moulding name, finish, and family.

- [ ] **Step 3: Add a focused edit state**

Put name, finish, status, family, prices, and offered sizes in the main edit section. Move rail/depth/corner uploads and four prompt fields into `Advanced` sections.

- [ ] **Step 4: Keep existing create/delete behavior functional**

Preserve existing create and delete confirmations and API calls. Place create as a single top-level `Add product` action.

- [ ] **Step 5: Run browser product checks**

Run: `npm run dev`

Expected:
- Search narrows product rows.
- Edit/save uses existing endpoints.
- Asset uploads and prompt editing remain accessible.
- Cancel/refresh does not leave unsaved draft data mistaken for saved data.

- [ ] **Step 6: Commit**

```bash
git add src/app/admin/frames/page.tsx src/components/admin/FrameAdminClient.tsx
git commit -m "feat: simplify frame product management"
```

### Task 6: Make Media Upload-First

**Files:**
- Modify: `src/app/admin/media/page.tsx`
- Reuse: `src/app/api/admin/samples/route.ts`
- Reuse: `src/app/api/admin/samples/[id]/route.ts`
- Reuse: `src/app/api/admin/media/route.ts`
- Reuse: `src/app/api/admin/media/[id]/route.ts`

**Interfaces:**
- Consumes: existing sample and media DTOs and endpoints.
- Produces: no new API contracts.
- Sample uploads require a file and label; alt text defaults to label at the API/UI boundary.

- [ ] **Step 1: Write failing browser acceptance checks**

Assert:
- Upload sample is the first media action.
- A sample upload requires label and file.
- Unsupported/oversized files show inline errors and do not create a media row.
- Published/hidden state updates through existing API.
- Delete requires confirmation.
- Stored-media search/filter narrows the media table.

- [ ] **Step 2: Reorder `src/app/admin/media/page.tsx`**

Place upload form before existing sample cards and the stored-media table. Keep the technical stored-media table secondary.

- [ ] **Step 3: Improve media feedback and failure handling**

Disable upload while `uploading`. Apply new sample/media data only after successful responses. Preserve the old list on API failure and show the inline error.

- [ ] **Step 4: Add search and media-kind filter**

Filter the stored-media table in memory by key, kind, and original name where available.

- [ ] **Step 5: Run browser media checks**

Run: `npm run dev`

Expected:
- Valid sample upload appears in the sample grid.
- Invalid file is rejected before or inline after upload with no false success.
- Delete confirmation and copy URL behavior remain reliable.

- [ ] **Step 6: Commit**

```bash
git add src/app/admin/media/page.tsx
git commit -m "feat: simplify admin media workflow"
```

### Task 7: Final Validation and Launch-Readiness Regression

**Files:**
- Modify only if browser validation exposes a real UI defect.
- Verify:
  - `src/components/admin/AdminShell.tsx`
  - `src/app/admin/page.tsx`
  - `src/app/admin/orders/page.tsx`
  - `src/app/admin/inventory/page.tsx`
  - `src/app/admin/frames/page.tsx`
  - `src/components/admin/FrameAdminClient.tsx`
  - `src/app/admin/media/page.tsx`

- [ ] **Step 1: Run typecheck**

Run: `npm run typecheck`

Expected: no TypeScript errors.

- [ ] **Step 2: Run lint**

Run: `npm run lint`

Expected: no errors. Existing image/custom-font warnings may remain and must be reported if present.

- [ ] **Step 3: Run production build**

Run: `npm run build`

Expected: all routes build successfully and no server/client boundary error appears.

- [ ] **Step 4: Run protected-route checks**

Expected:
- `/admin` redirects unauthenticated users to `/admin/login`.
- `/api/admin/orders` returns `401` unauthenticated.
- `/admin/login` and `/api/admin/login` remain the only public admin entry points.

- [ ] **Step 5: Run complete browser workflow**

Verify desktop and `375px` mobile:
- login and sign out;
- dashboard cards;
- order verification/rejection/status progression;
- inventory stock toggles;
- product search/edit/save;
- sample upload;
- media delete/copy behavior.

- [ ] **Step 6: Review the diff**

Run: `git diff --stat` and `git diff --check`

Expected:
- No unintended files or secrets changed.
- No whitespace errors.

- [ ] **Step 7: Commit validation fixes if needed**

```bash
git add -A
git commit -m "fix: finish Shopify-style admin redesign"
```
