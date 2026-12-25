ALTER TABLE "Order" ADD COLUMN "manualInstructions" JSONB;

CREATE TABLE "StudioSettings" (
  "id" TEXT PRIMARY KEY,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "values" JSONB NOT NULL,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
