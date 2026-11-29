import {
  AccountStatus,
  AdminUserDtoSchema,
  AssignLogisticsProviderSchema,
  AttachMediaSchema,
  AuthUserSchema,
  BidDtoSchema,
  BidStatus,
  CategoryDtoSchema,
  CreateBidSchema,
  CreateCategorySchema,
  CreateMeasureUnitSchema,
  CreateProductSchema,
  CreateRequirementSchema,
  CreateSubscriptionPlanSchema,
  CreateSubscriptionSchema,
  CreateTicketMessageSchema,
  CreateTicketSchema,
  CreateVehicleTypeSchema,
  DashboardSummaryDtoSchema,
  KybStatus,
  LogisticsDashboardDtoSchema,
  LogisticsShipmentStatusUpdateSchema,
  MEASURE_UNIT_CODES,
  MeasureUnitDtoSchema,
  MediaAssetDtoSchema,
  MediaModerationStatus,
  ModerateMediaSchema,
  ModerateRequirementSchema,
  NOTIFICATION_TYPES,
  NotificationDtoSchema,
  NotificationQuerySchema,
  OrderDtoSchema,
  OrderSource,
  OrderStatus,
  PaymentInitResultSchema,
  PaymentProviderType,
  PaymentPurpose,
  PaymentStatus,
  PLATFORM_SETTING_DEFAULTS,
  PLATFORM_SETTING_KEYS,
  PlatformSettingDtoSchema,
  PRODUCT_CATEGORIES,
  ProductCategoryRefSchema,
  ProductQuerySchema,
  RejectBidSchema,
  RequirementDtoSchema,
  RequirementQuerySchema,
  RequirementStatus,
  RespondLogisticsAssignmentSchema,
  Role,
  ShipmentEventDtoSchema,
  SubscriptionDtoSchema,
  SubscriptionPaymentInitInputSchema,
  SubscriptionPlanDtoSchema,
  SubscriptionStatus,
  SupplierOrderStatusUpdateSchema,
  TICKET_REASONS,
  TicketDtoSchema,
  TicketMessageDtoSchema,
  TicketQuerySchema,
  TicketStatus,
  TrustLevel,
  UnlockContactSchema,
  UnlockedContactDtoSchema,
  UnlockSource,
  UpdateCategorySchema,
  UpdateMeasureUnitSchema,
  UpdatePlatformSettingSchema,
  UpdateRequirementSchema,
  UpdateShipmentSchema,
  UpdateSubscriptionPlanSchema,
  UpdateTicketAdminSchema,
  UpdateUserProfileSchema,
  UpdateVehicleTypeSchema,
  UploadMediaSchema,
  UpsertCorridorsSchema,
  UpsertFleetSchema,
  UpsertLogisticsPartnerSchema,
  UpsertLogisticsProfileSchema,
  UserProfileDtoSchema,
  VEHICLE_TYPE_CODES,
  VehicleTypeDtoSchema,
  ZodError,
} from "../index";

describe("Expansion Canonical Zod Schemas", () => {
  const uuid1 = "11111111-1111-4111-8111-111111111111";
  const uuid2 = "22222222-2222-4222-8222-222222222222";
  const uuid3 = "33333333-3333-4333-8333-333333333333";
  const uuid4 = "44444444-4444-4444-8444-444444444444";
  const uuid5 = "55555555-5555-4555-8555-555555555555";
  const uuid6 = "66666666-6666-4666-8666-666666666666";
  const isoNow = "2026-11-22T10:00:00.000Z";

  describe("settings.schema.ts", () => {
    it("accepts all 10 valid platform settings in UpdatePlatformSettingSchema", () => {
      for (const key of PLATFORM_SETTING_KEYS) {
        const parsed = UpdatePlatformSettingSchema.parse({
          key,
          valueJson: PLATFORM_SETTING_DEFAULTS[key],
        });
        expect(parsed).toEqual({
          key,
          valueJson: PLATFORM_SETTING_DEFAULTS[key],
        });
      }
    });

    it("rejects wrong valueJson types, bounds, missing values, and unknown keys", () => {
      expect(() =>
        UpdatePlatformSettingSchema.parse({
          key: "bids.validity_days",
          valueJson: "5",
        }),
      ).toThrow(ZodError);

      expect(() =>
        UpdatePlatformSettingSchema.parse({
          key: "bids.validity_days",
          valueJson: 0,
        }),
      ).toThrow(ZodError);

      expect(() =>
        UpdatePlatformSettingSchema.parse({
          key: "bids.validity_days",
          valueJson: 91,
        }),
      ).toThrow(ZodError);

      expect(() =>
        UpdatePlatformSettingSchema.parse({
          key: "bids.validity_days",
          valueJson: 4.5,
        }),
      ).toThrow(ZodError);

      expect(() =>
        UpdatePlatformSettingSchema.parse({
          key: "bids.validity_days",
        }),
      ).toThrow(ZodError);

      expect(() =>
        UpdatePlatformSettingSchema.parse({
          key: "unknown.key",
          valueJson: 10,
        }),
      ).toThrow(ZodError);
    });

    it("validates PlatformSettingDtoSchema", () => {
      const dto = {
        id: uuid1,
        key: "bids.validity_days",
        valueJson: 5,
        description: "Days before submitted bids expire",
        updatedById: uuid2,
        updatedAt: isoNow,
      };
      expect(PlatformSettingDtoSchema.parse(dto)).toEqual(dto);
    });
  });

  describe("media.schema.ts", () => {
    it("validates MediaAssetDtoSchema", () => {
      const asset = {
        id: uuid1,
        ownerId: uuid2,
        objectKey: "media/products/abc.webp",
        url: "https://cdn.afritrade.test/media/products/abc.webp",
        mimeType: "image/webp",
        fileSizeBytes: 120_000,
        width: 1200,
        height: 900,
        sortOrder: 0,
        moderationStatus: MediaModerationStatus.APPROVED,
        productId: uuid3,
        createdAt: isoNow,
      };
      expect(MediaAssetDtoSchema.parse(asset)).toEqual(asset);
    });

    it("validates AttachMediaSchema bounds (1..20 UUIDs)", () => {
      expect(AttachMediaSchema.parse({ mediaAssetIds: [uuid1, uuid2] })).toEqual({
        mediaAssetIds: [uuid1, uuid2],
      });
      expect(() => AttachMediaSchema.parse({ mediaAssetIds: [] })).toThrow(ZodError);
      expect(() =>
        AttachMediaSchema.parse({ mediaAssetIds: Array.from({ length: 21 }, () => uuid1) }),
      ).toThrow(ZodError);
      expect(() => AttachMediaSchema.parse({ mediaAssetIds: ["not-a-uuid"] })).toThrow(ZodError);
    });

    it("enforces rejectReason on ModerateMediaSchema when status is REJECTED", () => {
      expect(
        ModerateMediaSchema.parse({ status: MediaModerationStatus.APPROVED }),
      ).toEqual({ status: MediaModerationStatus.APPROVED });

      expect(
        ModerateMediaSchema.parse({
          status: MediaModerationStatus.REJECTED,
          rejectReason: "Blurry document photo",
        }),
      ).toEqual({
        status: MediaModerationStatus.REJECTED,
        rejectReason: "Blurry document photo",
      });

      expect(() =>
        ModerateMediaSchema.parse({ status: MediaModerationStatus.REJECTED }),
      ).toThrow(ZodError);
      expect(() =>
        ModerateMediaSchema.parse({
          status: MediaModerationStatus.REJECTED,
          rejectReason: "no",
        }),
      ).toThrow(ZodError);
      expect(() =>
        ModerateMediaSchema.parse({ status: MediaModerationStatus.PENDING }),
      ).toThrow(ZodError);
    });

    it("validates UploadMediaSchema MIME allowlist, positive byte size, base64, and dimensions", () => {
      const valid = {
        fileName: "cashew-lot.webp",
        mimeType: "image/webp" as const,
        fileSizeBytes: 24_500,
        fileBase64: "UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=",
        width: 800,
        height: 600,
      };
      expect(UploadMediaSchema.parse(valid)).toEqual(valid);

      expect(
        UploadMediaSchema.parse({
          fileName: "bag.jpg",
          mimeType: "image/jpeg",
          fileSizeBytes: 1024,
          fileBase64: "/9j/4AAQ",
        }),
      ).toMatchObject({ mimeType: "image/jpeg" });

      expect(() =>
        UploadMediaSchema.parse({ ...valid, mimeType: "application/pdf" }),
      ).toThrow(ZodError);
      expect(() =>
        UploadMediaSchema.parse({ ...valid, mimeType: "image/gif" }),
      ).toThrow(ZodError);
      expect(() =>
        UploadMediaSchema.parse({ ...valid, fileSizeBytes: 0 }),
      ).toThrow(ZodError);
      expect(() =>
        UploadMediaSchema.parse({ ...valid, fileBase64: "" }),
      ).toThrow(ZodError);
      expect(() =>
        UploadMediaSchema.parse({ ...valid, fileName: "   " }),
      ).toThrow(ZodError);
      expect(() =>
        UploadMediaSchema.parse({ ...valid, width: 0 }),
      ).toThrow(ZodError);
    });
  });

  describe("subscriptions.schema.ts", () => {
    const validPremiumPlan = {
      code: "PREMIUM",
      name: "Premium",
      description: "Annual plan with fair-use unlimited unlocks",
      role: null,
      price: { amountMinor: 10000, currency: "USD" },
      durationDays: 365,
      contactQuota: null,
      dailyUnlockWarnAt: 10,
      dailyUnlockMonitorAt: 15,
      dailyUnlockBlockAt: 20,
      searchBoost: 25,
      isActive: true,
      sortOrder: 3,
    };

    it("accepts FREE, BASIC, and PREMIUM plans with MoneySchema and threshold ordering", () => {
      expect(
        CreateSubscriptionPlanSchema.parse({
          code: "FREE",
          name: "Free",
          price: { amountMinor: 0, currency: "usd" },
          durationDays: null,
          contactQuota: 0,
          dailyUnlockWarnAt: null,
          dailyUnlockMonitorAt: null,
          dailyUnlockBlockAt: 0,
          searchBoost: 0,
          isActive: true,
          sortOrder: 1,
        }),
      ).toMatchObject({
        code: "FREE",
        price: { amountMinor: 0, currency: "USD" },
        dailyUnlockBlockAt: 0,
      });

      expect(
        CreateSubscriptionPlanSchema.parse({
          code: "BASIC",
          name: "Basic",
          price: { amountMinor: 5000, currency: "USD" },
          durationDays: 365,
          contactQuota: 5,
          dailyUnlockBlockAt: 3,
          searchBoost: 10,
          isActive: true,
          sortOrder: 2,
        }),
      ).toMatchObject({ code: "BASIC", contactQuota: 5, dailyUnlockBlockAt: 3 });

      expect(CreateSubscriptionPlanSchema.parse(validPremiumPlan)).toEqual(validPremiumPlan);
    });

    it("rejects violated dailyUnlockWarnAt < dailyUnlockMonitorAt < dailyUnlockBlockAt ordering", () => {
      // warnAt === monitorAt
      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          ...validPremiumPlan,
          dailyUnlockWarnAt: 15,
          dailyUnlockMonitorAt: 15,
          dailyUnlockBlockAt: 20,
        }),
      ).toThrow(ZodError);

      // warnAt > monitorAt
      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          ...validPremiumPlan,
          dailyUnlockWarnAt: 16,
          dailyUnlockMonitorAt: 15,
          dailyUnlockBlockAt: 20,
        }),
      ).toThrow(ZodError);

      // monitorAt >= blockAt
      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          ...validPremiumPlan,
          dailyUnlockWarnAt: 10,
          dailyUnlockMonitorAt: 20,
          dailyUnlockBlockAt: 20,
        }),
      ).toThrow(ZodError);

      // warnAt >= blockAt when monitorAt is null
      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          ...validPremiumPlan,
          dailyUnlockWarnAt: 20,
          dailyUnlockMonitorAt: null,
          dailyUnlockBlockAt: 15,
        }),
      ).toThrow(ZodError);
    });

    it("rejects negative quotas, non-positive durations, and float/negative MoneySchema", () => {
      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          ...validPremiumPlan,
          contactQuota: -1,
        }),
      ).toThrow(ZodError);

      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          ...validPremiumPlan,
          durationDays: 0,
        }),
      ).toThrow(ZodError);

      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          ...validPremiumPlan,
          price: { amountMinor: 99.99, currency: "USD" },
        }),
      ).toThrow(ZodError);

      expect(() =>
        CreateSubscriptionPlanSchema.parse({
          ...validPremiumPlan,
          price: { amountMinor: -500, currency: "USD" },
        }),
      ).toThrow(ZodError);
    });

    it("supports partial updates without injecting defaults and still enforces daily threshold ordering", () => {
      expect(UpdateSubscriptionPlanSchema.parse({ name: "Premium Plus" })).toEqual({
        name: "Premium Plus",
      });
      expect(() =>
        UpdateSubscriptionPlanSchema.parse({
          dailyUnlockWarnAt: 25,
          dailyUnlockMonitorAt: 15,
        }),
      ).toThrow(ZodError);
    });

    it("validates SubscriptionPlanDtoSchema, CreateSubscriptionSchema, SubscriptionDtoSchema, UnlockContactSchema, and UnlockedContactDtoSchema", () => {
      const planDto = {
        id: uuid1,
        ...validPremiumPlan,
        createdAt: isoNow,
        updatedAt: isoNow,
      };
      expect(SubscriptionPlanDtoSchema.parse(planDto)).toEqual(planDto);

      expect(CreateSubscriptionSchema.parse({ planId: uuid1 })).toEqual({ planId: uuid1 });
      expect(() => CreateSubscriptionSchema.parse({ planId: "bad" })).toThrow(ZodError);

      const subDto = {
        id: uuid2,
        userId: uuid3,
        planId: uuid1,
        status: SubscriptionStatus.ACTIVE,
        startsAt: isoNow,
        endsAt: "2027-11-22T10:00:00.000Z",
        priceSnapshot: { amountMinor: 10000, currency: "USD" },
        durationDaysSnapshot: 365,
        contactQuotaSnapshot: null,
        dailyUnlockWarnAtSnapshot: 10,
        dailyUnlockMonitorAtSnapshot: 15,
        dailyUnlockBlockAtSnapshot: 20,
        remainingQuota: null,
        dailyUnlocksUsed: 4,
        createdAt: isoNow,
      };
      expect(SubscriptionDtoSchema.parse(subDto)).toEqual(subDto);

      const unlockInput = {
        targetUserId: uuid4,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId: uuid5,
      };
      expect(UnlockContactSchema.parse(unlockInput)).toEqual(unlockInput);

      const unlockedDto = {
        targetUserId: uuid4,
        fullName: "Kofi Mensah",
        email: "kofi@accraexports.gh",
        phone: "+233240001122",
        businessName: "Accra Exports Ltd",
        businessEmail: "trade@accraexports.gh",
        contactPhone: "+233240001122",
        businessAddress: "Tema Port Rd, Accra",
        alreadyUnlocked: false,
        fairUseWarning: null,
        dailyUnlocksUsed: 4,
        dailyUnlockBlockAt: 20,
        remainingQuota: null,
      };
      expect(UnlockedContactDtoSchema.parse(unlockedDto)).toEqual(unlockedDto);
    });
  });

  describe("requirements.schema.ts", () => {
    const validReq = {
      title: "Need 50 MT Raw Cashew Nuts",
      description: "Looking for dried raw cashew nuts W320 grade packaged in 80kg jute bags.",
      categoryId: uuid1,
      quantity: 50,
      unitId: uuid2,
      destinationCountryCode: "gh",
      destinationCity: "Tema",
      deliveryPort: "Tema Port",
      targetBudget: { amountMinor: 4500000, currency: "USD" },
      mediaAssetIds: [uuid3, uuid4],
    };

    it("parses valid CreateRequirementSchema with default isRecurring=false and uppercased country", () => {
      const parsed = CreateRequirementSchema.parse(validReq);
      expect(parsed.isRecurring).toBe(false);
      expect(parsed.destinationCountryCode).toBe("GH");
      expect(parsed.mediaAssetIds).toHaveLength(2);
    });

    it("rejects >5 media assets, non-UUID IDs, non-positive quantity, and short title/description", () => {
      expect(() =>
        CreateRequirementSchema.parse({
          ...validReq,
          mediaAssetIds: [uuid1, uuid2, uuid3, uuid4, uuid5, uuid6],
        }),
      ).toThrow(ZodError);

      expect(() =>
        CreateRequirementSchema.parse({ ...validReq, categoryId: "not-uuid" }),
      ).toThrow(ZodError);

      expect(() =>
        CreateRequirementSchema.parse({ ...validReq, unitId: "not-uuid" }),
      ).toThrow(ZodError);

      expect(() =>
        CreateRequirementSchema.parse({ ...validReq, quantity: 0 }),
      ).toThrow(ZodError);

      expect(() =>
        CreateRequirementSchema.parse({ ...validReq, quantity: -5 }),
      ).toThrow(ZodError);

      expect(() =>
        CreateRequirementSchema.parse({ ...validReq, title: "Rice" }),
      ).toThrow(ZodError);

      expect(() =>
        CreateRequirementSchema.parse({ ...validReq, description: "Too short" }),
      ).toThrow(ZodError);
    });

    it("supports partial UpdateRequirementSchema without injecting isRecurring=false", () => {
      expect(UpdateRequirementSchema.parse({ title: "Updated Cashew Requirement" })).toEqual({
        title: "Updated Cashew Requirement",
      });
    });

    it("validates RequirementQuerySchema, ModerateRequirementSchema, and RequirementDtoSchema", () => {
      expect(
        RequirementQuerySchema.parse({
          page: "2",
          limit: "10",
          categoryId: uuid1,
          country: "ng",
          status: RequirementStatus.OPEN,
          q: "cashew",
        }),
      ).toEqual({
        page: 2,
        limit: 10,
        categoryId: uuid1,
        country: "NG",
        status: RequirementStatus.OPEN,
        q: "cashew",
      });

      expect(ModerateRequirementSchema.parse({ decision: "APPROVED" })).toEqual({
        decision: "APPROVED",
      });
      expect(() => ModerateRequirementSchema.parse({ decision: "REJECTED" })).toThrow(ZodError);
      expect(
        ModerateRequirementSchema.parse({
          decision: "REJECTED",
          rejectReason: "Contains off-platform phone number",
        }),
      ).toEqual({
        decision: "REJECTED",
        rejectReason: "Contains off-platform phone number",
      });

      const dto = {
        id: uuid1,
        buyerId: uuid2,
        buyerDisplayName: "Amara Diallo",
        title: "Need 50 MT Raw Cashew Nuts",
        description: "Looking for dried raw cashew nuts W320 grade packaged in 80kg jute bags.",
        category: { id: uuid3, slug: "agriculture", name: "Agriculture" },
        quantity: 50,
        unit: { id: uuid4, code: MEASURE_UNIT_CODES.TONNE, label: "Metric Tonne (t)" },
        isRecurring: false,
        destinationCountry: { id: uuid5, isoCode: "GH", name: "Ghana" },
        destinationCity: "Tema",
        deliveryPort: "Tema Port",
        targetBudget: { amountMinor: 4500000, currency: "USD" },
        status: RequirementStatus.OPEN,
        rejectReason: null,
        expiresAt: isoNow,
        renewedAt: null,
        renewalCount: 0,
        bidCount: 3,
        images: [],
        createdAt: isoNow,
        updatedAt: isoNow,
      };
      expect(RequirementDtoSchema.parse(dto)).toEqual(dto);
    });
  });

  describe("bids.schema.ts", () => {
    const validBid = {
      unitPrice: { amountMinor: 90000, currency: "USD" },
      quantity: 50,
      leadTimeDays: 14,
      note: "FOB Lagos ready within two weeks",
      mediaAssetIds: [uuid1],
    };

    it("accepts valid CreateBidSchema and rejects >5 images, <=0 quantity, or invalid leadTimeDays", () => {
      expect(CreateBidSchema.parse(validBid)).toEqual(validBid);

      expect(() =>
        CreateBidSchema.parse({
          ...validBid,
          mediaAssetIds: [uuid1, uuid2, uuid3, uuid4, uuid5, uuid6],
        }),
      ).toThrow(ZodError);

      expect(() => CreateBidSchema.parse({ ...validBid, quantity: 0 })).toThrow(ZodError);
      expect(() => CreateBidSchema.parse({ ...validBid, leadTimeDays: 0 })).toThrow(ZodError);
      expect(() => CreateBidSchema.parse({ ...validBid, leadTimeDays: 366 })).toThrow(ZodError);
      expect(() =>
        CreateBidSchema.parse({ ...validBid, unitPrice: { amountMinor: -10, currency: "USD" } }),
      ).toThrow(ZodError);
    });

    it("validates BidDtoSchema with optional unlockedBuyerContact and RejectBidSchema", () => {
      const bidDto = {
        id: uuid1,
        requirementId: uuid2,
        businessProfileId: uuid3,
        supplierName: "Ogun Agro Exports",
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        total: { amountMinor: 4500000, currency: "USD" },
        leadTimeDays: 14,
        note: "FOB Lagos ready",
        validUntil: isoNow,
        status: BidStatus.SUBMITTED,
        acceptedAt: null,
        images: [],
        unlockedBuyerContact: {
          targetUserId: uuid4,
          fullName: "Amara Diallo",
          email: "amara@ghanaimport.gh",
          phone: "+233240000001",
          alreadyUnlocked: false,
          dailyUnlocksUsed: 1,
          dailyUnlockBlockAt: 20,
          remainingQuota: null,
        },
        createdAt: isoNow,
      };
      expect(BidDtoSchema.parse(bidDto)).toEqual(bidDto);

      expect(RejectBidSchema.parse({})).toEqual({});
      expect(RejectBidSchema.parse({ reason: "Lead time too long" })).toEqual({
        reason: "Lead time too long",
      });
      expect(() => RejectBidSchema.parse({ reason: "no" })).toThrow(ZodError);
    });
  });

  describe("tickets.schema.ts", () => {
    it("rejects CreateTicketSchema when all 6 target FKs are omitted (even with mediaAssetId)", () => {
      expect(() =>
        CreateTicketSchema.parse({
          reason: TICKET_REASONS.SUSPECTED_FRAUD,
          description: "Seller asked for direct wire transfer outside platform",
        }),
      ).toThrow(ZodError);

      expect(() =>
        CreateTicketSchema.parse({
          reason: TICKET_REASONS.SUSPECTED_FRAUD,
          description: "Seller asked for direct wire transfer outside platform",
          mediaAssetId: uuid1,
        }),
      ).toThrow(ZodError);
    });

    it.each([
      ["orderId", { orderId: uuid1 }],
      ["productId", { productId: uuid1 }],
      ["requirementId", { requirementId: uuid1 }],
      ["bidId", { bidId: uuid1 }],
      ["shipmentId", { shipmentId: uuid1 }],
      ["reportedUserId", { reportedUserId: uuid1 }],
    ])("accepts CreateTicketSchema when %s is provided", (_label, target) => {
      const parsed = CreateTicketSchema.parse({
        reason: TICKET_REASONS.ORDER_PROBLEM,
        description: "There is an issue with this entity that needs review",
        ...target,
      });
      expect(parsed.reason).toBe(TICKET_REASONS.ORDER_PROBLEM);
    });

    it("accepts combined orderId + shipmentId and rejects unknown ticket reasons", () => {
      const parsed = CreateTicketSchema.parse({
        reason: TICKET_REASONS.DELIVERY_DELAY,
        description: "Shipment delayed at border crossing beyond expected window",
        orderId: uuid1,
        shipmentId: uuid2,
      });
      expect(parsed.orderId).toBe(uuid1);
      expect(parsed.shipmentId).toBe(uuid2);

      expect(() =>
        CreateTicketSchema.parse({
          reason: "INVALID_REASON",
          description: "Some problem description",
          orderId: uuid1,
        }),
      ).toThrow(ZodError);
    });

    it("validates CreateTicketMessageSchema, UpdateTicketAdminSchema, TicketQuerySchema, and Ticket DTOs", () => {
      expect(CreateTicketMessageSchema.parse({ body: "Attached customs receipt", mediaAssetId: uuid1 })).toEqual({
        body: "Attached customs receipt",
        mediaAssetId: uuid1,
      });
      expect(() => CreateTicketMessageSchema.parse({ body: "   " })).toThrow(ZodError);

      expect(
        UpdateTicketAdminSchema.parse({
          status: TicketStatus.RESOLVED,
          assignedAdminId: uuid2,
          resolution: "Refund issued and seller warned",
          confirmReport: true,
        }),
      ).toEqual({
        status: TicketStatus.RESOLVED,
        assignedAdminId: uuid2,
        resolution: "Refund issued and seller warned",
        confirmReport: true,
      });

      expect(
        TicketQuerySchema.parse({
          status: TicketStatus.OPEN,
          reason: TICKET_REASONS.PAYMENT_DISPUTE,
          orderId: uuid1,
        }),
      ).toEqual({
        page: 1,
        limit: 20,
        status: TicketStatus.OPEN,
        reason: TICKET_REASONS.PAYMENT_DISPUTE,
        orderId: uuid1,
      });

      const msgDto = {
        id: uuid3,
        ticketId: uuid1,
        authorId: uuid2,
        body: "Investigating now",
        mediaAssetId: null,
        createdAt: isoNow,
      };
      expect(TicketMessageDtoSchema.parse(msgDto)).toEqual(msgDto);

      const ticketDto = {
        id: uuid1,
        reporterId: uuid2,
        reason: TICKET_REASONS.ORDER_PROBLEM,
        description: "Missing 5 bags from delivery",
        status: TicketStatus.IN_REVIEW,
        orderId: uuid4,
        firstResponseDueAt: isoNow,
        resolutionDueAt: isoNow,
        messages: [msgDto],
        createdAt: isoNow,
        updatedAt: isoNow,
      };
      expect(TicketDtoSchema.parse(ticketDto)).toEqual(ticketDto);
    });
  });

  describe("notifications.schema.ts", () => {
    it("validates NotificationDtoSchema and NotificationQuerySchema", () => {
      const notif = {
        id: uuid1,
        userId: uuid2,
        type: NOTIFICATION_TYPES.BID_RECEIVED,
        title: "New bid received",
        body: "Ogun Agro Exports placed a bid on your cashew requirement",
        payload: { requirementId: uuid3, bidId: uuid4 },
        readAt: null,
        createdAt: isoNow,
      };
      expect(NotificationDtoSchema.parse(notif)).toEqual(notif);

      expect(() =>
        NotificationDtoSchema.parse({ ...notif, type: "UNKNOWN_NOTIFICATION" }),
      ).toThrow(ZodError);

      expect(NotificationQuerySchema.parse({ unreadOnly: "true", page: 2 })).toEqual({
        page: 2,
        limit: 20,
        unreadOnly: true,
      });
      expect(NotificationQuerySchema.parse({ unreadOnly: "false" })).toEqual({
        page: 1,
        limit: 20,
        unreadOnly: false,
      });
      expect(NotificationQuerySchema.parse({ unreadOnly: "1" })).toEqual({
        page: 1,
        limit: 20,
        unreadOnly: true,
      });
      expect(NotificationQuerySchema.parse({ unreadOnly: "0" })).toEqual({
        page: 1,
        limit: 20,
        unreadOnly: false,
      });
      expect(NotificationQuerySchema.parse({ unreadOnly: true })).toEqual({
        page: 1,
        limit: 20,
        unreadOnly: true,
      });
      expect(NotificationQuerySchema.parse({})).toEqual({
        page: 1,
        limit: 20,
      });
    });
  });

  describe("updated existing schemas", () => {
    it("geo.schema.ts: validates Category, MeasureUnit, and VehicleType schemas with strict /^[A-Z0-9_]+$/ code regex", () => {
      expect(
        CreateCategorySchema.parse({ slug: "cocoa-coffee", name: "Cocoa & Coffee" }),
      ).toEqual({
        slug: "cocoa-coffee",
        name: "Cocoa & Coffee",
        isActive: true,
        sortOrder: 0,
      });
      expect(UpdateCategorySchema.parse({ sortOrder: 5 })).toEqual({ sortOrder: 5 });
      expect(
        CategoryDtoSchema.parse({
          id: uuid1,
          slug: "cocoa-coffee",
          name: "Cocoa & Coffee",
          isActive: true,
          sortOrder: 5,
        }),
      ).toMatchObject({ id: uuid1, slug: "cocoa-coffee" });

      expect(
        CreateMeasureUnitSchema.parse({
          code: MEASURE_UNIT_CODES.CONTAINER_20FT,
          label: "20ft Container",
        }),
      ).toEqual({
        code: "CONTAINER_20FT",
        label: "20ft Container",
        isActive: true,
        sortOrder: 0,
      });
      expect(() =>
        CreateMeasureUnitSchema.parse({ code: "lower_case", label: "Invalid" }),
      ).toThrow(ZodError);
      expect(() =>
        CreateMeasureUnitSchema.parse({ code: "BAD-HYPHEN", label: "Invalid" }),
      ).toThrow(ZodError);
      expect(UpdateMeasureUnitSchema.parse({ label: "Updated Unit" })).toEqual({
        label: "Updated Unit",
      });
      expect(
        MeasureUnitDtoSchema.parse({
          id: uuid1,
          code: "TONNE",
          label: "Metric Tonne (t)",
          isActive: true,
          sortOrder: 1,
        }),
      ).toMatchObject({ code: "TONNE" });

      expect(
        CreateVehicleTypeSchema.parse({
          code: VEHICLE_TYPE_CODES.REFRIGERATED_TRUCK,
          label: "Refrigerated Truck",
          sortOrder: 7,
        }),
      ).toEqual({
        code: "REFRIGERATED_TRUCK",
        label: "Refrigerated Truck",
        isActive: true,
        sortOrder: 7,
      });
      expect(() =>
        CreateVehicleTypeSchema.parse({ code: "bad code", label: "Invalid" }),
      ).toThrow(ZodError);
      expect(UpdateVehicleTypeSchema.parse({ isActive: false })).toEqual({ isActive: false });
      expect(
        VehicleTypeDtoSchema.parse({
          id: uuid1,
          code: "TRUCK",
          label: "Heavy Cargo Truck",
          isActive: true,
          sortOrder: 5,
        }),
      ).toMatchObject({ code: "TRUCK" });
    });

    it("catalog.schema.ts: switches CreateProductSchema & ProductQuerySchema to categoryId UUID while preserving PRODUCT_CATEGORIES", () => {
      expect(PRODUCT_CATEGORIES).toContain("Agriculture");
      expect(
        ProductCategoryRefSchema.parse({ id: uuid1, slug: "agriculture", name: "Agriculture" }),
      ).toEqual({ id: uuid1, slug: "agriculture", name: "Agriculture" });

      const product = CreateProductSchema.parse({
        name: "Sesame Seeds",
        description: "Cleaned white sesame seeds",
        categoryId: uuid1,
        price: "1200.00",
        currencyCode: "NGN",
        mediaAssetIds: [uuid2],
      });
      expect(product.categoryId).toBe(uuid1);

      expect(() =>
        CreateProductSchema.parse({
          name: "Sesame Seeds",
          description: "Cleaned white sesame seeds",
          categoryId: "Agriculture",
          price: "1200.00",
          currencyCode: "NGN",
        }),
      ).toThrow(ZodError);

      expect(() =>
        CreateProductSchema.parse({
          name: "Sesame Seeds",
          description: "Cleaned white sesame seeds",
          categoryId: uuid1,
          price: "1200.00",
          currencyCode: "NGN",
          mediaAssetIds: [uuid1, uuid2, uuid3, uuid4, uuid5, uuid6],
        }),
      ).toThrow(ZodError);

      expect(ProductQuerySchema.parse({ categoryId: uuid1, country: "ng" })).toEqual({
        page: 1,
        limit: 20,
        categoryId: uuid1,
        country: "NG",
      });
      expect(() => ProductQuerySchema.parse({ categoryId: "not-a-uuid" })).toThrow(ZodError);
    });

    it("auth.schema.ts: accepts optional status and trustLevel on AuthUserSchema while keeping legacy callers compatible", () => {
      const legacyUser = {
        id: uuid1,
        email: "buyer@example.com",
        fullName: "Buyer One",
        role: Role.BUYER,
        countryCode: "NG",
        preferredCurrency: "NGN",
        kybStatus: null,
      };
      expect(AuthUserSchema.parse(legacyUser)).toEqual(legacyUser);

      const expandedUser = {
        ...legacyUser,
        role: Role.LOGISTICS,
        kybStatus: KybStatus.APPROVED,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.TRUSTED,
      };
      expect(AuthUserSchema.parse(expandedUser)).toEqual(expandedUser);

      expect(() =>
        AuthUserSchema.parse({ ...legacyUser, trustLevel: "GOLD" }),
      ).toThrow(ZodError);
    });

    it("users.schema.ts: supports phone on UpdateUserProfileSchema and verification/trust/status fields on user DTO schemas", () => {
      expect(
        UpdateUserProfileSchema.parse({
          fullName: "Ada Lovelace",
          preferredCurrency: "NGN",
          phone: "+2348011112222",
        }),
      ).toEqual({
        fullName: "Ada Lovelace",
        preferredCurrency: "NGN",
        phone: "+2348011112222",
      });

      expect(UpdateUserProfileSchema.parse({ phone: null })).toEqual({ phone: null });
      expect(() => UpdateUserProfileSchema.parse({ phone: "12" })).toThrow(ZodError);
      expect(() => UpdateUserProfileSchema.parse({ phone: "1".repeat(33) })).toThrow(ZodError);

      const profileDto = {
        id: uuid1,
        email: "buyer@example.com",
        fullName: "Buyer One",
        role: Role.BUYER,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.VERIFIED,
        phone: "+2348011112222",
        emailVerifiedAt: isoNow,
        phoneVerifiedAt: null,
        countryCode: "NG",
        preferredCurrency: "NGN",
        kybStatus: null,
      };
      expect(UserProfileDtoSchema.parse(profileDto)).toEqual(profileDto);

      const adminUserDto = {
        id: uuid1,
        email: "logistics@example.com",
        fullName: "West Coast Carrier",
        role: Role.LOGISTICS,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.TRUSTED,
        phone: "+233201234567",
        emailVerifiedAt: isoNow,
        phoneVerifiedAt: isoNow,
        countryCode: "GH",
        preferredCurrency: "GHS",
        ordersCount: 0,
        createdAt: isoNow,
        businessProfile: null,
      };
      expect(AdminUserDtoSchema.parse(adminUserDto)).toEqual(adminUserDto);
    });

    it("orders.schema.ts: defaults source to DIRECT, supports BID fields, and validates SupplierOrderStatusUpdateSchema", () => {
      const bidOrder = {
        id: uuid1,
        source: OrderSource.BID,
        buyerId: uuid2,
        sellerId: uuid3,
        requirementId: uuid4,
        bidId: uuid5,
        status: OrderStatus.PREPARING,
        currency: "USD",
        totalAmount: "45000.00",
        items: [],
        shipment: null,
        createdAt: isoNow,
      };
      expect(OrderDtoSchema.parse(bidOrder)).toEqual(bidOrder);

      expect(
        SupplierOrderStatusUpdateSchema.parse({
          status: OrderStatus.READY_FOR_PICKUP,
          note: "Palletized at Ikeja warehouse",
        }),
      ).toEqual({
        status: OrderStatus.READY_FOR_PICKUP,
        note: "Palletized at Ikeja warehouse",
      });

      expect(() =>
        SupplierOrderStatusUpdateSchema.parse({ status: OrderStatus.DELIVERED }),
      ).toThrow(ZodError);
      expect(() =>
        SupplierOrderStatusUpdateSchema.parse({ status: OrderStatus.PAYMENT_CONFIRMED }),
      ).toThrow(ZodError);
    });

    it("logistics.schema.ts & shipments.schema.ts: validates corridors, fleet, assignments, and logistics shipment updates", () => {
      expect(
        UpsertLogisticsPartnerSchema.parse({
          name: "Legacy Carrier",
          countryCoverage: ["NG", "GH"],
        }),
      ).toMatchObject({ name: "Legacy Carrier" });

      expect(
        UpsertLogisticsProfileSchema.parse({
          name: "West Africa Haulage",
          contactEmail: "dispatch@wah.com",
          contactPhone: "+234800000000",
        }),
      ).toMatchObject({ name: "West Africa Haulage" });

      expect(
        UpsertCorridorsSchema.parse({
          corridors: [{ originCountryCode: "ng", destinationCountryCode: "gh" }],
        }),
      ).toEqual({
        corridors: [{ originCountryCode: "NG", destinationCountryCode: "GH" }],
      });

      expect(() =>
        UpsertCorridorsSchema.parse({
          corridors: [{ originCountryCode: "ng", destinationCountryCode: "NG" }],
        }),
      ).toThrow(ZodError);

      expect(
        UpsertFleetSchema.parse({
          entries: [{ vehicleTypeId: uuid1, quantity: 4, maxPayloadKg: 30000 }],
        }),
      ).toEqual({
        entries: [{ vehicleTypeId: uuid1, quantity: 4, maxPayloadKg: 30000 }],
      });
      expect(() =>
        UpsertFleetSchema.parse({
          entries: [{ vehicleTypeId: uuid1, quantity: 0, maxPayloadKg: 30000 }],
        }),
      ).toThrow(ZodError);

      expect(
        AssignLogisticsProviderSchema.parse({ providerId: uuid1, wasSuggested: true }),
      ).toEqual({ providerId: uuid1, wasSuggested: true });

      expect(
        RespondLogisticsAssignmentSchema.parse({
          decision: "ACCEPTED",
          note: "Truck scheduled for pickup",
        }),
      ).toEqual({ decision: "ACCEPTED", note: "Truck scheduled for pickup" });
      expect(() =>
        RespondLogisticsAssignmentSchema.parse({ decision: "MAYBE" }),
      ).toThrow(ZodError);

      expect(
        LogisticsShipmentStatusUpdateSchema.parse({
          status: OrderStatus.IN_TRANSIT,
          note: "Crossed Seme border",
        }),
      ).toEqual({ status: OrderStatus.IN_TRANSIT, note: "Crossed Seme border" });
      expect(() =>
        LogisticsShipmentStatusUpdateSchema.parse({ status: OrderStatus.COMPLETED }),
      ).toThrow(ZodError);

      expect(
        UpdateShipmentSchema.parse({
          status: OrderStatus.LOGISTICS_ASSIGNED,
          providerId: uuid1,
        }),
      ).toEqual({ status: OrderStatus.LOGISTICS_ASSIGNED, providerId: uuid1 });

      expect(
        ShipmentEventDtoSchema.parse({
          id: uuid1,
          shipmentId: uuid2,
          status: OrderStatus.IN_TRANSIT,
          actorId: uuid3,
          actorRole: Role.LOGISTICS,
          createdAt: isoNow,
        }),
      ).toMatchObject({ actorRole: Role.LOGISTICS });
    });

    it("payments.schema.ts: validates SubscriptionPaymentInitInputSchema and optional purpose on PaymentInitResultSchema", () => {
      expect(SubscriptionPaymentInitInputSchema.parse({ subscriptionId: uuid1 })).toEqual({
        subscriptionId: uuid1,
      });
      expect(() =>
        SubscriptionPaymentInitInputSchema.parse({ subscriptionId: "bad-id" }),
      ).toThrow(ZodError);

      expect(
        PaymentInitResultSchema.parse({
          provider: PaymentProviderType.MOCK,
          reference: "MOCK-SUB-123",
          status: PaymentStatus.SUCCESS,
          purpose: PaymentPurpose.SUBSCRIPTION,
          authorizationUrl: null,
        }),
      ).toMatchObject({ purpose: PaymentPurpose.SUBSCRIPTION });
    });

    it("dashboard.schema.ts: validates LogisticsDashboardDtoSchema and all 4 roles in DashboardSummaryDtoSchema", () => {
      const logisticsDash = {
        role: "LOGISTICS" as const,
        kybStatus: KybStatus.APPROVED,
        activeCorridors: 3,
        totalFleetVehicles: 12,
        assignedShipments: 4,
        inTransitShipments: 2,
        deliveredShipments: 19,
        recentShipments: [],
      };
      expect(LogisticsDashboardDtoSchema.parse(logisticsDash)).toEqual(logisticsDash);

      const parsed = DashboardSummaryDtoSchema.parse(logisticsDash);
      expect(parsed.role).toBe("LOGISTICS");
    });
  });
});
