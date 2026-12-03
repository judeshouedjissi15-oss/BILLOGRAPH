ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "trackingCode" TEXT,
  ADD COLUMN IF NOT EXISTS "trackingCarrier" TEXT,
  ADD COLUMN IF NOT EXISTS "trackingUrl" TEXT;

ALTER TABLE "PlatformSettings"
  ADD COLUMN IF NOT EXISTS "partnerCommissionPercent" INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS "partnerMinWithdrawalXOF" INTEGER NOT NULL DEFAULT 30000;

CREATE TABLE IF NOT EXISTS "ProductVariant" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "sku" TEXT,
  "priceDeltaXOF" INTEGER NOT NULL DEFAULT 0,
  "stock" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ProductVariant_productId_idx" ON "ProductVariant"("productId");

ALTER TABLE "ProductVariant"
  ADD CONSTRAINT "ProductVariant_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "PartnerPayoutProfile" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "countryCode" TEXT NOT NULL DEFAULT 'BJ',
  "operator" TEXT NOT NULL,
  "phoneNumber" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PartnerPayoutProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PartnerPayoutProfile_userId_key" ON "PartnerPayoutProfile"("userId");

ALTER TABLE "PartnerPayoutProfile"
  ADD CONSTRAINT "PartnerPayoutProfile_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "PartnerWithdrawal" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "amountXOF" INTEGER NOT NULL,
  "countryCode" TEXT NOT NULL DEFAULT 'BJ',
  "operator" TEXT NOT NULL,
  "phoneNumber" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "providerRef" TEXT,
  "isManual" BOOLEAN NOT NULL DEFAULT false,
  "adminNote" TEXT,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3),
  "processedBy" TEXT,
  CONSTRAINT "PartnerWithdrawal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PartnerWithdrawal_userId_status_requestedAt_idx"
  ON "PartnerWithdrawal"("userId", "status", "requestedAt");
CREATE INDEX IF NOT EXISTS "PartnerWithdrawal_status_requestedAt_idx"
  ON "PartnerWithdrawal"("status", "requestedAt");

ALTER TABLE "PartnerWithdrawal"
  ADD CONSTRAINT "PartnerWithdrawal_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "PartnerWithdrawal_processedBy_fkey"
  FOREIGN KEY ("processedBy") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "PartnerWithdrawalAllocation" (
  "id" TEXT NOT NULL,
  "commissionId" TEXT NOT NULL,
  "withdrawalId" TEXT NOT NULL,
  "amountXOF" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PartnerWithdrawalAllocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PartnerWithdrawalAllocation_commissionId_withdrawalId_key"
  ON "PartnerWithdrawalAllocation"("commissionId", "withdrawalId");
CREATE INDEX IF NOT EXISTS "PartnerWithdrawalAllocation_withdrawalId_idx"
  ON "PartnerWithdrawalAllocation"("withdrawalId");

ALTER TABLE "PartnerWithdrawalAllocation"
  ADD CONSTRAINT "PartnerWithdrawalAllocation_commissionId_fkey"
  FOREIGN KEY ("commissionId") REFERENCES "PartnerCommission"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "PartnerWithdrawalAllocation_withdrawalId_fkey"
  FOREIGN KEY ("withdrawalId") REFERENCES "PartnerWithdrawal"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
