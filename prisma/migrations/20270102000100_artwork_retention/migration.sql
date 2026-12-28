-- Set the default separately so legacy artwork remains unexpired.
ALTER TABLE "UploadedArtwork"
  ADD COLUMN "thumbKey" TEXT,
  ADD COLUMN "transferId" TEXT,
  ADD COLUMN "expiresAt" TIMESTAMP(3);

ALTER TABLE "UploadedArtwork" ALTER COLUMN "expiresAt"
  SET DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text) + '72:00:00'::interval);

CREATE UNIQUE INDEX "UploadedArtwork_transferId_key" ON "UploadedArtwork"("transferId");
CREATE INDEX "UploadedArtwork_expiresAt_idx" ON "UploadedArtwork"("expiresAt");
