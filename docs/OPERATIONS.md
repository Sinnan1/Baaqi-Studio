# Studio operations and recovery

[README](../README.md) · [Environment setup](SETUP.md) · [API reference](ARCHITECTURE.md)

Use this guide for the existing standalone store. Payment verification is manual. The proposed automated wedding checkout has its own [plan](YARROW.md).

## Manage the catalog

1. Sign in at `/admin/login`. On an unseeded database, a successful login matching the configured bootstrap credentials can create an admin. Once the account exists, its stored password hash takes precedence.
2. Review frame names, finishes and assets under `/admin/frames`. A public frame needs an active catalog entry and a rail image. Check both the family and the moulding.
3. Check sizes, prices and availability in `/admin/inventory`. Confirm the visible price for each size with an override. The stock control is a flag, not a quantity count.
4. Inspect catalog artwork under `/admin/media`. Before removing a file, check which records refer to its key.
5. Open `/studio` in a fresh browser session. Check the frame, size, preview and price after cache refresh. Verify an actual database ID when testing connectivity.

## Fulfil an order

The expected staff workflow is shown below. Some status changes are manual. Check the underlying payment and shipment records before advancing an order.

| Status | Staff action |
| --- | --- |
| `PENDING_PAYMENT` | Wait for payment or a replacement proof. |
| `AWAITING_VERIFICATION` | Match the transfer against the receiving account, amount, reference and order. A screenshot alone does not confirm receipt. |
| `PAID` | Check the artwork, order lines, delivery address and quantity. |
| `PRINT_READY` → `IN_FRAMING` → `PACKED` | Record each completed production step. Empty frames require no print. |
| `DISPATCHED` → `DELIVERED` | Save the courier and tracking code. Confirm delivery before closing the order. |
| `CANCELLED` | Check for money already received and coordinate any refund separately. Changing status does not move funds. |

Rejecting a proof returns the order to pending payment and marks the payment attempt failed. Use the admin verification action for a confirmed transfer. Buyers can revisit tracking with their code. Do not promise an automatic email or a courier update that has not been entered.

## Verify an isolated build

Use a disposable database, private test storage and synthetic details. Record which database you tested. The [previous evidence](HANDOFF.md) covers only the initial empty-frame order path.

1. Run the [target check and build](SETUP.md). Open `/studio`. Compare a frame ID and price to a database record. Confirm the corresponding image returns successfully.
2. Add an empty frame and an uploaded test image. Change orientation and quantity. Reload and confirm the bag persists. Verify the server total and one delivery fee.
3. Create one test order. Check the HTTP 201 response and retrieve the same code and amount with the tracking API. Check the order, items and pending payment in the test database.
4. Upload a synthetic proof. Verify the admin queue, reject it, resubmit and verify the replacement in the isolated environment. Never send money during a smoke test.
5. Add a mock courier and tracking code. Verify the tracking page reflects the update. Sign out and check that a protected admin API returns 401.
6. Check unavailable sizes, missing artwork, invalid files and unknown order codes. Confirm failures leave no paid orders. Retire only the disposable environment and test objects after inspection.

## Back up before changes

Database records and image files must be recoverable together. The catalog snapshot alone cannot restore a complete shop.

1. Record the source branch, database, migration version, storage driver, revision and time. Pause writes while capturing matching copies.
2. Use a PostgreSQL backup tool with the **direct** connection. Store the result in a protected location outside the repository. For the embedded database, use a logical dump while it is running. Avoid copying an active PostgreSQL data directory.
3. Preserve the storage hierarchy and object keys. Keep private uploads and proof files restricted. For a catalog-only transfer, include just the referenced frame and sample objects.
4. Compare counts, keys, byte lengths and checksums. Test restoration into an empty, isolated database and storage directory. Confirm prices, stock overrides, private file access and an order lookup.
5. Keep an independent copy until the restored application passes the smoke test. Never commit dumps, credentials, screenshots or customer images.

### Example logical backup and restore

Use compatible PostgreSQL client tools. Configure two separate local PostgreSQL service profiles named `baaqi_source` and `baaqi_restore_test` with private credentials. Confirm the restore profile targets an empty disposable database. These profiles are examples and are not provided by the repository.

```powershell
$archive = Join-Path $HOME ("baaqi-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".dump")
pg_dump --dbname="service=baaqi_source" --format=custom --file="$archive"
if ($LASTEXITCODE -ne 0) { throw 'Backup failed' }
pg_restore --list "$archive" | Select-Object -First 15
pg_restore --dbname="service=baaqi_restore_test" --no-owner --no-privileges --exit-on-error --single-transaction "$archive"
if ($LASTEXITCODE -ne 0) { throw 'Restore failed' }
```

Use a protected destination instead of the home folder if needed. A readable archive listing is only an initial check. Verify the restored database and matching files before relying on the backup.

## Connect Backblaze B2

Use a **private BAAQI bucket** and a read/write application key restricted to that bucket. The account may also host Yarrow. Check the key's bucket restriction in Backblaze before use. No permission to list all buckets is necessary.

1. Keep `STORAGE_DRIVER=local`. Fill in the B2 entries in the ignored `.env` on the original machine. Enter the actual bucket name, keyID and applicationKey. For example, if the bucket endpoint is `s3.us-west-004.backblazeb2.com`, use `B2_REGION=us-west-004`. Leave `B2_ENDPOINT` blank to derive it. See [environment settings](SETUP.md).
2. Run `npm run test:storage` for the offline SDK simulation. Then run `npm run storage:catalog` to check the initial Neon catalog snapshot and local file sizes. Expect 28 files for the original snapshot. Review the printed keys. Stop if the catalog has changed since that export.
3. Pause catalog edits. After confirming the destination, run `npm run storage:catalog -- --apply` to copy missing files and compare remote bytes. Only the import process selects B2. A conflict stops the run. Previously copied files remain and matching files are skipped on retry. No database updates or local deletions occur.
4. Verify the reported count. Only catalog objects under `frames/` and `samples/` are included. Reconcile any active order files separately before switching. The driver changes for **all** reads and writes. It has no per-file local fallback.
5. Set `STORAGE_DRIVER=b2`, restart and rebuild any production bundle. Check the studio images through `/api/media/`. Use an isolated test database to exercise private photo and payment proof access. Confirm the public route rejects those prefixes. If necessary, pause writes, reconcile new files, switch back to `local` and restart.

Public catalog objects have long-lived cache metadata. Other writes use `private, no-store`. B2 [deletion without a version ID](https://www.backblaze.com/apidocs/s3-delete-object) hides the key. Old versions can remain billable. Before promising timed erasure, verify version-specific deletion or lifecycle rules scoped to temporary objects. Do not expire the whole bucket. The Yarrow cleanup job is still planned.

## Alternative R2 setup

This is a future procedure. No bucket activation or upload is required while the project is paused.

1. Confirm the billing terms and create a private staging bucket. Keep credentials server-side and scoped to the intended bucket. Leave `R2_PUBLIC_BASE_URL` blank for the first test.
2. Match current catalog keys against the local files. Copy the referenced objects to the same keys and preserve MIME types. Do not publish the entire storage tree.
3. Point staging at the bucket with explicit `STORAGE_DRIVER=r2`. Verify every public frame and sample, a private test upload and proof access. Check that the public media route cannot serve either private prefix.
4. Before switching a live store, reconcile writes since the snapshot. If there are active orders, account for every private object they reference. A driver switch does not copy files.
5. Keep the original storage intact. If validation fails, pause writes, reconcile new objects and restore the previous driver and configuration. Restart the app and recheck a known frame and order. Never roll back a database over newer orders without reconciling them first.

## Troubleshoot common symptoms

| Symptom | First checks |
| --- | --- |
| Catalog appears but checkout fails | The public catalog can fall back to bundled data. Compare database IDs, connection target and migration status. |
| Missing images after cloning | Restore the matching storage tree. Check that automatic R2 selection did not change the driver. |
| Wrong data after switching branches | Inspect shell overrides and both database URLs. Restart the app and use a fresh browser session. Git branches do not select Neon branches. |
| Migration reports an existing schema | Stop. Compare migration history with the actual schema. An older local database may require a reviewed baseline. Avoid a reset. |
| Admin password change has no effect | Existing users use stored hashes. Avoid a full catalog seed as a password-reset shortcut. Check cookie settings and the configured session secret. |
| Upload fails | Check file type, pixel count, byte limits and host request limits. Inspect storage permissions separately from database connectivity. |
| Order request timed out | Look for the original order before retrying. Repeated submissions can create duplicates. |

If credentials are exposed, rotate the affected credentials and update every environment that consumes them. Rotating the session secret also invalidates signed sessions and preview links. Keep diagnostic logs free of tokens and personal data.
