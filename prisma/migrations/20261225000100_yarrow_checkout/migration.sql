ALTER TABLE "Order"
  ADD COLUMN "partnerCheckoutHash" TEXT,
  ADD COLUMN "partnerQuoteHash" TEXT,
  ADD COLUMN "reviewRequired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "confirmationQueuedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "Order_partnerCheckoutHash_key" ON "Order"("partnerCheckoutHash");
