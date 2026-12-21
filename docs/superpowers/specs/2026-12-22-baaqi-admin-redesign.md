# BAAQI Admin Redesign

## Goal

Make the BAAQI admin easy to operate for daily studio work. The redesigned
admin should feel as clear as a small Shopify store: a few familiar sections,
task-first pages, concise lists, and one obvious next action.

## Scope

The redesign covers:

- Dashboard
- Orders and payment verification
- Frames and products
- Inventory and availability
- Media and sample artwork
- Admin navigation and shared page patterns

The existing Prisma data model and admin APIs remain unchanged unless browser
testing proves that a necessary operation cannot be completed safely.

## Information Architecture

Use a persistent desktop sidebar and a compact mobile navigation:

1. Home
2. Orders
3. Products
4. Inventory
5. Media

The header should show the store name, a link to the storefront, account/sign
out actions, and a global order search when it is practical to add without
changing the backend.

`Products` replaces the current technical `Frames` experience as the primary
entry point. The existing frame configuration is retained as an advanced edit
page reached from a product row.

## Dashboard

The dashboard is the task queue, not a catalogue summary.

The first section is **Needs attention**:

- Payment screenshots awaiting verification
- Paid orders ready for the print queue
- Orders in production
- Low or out-of-stock products

Each card is a direct filter link into Orders or Inventory. A secondary section
shows recent orders and recent stock changes. Technical catalogue counts move
out of the primary dashboard and into their relevant sections.

## Orders

Orders use a dense searchable table with status tabs:

- All
- To verify
- Paid
- In production
- Dispatched
- Completed
- Cancelled

The table shows order code, customer, item summary, amount, status, and date.
Opening a row opens a focused order drawer or detail page.

The order detail contains:

- Customer and delivery details
- Items, quantities, sizes, finishes, and uploaded artwork
- Payment screenshot
- Current status
- Primary next-action button
- Courier and tracking fields shown only for the dispatch step
- Downloadable job ticket

Payment verification has explicit **Verify payment** and **Reject payment**
actions. Status progression uses a single primary action such as **Move to
print**, **Move to framing**, **Mark packed**, or **Mark dispatched**.

## Products and Frames

Products are presented as familiar store rows:

- Preview image
- Product name
- Finish
- Availability
- Offered sizes
- Base prices
- Edit action

The product edit page contains:

- Name and finish
- Storefront status
- Frame rail, depth, and corner images
- Offered sizes and price overrides
- Stock status
- Advanced image prompts

Prompt editing and technical assets remain available but are grouped in an
advanced section so they do not interfere with ordinary product operations.

## Inventory

Inventory uses a compact table for bulk-sized monitoring:

- Product / finish
- Overall stock status
- Size offers
- Stock status per offered size

Primary controls are switches or small on/off actions. Changes update the
storefront only after successful API confirmation. The technical matrix is
retained, but it is grouped into a single Inventory page instead of appearing
inside a frame-editor form.

## Media

Media is upload-first:

- Drag-and-drop or file-picker upload
- Search and media-type filters
- Preview
- Publish/active state
- Replace, copy URL, and delete actions where supported

Sample artwork upload and frame asset upload remain separate workflows with
clear labels and image requirements.

## Shared Interaction Rules

- One primary action per page or detail panel.
- Status labels use plain language instead of implementation enum names.
- Destructive actions require confirmation.
- Loading, success, error, and empty states appear inline.
- API success is the source of truth; never imply that a toggle succeeded
  before the server confirms it.
- Desktop tables become stacked cards or horizontally scrollable data tables
  on small screens.
- Keyboard navigation and visible focus states remain available.

## Data and API Boundaries

The redesign does not migrate or replace:

- The Prisma order and product model
- Admin session authentication
- Order update endpoints
- Upload endpoints
- Frame, inventory, and media endpoints

It must improve grouping and feedback in the existing UI. If browser testing
shows that a missing operation is required, the implementation may add a small
API action only after that operation is identified in scope.

## Validation

Implementation is complete only after:

- `npm run typecheck`
- `npm run lint`
- `npm run build`
- Browser verification of payment verification
- Browser verification of order status progression
- Browser verification of inventory toggles
- Browser verification of sample artwork upload
- Browser verification of frame edit/save
- Verification that unauthorized admin routes remain protected

