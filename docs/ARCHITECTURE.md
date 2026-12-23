# Application architecture and API

[README](../README.md) · [Operations](OPERATIONS.md) · [Proposed Yarrow integration](YARROW.md)

BAAQI is one Next.js application. Server components read the catalog through Prisma. Browser components manage the bag and call same-origin route handlers. PostgreSQL holds business records. The storage driver holds image bytes.

```text
Browser
  ├─ Storefront and studio ── catalog cache ── Prisma ── PostgreSQL
  ├─ Bag in localStorage ── checkout ── order service ── PostgreSQL
  ├─ Photo and proof uploads ── Sharp ── local files, Backblaze B2 or R2
  └─ Admin UI ── signed cookie ── admin routes ── database and storage
```

## Follow an order

1. [Catalog loading](../src/lib/catalog.ts) reads enabled families, mouldings, sizes and samples. The public pages cache results. Admin edits [invalidate the catalog tag](../src/lib/revalidate.ts). Bundled defaults can appear when records are missing or a query fails.
2. [Studio](../src/app/studio/StudioClient.tsx) shows the frame preview. For a framed print the upload handler stores the processed image and creates an `UploadedArtwork` row. Empty frames need no upload.
3. [The bag](../src/lib/store.ts) persists in browser local storage under `frame_atelier_bag_v2`. Removing a browser entry does not prove server-side deletion. An existing bag may contain stale IDs after a database switch.
4. [Order creation](../src/lib/orders.ts) validates availability and looks up prices again. A moulding-size override takes precedence over the size price. Availability flags do not reserve stock units. Prices and dimensions are saved on the order items.
5. A Prisma transaction creates the order, its lines and a pending payment. The customer receives an order code and [manual transfer instructions](../src/lib/payments.ts). Proof submission and staff verification are separate steps. [Safepay sandbox](SAFEPAY.md) uses separate test orders with automatic verification and no fulfilment.
6. Staff manage fulfilment under `/admin/orders`. The customer can open `/track` or `/track/<code>`.

## Data ownership

| Models in the [schema](../prisma/schema.prisma) | Responsibility |
| --- | --- |
| FrameFamily, FrameMoulding, FrameSize, MouldingSizeRule | Catalog grouping, display names, dimensions, pricing and stock flags |
| MediaAsset, SampleArtwork | Catalog file metadata, object keys and sample visibility |
| UploadedArtwork | Private processed photo key, dimensions, size and original filename |
| Order, OrderItem, Payment | Buyer and delivery details, snapshots, payment verification and shipment status |
| AdminUser | Stored admin identity and password hash |
| User, Address, CatalogProduct | Additional schema models. Public order creation accepts guest contact details directly. |

The [storage module](../src/lib/storage.ts) chooses one driver. The media API serves only `frames/` and `samples/`. Keep `uploads/` and `payments/` private. The [image pipeline](../src/lib/image.ts) accepts JPEG, PNG, WebP and AVIF with an 80-million-pixel input limit. Customer artwork requires at least 200 pixels on the short side. It is auto-oriented and resized within 5,000 × 5,000 pixels. The saved file may differ from the original.

## Storefront HTTP reference

Paths below refer to [the current route handlers](../src/app/api). Replace bracketed segments with actual IDs or codes. Use JSON unless a file field is specified.

| Method and route | Input or result |
| --- | --- |
| GET `/api/checkout/config` | Returns shipping rates. |
| POST `/api/uploads` | Multipart `photo`, up to 30 MiB. Returns `upload.id`, dimensions and a signed preview URL. |
| GET `/api/uploads/[id]/preview` | Requires the preview token in the query string. Treat the URL as private. |
| GET `/api/media/[...key]` | Public catalog files only. |
| POST `/api/orders` | Creates an order. Returns HTTP 201 with `order` and `instructions`. |
| GET `/api/orders/[code]` | Looks up tracking details. An unknown code returns 404. |
| POST `/api/orders/[code]/payment-proof` | Multipart `screenshot` up to 10 MiB and optional `paymentRef`. |

### Example order body

Use this example only with a disposable test database. Replace `MOULDING_ID` and `SIZE_CODE` with a current, available combination. Submission creates a real database record.

```json
{
  "customer": {
    "name": "Studio Test",
    "email": "studio@example.invalid",
    "phone": "00000000000"
  },
  "shipping": { "line1": "Synthetic test address", "city": "Lahore" },
  "items": [{
    "mouldingId": "MOULDING_ID",
    "sizeCode": "SIZE_CODE",
    "mode": "empty",
    "orientation": "portrait",
    "quantity": 1
  }]
}
```

For a print, set `mode` to `framed` and add the returned `uploadId` to that item. Orientation accepts `portrait` or `landscape`. Each order accepts 1–20 lines and each line accepts 1–20 copies. Shipping is charged once. The city comparison trims whitespace and recognizes both `Lahore` and `لاہور`.

[Common errors](../src/lib/http.ts) include 400 for invalid requests, 401 for missing admin sessions, 404 for missing records, 409 for conflicts, 422 for schema validation failures and 500 for unexpected errors. Avoid blind retries of order creation. The current route has no checkout idempotency key.

## Admin HTTP reference

All paths in this table start with `/api/admin`. Sign in with JSON email and password. [The proxy](../src/proxy.ts) checks the signed session for protected routes. [Server authentication](../src/lib/auth.ts) uses the `baaqi_admin_session` cookie with a seven-day lifetime.

| Route | Methods and purpose |
| --- | --- |
| `/login`, `/logout` | POST to start or end a session |
| `/overview` | GET dashboard data |
| `/families/[id]` | PATCH family details |
| `/frames`, `/frames/[id]` | GET or POST collection, PATCH or DELETE individual frame |
| `/frames/[id]/assets/[kind]` | POST multipart `file` or DELETE. Kind is `rail`, `depth` or `corner`. File limit is 20 MiB. |
| `/samples`, `/samples/[id]` | GET or POST collection with multipart `image` up to 15 MiB, PATCH or DELETE individual sample |
| `/media`, `/media/[id]` | GET library or DELETE individual asset |
| `/orders`, `/orders/[id]` | GET list or PATCH with `verify_payment`, `reject_payment`, `set_status` or `set_shipping` as the action |
| `/orders/[id]/proof`, `/uploads/[id]` | GET private proof or uploaded artwork as staff |

**Privacy boundary.** The current public tracking response can include the buyer's name, city and a tokenized preview URL. Keep codes private. Review access and remove private wedding previews from public responses before connecting Yarrow.
