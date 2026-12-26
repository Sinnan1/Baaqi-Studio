# BAAQI project handoff

[README](../README.md) · [Setup](SETUP.md) · [Operations](OPERATIONS.md)

See [Wall Sets status and next steps](WALL_SETS.md) for the configurator, wall fitting, guide previews and outstanding workshop decisions.

The Neon connection test was followed by a live Backblaze B2 catalog transfer. The original checkout now selects B2. No public deployment is implied.

## What exists

| Part | Last verified state |
| --- | --- |
| Source | Windows checkout at `D:\TheFrameSite` with a GitHub remote. Confirm the branch, uncommitted files and remote history before switching computers. |
| App | Next.js production build ran on loopback port 3187. There is no confirmed public BAAQI deployment. |
| Database | Neon PostgreSQL, AWS Singapore, branch `production`, database `neondb`, schema `public`. Only Postgres was selected. |
| Connection | Prisma uses pooled `DATABASE_URL` for application traffic and direct `DATABASE_URL_UNPOOLED` for schema operations. The local CLI link is in ignored `.neon`. |
| Media | The database holds keys. The private `baaqi-studio` B2 bucket in `us-west-004` holds the catalog. The original local copies remain under `.data/storage`. |
| Checkout | Manual Raast or bank transfer with staff verification. [Safepay sandbox](SAFEPAY.md) adds hosted card and Raast QR flows. Raast needs merchant enablement and webhook delivery needs public HTTPS. No live payments or confirmation email. |
| Yarrow | [Pilot through Phase 6 and deferred notification work](YARROW_PROGRESS.md). Separate worktree at `D:/Yarrow-BAAQI` on `feature/baaqi-framing`. Sandbox only. |

## What changed during setup

The Neon CLI installed globally, authenticated and linked the existing project. It installed agent integrations on the setup machine and added Neon dependencies and [configuration](../neon.ts) to the repository. The CLI refreshed the ignored `.env`. No account keys are required in Git.

`neon deploy` reported that production already matched the Postgres policy. That command applied Neon service configuration. It did not host the Next.js site. Prisma then applied [the initial migration](../prisma/migrations/20261222000100_initial/migration.sql) to an empty public schema.

### Catalog transfer

A transaction copied the following tables from the local catalog. All 89 records matched the snapshot after import.

| Model | Rows |
| --- | ---: |
| FrameFamily | 5 |
| FrameMoulding | 10 |
| FrameSize | 4 |
| MouldingSizeRule | 40 |
| MediaAsset | 28 |
| SampleArtwork | 2 |

The 28 media keys matched 26 frame files and two samples. Nine files under `uploads/` and three under `payments/` were outside the catalog transfer. Customer accounts, addresses, orders, admin credentials and payment records were excluded. These counts are a baseline, not a target for future resets.

### Verification evidence

These excerpts are from the original setup run. The test used an empty frame and synthetic contact details. No funds moved.

```text
All migrations have been successfully applied.
Catalog transaction committed
✓ Compiled successfully in 24.4s
✓ Ready in 817ms
GET /studio 200 Neon moulding ID rendered: true
POST /api/orders 201 PENDING_PAYMENT
Neon direct check: 1 order, 1 item, 1 pending payment, catalog price matched
GET /api/orders/[code] 200 total matched
Synthetic orders removed: 1 remaining: 0
```

The build exited with code 0. The test confirms a database read, transactional write and tracking lookup. It did not exercise an actual print upload, bank verification, live customer order, admin login, R2 or Workers.

### Backblaze verification

Backblaze confirmed the application key was scoped to the BAAQI bucket alone. All 28 local objects (41,067,257 bytes) matched the Neon manifest and were read back byte for byte from B2. An unsigned request for a catalog object returned HTTP 401. At cutover Neon had no uploaded artwork rows or payment screenshots to migrate. The local customer and payment directories were excluded.

The original files are a point-in-time fallback. Changes made after the switch are written to B2 only. Reconcile new files before switching back. Keep the bucket private and the application key separate from Yarrow.

## What to preserve

- `.env` holds the Neon settings. `.env.pre-neon` holds the earlier local settings and may lack the direct URL. Treat both as secrets.
- `.data/baaqi-catalog-pre-neon.json` is a point-in-time catalog export. It excludes image bytes and subsequent edits.
- `.data/pg` holds the original local PostgreSQL cluster. It does not sync with Neon.
- `.data/storage` holds the local objects. Preserve the exact key paths and keep private directories out of public hosting.

No complete off-machine backup or restore drill has been verified. [Recovery instructions](OPERATIONS.md) explain what to protect. The prior CLI session expired once and was renewed. If necessary, use `neon login` in your own terminal.

## Resume in small steps

1. **Protect the current work.** Review `git status --short`, confirm that migrations and config are included in the intended commit, and back up the database and media. Keep secrets out of Git.
2. **Isolate staging.** Use a fresh local database or a separate staging database, independent storage and synthetic data. Verify catalog prices and image availability together.
3. **Review dependencies.** The Neon installation reported four high-severity npm findings and peer warnings. Run `npm audit` again, review dependency paths and test fixes. Prisma also warned about the legacy package.json seed configuration before a future major upgrade.
4. **Test the selected hosting approach.** The decision was Cloudflare plus Neon, with no paid activation during initial setup. Verify the Next.js build, cache behavior, Prisma transactions and Sharp memory use in the actual target runtime. The successful Node.js build does not establish Workers compatibility.
5. **Verify private uploads in staging.** Test photo and payment proof handling separately before taking orders. Keep local image processing until a hosted option is tested and its cost approved.
6. **Pilot before launch.** Test the standalone storefront first. Use the [pilot release checklist](YARROW_PROGRESS.md) before enabling Yarrow in production. Test latency from Pakistan and the Yarrow backend, since the database region alone cannot predict checkout speed.

Backblaze B2 replaces the proposed R2 storage here. Public application hosting and scheduled jobs remain undecided. A separate image processor may be needed.
