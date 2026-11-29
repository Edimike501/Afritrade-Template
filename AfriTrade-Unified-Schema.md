# AfriTrade Connect — Unified Database Template (existing + new)

This document shows the **whole database in one place**: every existing table, the changes to them, and every new table, with how they relate. The full Prisma schema is in section 4.

Legend: **[EXISTING]** unchanged, **[CHANGED]** existing but modified, **[NEW]** added.

---

## 1. Decisions this schema encodes

| Decision | Where it lives |
|---|---|
| No hardcoded values: durations, limits, prices, thresholds are configuration | `PlatformSetting`, `SubscriptionPlan` |
| Free / Basic / Premium are just plan rows (price, duration, total contact quota, daily fair-use warn/block thresholds; null = unlimited) | `SubscriptionPlan`, `Subscription` (snapshots terms at purchase) |
| Contact details only revealed through an unlock (or automatically upon submitting a bid), quota counted per subscription, 3-stage per-plan daily fair-use ladder (warn → admin monitor → auto-block) | `ContactUnlock` (unique per unlocker + target), `SubscriptionPlan.dailyUnlockWarnAt` / `dailyUnlockMonitorAt` / `dailyUnlockBlockAt` |
| Buyers post requirements with photos (up to 5); many sellers bid | `Requirement`, `Bid`, unified `MediaAsset` |
| Requirements stay open 14 days (configurable), send countdown warnings in the final 4 days, and support one-click **Republish / Renew** | `Requirement.expiresAt`, `renewedAt`, `renewalCount`, `lastExpiryWarningDay` |
| Bids expire (5 days to start, from setting); buyer acceptance immediately creates the order (one-way approval) | `Bid.validUntil`, `Order.bidId` (`@unique`) |
| Direct orders have `OrderItem` rows; bid-based orders have zero `OrderItem` rows and reference the accepted `Bid` + `Requirement` | `Order.source`, `Order.bidId`, `Order.requirementId` |
| New/unverified buyers go to admin review; trusted buyers (5+ approved posts, <5 confirmed reports) publish instantly | `User.trustLevel`, `Requirement.status = PENDING_REVIEW` |
| Report a problem opens a ticket linked directly to the Order, Requirement, Bid, Product, Shipment, or User; `reason` stored as `String` backed by a strict constant map in `packages/shared` | `SupportTicket`, `TicketMessage` |
| Standardized reference tables (`Category`, `MeasureUnit`, `VehicleType`) with idempotent deploy pre-seeding (15–20+ categories) and strict code maps in `packages/shared` | `Category`, `MeasureUnit`, `VehicleType` |
| Logistics providers register, list corridors and fleet; seller/admin chooses | `LogisticsProviderProfile`, `LogisticsCorridor`, `FleetEntry`, `ShipmentAssignment` |
| Platform suggests providers; seller may pick someone not suggested; admin picks after the window (48h to start, from setting) | `ShipmentAssignment.wasSuggested`, `Shipment.assignmentDueAt` |
| Seller does seller steps, provider does transport steps, admin views | `ShipmentEvent.actorRole` + transition table in `packages/shared` |
| Order from a requirement keeps your existing order, payment and ledger flow | `Order.source`, `Order.bidId` |

---

## 2. Relationship diagram

```mermaid
erDiagram
    COUNTRY ||--o{ USER : "located in"
    COUNTRY ||--o{ BUSINESS_PROFILE : "based in"
    COUNTRY ||--o{ REQUIREMENT : "destination"
    COUNTRY ||--o{ LOGISTICS_CORRIDOR : "origin / destination"
    CURRENCY ||--o{ PRODUCT : "priced in"
    CURRENCY ||--o{ ORDER : "denominated in"
    CURRENCY ||--o{ BID : "quoted in"
    CURRENCY ||--o{ SUBSCRIPTION_PLAN : "priced in"
    CURRENCY ||--o{ PAYMENT : "paid in"

    USER ||--o| BUSINESS_PROFILE : "has (supplier or logistics)"
    USER ||--o{ REQUIREMENT : "posts (buyer)"
    USER ||--o{ ORDER : "places (buyer)"
    USER ||--o{ SUBSCRIPTION : "holds"
    USER ||--o{ CONTACT_UNLOCK : "unlocks"
    USER ||--o{ CONTACT_UNLOCK : "is unlocked"
    USER ||--o{ MEDIA_ASSET : "uploads"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ SUPPORT_TICKET : "reports"
    USER ||--o{ SUPPORT_TICKET : "reported in"

    BUSINESS_PROFILE ||--o{ KYB_DOCUMENT : "attaches"
    BUSINESS_PROFILE ||--o{ PRODUCT : "lists"
    BUSINESS_PROFILE ||--o{ BID : "submits"
    BUSINESS_PROFILE ||--o{ ORDER : "sells (seller)"
    BUSINESS_PROFILE ||--o{ BUSINESS_CATEGORY : "sells in"
    BUSINESS_PROFILE ||--o| LOGISTICS_PROVIDER_PROFILE : "is (logistics)"
    CATEGORY ||--o{ BUSINESS_CATEGORY : "tagged"
    CATEGORY ||--o{ PRODUCT : "classifies"
    CATEGORY ||--o{ REQUIREMENT : "classifies"
    MEASURE_UNIT ||--o{ REQUIREMENT : "measured in"

    PRODUCT ||--o{ MEDIA_ASSET : "shown with"
    REQUIREMENT ||--o{ MEDIA_ASSET : "shown with"
    BID ||--o{ MEDIA_ASSET : "shown with"

    REQUIREMENT ||--o{ BID : "receives"
    BID ||--o| ORDER : "becomes"
    REQUIREMENT ||--o{ ORDER : "originates"
    PRODUCT ||--o{ ORDER_ITEM : "ordered as"
    ORDER ||--o{ ORDER_ITEM : "contains (direct only)"
    ORDER ||--o| PAYMENT : "paid via"
    ORDER ||--|| SHIPMENT : "fulfilled via"

    SUBSCRIPTION_PLAN ||--o{ SUBSCRIPTION : "instantiated as"
    SUBSCRIPTION ||--o| PAYMENT : "paid via"
    SUBSCRIPTION ||--o{ CONTACT_UNLOCK : "spent on"
    PAYMENT ||--o{ PAYMENT_LEDGER_ENTRY : "recorded in"

    LOGISTICS_PROVIDER_PROFILE ||--o{ LOGISTICS_CORRIDOR : "runs"
    LOGISTICS_PROVIDER_PROFILE ||--o{ FLEET_ENTRY : "owns"
    VEHICLE_TYPE ||--o{ FLEET_ENTRY : "type of"
    LOGISTICS_PROVIDER_PROFILE ||--o{ SHIPMENT : "carries"
    SHIPMENT ||--o{ SHIPMENT_ASSIGNMENT : "assigned via"
    LOGISTICS_PROVIDER_PROFILE ||--o{ SHIPMENT_ASSIGNMENT : "chosen in"
    SHIPMENT ||--o{ SHIPMENT_EVENT : "history"

    PRODUCT ||--o{ SUPPORT_TICKET : "flagged in"
    REQUIREMENT ||--o{ SUPPORT_TICKET : "flagged in"
    BID ||--o{ SUPPORT_TICKET : "flagged in"
    ORDER ||--o{ SUPPORT_TICKET : "flagged in"
    SHIPMENT ||--o{ SUPPORT_TICKET : "flagged in"
    SUPPORT_TICKET ||--o{ TICKET_MESSAGE : "thread"
```

---

## 3. Table index

| Table | Status | Purpose |
|---|---|---|
| Country, Currency, ExchangeRate | EXISTING / CHANGED (back-relations only) | Reference data |
| Category, MeasureUnit, VehicleType | NEW | Reference data; idempotently pre-seeded (15–20+ categories) & backed by strict constant maps in `packages/shared` |
| PlatformSetting | NEW | All durations, limits, thresholds (typed `key` + `valueJson`) |
| User | CHANGED | + status, trustLevel, emailVerifiedAt, phoneVerifiedAt, phone; role LOGISTICS |
| BusinessProfile | CHANGED | Now also used by logistics providers; + categories, bids, ordersSold |
| BusinessCategory | NEW | Categories a seller sells in (alert matching, Fair Use checks) |
| KybDocument | EXISTING | Private KYB files |
| MediaAsset | NEW | Single unified image table for products, requirements, bids, and ticket evidence (nullable typed FKs + `sortOrder`) |
| Product | CHANGED | Clean-slate `categoryId` + `category` relation (legacy `category` text column dropped), `images` (direct relation to `MediaAsset`) |
| Requirement | NEW | Buyer requests with photos, expiry warnings, and renew/republish support |
| Bid | NEW | Seller bids on requirements (with optional photos) |
| Order, OrderItem | CHANGED | + source, seller, requirement/bid links; `OrderItem` used for `DIRECT` orders only (`BID` orders have 0 items) |
| Payment | CHANGED | Pays an order OR a subscription |
| PaymentLedgerEntry | EXISTING | Append-only money ledger |
| SubscriptionPlan, Subscription | NEW | Data-driven plans and purchases |
| ContactUnlock | NEW | Append-only unlock ledger |
| LogisticsProviderProfile, LogisticsCorridor, FleetEntry | NEW | Self-registered providers, routes, fleet |
| Shipment, ShipmentAssignment, ShipmentEvent | CHANGED / NEW / CHANGED | Provider assignment trail and actor history |
| SupportTicket, TicketMessage | NEW | Report & dispute handling with explicit FKs (`orderId`, `requirementId`, `bidId`, `productId`, `shipmentId`, `reportedUserId`) and `String` reason validated via strict code map |
| Notification | NEW | In-app notifications (including requirement expiry countdown warnings) |
| AdminAuditLog, VerificationAccessLog | EXISTING | Audit |
| LogisticsPartner (old) | REMOVED | Replaced by `LogisticsProviderProfile`; migrate rows with `isAdminCurated = true` |

---

## 4. Full Prisma schema

```prisma
// =============================================================================
// AfriTrade Connect — PROPOSED UNIFIED SCHEMA (existing + new)
// Legend:  [EXISTING] unchanged | [CHANGED] existing, modified | [NEW] added
// Nothing time/limit/price related is hardcoded: see PlatformSetting + SubscriptionPlan.
// Money in NEW tables = BigInt minor units (RULES §1). Existing Decimal(14,2) columns
// are left as-is for now (see section 8, "Money consistency").
// =============================================================================

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
}

// ----------------------------------------------------------------------------
// ENUMS (kept small & stable; extensible lists like ticket reasons, units,
// and vehicle types use String in DB + strict constant maps in packages/shared)
// ----------------------------------------------------------------------------

enum Role {                       // [CHANGED] + LOGISTICS
  BUYER
  SUPPLIER
  LOGISTICS
  ADMIN
}

enum AccountStatus {              // [NEW]
  ACTIVE
  SUSPENDED
  BLACKLISTED
}

enum TrustLevel {                 // [NEW] drives photo/requirement moderation
  NEW                             // every post goes to admin review
  VERIFIED                        // email + phone verified, still reviewed
  TRUSTED                         // posts publish instantly (thresholds in PlatformSetting)
}

enum KybStatus {                  // [EXISTING]
  NOT_SUBMITTED
  PENDING
  APPROVED
  REJECTED
}

enum KybDocumentType {            // [EXISTING]
  CERTIFICATE_OF_INCORPORATION
  TAX_CLEARANCE_CERTIFICATE
  DIRECTOR_ID
  PROOF_OF_ADDRESS
  OTHER
}

enum OrderStatus {                // [CHANGED] + seller/logistics/dispute states (one-way bid approval)
  ORDER_PLACED
  PAYMENT_PENDING
  PAYMENT_CONFIRMED
  PREPARING                       // seller
  READY_FOR_PICKUP                // seller
  LOGISTICS_ASSIGNED
  PICKED_UP                       // logistics provider
  IN_TRANSIT                      // logistics provider
  CUSTOMS                         // logistics provider
  DELIVERED                       // logistics provider
  COMPLETED                       // buyer confirms receipt (or auto after config window)
  CANCELLED
  DISPUTED
}

enum OrderSource {                // [NEW]
  DIRECT                          // buyer ordered a listed product (uses OrderItem[])
  BID                             // created from an accepted bid (no OrderItem rows)
}

enum PaymentProviderType {        // [EXISTING]
  MOCK
  PAYSTACK
}

enum PaymentStatus {              // [EXISTING]
  PENDING
  SUCCESS
  FAILED
}

enum PaymentPurpose {             // [NEW] a payment pays for an order OR a subscription
  ORDER
  SUBSCRIPTION
}

enum LedgerEntryType {            // [EXISTING]
  CHARGE_SUCCEEDED
  REFUND
}

enum RequirementStatus {          // [NEW]
  PENDING_REVIEW                  // new/unverified buyers: waiting for admin
  OPEN                            // visible, accepting bids
  AWARDED                         // buyer accepted a bid -> order created immediately
  EXPIRED                         // past expiresAt (buyer can still renew/republish)
  CANCELLED
  REJECTED                        // admin rejected in moderation
}

enum BidStatus {                  // [NEW]
  SUBMITTED
  WITHDRAWN                       // seller withdrew before buyer acceptance
  REJECTED                        // buyer explicitly rejected
  ACCEPTED                        // buyer accepted -> order created immediately
  NOT_SELECTED                    // another bid was accepted
  EXPIRED                         // bid validity window passed
}

enum MediaModerationStatus {      // [NEW]
  PENDING
  APPROVED
  REJECTED
}

enum SubscriptionStatus {         // [NEW]
  PENDING_PAYMENT
  ACTIVE
  EXPIRED
  CANCELLED
}

enum UnlockSource {               // [NEW] what the user was looking at when they unlocked
  LISTING
  REQUIREMENT
  BID
  PROFILE
}

enum AssignmentStatus {           // [NEW]
  ACTIVE                          // chosen, waiting for provider
  ACCEPTED                        // provider accepted the job
  DECLINED                        // provider declined
  REPLACED                        // seller/admin chose someone else
}

enum TicketStatus {               // [NEW]
  OPEN
  IN_REVIEW
  RESOLVED
  DISMISSED
}

// ----------------------------------------------------------------------------
// REFERENCE DATA (country/currency/categories/units/vehicles are data, not code)
// ----------------------------------------------------------------------------

model Country {                   // [CHANGED] + new back-relations
  id                  String                 @id @default(uuid())
  name                String                 @unique
  isoCode             String                 @unique
  users               User[]
  businesses          BusinessProfile[]
  requirementsDest    Requirement[]          @relation("RequirementDestination")
  corridorsOrigin     LogisticsCorridor[]    @relation("CorridorOrigin")
  corridorsDest       LogisticsCorridor[]    @relation("CorridorDestination")
  createdAt           DateTime               @default(now())
}

model Currency {                  // [CHANGED] + new back-relations
  id                   String               @id @default(uuid())
  code                 String               @unique
  paymentProvider      PaymentProviderType  @default(MOCK)
  minorUnitExponent    Int                  @default(2)
  isLive               Boolean              @default(false)
  users                User[]               @relation("UserPreferredCurrency")
  products             Product[]
  orders               Order[]
  payments             Payment[]
  paymentLedgerEntries PaymentLedgerEntry[]
  subscriptionPlans    SubscriptionPlan[]
  subscriptions        Subscription[]
  requirements         Requirement[]
  bids                 Bid[]
  createdAt            DateTime             @default(now())
}

model ExchangeRate {              // [EXISTING]
  id             String   @id @default(uuid())
  baseCurrency   String   @default("USD")
  targetCurrency String   @unique
  ratePerUsd     Float
  updatedAt      DateTime @default(now()) @updatedAt
}

model Category {                  // [NEW] idempotently pre-seeded (15–20+ categories) on deploy
  id                String             @id @default(uuid())
  slug              String             @unique
  name              String
  isActive          Boolean            @default(true)
  sortOrder         Int                @default(0) // UI display priority (ascending); avoids forcing A–Z
  products          Product[]
  requirements      Requirement[]
  businesses        BusinessCategory[]
  createdAt         DateTime           @default(now())
}

model MeasureUnit {               // [NEW] standardized quantity units (TONNE, KG, BAG, CARTON...)
  id            String        @id @default(uuid())
  code          String        @unique              // validated against strict MEASURE_UNIT_CODES map in packages/shared
  label         String                             // display name e.g. "Metric Tonne (t)"
  isActive      Boolean       @default(true)
  sortOrder     Int           @default(0)
  requirements  Requirement[]
}

model VehicleType {               // [NEW] fleet body types (FLAT_BODY, SIDED_BODY, VANAGON, BUS, TRUCK, MINI_TRUCK...)
  id         String       @id @default(uuid())
  code       String       @unique                  // validated against strict VEHICLE_TYPE_CODES map in packages/shared
  label      String
  isActive   Boolean      @default(true)
  sortOrder  Int          @default(0)
  fleet      FleetEntry[]
}

model PlatformSetting {           // [NEW] EVERY duration/limit/threshold lives here
  id           String   @id @default(uuid())
  key          String   @unique   // e.g. bids.validity_days, logistics.assignment_window_hours
  valueJson    Json               // validated on read & write via typed Zod registry in packages/shared
  description  String?
  updatedById  String?
  updatedAt    DateTime @default(now()) @updatedAt
}

// ----------------------------------------------------------------------------
// USERS, BUSINESS, KYB
// ----------------------------------------------------------------------------

model User {                      // [CHANGED]
  id                  String           @id @default(uuid())
  email               String           @unique
  passwordHash        String
  fullName            String
  role                Role
  status              AccountStatus    @default(ACTIVE)          // [NEW]
  trustLevel          TrustLevel       @default(NEW)             // [NEW]
  emailVerifiedAt     DateTime?                                  // [NEW]
  phoneVerifiedAt     DateTime?                                  // [NEW]
  phone               String?                                    // [NEW]
  countryId           String
  country             Country          @relation(fields: [countryId], references: [id])
  preferredCurrencyId String?
  preferredCurrency   Currency?        @relation("UserPreferredCurrency", fields: [preferredCurrencyId], references: [id])
  businessProfile     BusinessProfile?
  ordersPlaced        Order[]          @relation("BuyerOrders")
  requirements        Requirement[]    @relation("RequirementBuyer")      // [NEW]
  subscriptions       Subscription[]                                       // [NEW]
  unlocksMade         ContactUnlock[]  @relation("Unlocker")              // [NEW]
  unlocksReceived     ContactUnlock[]  @relation("UnlockTarget")          // [NEW]
  mediaAssets         MediaAsset[]                                         // [NEW]
  notifications       Notification[]                                       // [NEW]
  ticketsReported     SupportTicket[]  @relation("TicketReporter")        // [NEW]
  ticketsAgainst      SupportTicket[]  @relation("TicketReportedUser")    // [NEW]
  createdAt           DateTime         @default(now())
  updatedAt           DateTime         @updatedAt

  @@index([email])
  @@index([role, status])
}

model BusinessProfile {           // [CHANGED] used by suppliers AND logistics providers (same KYB flow)
  id                       String                  @id @default(uuid())
  userId                   String                  @unique
  user                     User                    @relation(fields: [userId], references: [id], onDelete: Cascade)
  businessName             String
  countryId                String
  country                  Country                 @relation(fields: [countryId], references: [id])
  contactPhone             String?
  businessEmail            String?
  businessAddress          String?
  website                  String?
  description              String?
  primaryCategory          String?
  registrationNumberHash   String?
  registrationNumberMasked String?
  taxIdHash                String?
  taxIdMasked              String?
  kybStatus                KybStatus               @default(NOT_SUBMITTED)
  kybSubmittedAt           DateTime?
  kybReviewedBy            String?
  kybReviewedAt            DateTime?
  kybRejectReason          String?
  products                 Product[]
  documents                KybDocument[]
  categories               BusinessCategory[]                                  // [NEW] drives requirement alerts
  bids                     Bid[]                                               // [NEW]
  ordersSold               Order[]                 @relation("SellerOrders")  // [NEW]
  logisticsProfile         LogisticsProviderProfile?                           // [NEW]
  createdAt                DateTime                @default(now())
  updatedAt                DateTime                @default(now()) @updatedAt

  @@index([kybStatus])
}

model BusinessCategory {          // [NEW] categories a supplier sells (matching + Fair Use checks)
  businessProfileId String
  businessProfile   BusinessProfile @relation(fields: [businessProfileId], references: [id], onDelete: Cascade)
  categoryId        String
  category          Category        @relation(fields: [categoryId], references: [id])

  @@id([businessProfileId, categoryId])
}

model KybDocument {               // [EXISTING]
  id                String          @id @default(uuid())
  businessProfileId String
  businessProfile   BusinessProfile @relation(fields: [businessProfileId], references: [id], onDelete: Cascade)
  documentType      KybDocumentType
  fileName          String
  mimeType          String
  fileSizeBytes     Int
  objectKey         String          @unique
  uploadedById      String
  createdAt         DateTime        @default(now())
  updatedAt         DateTime        @updatedAt

  @@index([businessProfileId])
}

// ----------------------------------------------------------------------------
// MEDIA (single unified table for products, requirements, bids & ticket evidence)
// ----------------------------------------------------------------------------

model MediaAsset {                // [NEW] replaces ProductImage / RequirementImage / BidImage
  id               String                @id @default(uuid())
  ownerId          String
  owner            User                  @relation(fields: [ownerId], references: [id])
  objectKey        String                @unique
  mimeType         String
  fileSizeBytes    Int
  width            Int?
  height           Int?
  sortOrder        Int                   @default(0) // ordering within a product/requirement/bid gallery
  moderationStatus MediaModerationStatus @default(PENDING)
  reviewedById     String?
  reviewedAt       DateTime?
  rejectReason     String?

  // Nullable typed foreign keys (preserves real Postgres FKs, ON DELETE CASCADE & native Prisma relations)
  // Raw SQL in migration: CHECK (num_nonnulls("productId", "requirementId", "bidId") <= 1)
  productId        String?
  product          Product?              @relation(fields: [productId], references: [id], onDelete: Cascade)
  requirementId    String?
  requirement      Requirement?          @relation(fields: [requirementId], references: [id], onDelete: Cascade)
  bidId            String?
  bid              Bid?                  @relation(fields: [bidId], references: [id], onDelete: Cascade)
  ticketMessages   TicketMessage[]

  createdAt        DateTime              @default(now())

  @@index([ownerId])
  @@index([moderationStatus])
  @@index([productId, sortOrder])
  @@index([requirementId, sortOrder])
  @@index([bidId, sortOrder])
}

// ----------------------------------------------------------------------------
// MARKETPLACE LISTINGS (supply side — kept)
// ----------------------------------------------------------------------------

model Product {                   // [CHANGED] clean-slate Category FK + unified MediaAsset images
  id                String          @id @default(uuid())
  businessProfileId String
  businessProfile   BusinessProfile @relation(fields: [businessProfileId], references: [id], onDelete: Cascade)
  name              String
  description       String
  categoryId        String                                   // [CHANGED] required FK -> Category.id (legacy text column dropped)
  category          Category        @relation(fields: [categoryId], references: [id]) // UI filters by categoryId, displays category.name
  price             Decimal         @db.Decimal(14, 2)
  currencyId        String
  currency          Currency        @relation(fields: [currencyId], references: [id])
  imageUrl          String?                                  // legacy, replaced by MediaAsset
  images            MediaAsset[]                             // [NEW] max controlled by media.max_images_per_post (5)
  isActive          Boolean         @default(true)
  orderItems        OrderItem[]
  tickets           SupportTicket[]                          // [NEW]
  createdAt         DateTime        @default(now())

  @@index([categoryId])
  @@index([isActive, createdAt])
}

// ----------------------------------------------------------------------------
// REQUIREMENTS + BIDS (demand side — new)
// ----------------------------------------------------------------------------

model Requirement {               // [NEW] buyer's request, with photos + expiry renewal
  id                   String             @id @default(uuid())
  buyerId              String
  buyer                User               @relation("RequirementBuyer", fields: [buyerId], references: [id])
  title                String
  description          String
  categoryId           String
  category             Category           @relation(fields: [categoryId], references: [id])
  quantity             Int
  unitId               String
  unit                 MeasureUnit        @relation(fields: [unitId], references: [id])
  isRecurring          Boolean            @default(false)
  destinationCountryId String
  destinationCountry   Country            @relation("RequirementDestination", fields: [destinationCountryId], references: [id])
  destinationCity      String
  deliveryPort         String?
  targetBudgetMinor    BigInt?
  budgetCurrencyId     String?
  budgetCurrency       Currency?          @relation(fields: [budgetCurrencyId], references: [id])
  status               RequirementStatus  @default(PENDING_REVIEW)
  reviewedById         String?
  reviewedAt           DateTime?
  rejectReason         String?
  expiresAt            DateTime                                // publishedAt/renewedAt + requirements.default_expiry_days (14)
  renewedAt            DateTime?                               // last time buyer clicked Republish / Renew
  renewalCount         Int                @default(0)
  lastExpiryWarningDay Int?                                    // e.g. 4, 3, 2, 1 (prevents duplicate daily warnings)
  images               MediaAsset[]                            // max controlled by media.max_images_per_post (5)
  bids                 Bid[]
  orders               Order[]
  tickets              SupportTicket[]
  createdAt            DateTime           @default(now())
  updatedAt            DateTime           @updatedAt

  @@index([status, createdAt])
  @@index([status, expiresAt])                                 // supports expiry & warning notification job
  @@index([categoryId, status])
  @@index([buyerId])
}

model Bid {                       // [NEW] many sellers bid on one requirement
  id                String          @id @default(uuid())
  requirementId     String
  requirement       Requirement     @relation(fields: [requirementId], references: [id], onDelete: Cascade)
  businessProfileId String
  businessProfile   BusinessProfile @relation(fields: [businessProfileId], references: [id])
  unitPriceMinor    BigInt
  quantity          Int
  totalMinor        BigInt
  currencyId        String
  currency          Currency        @relation(fields: [currencyId], references: [id])
  leadTimeDays      Int
  note              String?
  validUntil        DateTime                                  // submittedAt + bids.validity_days (5)
  status            BidStatus       @default(SUBMITTED)
  acceptedAt        DateTime?                                 // set when buyer accepts -> Order created immediately
  images            MediaAsset[]                              // optional seller photos (max 5)
  order             Order?
  tickets           SupportTicket[]
  createdAt         DateTime        @default(now())
  updatedAt         DateTime        @updatedAt

  @@unique([requirementId, businessProfileId])                 // one bid per seller per requirement
  @@index([requirementId, status])
  @@index([businessProfileId, status])
}

// ----------------------------------------------------------------------------
// ORDERS, PAYMENTS, LEDGER
// ----------------------------------------------------------------------------

model Order {                     // [CHANGED] supports both DIRECT (catalog) and BID (requirement) orders
  id                   String           @id @default(uuid())
  source               OrderSource      @default(DIRECT)               // [NEW]
  buyerId              String
  buyer                User             @relation("BuyerOrders", fields: [buyerId], references: [id])
  sellerId             String?                                          // [NEW] backfill, then make required
  seller               BusinessProfile? @relation("SellerOrders", fields: [sellerId], references: [id])
  requirementId        String?                                          // [NEW] populated when source = BID
  requirement          Requirement?     @relation(fields: [requirementId], references: [id])
  bidId                String?          @unique                         // [NEW] one order per accepted bid
  bid                  Bid?             @relation(fields: [bidId], references: [id])
  status               OrderStatus      @default(ORDER_PLACED)
  currencyId           String
  currency             Currency         @relation(fields: [currencyId], references: [id])
  totalAmount          Decimal          @db.Decimal(14, 2)
  cancelReason         String?                                           // [NEW]
  cancelledByRole      Role?                                             // [NEW]
  items                OrderItem[]                                       // populated for DIRECT orders; empty for BID orders
  payment              Payment?
  shipment             Shipment?
  tickets              SupportTicket[]                                   // [NEW]
  createdAt            DateTime         @default(now())
  updatedAt            DateTime         @updatedAt

  @@index([buyerId])
  @@index([sellerId])
  @@index([status])
}

model OrderItem {                 // [EXISTING] used strictly by DIRECT product orders
  id        String  @id @default(uuid())
  orderId   String
  order     Order   @relation(fields: [orderId], references: [id], onDelete: Cascade)
  productId String                                                       // stays required; BID orders have 0 OrderItems
  product   Product @relation(fields: [productId], references: [id])
  quantity  Int
  unitPrice Decimal @db.Decimal(14, 2)
}

model Payment {                   // [CHANGED] pays for an order OR a subscription
  id             String               @id @default(uuid())
  purpose        PaymentPurpose       @default(ORDER)                    // [NEW]
  orderId        String?              @unique                            // [CHANGED] now optional
  order          Order?               @relation(fields: [orderId], references: [id], onDelete: Cascade)
  subscriptionId String?              @unique                            // [NEW]
  subscription   Subscription?        @relation(fields: [subscriptionId], references: [id])
  provider       PaymentProviderType  @default(MOCK)
  reference      String               @unique
  status         PaymentStatus        @default(PENDING)
  amount         Decimal              @db.Decimal(14, 2)
  currencyId     String
  currency       Currency             @relation(fields: [currencyId], references: [id])
  ledgerEntries  PaymentLedgerEntry[]
  createdAt      DateTime             @default(now())
  // Raw SQL in migration: CHECK (("orderId" IS NOT NULL) <> ("subscriptionId" IS NOT NULL))
}

model PaymentLedgerEntry {        // [EXISTING] append-only (trigger blocks UPDATE/DELETE)
  id         String          @id @default(uuid())
  paymentId  String?
  payment    Payment?        @relation(fields: [paymentId], references: [id])
  type       LedgerEntryType
  amount     Decimal         @db.Decimal(14, 2)
  currencyId String
  currency   Currency        @relation(fields: [currencyId], references: [id])
  reference  String          @unique
  reason     String?
  createdAt  DateTime        @default(now())

  @@unique([reference, type])
  @@index([paymentId])
  @@index([currencyId])
}

// ----------------------------------------------------------------------------
// SUBSCRIPTIONS + CONTACT UNLOCKS (fully data-driven)
// ----------------------------------------------------------------------------

model SubscriptionPlan {          // [NEW] admin-editable; Free/Basic/Premium are just rows
  id                   String         @id @default(uuid())
  code                 String         @unique
  name                 String
  description          String?
  role                 Role?                                            // null = any role
  priceMinor           BigInt                                           // 0 for free
  currencyId           String
  currency             Currency       @relation(fields: [currencyId], references: [id])
  durationDays         Int?                                             // null = no expiry (free)
  contactQuota         Int?                                             // null = unlimited, 0 = none
  dailyUnlockWarnAt    Int?                                             // user warning starts; e.g. 10 on Premium
  dailyUnlockMonitorAt Int?                                             // admin monitoring alert fires; e.g. 15 on Premium
  dailyUnlockBlockAt   Int?                                             // auto-blocks further unlocks for the day without admin intervention; e.g. 0 Free, 3 Basic, 20 Premium
  searchBoost          Int            @default(0)
  isActive             Boolean        @default(true)
  sortOrder            Int            @default(0)
  subscriptions        Subscription[]
  createdAt            DateTime       @default(now())
  updatedAt            DateTime       @updatedAt
}

model Subscription {              // [NEW] snapshots plan terms at purchase
  id                           String             @id @default(uuid())
  userId                       String
  user                         User               @relation(fields: [userId], references: [id])
  planId                       String
  plan                         SubscriptionPlan   @relation(fields: [planId], references: [id])
  status                       SubscriptionStatus @default(PENDING_PAYMENT)
  startsAt                     DateTime?
  endsAt                       DateTime?
  priceMinorSnapshot           BigInt
  currencyId                   String
  currency                     Currency           @relation(fields: [currencyId], references: [id])
  durationDaysSnapshot         Int?
  contactQuotaSnapshot         Int?
  dailyUnlockWarnAtSnapshot    Int?
  dailyUnlockMonitorAtSnapshot Int?
  dailyUnlockBlockAtSnapshot   Int?
  payment                      Payment?
  unlocks                      ContactUnlock[]
  createdAt                    DateTime           @default(now())

  @@index([userId, status])
  @@index([endsAt])
}

model ContactUnlock {             // [NEW] append-only ledger of revealed contacts
  id             String        @id @default(uuid())
  unlockerId     String
  unlocker       User          @relation("Unlocker", fields: [unlockerId], references: [id])
  targetUserId   String
  target         User          @relation("UnlockTarget", fields: [targetUserId], references: [id])
  sourceType     UnlockSource
  sourceId       String
  subscriptionId String
  subscription   Subscription  @relation(fields: [subscriptionId], references: [id])
  createdAt      DateTime      @default(now())

  @@unique([unlockerId, targetUserId])                                  // re-viewing never costs a second credit
  @@index([subscriptionId])
  @@index([unlockerId, createdAt])                                      // daily fair-use warn/block checks against subscription snapshots
}

// ----------------------------------------------------------------------------
// LOGISTICS (providers register themselves; platform suggests, seller/admin picks)
// ----------------------------------------------------------------------------

model LogisticsProviderProfile {  // [NEW] replaces admin-only LogisticsPartner
  id                String            @id @default(uuid())
  businessProfileId String?           @unique                           // null = admin-curated legacy partner
  businessProfile   BusinessProfile?  @relation(fields: [businessProfileId], references: [id])
  name              String
  contactEmail      String?
  contactPhone      String?
  notes             String?
  isAdminCurated    Boolean           @default(false)
  isActive          Boolean           @default(true)
  corridors         LogisticsCorridor[]
  fleet             FleetEntry[]
  shipments         Shipment[]
  assignments       ShipmentAssignment[]
  createdAt         DateTime          @default(now())
  updatedAt         DateTime          @updatedAt
}

model LogisticsCorridor {         // [NEW] origin -> destination routes a provider runs
  id                   String                   @id @default(uuid())
  providerId           String
  provider             LogisticsProviderProfile @relation(fields: [providerId], references: [id], onDelete: Cascade)
  originCountryId      String
  origin               Country                  @relation("CorridorOrigin", fields: [originCountryId], references: [id])
  destinationCountryId String
  destination          Country                  @relation("CorridorDestination", fields: [destinationCountryId], references: [id])
  isActive             Boolean                  @default(true)

  @@unique([providerId, originCountryId, destinationCountryId])
  @@index([originCountryId, destinationCountryId])
}

model FleetEntry {                // [NEW]
  id            String                   @id @default(uuid())
  providerId    String
  provider      LogisticsProviderProfile @relation(fields: [providerId], references: [id], onDelete: Cascade)
  vehicleTypeId String
  vehicleType   VehicleType              @relation(fields: [vehicleTypeId], references: [id])
  quantity      Int
  maxPayloadKg  Int

  @@unique([providerId, vehicleTypeId])
}

model Shipment {                  // [CHANGED] provider now points at LogisticsProviderProfile
  id                 String                    @id @default(uuid())
  orderId            String                    @unique
  order              Order                     @relation(fields: [orderId], references: [id], onDelete: Cascade)
  providerId         String?
  provider           LogisticsProviderProfile? @relation(fields: [providerId], references: [id])
  status             OrderStatus               @default(ORDER_PLACED)
  assignmentDueAt    DateTime?                                          // [NEW] from setting logistics.assignment_window_hours (48)
  lastUpdatedBy      String?
  events             ShipmentEvent[]
  assignments        ShipmentAssignment[]                               // [NEW]
  tickets            SupportTicket[]                                    // [NEW]
  updatedAt          DateTime                  @updatedAt
  createdAt          DateTime                  @default(now())
}

model ShipmentAssignment {        // [NEW] who chose which provider, and was it a suggestion
  id                  String                   @id @default(uuid())
  shipmentId          String
  shipment            Shipment                 @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  providerId          String
  provider            LogisticsProviderProfile @relation(fields: [providerId], references: [id])
  assignedById        String
  assignedByRole      Role                                              // SUPPLIER normally, ADMIN after the window
  wasSuggested        Boolean
  corridorMatched     Boolean
  matchScore          Int?
  matchDetails        Json?
  status              AssignmentStatus         @default(ACTIVE)
  respondedAt         DateTime?
  createdAt           DateTime                 @default(now())

  @@index([shipmentId, status])
  @@index([providerId, status])
}

model ShipmentEvent {             // [CHANGED] + actorRole (who did this step)
  id         String      @id @default(uuid())
  shipmentId String
  shipment   Shipment    @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  status     OrderStatus
  note       String?
  actorId    String?
  actorRole  Role?
  createdAt  DateTime    @default(now())

  @@index([shipmentId, createdAt])
}

// ----------------------------------------------------------------------------
// TRUST & SAFETY, NOTIFICATIONS, AUDIT
// ----------------------------------------------------------------------------

model SupportTicket {             // [NEW] "report a problem" -> ticket with explicit typed FKs
  id                 String        @id @default(uuid())
  reporterId         String
  reporter           User          @relation("TicketReporter", fields: [reporterId], references: [id])
  reason             String                                             // validated against strict TICKET_REASONS constant map in packages/shared
  description        String
  status             TicketStatus  @default(OPEN)

  // Explicit nullable foreign keys — tie a ticket to any specific entity with full DB integrity
  // Raw SQL in migration: CHECK (num_nonnulls("orderId", "requirementId", "bidId", "productId", "shipmentId", "reportedUserId") >= 1)
  orderId            String?
  order              Order?        @relation(fields: [orderId], references: [id])
  requirementId      String?
  requirement        Requirement?  @relation(fields: [requirementId], references: [id])
  bidId              String?
  bid                Bid?          @relation(fields: [bidId], references: [id])
  productId          String?
  product            Product?      @relation(fields: [productId], references: [id])
  shipmentId         String?
  shipment           Shipment?     @relation(fields: [shipmentId], references: [id])
  reportedUserId     String?
  reportedUser       User?         @relation("TicketReportedUser", fields: [reportedUserId], references: [id])

  assignedAdminId    String?
  resolution         String?
  firstResponseDueAt DateTime                                           // from setting tickets.first_response_hours (24)
  resolutionDueAt    DateTime                                           // from setting tickets.resolution_hours (72)
  resolvedAt         DateTime?
  messages           TicketMessage[]
  createdAt          DateTime      @default(now())
  updatedAt          DateTime      @updatedAt

  @@index([status, createdAt])
  @@index([orderId])
  @@index([requirementId])
  @@index([bidId])
  @@index([productId])
  @@index([shipmentId])
  @@index([reportedUserId])
}

model TicketMessage {             // [NEW]
  id           String        @id @default(uuid())
  ticketId     String
  ticket       SupportTicket @relation(fields: [ticketId], references: [id], onDelete: Cascade)
  authorId     String
  body         String
  mediaAssetId String?                                                  // optional uploaded evidence
  mediaAsset   MediaAsset?   @relation(fields: [mediaAssetId], references: [id])
  createdAt    DateTime      @default(now())

  @@index([ticketId, createdAt])
}

model Notification {              // [NEW] in-app only (email/SMS stays out of scope)
  id        String    @id @default(uuid())
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  type      String                                                      // BID_RECEIVED, BID_ACCEPTED, REQUIREMENT_EXPIRING_SOON...
  title     String
  body      String?
  payload   Json?
  readAt    DateTime?
  createdAt DateTime  @default(now())

  @@index([userId, readAt, createdAt])
}

model AdminAuditLog {             // [EXISTING]
  id         String   @id @default(uuid())
  adminId    String
  action     String
  targetType String
  targetId   String
  reason     String?
  metadata   Json?
  createdAt  DateTime @default(now())

  @@index([adminId])
  @@index([targetType, targetId])
}

model VerificationAccessLog {     // [EXISTING]
  id         String   @id @default(uuid())
  adminId    String
  documentId String?
  target     String?
  createdAt  DateTime @default(now())

  @@index([adminId])
}
```

---

## 5. Configuration (`PlatformSetting` keys)

Nothing below is hardcoded in code. Values shown are **idempotent seed defaults** only (editable by admins via settings).

| Key | Seed value (`valueJson`) | Status / Purpose |
|---|---|---|
| `bids.validity_days` | `5` | Confirmed — how many days a seller's bid stays valid before expiring |
| `logistics.assignment_window_hours` | `48` | Confirmed — hours seller has to pick logistics before admin steps in |
| `trust.trusted_min_approved_posts` | `5` | Confirmed — approved posts required before buyer becomes `TRUSTED` |
| `trust.demote_on_confirmed_reports` | `5` | Confirmed — confirmed reports before demoting user back to admin review |
| `requirements.default_expiry_days` | `14` | Confirmed — how long a requirement stays open (2 weeks) |
| `requirements.expiry_warning_days_before` | `4` | Confirmed — days remaining before expiry to start daily countdown warnings (4, 3, 2, 1 days left) with **Republish / Renew** CTA |
| `media.max_images_per_post` | `5` | Confirmed — maximum photos per product, requirement, or bid |
| `media.max_file_mb` | `5` | Confirmed — max size (MB) per uploaded image |
| `tickets.first_response_hours` | `24` | Confirmed — SLA for first admin review/response |
| `tickets.resolution_hours` | `72` | Confirmed — SLA for full ticket resolution |

### Seeded `SubscriptionPlan` defaults (admin-editable)

| Plan (`code`) | Price (`priceMinor` + currency) | Duration (`durationDays`) | Total Quota (`contactQuota`) | Daily Warn (`dailyUnlockWarnAt`) | Admin Monitor (`dailyUnlockMonitorAt`) | Daily Auto-Block (`dailyUnlockBlockAt`) |
|---|---|---|---|---|---|---|
| `FREE` | `0` USD | `null` (no expiry) | `0` | `null` | `null` | `0` |
| `BASIC` | `5000` ($50.00 USD) | `365` | `5` | `null` | `null` | `3` (auto-blocks at 3/day) |
| `PREMIUM` | `10000` ($100.00 USD) | `365` | `null` (unlimited) | `10` (warns user 10–19/day) | `15` (flags admin monitor alert at 15+/day) | `20` (auto-blocks at 20/day regardless of admin action) |

---

## 6. Who changes which status

| Status | Changed by |
|---|---|
| `ORDER_PLACED` / `PAYMENT_PENDING` | System immediately when buyer places direct order OR accepts a bid (one-way approval) |
| `PAYMENT_PENDING` → `PAYMENT_CONFIRMED` | Payments system only |
| `PREPARING`, `READY_FOR_PICKUP` | Seller |
| `LOGISTICS_ASSIGNED` | Seller (from suggestions or any corridor-eligible provider) or Admin after the 48h window |
| `PICKED_UP`, `IN_TRANSIT`, `CUSTOMS`, `DELIVERED` | Assigned logistics provider |
| `COMPLETED` | Buyer confirms (or automatic after a configured window) |
| `CANCELLED` | Depends on state, with reason and role recorded |
| `DISPUTED` | Raised through a `SupportTicket` (e.g. if seller stops responding after order starts) |
| Anything | Admin sees all; override needs a written reason in `AdminAuditLog` |

The permission table itself lives in `packages/shared` (`ORDER_STATUS_TRANSITIONS`, per actor) and the server enforces it.

---

## 7. Requirement and bid lifecycle

1. **Buyer posts a requirement** (with up to 5 photos). New/verified buyers start in `PENDING_REVIEW` (admin approves → `OPEN`); `TRUSTED` buyers go straight to `OPEN` with `expiresAt = now + 14 days`.
2. **Countdown warnings & renewal:** When `requirements.expiry_warning_days_before` (4 days) remain, a daily in-app notification warns the buyer (*"Your requirement closes in 4 days — click Republish to keep it open for another 14 days"*). Clicking **Republish / Renew** resets `expiresAt`, increments `renewalCount`, and clears `lastExpiryWarningDay`.
3. **Sellers submit bids (auto-unlocks buyer contact):** A seller views the requirement and submits a bid (with up to 5 optional photos). Submitting a bid **atomically unlocks the buyer's contact** inside the same DB transaction (`ContactUnlock` with `sourceType = BID`), consuming 1 credit from the seller's active subscription quota and counting toward their daily fair-use ladder. Because `ContactUnlock` enforces `UNIQUE(unlockerId, targetUserId)`, if the seller already unlocked that buyer earlier, no second credit is consumed. Each bid expires at `validUntil = now + 5 days`, and sellers may withdraw before acceptance.
4. **Buyer accepts one bid (one-way approval):** Inside a DB transaction (protected by `@unique` on `Order.bidId`), the bid becomes `ACCEPTED`, all other bids become `NOT_SELECTED`, the requirement becomes `AWARDED`, and the `Order` is immediately created in `PAYMENT_PENDING` (with 0 `OrderItem` rows, linked to `bidId` + `requirementId`).
5. **If the seller becomes unresponsive:** Buyer raises a `SupportTicket` tied to `orderId` (reviewed within 24h, resolved within 72h).

---

## 8. Notes and open items

- **Idempotent reference seeding:** Every deploy runs an idempotent seed (`upsert` by `slug`/`code`) that checks and ensures at least **15–20 B2B categories**, all canonical `MeasureUnit` rows, all canonical `VehicleType` rows, default `SubscriptionPlan` rows, and default `PlatformSetting` rows exist without duplicating or overwriting admin edits.
- **Strict constant maps in `packages/shared`:** `TICKET_REASONS`, `MEASURE_UNIT_CODES`, `VEHICLE_TYPE_CODES`, and `PLATFORM_SETTING_SCHEMAS` are defined as strict `as const` maps + Zod schemas in `packages/shared` so application code never uses raw error-prone strings, while Postgres stores `String` to avoid painful enum migrations at scale.
- **Money consistency:** RULES §1 says money is `BigInt` minor units, while existing columns are `Decimal(14,2)` (allowlisted in `schema-sanity.int-spec.ts`). New tables use `BigInt`. Converting a bid into an order total uses one shared helper until legacy columns are migrated in their own PR.
- **Database CHECK constraints:** Added via raw SQL in migrations with `-- safe-migration:` comments:
  - `Payment`: exactly one of `orderId` or `subscriptionId` is non-null.
  - `MediaAsset`: at most one of `productId`, `requirementId`, `bidId` is non-null.
  - `SupportTicket`: at least one of `orderId`, `requirementId`, `bidId`, `productId`, `shipmentId`, `reportedUserId` is non-null.
- **Migration order:** Backfill existing `Order.sellerId` from order items, migrate `LogisticsPartner` into `LogisticsProviderProfile`, and map existing `Product.category` strings to `Category` slugs → `Product.categoryId` before dropping legacy `Product.category` in a clean-slate switch (frontend references `categoryId` for forms/filters and renders `product.category.name`).
- **All schema & configuration decisions finalized.** `SCOPE.md` and `ARCHITECTURE.md` are updated; UI work uses Rule 21's Strategic UI Skill Routing Matrix (direct build or optional local HTML previews in `design/previews/`, no Stitch required).
- **Process:** Per your rules (§14, §21), update `SCOPE.md` and `ARCHITECTURE.md` first and design the new screens in Stitch before implementation.
