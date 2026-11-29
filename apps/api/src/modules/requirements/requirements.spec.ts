import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { PATH_METADATA } from "@nestjs/common/constants";
import { Test } from "@nestjs/testing";
import {
  AccountStatus,
  ErrorCode,
  MEASURE_UNIT_CODES,
  MediaModerationStatus,
  NOTIFICATION_TYPES,
  RequirementDtoSchema,
  RequirementStatus,
  Role,
  TicketStatus,
  TrustLevel,
} from "@afritrade/shared";
import type { JwtUser } from "../../common/decorators/current-user.decorator";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import { Paginated } from "../../common/paginated";
import { PrismaModule } from "../../prisma/prisma.module";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import { MediaService } from "../media/media.service";
import { SettingsModule } from "../settings/settings.module";
import { SettingsService } from "../settings/settings.service";
import { containsContactLeak } from "./contact-leak.validator";
import {
  CreateRequirementDto,
  ModerateRequirementDto,
  RequirementQueryDto,
  UpdateRequirementDto,
} from "./dto/requirements.dto";
import { RequirementsController } from "./requirements.controller";
import { RequirementsModule } from "./requirements.module";
import { RequirementsService } from "./requirements.service";

const SWAGGER_API_TAGS = "swagger/apiUseTags";
const SWAGGER_API_OPERATION = "swagger/apiOperation";
const MS_PER_DAY = 86_400_000;

describe("Requirements Module (Anti-Leak, Trust Moderation, 14-Day Expiry & Renew)", () => {
  const buyerId = "11111111-1111-4111-8111-111111111111";
  const otherBuyerId = "22222222-2222-4222-8222-222222222222";
  const adminId = "33333333-3333-4333-8333-333333333333";
  const reqId = "44444444-4444-4444-8444-444444444444";
  const categoryId = "55555555-5555-4555-8555-555555555555";
  const unitId = "66666666-6666-4666-8666-666666666666";
  const countryId = "77777777-7777-4777-8777-777777777777";
  const currencyId = "88888888-8888-4888-8888-888888888888";
  const assetId1 = "99999999-9999-4999-8999-999999999999";
  const assetId2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

  const baseNow = new Date("2026-11-22T12:00:00.000Z");

  let service: RequirementsService;
  let controller: RequirementsController;
  let prisma: {
    user: { findUnique: jest.Mock; update: jest.Mock };
    requirement: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    mediaAsset: { updateMany: jest.Mock };
    supportTicket: { count: jest.Mock };
    adminAuditLog: { create: jest.Mock };
    notification: { create: jest.Mock };
    $transaction: jest.Mock;
  };
  let settings: { get: jest.Mock };
  let geo: {
    requireCategory: jest.Mock;
    requireMeasureUnit: jest.Mock;
    requireCountry: jest.Mock;
    requireCurrency: jest.Mock;
  };
  let mediaService: { attachAssets: jest.Mock; toMediaAssetDto: jest.Mock };

  const makeRequirementRecord = (overrides: Partial<Record<string, unknown>> = {}) => ({
    id: reqId,
    buyerId,
    buyer: {
      id: buyerId,
      fullName: "Amara Diallo",
      trustLevel: TrustLevel.NEW,
      status: AccountStatus.ACTIVE,
      // Even if a test or relation ever carried sensitive columns, DTO mapping must strip them
      email: "amara.private@example.com",
      phone: "+233240001122",
      businessProfile: {
        businessAddress: "Plot 14, Spintex Rd, Accra",
      },
    },
    title: "Need 50 MT Raw Cashew Nuts",
    description: "Looking for dried raw cashew nuts W320 grade packaged in 80kg jute bags.",
    categoryId,
    category: { id: categoryId, slug: "agriculture", name: "Agriculture" },
    quantity: 50,
    unitId,
    unit: { id: unitId, code: MEASURE_UNIT_CODES.TONNE, label: "Metric Tonne (t)" },
    isRecurring: false,
    destinationCountryId: countryId,
    destinationCountry: { id: countryId, isoCode: "GH", name: "Ghana" },
    destinationCity: "Tema",
    deliveryPort: "Tema Port",
    targetBudgetMinor: 4500000n,
    budgetCurrencyId: currencyId,
    budgetCurrency: { id: currencyId, code: "USD" },
    status: RequirementStatus.PENDING_REVIEW,
    reviewedById: null,
    reviewedAt: null,
    rejectReason: null,
    expiresAt: new Date(baseNow.getTime() + 14 * MS_PER_DAY),
    renewedAt: null,
    renewalCount: 0,
    lastExpiryWarningDay: null,
    images: [],
    _count: { bids: 0 },
    createdAt: baseNow,
    updatedAt: baseNow,
    ...overrides,
  });

  const makeCreateInput = (overrides: Partial<Record<string, unknown>> = {}) => ({
    title: "Need 50 MT Raw Cashew Nuts",
    description: "Looking for dried raw cashew nuts W320 grade packaged in 80kg jute bags.",
    categoryId,
    quantity: 50,
    unitId,
    isRecurring: false,
    destinationCountryCode: "GH",
    destinationCity: "Tema",
    deliveryPort: "Tema Port",
    targetBudget: { amountMinor: 4500000, currency: "USD" },
    ...overrides,
  });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(baseNow);

    prisma = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      requirement: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      mediaAsset: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      supportTicket: {
        count: jest.fn().mockResolvedValue(0),
      },
      adminAuditLog: {
        create: jest.fn().mockResolvedValue({ id: "audit-1" }),
      },
      notification: {
        create: jest.fn().mockResolvedValue({ id: "notif-1" }),
      },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)),
    };

    settings = {
      get: jest.fn(async (key: string) => {
        const defaults: Record<string, number> = {
          "requirements.default_expiry_days": 14,
          "requirements.expiry_warning_days_before": 4,
          "trust.trusted_min_approved_posts": 5,
          "trust.demote_on_confirmed_reports": 5,
        };
        return defaults[key] ?? 0;
      }),
    };

    geo = {
      requireCategory: jest.fn().mockResolvedValue({
        id: categoryId,
        slug: "agriculture",
        name: "Agriculture",
      }),
      requireMeasureUnit: jest.fn().mockResolvedValue({
        id: unitId,
        code: MEASURE_UNIT_CODES.TONNE,
        label: "Metric Tonne (t)",
      }),
      requireCountry: jest.fn().mockResolvedValue({
        id: countryId,
        isoCode: "GH",
        name: "Ghana",
      }),
      requireCurrency: jest.fn().mockResolvedValue({
        id: currencyId,
        code: "USD",
      }),
    };

    mediaService = {
      attachAssets: jest.fn().mockResolvedValue([]),
      toMediaAssetDto: jest.fn((img: any) => ({
        id: img.id,
        ownerId: img.ownerId,
        objectKey: img.objectKey,
        url: img.url ?? `https://mock-storage.local/${img.objectKey}`,
        mimeType: img.mimeType,
        fileSizeBytes: img.fileSizeBytes,
        width: img.width ?? null,
        height: img.height ?? null,
        sortOrder: img.sortOrder,
        moderationStatus: img.moderationStatus,
        rejectReason: img.rejectReason ?? null,
        productId: img.productId ?? null,
        requirementId: img.requirementId ?? null,
        bidId: img.bidId ?? null,
        createdAt:
          img.createdAt instanceof Date ? img.createdAt.toISOString() : String(img.createdAt),
      })),
    };

    service = new RequirementsService(
      prisma as unknown as PrismaService,
      settings as unknown as SettingsService,
      geo as unknown as GeoService,
      mediaService as unknown as MediaService,
    );
    controller = new RequirementsController(service);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("containsContactLeak()", () => {
    it("rejects standard and obfuscated email addresses", () => {
      expect(containsContactLeak("Contact me at buyer@example.com for pricing")).toBe(true);
      expect(containsContactLeak("Send proforma to sales.team+west@export-co.ng")).toBe(true);
      expect(containsContactLeak("Email: amara [at] gmail [dot] com")).toBe(true);
      expect(containsContactLeak("buyer [at] gmail [dot] com")).toBe(true);
      expect(containsContactLeak("sales(at)company.co.ng")).toBe(true);
      expect(containsContactLeak("Reach john(at)yahoo(dot)co(dot)uk")).toBe(true);
    });

    it("rejects international and local phone numbers with 7+ digits", () => {
      expect(containsContactLeak("Call +234 803 123 4567 anytime")).toBe(true);
      expect(containsContactLeak("My line is +233-24-555-0199")).toBe(true);
      expect(containsContactLeak("Office +27 (11) 555 1234")).toBe(true);
      expect(containsContactLeak("Phone 08031234567")).toBe(true);
      expect(containsContactLeak("Reach 0803-123-4567")).toBe(true);
      expect(containsContactLeak("Tel (021) 555-1234")).toBe(true);
      expect(containsContactLeak("Call 555-1234")).toBe(true);
      expect(containsContactLeak("Call 803.123.4567")).toBe(true);
      expect(containsContactLeak("Zero-width bypass 0803\u200B1234567")).toBe(true);
    });

    it("rejects WhatsApp, messaging apps, and URL contact solicitation patterns", () => {
      expect(containsContactLeak("Ping me on WhatsApp for quick deal")).toBe(true);
      expect(containsContactLeak("Chat on whats app")).toBe(true);
      expect(containsContactLeak("Message wa.me/2348031234567")).toBe(true);
      expect(containsContactLeak("Join t.me/cashew_traders")).toBe(true);
      expect(containsContactLeak("DM me on telegram")).toBe(true);
      expect(containsContactLeak("Check https://myfarm.ng/contact for details")).toBe(true);
      expect(containsContactLeak("Visit www.export-ghana.com")).toBe(true);
      expect(containsContactLeak("See our catalog at tradehub.com/rfq")).toBe(true);
      expect(containsContactLeak("Wh\u200Batsapp me")).toBe(true);
    });

    it("allows normal trade specifications, dates, quantities, and prices without false positives", () => {
      expect(containsContactLeak("")).toBe(false);
      expect(containsContactLeak("   ")).toBe(false);
      expect(containsContactLeak("500 bags, 20ft container, Grade A 2026")).toBe(false);
      expect(
        containsContactLeak(
          "Need 50 MT raw cashew nuts W320 grade packaged in 80kg jute bags for delivery before 2026-12-31.",
        ),
      ).toBe(false);
      expect(
        containsContactLeak(
          "Looking for 1,000,000 empty HDPE 500ml bottles, target 45,000.00 USD CIF Tema Port.",
        ),
      ).toBe(false);
      expect(
        containsContactLeak(
          "500 bags @ 25 USD per bag, 40ft high-cube container, moisture below 8.5%",
        ),
      ).toBe(false);
      expect(containsContactLeak("500 bags @ 25.50 USD")).toBe(false);
      expect(containsContactLeak("100 cartons @ 12.50 per carton")).toBe(false);
      expect(containsContactLeak("50 bags @ 25.50. Delivery in Lagos")).toBe(false);
      expect(
        containsContactLeak(
          "ISO 9001:2015 certified refined palm olein, 20L jerrycans, batch 2026-11-22",
        ),
      ).toBe(false);
      expect(containsContactLeak("2026-2027 harvest season cashew allocation")).toBe(false);
      expect(containsContactLeak("Moisture tolerance 0.0000005 max impurity")).toBe(false);
      expect(containsContactLeak("Target budget 1500000 NGN per 20ft container")).toBe(false);
      expect(containsContactLeak("Need 1000000 pieces of corrugated cartons 40x30x25cm")).toBe(
        false,
      );
    });
  });

  describe("create()", () => {
    it("rejects contact leaks in title or description with REQUIREMENT_CONTACT_LEAK_DETECTED", async () => {
      await expect(
        service.create(
          buyerId,
          makeCreateInput({ title: "Need Rice call +234 803 123 4567" }) as any,
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: ErrorCode.REQUIREMENT_CONTACT_LEAK_DETECTED,
        }),
      });

      await expect(
        service.create(
          buyerId,
          makeCreateInput({
            description: "Send quotes to buyer@company.ng or ping me on WhatsApp",
          }) as any,
        ),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.requirement.create).not.toHaveBeenCalled();
    });

    it("rejects suspended or blacklisted buyers with AUTH_FORBIDDEN and missing buyers with USER_NOT_FOUND", async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(service.create(buyerId, makeCreateInput() as any)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.USER_NOT_FOUND }),
      });

      prisma.user.findUnique.mockResolvedValueOnce({
        id: buyerId,
        fullName: "Suspended Buyer",
        trustLevel: TrustLevel.NEW,
        status: AccountStatus.SUSPENDED,
      });
      await expect(service.create(buyerId, makeCreateInput() as any)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });
      await expect(
        (async () => {
          prisma.user.findUnique.mockResolvedValueOnce({
            id: buyerId,
            fullName: "Blacklisted Buyer",
            trustLevel: TrustLevel.TRUSTED,
            status: AccountStatus.BLACKLISTED,
          });
          return service.create(buyerId, makeCreateInput() as any);
        })(),
      ).rejects.toThrow(ForbiddenException);
    });

    it("creates requirements in PENDING_REVIEW for NEW and VERIFIED buyers without leaking PII", async () => {
      for (const trustLevel of [TrustLevel.NEW, TrustLevel.VERIFIED]) {
        prisma.user.findUnique.mockResolvedValueOnce({
          id: buyerId,
          fullName: "Amara Diallo",
          trustLevel,
          status: AccountStatus.ACTIVE,
        });
        prisma.requirement.create.mockResolvedValueOnce(
          makeRequirementRecord({
            status: RequirementStatus.PENDING_REVIEW,
            buyer: {
              id: buyerId,
              fullName: "Amara Diallo",
              trustLevel,
              email: "secret@example.com",
              phone: "+233240001122",
            },
          }),
        );

        const result = await service.create(buyerId, makeCreateInput() as any);

        expect(geo.requireCategory).toHaveBeenCalledWith(categoryId);
        expect(geo.requireMeasureUnit).toHaveBeenCalledWith(unitId);
        expect(geo.requireCountry).toHaveBeenCalledWith("GH");
        expect(geo.requireCurrency).toHaveBeenCalledWith("USD");
        expect(settings.get).toHaveBeenCalledWith("requirements.default_expiry_days");
        expect(prisma.requirement.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              buyerId,
              status: RequirementStatus.PENDING_REVIEW,
              targetBudgetMinor: 4500000n,
              expiresAt: new Date(baseNow.getTime() + 14 * MS_PER_DAY),
            }),
          }),
        );
        expect(result.status).toBe(RequirementStatus.PENDING_REVIEW);
        expect(result.buyerDisplayName).toBe("Amara Diallo");
        expect(result.buyerTrustLevel).toBe(trustLevel);
        expect((result as unknown as Record<string, unknown>).email).toBeUndefined();
        expect((result as unknown as Record<string, unknown>).phone).toBeUndefined();
        expect(JSON.stringify(result)).not.toContain("secret@example.com");
        expect(JSON.stringify(result)).not.toContain("+233240001122");
        expect(RequirementDtoSchema.safeParse(result).success).toBe(true);
      }
    });

    it("publishes directly to OPEN with 14-day expiresAt and attaches media inside $transaction for TRUSTED buyers", async () => {
      prisma.user.findUnique.mockResolvedValueOnce({
        id: buyerId,
        fullName: "Amara Diallo",
        trustLevel: TrustLevel.TRUSTED,
        status: AccountStatus.ACTIVE,
      });

      const attachedAssets = [
        {
          id: assetId1,
          ownerId: buyerId,
          objectKey: `media/${buyerId}/1.jpg`,
          mimeType: "image/jpeg",
          fileSizeBytes: 1200,
          sortOrder: 0,
          moderationStatus: MediaModerationStatus.APPROVED,
          rejectReason: null,
          productId: null,
          requirementId: reqId,
          bidId: null,
          createdAt: baseNow.toISOString(),
        },
      ];
      mediaService.attachAssets.mockResolvedValueOnce(attachedAssets);

      prisma.requirement.create.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.OPEN,
          targetBudgetMinor: null,
          budgetCurrencyId: null,
          budgetCurrency: null,
          buyer: {
            id: buyerId,
            fullName: "Amara Diallo",
            trustLevel: TrustLevel.TRUSTED,
          },
        }),
      );

      const result = await service.create(
        buyerId,
        makeCreateInput({
          targetBudget: undefined,
          mediaAssetIds: [assetId1],
        }) as any,
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(mediaService.attachAssets).toHaveBeenCalledWith(
        {
          ownerId: buyerId,
          assetIds: [assetId1],
          target: { type: "requirement", id: reqId },
        },
        prisma,
      );
      expect(result.status).toBe(RequirementStatus.OPEN);
      expect(result.expiresAt).toBe(new Date(baseNow.getTime() + 14 * MS_PER_DAY).toISOString());
      expect(result.targetBudget).toBeNull();
      expect(result.images).toHaveLength(1);
      expect(result.images[0]?.id).toBe(assetId1);
      expect(RequirementDtoSchema.safeParse(result).success).toBe(true);
    });
  });

  describe("listPublic() & getPublicById()", () => {
    it("queries only OPEN unexpired requirements, applies filters, strips PII, and hides unapproved media", async () => {
      const openRecord = makeRequirementRecord({
        status: RequirementStatus.OPEN,
        images: [
          {
            id: assetId1,
            ownerId: buyerId,
            objectKey: `media/${buyerId}/ok.jpg`,
            mimeType: "image/jpeg",
            fileSizeBytes: 1024,
            width: 800,
            height: 600,
            sortOrder: 0,
            moderationStatus: MediaModerationStatus.APPROVED,
            rejectReason: null,
            productId: null,
            requirementId: reqId,
            bidId: null,
            createdAt: baseNow,
          },
          {
            id: assetId2,
            ownerId: buyerId,
            objectKey: `media/${buyerId}/rejected.jpg`,
            mimeType: "image/jpeg",
            fileSizeBytes: 1024,
            sortOrder: 1,
            moderationStatus: MediaModerationStatus.REJECTED,
            rejectReason: "Watermarked phone number",
            productId: null,
            requirementId: reqId,
            bidId: null,
            createdAt: baseNow,
          },
        ],
        _count: { bids: 3 },
      });

      prisma.requirement.count.mockResolvedValueOnce(1);
      prisma.requirement.findMany.mockResolvedValueOnce([openRecord]);

      const page = await service.listPublic({
        page: 1,
        limit: 10,
        categoryId,
        country: "gh",
        q: "cashew",
      });

      expect(prisma.requirement.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: RequirementStatus.OPEN,
            expiresAt: { gt: baseNow },
            categoryId,
            destinationCountry: { isoCode: "GH" },
            OR: [
              { title: { contains: "cashew", mode: "insensitive" } },
              { description: { contains: "cashew", mode: "insensitive" } },
            ],
          }),
          skip: 0,
          take: 10,
        }),
      );

      expect(page).toBeInstanceOf(Paginated);
      expect(page.meta).toEqual({ page: 1, limit: 10, total: 1 });
      expect(page.data).toHaveLength(1);
      const item = page.data[0]!;
      expect(item.bidCount).toBe(3);
      expect(item.images.map((i) => i.id)).toEqual([assetId1]);
      expect(item.images[0]?.url).toBe(`https://mock-storage.local/media/${buyerId}/ok.jpg`);
      expect(JSON.stringify(item)).not.toContain("amara.private@example.com");
      expect(JSON.stringify(item)).not.toContain("+233240001122");
      expect(JSON.stringify(item)).not.toContain("Spintex");
      expect(RequirementDtoSchema.safeParse(item).success).toBe(true);
    });

    it("prevents public callers from querying non-OPEN statuses via ?status=", async () => {
      const result = await service.listPublic({
        page: 1,
        limit: 20,
        status: RequirementStatus.PENDING_REVIEW,
      });

      expect(prisma.requirement.findMany).not.toHaveBeenCalled();
      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });

    it("getPublicById returns OPEN unexpired RFQ without PII and rejects missing, non-OPEN, or expired RFQs", async () => {
      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({ status: RequirementStatus.OPEN }),
      );
      const found = await service.getPublicById(reqId);
      expect(found.id).toBe(reqId);
      expect(JSON.stringify(found)).not.toContain("amara.private@example.com");

      prisma.requirement.findUnique.mockResolvedValueOnce(null);
      await expect(service.getPublicById(reqId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_NOT_FOUND }),
      });

      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({ status: RequirementStatus.PENDING_REVIEW }),
      );
      await expect(service.getPublicById(reqId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_NOT_FOUND }),
      });

      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.OPEN,
          expiresAt: new Date(baseNow.getTime() - 1000),
        }),
      );
      await expect(service.getPublicById(reqId)).rejects.toThrow(NotFoundException);
    });
  });

  describe("listMine() & update()", () => {
    it("listMine returns all statuses owned by buyerId", async () => {
      prisma.requirement.count.mockResolvedValueOnce(2);
      prisma.requirement.findMany.mockResolvedValueOnce([
        makeRequirementRecord({ status: RequirementStatus.PENDING_REVIEW }),
        makeRequirementRecord({ id: assetId1, status: RequirementStatus.EXPIRED }),
      ]);

      const res = await service.listMine(buyerId, { page: 1, limit: 20 });
      expect(prisma.requirement.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { buyerId },
        }),
      );
      expect(res.data).toHaveLength(2);
    });

    it("listAllAdmin returns requirements across all statuses and optionally filters by status", async () => {
      prisma.requirement.count.mockResolvedValueOnce(2);
      prisma.requirement.findMany.mockResolvedValueOnce([
        makeRequirementRecord({ status: RequirementStatus.OPEN }),
        makeRequirementRecord({ id: assetId1, status: RequirementStatus.REJECTED }),
      ]);

      const allRes = await service.listAllAdmin({ page: 1, limit: 20 });
      expect(prisma.requirement.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
        }),
      );
      expect(allRes.data).toHaveLength(2);

      prisma.requirement.count.mockResolvedValueOnce(1);
      prisma.requirement.findMany.mockResolvedValueOnce([
        makeRequirementRecord({ status: RequirementStatus.EXPIRED }),
      ]);

      const filteredRes = await service.listAllAdmin({
        page: 1,
        limit: 20,
        status: RequirementStatus.EXPIRED,
      });
      expect(prisma.requirement.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: RequirementStatus.EXPIRED },
        }),
      );
      expect(filteredRes.data).toHaveLength(1);
    });

    it("allows owner to edit PENDING_REVIEW or OPEN requirement, re-runs contact-leak check, and attaches only new assets", async () => {
      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.OPEN,
          images: [
            {
              id: assetId1,
              ownerId: buyerId,
              objectKey: "media/1.jpg",
              mimeType: "image/jpeg",
              fileSizeBytes: 500,
              sortOrder: 0,
              moderationStatus: MediaModerationStatus.APPROVED,
              rejectReason: null,
              productId: null,
              requirementId: reqId,
              bidId: null,
              createdAt: baseNow,
            },
          ],
        }),
      );

      prisma.requirement.update.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.OPEN,
          title: "Updated 60 MT Raw Cashew Nuts",
        }),
      );

      const updated = await service.update(buyerId, reqId, {
        title: "Updated 60 MT Raw Cashew Nuts",
        mediaAssetIds: [assetId1, assetId2],
      });

      expect(mediaService.attachAssets).toHaveBeenCalledWith(
        {
          ownerId: buyerId,
          assetIds: [assetId2],
          target: { type: "requirement", id: reqId },
        },
        prisma,
      );
      expect(updated.title).toBe("Updated 60 MT Raw Cashew Nuts");
    });

    it("rejects update from non-owner, contact leak on edit, or non-editable statuses (EXPIRED/AWARDED/REJECTED)", async () => {
      prisma.requirement.findUnique.mockResolvedValueOnce(makeRequirementRecord());
      await expect(
        service.update(otherBuyerId, reqId, { title: "Hijacked Title Here" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_FORBIDDEN }),
      });

      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({ status: RequirementStatus.OPEN }),
      );
      await expect(
        service.update(buyerId, reqId, { description: "Reach me at wa.me/2348031234567" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: ErrorCode.REQUIREMENT_CONTACT_LEAK_DETECTED,
        }),
      });

      for (const blockedStatus of [
        RequirementStatus.EXPIRED,
        RequirementStatus.AWARDED,
        RequirementStatus.REJECTED,
        RequirementStatus.CANCELLED,
      ]) {
        prisma.requirement.findUnique.mockResolvedValueOnce(
          makeRequirementRecord({ status: blockedStatus }),
        );
        await expect(
          service.update(buyerId, reqId, { title: "Valid Updated Title" }),
        ).rejects.toMatchObject({
          response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_NOT_OPEN }),
        });
      }
    });
  });

  describe("renew() (Republish / Renew)", () => {
    it("re-opens EXPIRED or OPEN requirement, resets expiresAt +14d, increments renewalCount, and clears lastExpiryWarningDay", async () => {
      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.EXPIRED,
          lastExpiryWarningDay: 1,
          renewalCount: 1,
        }),
      );

      const renewedRecord = makeRequirementRecord({
        status: RequirementStatus.OPEN,
        expiresAt: new Date(baseNow.getTime() + 14 * MS_PER_DAY),
        renewedAt: baseNow,
        renewalCount: 2,
        lastExpiryWarningDay: null,
      });
      prisma.requirement.update.mockResolvedValueOnce(renewedRecord);

      const result = await service.renew(buyerId, reqId);

      expect(settings.get).toHaveBeenCalledWith("requirements.default_expiry_days");
      expect(prisma.requirement.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: reqId },
          data: {
            status: RequirementStatus.OPEN,
            expiresAt: new Date(baseNow.getTime() + 14 * MS_PER_DAY),
            renewedAt: baseNow,
            renewalCount: { increment: 1 },
            lastExpiryWarningDay: null,
          },
        }),
      );
      expect(result.status).toBe(RequirementStatus.OPEN);
      expect(result.renewalCount).toBe(2);
      expect(result.renewedAt).toBe(baseNow.toISOString());
    });

    it("rejects renewal by non-owner (REQUIREMENT_FORBIDDEN) or for AWARDED/REJECTED/CANCELLED/PENDING_REVIEW (REQUIREMENT_CANNOT_RENEW)", async () => {
      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({ status: RequirementStatus.OPEN }),
      );
      await expect(service.renew(otherBuyerId, reqId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_FORBIDDEN }),
      });

      for (const nonRenewable of [
        RequirementStatus.AWARDED,
        RequirementStatus.CANCELLED,
        RequirementStatus.REJECTED,
        RequirementStatus.PENDING_REVIEW,
      ]) {
        prisma.requirement.findUnique.mockResolvedValueOnce(
          makeRequirementRecord({ status: nonRenewable }),
        );
        await expect(service.renew(buyerId, reqId)).rejects.toMatchObject({
          response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_CANNOT_RENEW }),
        });
      }
    });
  });

  describe("listPendingModeration() & moderate() (Moderation Queue & Trust Auto-Promotion)", () => {
    it("lists PENDING_REVIEW requirements for admin moderation queue", async () => {
      prisma.requirement.count.mockResolvedValueOnce(1);
      prisma.requirement.findMany.mockResolvedValueOnce([makeRequirementRecord()]);

      const res = await service.listPendingModeration({ page: 1, limit: 20 });
      expect(prisma.requirement.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: RequirementStatus.PENDING_REVIEW },
        }),
      );
      expect(res.data).toHaveLength(1);
    });

    it("approves requirement, approves PENDING media, writes AdminAuditLog, notifies buyer, and auto-promotes buyer to TRUSTED on 5th approved post", async () => {
      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.PENDING_REVIEW,
          buyer: {
            id: buyerId,
            fullName: "Amara Diallo",
            trustLevel: TrustLevel.VERIFIED,
            status: AccountStatus.ACTIVE,
          },
        }),
      );
      prisma.requirement.update.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.OPEN,
          reviewedById: adminId,
          reviewedAt: baseNow,
          expiresAt: new Date(baseNow.getTime() + 14 * MS_PER_DAY),
          buyer: {
            id: buyerId,
            fullName: "Amara Diallo",
            trustLevel: TrustLevel.VERIFIED,
            status: AccountStatus.ACTIVE,
          },
        }),
      );
      prisma.requirement.count.mockResolvedValueOnce(5);
      prisma.supportTicket.count.mockResolvedValueOnce(2);

      const result = await service.moderate(adminId, reqId, { decision: "APPROVED" });

      expect(prisma.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: {
          requirementId: reqId,
          moderationStatus: MediaModerationStatus.PENDING,
        },
        data: {
          moderationStatus: MediaModerationStatus.APPROVED,
          reviewedById: adminId,
          reviewedAt: baseNow,
          rejectReason: null,
        },
      });
      expect(prisma.requirement.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: reqId },
          data: expect.objectContaining({
            status: RequirementStatus.OPEN,
            reviewedById: adminId,
            reviewedAt: baseNow,
            expiresAt: new Date(baseNow.getTime() + 14 * MS_PER_DAY),
          }),
        }),
      );
      expect(prisma.requirement.count).toHaveBeenCalledWith({
        where: {
          buyerId,
          status: {
            in: [
              RequirementStatus.OPEN,
              RequirementStatus.AWARDED,
              RequirementStatus.EXPIRED,
            ],
          },
        },
      });
      expect(prisma.supportTicket.count).toHaveBeenCalledWith({
        where: {
          reportedUserId: buyerId,
          status: TicketStatus.RESOLVED,
        },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: buyerId },
        data: { trustLevel: TrustLevel.TRUSTED },
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "REQUIREMENT_APPROVE",
          targetType: "Requirement",
          targetId: reqId,
        }),
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: buyerId,
          type: NOTIFICATION_TYPES.REQUIREMENT_APPROVED,
        }),
      });
      expect(result.status).toBe(RequirementStatus.OPEN);
      expect(result.buyerTrustLevel).toBe(TrustLevel.TRUSTED);
    });

    it("does NOT promote buyer to TRUSTED when approved posts < 5 or confirmed reports >= 5", async () => {
      // Case 1: Only 4 approved posts
      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.PENDING_REVIEW,
          buyer: {
            id: buyerId,
            fullName: "Amara Diallo",
            trustLevel: TrustLevel.NEW,
            status: AccountStatus.ACTIVE,
          },
        }),
      );
      prisma.requirement.update.mockResolvedValueOnce(
        makeRequirementRecord({ status: RequirementStatus.OPEN }),
      );
      prisma.requirement.count.mockResolvedValueOnce(4);
      prisma.supportTicket.count.mockResolvedValueOnce(0);

      await service.moderate(adminId, reqId, { decision: "APPROVED" });
      expect(prisma.user.update).not.toHaveBeenCalled();

      // Case 2: 5 approved posts, but 5 confirmed reports (>= demoteThreshold)
      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.PENDING_REVIEW,
          buyer: {
            id: buyerId,
            fullName: "Amara Diallo",
            trustLevel: TrustLevel.VERIFIED,
            status: AccountStatus.ACTIVE,
          },
        }),
      );
      prisma.requirement.update.mockResolvedValueOnce(
        makeRequirementRecord({ status: RequirementStatus.OPEN }),
      );
      prisma.requirement.count.mockResolvedValueOnce(5);
      prisma.supportTicket.count.mockResolvedValueOnce(5);

      await service.moderate(adminId, reqId, { decision: "APPROVED" });
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("rejects requirement, rejects PENDING media, writes AdminAuditLog, and notifies buyer", async () => {
      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({ status: RequirementStatus.PENDING_REVIEW }),
      );
      prisma.requirement.update.mockResolvedValueOnce(
        makeRequirementRecord({
          status: RequirementStatus.REJECTED,
          rejectReason: "Off-platform WhatsApp link hidden in product label photo",
          reviewedById: adminId,
          reviewedAt: baseNow,
        }),
      );

      const res = await service.moderate(adminId, reqId, {
        decision: "REJECTED",
        rejectReason: "Off-platform WhatsApp link hidden in product label photo",
      });

      expect(prisma.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: {
          requirementId: reqId,
          moderationStatus: MediaModerationStatus.PENDING,
        },
        data: {
          moderationStatus: MediaModerationStatus.REJECTED,
          reviewedById: adminId,
          reviewedAt: baseNow,
          rejectReason: "Off-platform WhatsApp link hidden in product label photo",
        },
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "REQUIREMENT_REJECT",
          targetType: "Requirement",
          targetId: reqId,
          reason: "Off-platform WhatsApp link hidden in product label photo",
        }),
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: buyerId,
          type: NOTIFICATION_TYPES.REQUIREMENT_REJECTED,
        }),
      });
      expect(res.status).toBe(RequirementStatus.REJECTED);
    });

    it("rejects moderating non-PENDING_REVIEW or missing requirements", async () => {
      prisma.requirement.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.moderate(adminId, reqId, { decision: "APPROVED" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_NOT_FOUND }),
      });

      prisma.requirement.findUnique.mockResolvedValueOnce(
        makeRequirementRecord({ status: RequirementStatus.OPEN }),
      );
      await expect(
        service.moderate(adminId, reqId, { decision: "APPROVED" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_NOT_OPEN }),
      });
    });
  });

  describe("processExpiriesAndWarnings()", () => {
    it("sends daily countdown warnings at 4, 3, 2, 1 days remaining without duplicating on same day, and transitions expired posts to EXPIRED", async () => {
      const expiresAt = new Date(baseNow.getTime() + 14 * MS_PER_DAY);
      const trackedReq = {
        id: reqId,
        buyerId,
        title: "Need 50 MT Raw Cashew Nuts",
        status: RequirementStatus.OPEN,
        expiresAt,
        lastExpiryWarningDay: null as number | null,
      };

      // Simulate stateful DB behavior across multiple runs
      prisma.requirement.findMany.mockImplementation(async ({ where }: any) => {
        if (where.expiresAt?.lte && !where.expiresAt?.gt) {
          return trackedReq.status === RequirementStatus.OPEN &&
            trackedReq.expiresAt <= where.expiresAt.lte
            ? [{ ...trackedReq }]
            : [];
        }
        if (where.expiresAt?.gt && where.expiresAt?.lte) {
          return trackedReq.status === RequirementStatus.OPEN &&
            trackedReq.expiresAt > where.expiresAt.gt &&
            trackedReq.expiresAt <= where.expiresAt.lte
            ? [{ ...trackedReq }]
            : [];
        }
        return [];
      });

      prisma.requirement.updateMany.mockImplementation(async ({ where, data }: any) => {
        if (
          where.id === trackedReq.id &&
          trackedReq.status === where.status &&
          data.status === RequirementStatus.EXPIRED
        ) {
          trackedReq.status = RequirementStatus.EXPIRED;
          return { count: 1 };
        }
        if (
          where.id === trackedReq.id &&
          trackedReq.status === where.status &&
          data.lastExpiryWarningDay !== undefined
        ) {
          if (
            trackedReq.lastExpiryWarningDay === null ||
            trackedReq.lastExpiryWarningDay > data.lastExpiryWarningDay
          ) {
            trackedReq.lastExpiryWarningDay = data.lastExpiryWarningDay;
            return { count: 1 };
          }
          return { count: 0 };
        }
        return { count: 0 };
      });

      // Day 9 (5 days remaining) -> no warning
      const day9 = new Date(baseNow.getTime() + 9 * MS_PER_DAY);
      expect(await service.processExpiriesAndWarnings(day9)).toEqual({
        expiredCount: 0,
        warningsSent: 0,
      });

      // Day 10 (4 days remaining) -> warning 4 sent; running again 2 hours later -> 0 duplicates!
      const day10 = new Date(baseNow.getTime() + 10 * MS_PER_DAY);
      expect(await service.processExpiriesAndWarnings(day10)).toEqual({
        expiredCount: 0,
        warningsSent: 1,
      });
      const day10Plus2h = new Date(day10.getTime() + 2 * 3_600_000);
      expect(await service.processExpiriesAndWarnings(day10Plus2h)).toEqual({
        expiredCount: 0,
        warningsSent: 0,
      });

      // Day 11 (3 days left), Day 12 (2 days left), Day 13 (1 day left)
      expect(
        await service.processExpiriesAndWarnings(new Date(baseNow.getTime() + 11 * MS_PER_DAY)),
      ).toEqual({ expiredCount: 0, warningsSent: 1 });
      expect(
        await service.processExpiriesAndWarnings(new Date(baseNow.getTime() + 12 * MS_PER_DAY)),
      ).toEqual({ expiredCount: 0, warningsSent: 1 });
      expect(
        await service.processExpiriesAndWarnings(new Date(baseNow.getTime() + 13 * MS_PER_DAY)),
      ).toEqual({ expiredCount: 0, warningsSent: 1 });

      // Exactly 4 warning notifications for days 4, 3, 2, 1
      expect(prisma.notification.create).toHaveBeenCalledTimes(4);
      expect(prisma.notification.create).toHaveBeenNthCalledWith(1, {
        data: expect.objectContaining({
          userId: buyerId,
          type: NOTIFICATION_TYPES.REQUIREMENT_EXPIRING_SOON,
          body: "Your requirement closes in 4 day(s). Click Republish to renew it for another full window.",
        }),
      });
      expect(prisma.notification.create).toHaveBeenNthCalledWith(4, {
        data: expect.objectContaining({
          userId: buyerId,
          type: NOTIFICATION_TYPES.REQUIREMENT_EXPIRING_SOON,
          body: "Your requirement closes in 1 day(s). Click Republish to renew it for another full window.",
        }),
      });

      // Day 14 (0 days remaining) -> transitions to EXPIRED and sends REQUIREMENT_EXPIRED
      const day14 = new Date(baseNow.getTime() + 14 * MS_PER_DAY);
      expect(await service.processExpiriesAndWarnings(day14)).toEqual({
        expiredCount: 1,
        warningsSent: 0,
      });
      expect(trackedReq.status).toBe(RequirementStatus.EXPIRED);
      expect(prisma.notification.create).toHaveBeenNthCalledWith(5, {
        data: expect.objectContaining({
          userId: buyerId,
          type: NOTIFICATION_TYPES.REQUIREMENT_EXPIRED,
        }),
      });
    });
  });

  describe("RequirementsController, DTOs & RequirementsModule DI", () => {
    it("delegates all endpoints to RequirementsService", async () => {
      const buyerJwt: JwtUser = { sub: buyerId, role: Role.BUYER };
      const adminJwt: JwtUser = { sub: adminId, role: Role.ADMIN };

      const listPubSpy = jest
        .spyOn(service, "listPublic")
        .mockResolvedValueOnce(new Paginated([], { page: 1, limit: 20, total: 0 }));
      const getPubSpy = jest
        .spyOn(service, "getPublicById")
        .mockResolvedValueOnce({ id: reqId } as any);
      const createSpy = jest
        .spyOn(service, "create")
        .mockResolvedValueOnce({ id: reqId } as any);
      const listMineSpy = jest
        .spyOn(service, "listMine")
        .mockResolvedValueOnce(new Paginated([], { page: 1, limit: 20, total: 0 }));
      const updateSpy = jest
        .spyOn(service, "update")
        .mockResolvedValueOnce({ id: reqId } as any);
      const renewSpy = jest
        .spyOn(service, "renew")
        .mockResolvedValueOnce({ id: reqId } as any);
      const modQueueSpy = jest
        .spyOn(service, "listPendingModeration")
        .mockResolvedValueOnce(new Paginated([], { page: 1, limit: 20, total: 0 }));
      const modDecSpy = jest
        .spyOn(service, "moderate")
        .mockResolvedValueOnce({ id: reqId } as any);

      await controller.listPublic({ page: 1, limit: 20 } as RequirementQueryDto);
      expect(listPubSpy).toHaveBeenCalledWith({ page: 1, limit: 20 });

      await controller.getPublicById(reqId);
      expect(getPubSpy).toHaveBeenCalledWith(reqId);

      await controller.create(buyerJwt, makeCreateInput() as CreateRequirementDto);
      expect(createSpy).toHaveBeenCalledWith(buyerId, expect.objectContaining({ title: "Need 50 MT Raw Cashew Nuts" }));

      await controller.listMine(buyerJwt, { page: 1, limit: 20 } as RequirementQueryDto);
      expect(listMineSpy).toHaveBeenCalledWith(buyerId, { page: 1, limit: 20 });

      await controller.update(buyerJwt, reqId, { title: "Updated Title" } as UpdateRequirementDto);
      expect(updateSpy).toHaveBeenCalledWith(buyerId, reqId, { title: "Updated Title" });

      await controller.renew(buyerJwt, reqId);
      expect(renewSpy).toHaveBeenCalledWith(buyerId, reqId);

      await controller.listPendingModeration({ page: 1, limit: 20 } as RequirementQueryDto);
      expect(modQueueSpy).toHaveBeenCalledWith({ page: 1, limit: 20 });

      await controller.moderate(adminJwt, reqId, {
        decision: "APPROVED",
      } as ModerateRequirementDto);
      expect(modDecSpy).toHaveBeenCalledWith(adminId, reqId, { decision: "APPROVED" });
    });

    it("enforces @Public / @Roles metadata, Swagger tags, Zod DTOs, and static-before-dynamic route ordering", () => {
      expect(Reflect.getMetadata(SWAGGER_API_TAGS, RequirementsController)).toEqual([
        "Requirements",
      ]);

      const proto = RequirementsController.prototype as unknown as Record<string, object>;
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.listPublic)).toBe(true);
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.getPublicById)).toBe(true);
      expect(Reflect.getMetadata(ROLES_KEY, proto.create)).toEqual([Role.BUYER]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.listMine)).toEqual([Role.BUYER]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.update)).toEqual([Role.BUYER]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.renew)).toEqual([Role.BUYER]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.listPendingModeration)).toEqual([Role.ADMIN]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.moderate)).toEqual([Role.ADMIN]);

      for (const methodName of [
        "listPublic",
        "listMine",
        "listPendingModeration",
        "getPublicById",
        "create",
        "update",
        "renew",
        "moderate",
      ]) {
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, proto[methodName]!)).toBeDefined();
      }

      expect(Reflect.getMetadata(PATH_METADATA, proto.listMine)).toBe("buyer/requirements");
      expect(Reflect.getMetadata(PATH_METADATA, proto.listPendingModeration)).toBe(
        "admin/moderation/requirements",
      );
      expect(Reflect.getMetadata(PATH_METADATA, proto.getPublicById)).toBe("requirements/:id");

      // Static routes declared before dynamic :id route (RULES §13)
      const methods = Object.getOwnPropertyNames(RequirementsController.prototype);
      expect(methods.indexOf("listMine")).toBeLessThan(methods.indexOf("getPublicById"));
      expect(methods.indexOf("listPendingModeration")).toBeLessThan(
        methods.indexOf("getPublicById"),
      );

      // Zod DTO bindings
      expect(CreateRequirementDto.schema.safeParse(makeCreateInput()).success).toBe(true);
      expect(UpdateRequirementDto.schema.safeParse({ quantity: 0 }).success).toBe(false);
      expect(
        RequirementQueryDto.schema.safeParse({ country: "gh", page: "2", limit: "10" }).success,
      ).toBe(true);
      expect(
        ModerateRequirementDto.schema.safeParse({ decision: "REJECTED" }).success,
      ).toBe(false);
    });

    it("compiles RequirementsModule cleanly with GeoModule, MediaModule, and SettingsModule and exports RequirementsService", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [PrismaModule, SettingsModule, RequirementsModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile();

      const resolvedService = moduleRef.get(RequirementsService);
      const resolvedController = moduleRef.get(RequirementsController);
      expect(resolvedService).toBeInstanceOf(RequirementsService);
      expect(resolvedController).toBeInstanceOf(RequirementsController);
      await moduleRef.close();
    });
  });
});
