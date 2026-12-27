# Customer photo transfers

Wall Sets reads photos locally. Save draft stores one editable wall including original files in IndexedDB until replaced, deleted or browser storage is cleared. Add to Bag prepares a separate pending transfer. The two local records are independent. Use a trusted device. Only one active Wall Set is supported per browser profile. Avoid concurrent edits from multiple tabs.

For JPEGs, use the inner opening, border, fit or fill and zoom to budget 305 pixels per inch, without upscaling. Keep the full composition. Skip reductions under 5%, small files, large canvas allocations, non-JPEGs and any conversion that fails or increases bytes. Studio retains full resolution for future size and crop changes. Normal server validation, orientation and encoding still apply.

Two photo workers share the Wall Sets queue. Signed PUTs send 3 MiB parts to private/transfers/ in the private bucket. Verification reads the parts back through the application, validates, re-encodes, stores the final artwork, then attempts to remove temporary parts. App navigation continues transfers while the document stays alive. A reopened page offers Resume after a checkpoint. The job is discarded on the next initialization after 24 hours. Cancellation stops client work but cannot undo previously finalized uploads. Browser storage may be unavailable or evicted.

## Deployment

- Keep the bucket private. Allow PUT for exact storefront origins with content-type and cache-control request headers. Development B2 origins are http://localhost:3000 and http://127.0.0.1:3047. Add the production origin when known. Local storage and failed direct PUTs use the same-origin part endpoint.
- Set lifecycle cleanup for abandoned private/transfers/ parts and noncurrent versions after the 24-hour retry window. Do not expire final uploads or catalog keys with that rule. B2 deletes can retain older versions.
- Rate-limit the public upload endpoints. Check server memory and timeouts for two simultaneous 80-megapixel decodes and remote object reads before rollout.
- Test with node --conditions=react-server --import tsx --test scripts/photo-transfer.test.ts and node scripts/set-transfer.browser.mjs. The latter uses isolated Chromium, synthetic files and intercepted requests.
