# Run BAAQI locally

[README](../README.md) · [Handoff](HANDOFF.md) · [Troubleshooting](OPERATIONS.md)

Use PowerShell from the repository root. The verified setup used Node.js 22, npm and PostgreSQL. A fresh checkout needs network access to install packages. The standalone app runs without a Neon CLI login if both database URLs are already configured.

## Choose an environment

### Isolated test shop in this checkout

Use **Node 22** with dependencies installed and the Prisma client generated. Leave the existing `.env` and any shop on port 3000 alone. Start from a terminal without database, storage, payment, email or public configuration overrides. The launcher refuses conflicting shell variables and identifies the name without printing its value.

| Command | Result |
| --- | --- |
| `npm run test:shop` | Start test PostgreSQL, migrate, seed the example catalog once and verify a synthetic upload. Check approval, distinct order crops, empty frames, invalid requests and legacy orders. Remove the test fixtures and stop. |
| `npm run dev:shop` | Run the startup and upload checks without placing orders, then serve a snapshot at [the isolated studio](http://127.0.0.1:3101/studio). Stop with Ctrl+C and relaunch to pick up source edits. |

Run one command at a time. Use a separate browser profile for testing so admin cookies stay separate. Only use synthetic customer details, photos and payment proofs.

- The launcher verifies the PostgreSQL data directory on `127.0.0.1:55439` before database creation or migrations. Both Prisma URLs use `baaqi_test`. Media uses the local driver. No hosted test bucket is required.
- Database files, media and generated credentials persist in Git-ignored `.data/test-shop/`. The test admin is `admin@shop.invalid`. Its password is the `admin` field in `credentials.json`. Keep that file private. Do not edit the generated `site-*` snapshots. The launcher removes marked snapshots on exit or on the next successful startup after an interruption.
- Payment instructions are synthetic. Safepay is in sandbox mode with empty keys so no hosted transaction can start. `npm run test:safepay` uses mocked requests. The local inbox directory is reserved for the email worker in Task 16. No provider is contacted.
- These protections apply to the two shop commands only. Ordinary `npm run dev`, Prisma commands and other scripts can still use the original configuration. Never run the normal seed command to prepare this shop.

### Other environments

| Goal | Database | Files |
| --- | --- | --- |
| Explore safely | New local Postgres database | Local objects in a separate checkout |
| Reopen the original installation | Original PostgreSQL cluster in `.data/pg` | Existing `.data/storage` |
| Inspect the last connected app | Neon production | Private BAAQI B2 bucket |

**On the original machine, assume production is selected until verified.** Keep both URLs on the same database and branch. Check storage separately. A local database can still write to a remote bucket.

## Set up a fresh development copy

Use a separate, clean checkout. This procedure is for a new database and an empty storage directory. Do not run it over the setup machine's existing environment.

1. Check the working tree and create a local settings file. Stop if any existing environment file or local data needs to be preserved.

   ```powershell
   git status --short --branch
   Get-ChildItem -Force -Name .env*
   if (Test-Path .env) { throw 'Existing .env found' }
   Copy-Item -LiteralPath .env.example -Destination .env
   npm ci
   ```

2. Set a unique `SESSION_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`. Select `STORAGE_DRIVER=local`. Use synthetic payment instructions. Generate a private session secret locally and keep the output out of chat and logs.

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
   ```

3. In the first terminal, start the embedded database. Skip this step if you already have a separate development PostgreSQL instance.

   ```powershell
   npm run db:local
   ```

   The [local launcher](../scripts/local-pg.ts) creates a persistent cluster under `.data/pg` and uses port 5433 by default. Leave this terminal open. Its output includes a local connection string. Keep it private.

4. Set both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to that same local URL. The example file uses a different port. Run the target check below in a second terminal before any writes.

5. **Only for the new, empty development database**, apply the migration and load the bundled example catalog. The seed also creates an admin and writes media to the selected storage driver.

   ```powershell
   npm run db:migrate
   npm run db:seed
   npm run dev -- --hostname 127.0.0.1 --port 3000
   ```

6. Open [Studio](http://127.0.0.1:3000/studio) and [Admin](http://127.0.0.1:3000/admin/login). Confirm the database-backed frame list and image requests. Use the [smoke test](OPERATIONS.md) to verify writes.

## Check the target before writes

Next.js loads shell values before environment files. Mode-specific overrides and `.env.local` can mask `.env`. The [seed loader](../scripts/load-env.ts) reads `.env.local` before `.env`. Prisma CLI commands can read `.env` independently. Use a single `.env` per checkout and avoid conflicting shell values.

List the files and shell variable **names** first. Resolve unexpected overrides before proceeding.

```powershell
Get-ChildItem -Force -Name .env*
Get-ChildItem Env: | Where-Object Name -Match '^(DATABASE_URL|DATABASE_URL_UNPOOLED|STORAGE_DRIVER|R2_BUCKET|B2_BUCKET)$' | Select-Object Name
```

With a single active `.env`, this read-only check prints the destination and storage mode without printing credentials. It does not connect to a database.

```powershell
node --env-file=.env -e "for (const key of ['DATABASE_URL','DATABASE_URL_UNPOOLED']) { const u = new URL(process.env[key]); console.log(key, u.host, u.pathname) } console.log('Storage:', process.env.STORAGE_DRIVER || 'auto-detect')"
```

For isolated development, expect both URLs to use your local host, port and database. For Neon, compare the project and branch against the Neon dashboard. The app URL typically includes `-pooler` in the hostname. The migration URL should point directly to the same endpoint. Stop if one points to production and the other points elsewhere.

## Reopen an existing installation

- **Neon and B2** — Keep the existing `.env` and bucket settings. Do not repeat initialization, migration or seeding for a normal start. Run the target check, then start the app. Use a separate checkout with isolated settings for experiments.
- **Original local database** — Confirm `.data/pg` exists. If the local server is already running, reuse it. Otherwise set `$env:LOCAL_PG_REUSE = '1'` in the database terminal before `npm run db:local`. Obtain the local URL from the protected pre-Neon settings. Set both URLs in an isolated development environment. Preserve the existing Neon settings. Do not apply the initial migration blindly to a database previously created with `db:push`.
- **New machine** — Git omits credentials and media. Get authorized connection settings privately and restore the matching storage tree. Do not run a seed to replace missing media on an existing database.

## Environment reference

Use the [template](../.env.example) for names and example values. Replace all placeholders before any public use.

| Setting | Behavior |
| --- | --- |
| `DATABASE_URL` | Prisma runtime connection, pooled on Neon. |
| `DATABASE_URL_UNPOOLED` | Direct Prisma migration connection. Set it even for local development. |
| `SESSION_SECRET` | Signs admin sessions and artwork previews. Production requires at least 16 characters. Use a long random value. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Bootstrap the first admin. Existing users authenticate against the stored password hash. |
| `SEED_RESET_ADMIN` | Setting this to `1` resets the matching password during a full seed. Leave unset for normal use. |
| `STORAGE_DRIVER`, `LOCAL_STORAGE_DIR` | Select `local`, `b2` or `r2`. The local path defaults to `.data/storage`. B2 needs explicit selection. |
| `B2_BUCKET`, `B2_REGION` | Dedicated private BAAQI bucket and region from its S3 endpoint. The Neon region is unrelated. |
| `B2_KEY_ID`, `B2_APPLICATION_KEY` | Bucket-restricted Backblaze keyID and applicationKey. Never use Yarrow's key. |
| `B2_ENDPOINT` | Optional. The client derives HTTPS from the region. If set, use the matching Backblaze S3 endpoint without a bucket path. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | All four enable R2 automatically unless the driver is forced. |
| `R2_REGION`, `R2_ENDPOINT`, `R2_PUBLIC_BASE_URL` | Optional region and endpoint overrides and public catalog asset origin. Leave the public origin blank for private storage. |
| `SAFEPAY_*` | Optional [sandbox checkout and webhook configuration](SAFEPAY.md). |
| `RAAST_ID`, `RAAST_ACCOUNT_TITLE`, `RAAST_IBAN`, `BANK_NAME`, `PAYMENT_INSTRUCTIONS` | Buyer-visible manual transfer instructions. |
| `SHIPPING_LAHORE_PKR`, `SHIPPING_NATIONWIDE_PKR` | Nonnegative delivery amounts in PKR. Defaults are 450 and 850. |
| `LOCAL_PG_PORT`, `LOCAL_PG_REUSE` | Embedded database launcher only. Set reuse to `1` for an existing cluster. |
| `NEXT_PUBLIC_SITE_URL` | Reserved public setting in the template. Treat all `NEXT_PUBLIC_*` values as public. |
| `NEON_BRANCH`, `NEON_BRANCH_ID`, `NEON_FUNCTION_HOST_SUFFIX` | CLI metadata. The two database URLs determine Prisma connectivity. |

## Build and check the app

Stop the development server first. Run checks separately and inspect each exit code. This project has no general `npm test` script.

```powershell
npm run typecheck
npm run lint
npm run build
npm run start -- --hostname 127.0.0.1 --port 3187
```

Open [the production build](http://127.0.0.1:3187/studio). Stop with Ctrl+C. Rebuild after code or build-time configuration changes. See [package scripts](../package.json) for exact commands.

| Database command | Use |
| --- | --- |
| `npm run db:generate` | Refresh Prisma Client after schema edits. Also runs on install. |
| `npm run db:migrate` | Apply pending committed migrations to the direct target. |
| `npm run db:push` | Synchronize a disposable schema without recording a migration. Avoid on shared databases. |
| `npm run db:seed` | Populate defaults. Can update prices and overwrite assets. |
| `npm run db:studio` | Open Prisma Studio. It can edit the connected database. |
| `npm run db:local` | Start the embedded server. This does not change the application's database URLs. |
