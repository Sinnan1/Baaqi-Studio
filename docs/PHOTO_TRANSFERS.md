# Customer photo transfers

Wall Sets builds previews locally and autosaves the original Files in the frame-photos-v1 IndexedDB draft. Photos begin uploading after 2.7 seconds or on the first design change, frame edit or confirmation. Studio still uploads on selection. Use a trusted device and avoid concurrent edits across tabs.

Two workers each optimize one photo and immediately upload its 3 MiB parts. The browser caps large images at 4960 px, keeps small files and transparency, and uses JPEG quality 0.95 only when it saves at least 5%. Unsafe allocations or conversion failures retain the original. Confirmation checks each final crop at 300 PPI and requests the original for any reduced image that falls short. The server still validates and re-encodes artwork.

Each selection has a stable random fingerprint, independent of filename and slot. Browser checkpoints preserve encoded bytes and ticket progress. Receipts are reused for up to 71 hours, allowing an hour of margin before server expiry. Confirming immediately inserts the full group with local thumbnails into frame_atelier_bag_v2. Each slot gets a signed approval independently. Only items in this Bag gate final submit.

Transfers continue during client navigation and pending Bag jobs resume on reload. Closing the document stops network activity. If IndexedDB is unavailable or evicted, keep the tab open. After a lost checkpoint remove the affected set and reselect the photos. Removing a set cancels unshared transfers and never deletes purchased artwork. Clear removes the draft without changing confirmed Bag items.

## Deployment

- Keep the bucket private. Allow PUT for exact storefront origins with content-type and cache-control request headers. Development B2 origins are http://localhost:3000 and http://127.0.0.1:3047. Add the production origin when known. Local storage and failed direct PUTs use the same-origin part endpoint.
- Deploy the artwork retention migration before the app. Legacy rows keep null expiry and serve full previews. New uploads expire after 72 hours unless linked at order creation. Expired artwork must be uploaded again (409). Bag and Checkout can append `&variant=thumb` to signed preview URLs without changing the order token.
- Transfer control JSON is capped at 8192 bytes. Each process permits 36 starts per minute per IP. Have the trusted ingress overwrite x-real-ip and x-forwarded-for and enforce a shared limit across instances. Without headers the process shares one local counter. Check memory and timeouts for two simultaneous 80-megapixel decodes and three concurrent part reads per file.
- Test with node --conditions=react-server --import tsx --test scripts/photo-transfer.test.ts and node scripts/set-transfer.browser.mjs. The latter uses isolated Chromium, synthetic files and intercepted requests.

## Cleanup operations

Schedule an authenticated admin `POST /api/admin/uploads/cleanup` with the normal admin session, for example hourly. No scheduler is installed by this migration. Each invocation examines up to 20 expired, unlinked rows, locks and checks each again, then removes both objects and the row. Monitor examined, deleted and failed counts. Repeat full batches while making progress. Investigate 503 failures and retry. Already missing objects are safe to retry.

Merge this rule into the private bucket's native B2 lifecycleRules array. Preserve existing unrelated rules and check for overlapping prefixes first.

```json
{
  "fileNamePrefix": "private/transfers/",
  "daysFromUploadingToHiding": 2,
  "daysFromHidingToDeleting": 1
}
```

B2 hides abandoned parts after two days and deletes hidden or superseded versions after one more day. This is not a physical deletion guarantee at hour 48. For deletion eligibility around day two use 1 and 1, which leaves little margin for 24-hour tickets. Never age out current uploads/ or catalog objects. To reclaim hidden versions under uploads/ separately, use prefix uploads/ with daysFromUploadingToHiding null and daysFromHidingToDeleting 1. See [B2 lifecycle rules](https://www.backblaze.com/docs/cloud-storage-lifecycle-rules).
