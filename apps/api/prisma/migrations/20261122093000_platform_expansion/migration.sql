-- safe-migration: Platform expansion with in-migration backfills for Order.sellerId, LogisticsPartner -> LogisticsProviderProfile, and Product.category -> Category.id before dropping legacy columns/tables

-- ============================================================================
-- 1. ENUMS
-- ============================================================================

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'BLACKLISTED');

-- CreateEnum
CREATE TYPE "TrustLevel" AS ENUM ('NEW', 'VERIFIED', 'TRUSTED');

-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('DIRECT', 'BID');

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('ORDER', 'SUBSCRIPTION');

-- CreateEnum
CREATE TYPE "RequirementStatus" AS ENUM ('PENDING_REVIEW', 'OPEN', 'AWARDED', 'EXPIRED', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BidStatus" AS ENUM ('SUBMITTED', 'WITHDRAWN', 'REJECTED', 'ACCEPTED', 'NOT_SELECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MediaModerationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING_PAYMENT', 'ACTIVE', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "UnlockSource" AS ENUM ('LISTING', 'REQUIREMENT', 'BID', 'PROFILE');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'ACCEPTED', 'DECLINED', 'REPLACED');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'LOGISTICS';

-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'PREPARING';
ALTER TYPE "OrderStatus" ADD VALUE 'READY_FOR_PICKUP';
ALTER TYPE "OrderStatus" ADD VALUE 'COMPLETED';
ALTER TYPE "OrderStatus" ADD VALUE 'DISPUTED';

-- ============================================================================
-- 2. NEW TABLES
-- ============================================================================

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeasureUnit" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MeasureUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleType" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "VehicleType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSetting" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "valueJson" JSONB NOT NULL,
    "description" TEXT,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessCategory" (
    "businessProfileId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,

    CONSTRAINT "BusinessCategory_pkey" PRIMARY KEY ("businessProfileId","categoryId")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSizeBytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "moderationStatus" "MediaModerationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "productId" TEXT,
    "requirementId" TEXT,
    "bidId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Requirement" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitId" TEXT NOT NULL,
    "isRecurring" BOOLEAN NOT NULL DEFAULT false,
    "destinationCountryId" TEXT NOT NULL,
    "destinationCity" TEXT NOT NULL,
    "deliveryPort" TEXT,
    "targetBudgetMinor" BIGINT,
    "budgetCurrencyId" TEXT,
    "status" "RequirementStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "renewedAt" TIMESTAMP(3),
    "renewalCount" INTEGER NOT NULL DEFAULT 0,
    "lastExpiryWarningDay" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Requirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bid" (
    "id" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "businessProfileId" TEXT NOT NULL,
    "unitPriceMinor" BIGINT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "totalMinor" BIGINT NOT NULL,
    "currencyId" TEXT NOT NULL,
    "leadTimeDays" INTEGER NOT NULL,
    "note" TEXT,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "status" "BidStatus" NOT NULL DEFAULT 'SUBMITTED',
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bid_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionPlan" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "role" "Role",
    "priceMinor" BIGINT NOT NULL,
    "currencyId" TEXT NOT NULL,
    "durationDays" INTEGER,
    "contactQuota" INTEGER,
    "dailyUnlockWarnAt" INTEGER,
    "dailyUnlockMonitorAt" INTEGER,
    "dailyUnlockBlockAt" INTEGER,
    "searchBoost" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "priceMinorSnapshot" BIGINT NOT NULL,
    "currencyId" TEXT NOT NULL,
    "durationDaysSnapshot" INTEGER,
    "contactQuotaSnapshot" INTEGER,
    "dailyUnlockWarnAtSnapshot" INTEGER,
    "dailyUnlockMonitorAtSnapshot" INTEGER,
    "dailyUnlockBlockAtSnapshot" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactUnlock" (
    "id" TEXT NOT NULL,
    "unlockerId" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "sourceType" "UnlockSource" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactUnlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogisticsProviderProfile" (
    "id" TEXT NOT NULL,
    "businessProfileId" TEXT,
    "name" TEXT NOT NULL,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "notes" TEXT,
    "isAdminCurated" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LogisticsProviderProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogisticsCorridor" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "originCountryId" TEXT NOT NULL,
    "destinationCountryId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "LogisticsCorridor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FleetEntry" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "vehicleTypeId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "maxPayloadKg" INTEGER NOT NULL,

    CONSTRAINT "FleetEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShipmentAssignment" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "assignedById" TEXT NOT NULL,
    "assignedByRole" "Role" NOT NULL,
    "wasSuggested" BOOLEAN NOT NULL,
    "corridorMatched" BOOLEAN NOT NULL,
    "matchScore" INTEGER,
    "matchDetails" JSONB,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShipmentAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
    "orderId" TEXT,
    "requirementId" TEXT,
    "bidId" TEXT,
    "productId" TEXT,
    "shipmentId" TEXT,
    "reportedUserId" TEXT,
    "assignedAdminId" TEXT,
    "resolution" TEXT,
    "firstResponseDueAt" TIMESTAMP(3) NOT NULL,
    "resolutionDueAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketMessage" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "mediaAssetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "payload" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- ============================================================================
-- 3. EXPAND + BACKFILL Product.category -> Category.id
-- ============================================================================

CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");

ALTER TABLE "Product" ADD COLUMN "categoryId" TEXT;

INSERT INTO "Category" ("id", "slug", "name")
SELECT DISTINCT ON (LOWER(REGEXP_REPLACE(TRIM("category"), '[^a-zA-Z0-9]+', '-', 'g')))
    gen_random_uuid()::text,
    LOWER(REGEXP_REPLACE(TRIM("category"), '[^a-zA-Z0-9]+', '-', 'g')),
    TRIM("category")
FROM "Product"
ORDER BY LOWER(REGEXP_REPLACE(TRIM("category"), '[^a-zA-Z0-9]+', '-', 'g')), TRIM("category") ASC
ON CONFLICT ("slug") DO NOTHING;

UPDATE "Product" p
SET "categoryId" = c."id"
FROM "Category" c
WHERE c."slug" = LOWER(REGEXP_REPLACE(TRIM(p."category"), '[^a-zA-Z0-9]+', '-', 'g'));

ALTER TABLE "Product" ALTER COLUMN "categoryId" SET NOT NULL;

DROP INDEX "Product_category_idx";

ALTER TABLE "Product" DROP COLUMN "category";

-- ============================================================================
-- 4. EXPAND + BACKFILL Order.sellerId
-- ============================================================================

ALTER TABLE "Order" ADD COLUMN "bidId" TEXT,
ADD COLUMN "cancelReason" TEXT,
ADD COLUMN "cancelledByRole" "Role",
ADD COLUMN "requirementId" TEXT,
ADD COLUMN "sellerId" TEXT,
ADD COLUMN "source" "OrderSource" NOT NULL DEFAULT 'DIRECT';

UPDATE "Order" o
SET "sellerId" = sub."businessProfileId"
FROM (
    SELECT DISTINCT ON (oi."orderId")
        oi."orderId",
        p."businessProfileId"
    FROM "OrderItem" oi
    INNER JOIN "Product" p ON p."id" = oi."productId"
    ORDER BY oi."orderId", oi."id" ASC
) sub
WHERE o."id" = sub."orderId"
  AND o."sellerId" IS NULL;

-- ============================================================================
-- 5. MIGRATE LogisticsPartner -> LogisticsProviderProfile & Shipment.providerId
-- ============================================================================

CREATE UNIQUE INDEX "LogisticsCorridor_providerId_originCountryId_destinationCou_key" ON "LogisticsCorridor"("providerId", "originCountryId", "destinationCountryId");

INSERT INTO "LogisticsProviderProfile" (
    "id",
    "businessProfileId",
    "name",
    "contactEmail",
    "contactPhone",
    "notes",
    "isAdminCurated",
    "isActive",
    "createdAt",
    "updatedAt"
)
SELECT
    lp."id",
    NULL,
    lp."name",
    lp."contactEmail",
    lp."contactPhone",
    lp."notes",
    true,
    lp."isActive",
    lp."createdAt",
    CURRENT_TIMESTAMP
FROM "LogisticsPartner" lp
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "LogisticsCorridor" (
    "id",
    "providerId",
    "originCountryId",
    "destinationCountryId",
    "isActive"
)
SELECT
    gen_random_uuid()::text,
    lp."id",
    orig."id",
    dest."id",
    true
FROM "LogisticsPartner" lp
CROSS JOIN LATERAL unnest(lp."countryCoverage") AS orig_code(code)
CROSS JOIN LATERAL unnest(lp."countryCoverage") AS dest_code(code)
INNER JOIN "Country" orig ON orig."isoCode" = orig_code.code
INNER JOIN "Country" dest ON dest."isoCode" = dest_code.code
WHERE orig."id" <> dest."id"
ON CONFLICT ("providerId", "originCountryId", "destinationCountryId") DO NOTHING;

ALTER TABLE "Shipment" ADD COLUMN "assignmentDueAt" TIMESTAMP(3),
ADD COLUMN "providerId" TEXT;

UPDATE "Shipment"
SET "providerId" = "logisticsPartnerId"
WHERE "logisticsPartnerId" IS NOT NULL;

ALTER TABLE "Shipment" DROP CONSTRAINT "Shipment_logisticsPartnerId_fkey";

ALTER TABLE "Shipment" DROP COLUMN "logisticsPartnerId";

DROP TABLE "LogisticsPartner";

-- ============================================================================
-- 6. ALTER REMAINING EXISTING TABLES
-- ============================================================================

-- AlterTable
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN "phone" TEXT,
ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3),
ADD COLUMN "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN "trustLevel" "TrustLevel" NOT NULL DEFAULT 'NEW';

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "purpose" "PaymentPurpose" NOT NULL DEFAULT 'ORDER',
ADD COLUMN "subscriptionId" TEXT,
ALTER COLUMN "orderId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "ShipmentEvent" ADD COLUMN "actorRole" "Role";

-- ============================================================================
-- 7. INDEXES, UNIQUE CONSTRAINTS & FOREIGN KEYS
-- ============================================================================

-- CreateIndex
CREATE UNIQUE INDEX "MeasureUnit_code_key" ON "MeasureUnit"("code");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleType_code_key" ON "VehicleType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSetting_key_key" ON "PlatformSetting"("key");

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_objectKey_key" ON "MediaAsset"("objectKey");

-- CreateIndex
CREATE INDEX "MediaAsset_ownerId_idx" ON "MediaAsset"("ownerId");

-- CreateIndex
CREATE INDEX "MediaAsset_moderationStatus_idx" ON "MediaAsset"("moderationStatus");

-- CreateIndex
CREATE INDEX "MediaAsset_productId_sortOrder_idx" ON "MediaAsset"("productId", "sortOrder");

-- CreateIndex
CREATE INDEX "MediaAsset_requirementId_sortOrder_idx" ON "MediaAsset"("requirementId", "sortOrder");

-- CreateIndex
CREATE INDEX "MediaAsset_bidId_sortOrder_idx" ON "MediaAsset"("bidId", "sortOrder");

-- CreateIndex
CREATE INDEX "Requirement_status_createdAt_idx" ON "Requirement"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Requirement_status_expiresAt_idx" ON "Requirement"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "Requirement_categoryId_status_idx" ON "Requirement"("categoryId", "status");

-- CreateIndex
CREATE INDEX "Requirement_buyerId_idx" ON "Requirement"("buyerId");

-- CreateIndex
CREATE INDEX "Bid_requirementId_status_idx" ON "Bid"("requirementId", "status");

-- CreateIndex
CREATE INDEX "Bid_businessProfileId_status_idx" ON "Bid"("businessProfileId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Bid_requirementId_businessProfileId_key" ON "Bid"("requirementId", "businessProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionPlan_code_key" ON "SubscriptionPlan"("code");

-- CreateIndex
CREATE INDEX "Subscription_userId_status_idx" ON "Subscription"("userId", "status");

-- CreateIndex
CREATE INDEX "Subscription_endsAt_idx" ON "Subscription"("endsAt");

-- CreateIndex
CREATE INDEX "ContactUnlock_subscriptionId_idx" ON "ContactUnlock"("subscriptionId");

-- CreateIndex
CREATE INDEX "ContactUnlock_unlockerId_createdAt_idx" ON "ContactUnlock"("unlockerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ContactUnlock_unlockerId_targetUserId_key" ON "ContactUnlock"("unlockerId", "targetUserId");

-- CreateIndex
CREATE UNIQUE INDEX "LogisticsProviderProfile_businessProfileId_key" ON "LogisticsProviderProfile"("businessProfileId");

-- CreateIndex
CREATE INDEX "LogisticsCorridor_originCountryId_destinationCountryId_idx" ON "LogisticsCorridor"("originCountryId", "destinationCountryId");

-- CreateIndex
CREATE UNIQUE INDEX "FleetEntry_providerId_vehicleTypeId_key" ON "FleetEntry"("providerId", "vehicleTypeId");

-- CreateIndex
CREATE INDEX "ShipmentAssignment_shipmentId_status_idx" ON "ShipmentAssignment"("shipmentId", "status");

-- CreateIndex
CREATE INDEX "ShipmentAssignment_providerId_status_idx" ON "ShipmentAssignment"("providerId", "status");

-- CreateIndex
CREATE INDEX "SupportTicket_status_createdAt_idx" ON "SupportTicket"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SupportTicket_orderId_idx" ON "SupportTicket"("orderId");

-- CreateIndex
CREATE INDEX "SupportTicket_requirementId_idx" ON "SupportTicket"("requirementId");

-- CreateIndex
CREATE INDEX "SupportTicket_bidId_idx" ON "SupportTicket"("bidId");

-- CreateIndex
CREATE INDEX "SupportTicket_productId_idx" ON "SupportTicket"("productId");

-- CreateIndex
CREATE INDEX "SupportTicket_shipmentId_idx" ON "SupportTicket"("shipmentId");

-- CreateIndex
CREATE INDEX "SupportTicket_reportedUserId_idx" ON "SupportTicket"("reportedUserId");

-- CreateIndex
CREATE INDEX "TicketMessage_ticketId_createdAt_idx" ON "TicketMessage"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "User_role_status_idx" ON "User"("role", "status");

-- CreateIndex
CREATE INDEX "Product_categoryId_idx" ON "Product"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_bidId_key" ON "Order"("bidId");

-- CreateIndex
CREATE INDEX "Order_sellerId_idx" ON "Order"("sellerId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_subscriptionId_key" ON "Payment"("subscriptionId");

-- AddForeignKey
ALTER TABLE "BusinessCategory" ADD CONSTRAINT "BusinessCategory_businessProfileId_fkey" FOREIGN KEY ("businessProfileId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessCategory" ADD CONSTRAINT "BusinessCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_bidId_fkey" FOREIGN KEY ("bidId") REFERENCES "Bid"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "MeasureUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_destinationCountryId_fkey" FOREIGN KEY ("destinationCountryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_budgetCurrencyId_fkey" FOREIGN KEY ("budgetCurrencyId") REFERENCES "Currency"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_businessProfileId_fkey" FOREIGN KEY ("businessProfileId") REFERENCES "BusinessProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "Currency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "BusinessProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_bidId_fkey" FOREIGN KEY ("bidId") REFERENCES "Bid"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionPlan" ADD CONSTRAINT "SubscriptionPlan_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "Currency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SubscriptionPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "Currency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactUnlock" ADD CONSTRAINT "ContactUnlock_unlockerId_fkey" FOREIGN KEY ("unlockerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactUnlock" ADD CONSTRAINT "ContactUnlock_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactUnlock" ADD CONSTRAINT "ContactUnlock_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsProviderProfile" ADD CONSTRAINT "LogisticsProviderProfile_businessProfileId_fkey" FOREIGN KEY ("businessProfileId") REFERENCES "BusinessProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsCorridor" ADD CONSTRAINT "LogisticsCorridor_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "LogisticsProviderProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsCorridor" ADD CONSTRAINT "LogisticsCorridor_originCountryId_fkey" FOREIGN KEY ("originCountryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsCorridor" ADD CONSTRAINT "LogisticsCorridor_destinationCountryId_fkey" FOREIGN KEY ("destinationCountryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FleetEntry" ADD CONSTRAINT "FleetEntry_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "LogisticsProviderProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FleetEntry" ADD CONSTRAINT "FleetEntry_vehicleTypeId_fkey" FOREIGN KEY ("vehicleTypeId") REFERENCES "VehicleType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "LogisticsProviderProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentAssignment" ADD CONSTRAINT "ShipmentAssignment_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentAssignment" ADD CONSTRAINT "ShipmentAssignment_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "LogisticsProviderProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_bidId_fkey" FOREIGN KEY ("bidId") REFERENCES "Bid"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketMessage" ADD CONSTRAINT "TicketMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketMessage" ADD CONSTRAINT "TicketMessage_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================================
-- 8. RAW SQL CHECK CONSTRAINTS
-- ============================================================================

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_order_or_subscription_chk" CHECK (("orderId" IS NOT NULL) <> ("subscriptionId" IS NOT NULL));

ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_single_parent_chk" CHECK (num_nonnulls("productId", "requirementId", "bidId") <= 1);

ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_target_required_chk" CHECK (num_nonnulls("orderId", "requirementId", "bidId", "productId", "shipmentId", "reportedUserId") >= 1);
