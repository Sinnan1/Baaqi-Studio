ALTER TABLE "OrderItem"
  ADD COLUMN "reviewedAt" TIMESTAMP(3),
  ADD COLUMN "reviewedBy" TEXT,
  ADD COLUMN "framesRequestedAt" TIMESTAMP(3),
  ADD COLUMN "framesReceivedAt" TIMESTAMP(3),
  ADD COLUMN "printedAt" TIMESTAMP(3);
