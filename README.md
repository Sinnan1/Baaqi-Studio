# BAAQI

[Safepay sandbox setup and tests](docs/SAFEPAY.md) cover hosted cards, Raast QR and automatic verification. Manual transfers remain the default.

BAAQI is a custom frame storefront and studio dashboard. Customers can preview a photo, select a frame and size, place an order, submit payment proof and track fulfilment. Staff manage the catalog, verify transfers and update order status.

**Local app, live services.** The original checkout connects to **production** Neon in Singapore and a private [Backblaze B2 bucket](docs/OPERATIONS.md#connect-backblaze-b2). All 28 catalog files were copied and verified. Use isolated settings for experiments. The Yarrow pilot is implemented through Phase 6 on separate branches. Public deployment remains pending.

## Start here

| Goal | Read |
| --- | --- |
| Pick up where work stopped | [Handoff, verified results and pending decisions](docs/HANDOFF.md) |
| Continue Wall Sets | [Completed features, verification and remaining guide work](docs/WALL_SETS.md) |
| Run the app without touching production | [Local setup and environment reference](docs/SETUP.md) |
| Understand the application and its endpoints | [Architecture and API](docs/ARCHITECTURE.md) |
| Manage orders, test, back up or recover data | [Operations and recovery](docs/OPERATIONS.md) |
| Resume the wedding gallery pilot | [Yarrow implementation record and Phase 7 TODO](docs/YARROW_PROGRESS.md) |

## Run a local preview

Use Node.js 22 and npm. The commands below assume you have already [selected and checked the database and storage](docs/SETUP.md). On a fresh clone, follow that guide first.

```powershell
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Open the [studio](http://127.0.0.1:3000/studio) or [admin login](http://127.0.0.1:3000/admin/login). Stop the server with Ctrl+C. Starting the server locally does **not** isolate data. Uploads, admin edits and orders write to the configured services.

**Do not run the seed against the existing catalog.** It can replace prices and media. The original local data and the hosted database are separate copies.

## Repository map

- [App routes](src/app) and [components](src/components) contain the Next.js 16 App Router storefront and admin UI.
- [Server and client libraries](src/lib) handle Prisma 6, storage, Sharp image processing, authentication and checkout.
- [Prisma schema](prisma/schema.prisma), [migration history](prisma/migrations), [seed](prisma/seed.ts) and [Neon config](neon.ts) define database setup.
- [Environment template](.env.example) documents settings. The live values and local artwork stay outside Git.
- [Project instructions](AGENTS.md) point developers to the bundled Next.js guides. [Earlier phase plan](docs/PHASED_PLAN.md) records the design backlog.

The npm package name is `frame-atelier`. Use npm and the checked-in lockfile for this repository.
