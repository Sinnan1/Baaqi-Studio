CREATE TABLE "YarrowArtwork" (
  "id" TEXT PRIMARY KEY,
  "reference" TEXT NOT NULL UNIQUE,
  "key" TEXT NOT NULL UNIQUE,
  "width" INTEGER NOT NULL,
  "height" INTEGER NOT NULL,
  "bytes" INTEGER NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'STAGING',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "reservedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "YarrowArtwork_state_expiresAt_idx" ON "YarrowArtwork"("state","expiresAt");
