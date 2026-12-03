ALTER TABLE "Store"
  ADD COLUMN IF NOT EXISTS "referredById" TEXT,
  ADD COLUMN IF NOT EXISTS "referredAt" TIMESTAMP(3);

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "partnerCommissionXOF" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "refundedXOF" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "PartnerCommission" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "storeId" TEXT NOT NULL,
  "referrerUserId" TEXT NOT NULL,
  "platformAmountXOF" INTEGER NOT NULL,
  "referrerAmountXOF" INTEGER NOT NULL,
  "sellerAmountXOF" INTEGER NOT NULL,
  "originalTotalXOF" INTEGER NOT NULL,
  "refundedAmountXOF" INTEGER NOT NULL DEFAULT 0,
  "remainingAmountXOF" INTEGER NOT NULL,
  "ratePercent" INTEGER NOT NULL DEFAULT 2,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "paidAmountXOF" INTEGER NOT NULL DEFAULT 0,
  "validatedAt" TIMESTAMP(3),
  "availableAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PartnerCommission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PartnerCommission_orderId_key" ON "PartnerCommission"("orderId");
CREATE INDEX IF NOT EXISTS "PartnerCommission_referrerUserId_status_createdAt_idx"
  ON "PartnerCommission"("referrerUserId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "PartnerCommission_storeId_status_createdAt_idx"
  ON "PartnerCommission"("storeId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Store_referredById_idx" ON "Store"("referredById");

ALTER TABLE "Store"
  ADD CONSTRAINT "Store_referredById_fkey"
  FOREIGN KEY ("referredById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PartnerCommission"
  ADD CONSTRAINT "PartnerCommission_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "PartnerCommission_storeId_fkey"
  FOREIGN KEY ("storeId") REFERENCES "Store"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "PartnerCommission_referrerUserId_fkey"
  FOREIGN KEY ("referrerUserId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
