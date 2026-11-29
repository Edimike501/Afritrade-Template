import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  ErrorCode,
  Role,
  SubscriptionDtoSchema,
  SubscriptionPlanDtoSchema,
  SubscriptionStatus,
} from "@afritrade/shared";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import type { JwtUser } from "../../common/decorators/current-user.decorator";
import { PrismaModule } from "../../prisma/prisma.module";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import {
  CreateSubscriptionDto,
  CreateSubscriptionPlanDto,
  UnlockContactDto,
  UpdateSubscriptionPlanDto,
} from "./dto/subscriptions.dto";
import { ContactUnlockService } from "./contact-unlock.service";
import { SubscriptionsController } from "./subscriptions.controller";
import { SubscriptionsModule } from "./subscriptions.module";
import { SubscriptionsService } from "./subscriptions.service";

const SWAGGER_API_TAGS = "swagger/apiUseTags";
const SWAGGER_API_OPERATION = "swagger/apiOperation";

describe("SubscriptionsService, SubscriptionsController & SubscriptionsModule", () => {
  const adminId = "11111111-1111-4111-8111-111111111111";
  const userId = "22222222-2222-4222-8222-222222222222";
  const currencyUsdId = "33333333-3333-4333-8333-333333333333";
  const currencyNgnId = "44444444-4444-4444-8444-444444444444";
  const freePlanId = "55555555-5555-4555-8555-555555555555";
  const basicPlanId = "66666666-6666-4666-8666-666666666666";
  const premiumPlanId = "77777777-7777-4777-8777-777777777777";
  const subId = "88888888-8888-4888-8888-888888888888";

  const now = new Date("2026-11-22T10:00:00.000Z");

  let service: SubscriptionsService;
  let contactUnlockService: ContactUnlockService;
  let controller: SubscriptionsController;
  let prisma: {
    subscriptionPlan: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    subscription: {
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    contactUnlock: {
      count: jest.Mock;
    };
    user: {
      findUnique: jest.Mock;
    };
    adminAuditLog: {
      create: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let geo: {
    requireCurrency: jest.Mock;
  };

  const makePlanRecord = (overrides: Partial<Record<string, unknown>> = {}) => ({
    id: basicPlanId,
    code: "BASIC",
    name: "Basic",
    description: "Annual plan with 5 contact unlocks",
    role: null,
    priceMinor: 5000n,
    currencyId: currencyUsdId,
    currency: { id: currencyUsdId, code: "USD", minorUnitExponent: 2 },
    durationDays: 365,
    contactQuota: 5,
    dailyUnlockWarnAt: null,
    dailyUnlockMonitorAt: null,
    dailyUnlockBlockAt: 3,
    searchBoost: 10,
    isActive: true,
    sortOrder: 2,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });

  beforeEach(() => {
    prisma = {
      subscriptionPlan: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      subscription: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      contactUnlock: {
        count: jest.fn().mockResolvedValue(0),
      },
      user: {
        findUnique: jest.fn(),
      },
      adminAuditLog: {
        create: jest.fn().mockResolvedValue({ id: "audit-1" }),
      },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)),
    };

    geo = {
      requireCurrency: jest.fn(async (code: string) => {
        if (code.toUpperCase() === "USD") {
          return { id: currencyUsdId, code: "USD", minorUnitExponent: 2 };
        }
        if (code.toUpperCase() === "NGN") {
          return { id: currencyNgnId, code: "NGN", minorUnitExponent: 2 };
        }
        throw new NotFoundException({
          code: ErrorCode.GEO_CURRENCY_NOT_SUPPORTED,
          message: `Currency ${code} not supported`,
        });
      }),
    };

    service = new SubscriptionsService(
      prisma as unknown as PrismaService,
      geo as unknown as GeoService,
    );
    contactUnlockService = new ContactUnlockService(prisma as unknown as PrismaService);
    controller = new SubscriptionsController(service, contactUnlockService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("listActivePlans()", () => {
    it("returns active plans ordered by sortOrder ascending and maps BigInt priceMinor via bigintToSafeInt", async () => {
      const freePlan = makePlanRecord({
        id: freePlanId,
        code: "FREE",
        name: "Free",
        priceMinor: 0n,
        durationDays: null,
        contactQuota: 0,
        dailyUnlockBlockAt: 0,
        searchBoost: 0,
        sortOrder: 1,
      });
      const basicPlan = makePlanRecord();

      prisma.subscriptionPlan.findMany.mockResolvedValue([freePlan, basicPlan]);

      const plans = await service.listActivePlans();

      expect(prisma.subscriptionPlan.findMany).toHaveBeenCalledWith({
        where: { isActive: true },
        include: { currency: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
      expect(plans).toHaveLength(2);
      expect(plans[0].price).toEqual({ amountMinor: 0, currency: "USD" });
      expect(plans[1].price).toEqual({ amountMinor: 5000, currency: "USD" });
      expect(() => SubscriptionPlanDtoSchema.parse(plans[0])).not.toThrow();
      expect(() => SubscriptionPlanDtoSchema.parse(plans[1])).not.toThrow();
    });

    it("filters active plans by role (plan.role === null || plan.role === role) when role is provided", async () => {
      prisma.subscriptionPlan.findMany.mockResolvedValue([
        makePlanRecord({ role: Role.SUPPLIER }),
      ]);

      await service.listActivePlans(Role.SUPPLIER);

      expect(prisma.subscriptionPlan.findMany).toHaveBeenCalledWith({
        where: {
          isActive: true,
          OR: [{ role: null }, { role: Role.SUPPLIER }],
        },
        include: { currency: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
    });

    it("rejects an invalid role filter with VALIDATION_FAILED", async () => {
      await expect(
        service.listActivePlans("INVALID_ROLE" as Role),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.listActivePlans("INVALID_ROLE" as Role),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }),
      });
    });

    it("throws RangeError if stored BigInt priceMinor exceeds JS safe integer range", async () => {
      prisma.subscriptionPlan.findMany.mockResolvedValue([
        makePlanRecord({ priceMinor: BigInt(Number.MAX_SAFE_INTEGER) + 1n }),
      ]);

      await expect(service.listActivePlans()).rejects.toThrow(RangeError);
    });
  });

  describe("listAllPlansAdmin()", () => {
    it("returns all plans including inactive plans ordered by sortOrder ascending", async () => {
      const inactivePlan = makePlanRecord({
        code: "LEGACY",
        isActive: false,
        sortOrder: 99,
      });
      prisma.subscriptionPlan.findMany.mockResolvedValue([makePlanRecord(), inactivePlan]);

      const plans = await service.listAllPlansAdmin();

      expect(prisma.subscriptionPlan.findMany).toHaveBeenCalledWith({
        include: { currency: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
      expect(plans).toHaveLength(2);
      expect(plans[1].isActive).toBe(false);
    });
  });

  describe("createPlan()", () => {
    it("resolves currency via GeoService, stores BigInt priceMinor + all 3 daily thresholds, and logs AdminAuditLog in $transaction", async () => {
      const input = {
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
      const createdRow = makePlanRecord({
        id: premiumPlanId,
        code: "PREMIUM",
        name: "Premium",
        description: input.description,
        priceMinor: 10000n,
        contactQuota: null,
        dailyUnlockWarnAt: 10,
        dailyUnlockMonitorAt: 15,
        dailyUnlockBlockAt: 20,
        searchBoost: 25,
        sortOrder: 3,
      });

      prisma.subscriptionPlan.findUnique.mockResolvedValue(null);
      prisma.subscriptionPlan.create.mockResolvedValue(createdRow);

      const created = await service.createPlan(adminId, input);

      expect(geo.requireCurrency).toHaveBeenCalledWith("USD");
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.subscriptionPlan.create).toHaveBeenCalledWith({
        data: {
          code: "PREMIUM",
          name: "Premium",
          description: "Annual plan with fair-use unlimited unlocks",
          role: null,
          priceMinor: 10000n,
          currencyId: currencyUsdId,
          durationDays: 365,
          contactQuota: null,
          dailyUnlockWarnAt: 10,
          dailyUnlockMonitorAt: 15,
          dailyUnlockBlockAt: 20,
          searchBoost: 25,
          isActive: true,
          sortOrder: 3,
        },
        include: { currency: true },
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "CREATE_SUBSCRIPTION_PLAN",
          targetType: "SubscriptionPlan",
          targetId: premiumPlanId,
          metadata: expect.objectContaining({
            code: "PREMIUM",
            priceMinor: "10000",
            currencyCode: "USD",
            dailyUnlockWarnAt: 10,
            dailyUnlockMonitorAt: 15,
            dailyUnlockBlockAt: 20,
          }),
        }),
      });
      expect(SubscriptionPlanDtoSchema.parse(created)).toEqual(created);
    });

    it("throws ConflictException when plan code already exists", async () => {
      prisma.subscriptionPlan.findUnique.mockResolvedValue(makePlanRecord());

      await expect(
        service.createPlan(adminId, {
          code: "BASIC",
          name: "Duplicate",
          price: { amountMinor: 5000, currency: "USD" },
          durationDays: 365,
          contactQuota: 5,
          searchBoost: 0,
          isActive: true,
          sortOrder: 1,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe("updatePlan()", () => {
    it("throws NotFoundException with SUBSCRIPTION_PLAN_NOT_FOUND when plan does not exist", async () => {
      prisma.subscriptionPlan.findUnique.mockResolvedValue(null);

      await expect(
        service.updatePlan(adminId, basicPlanId, { name: "Updated" }),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.updatePlan(adminId, basicPlanId, { name: "Updated" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_PLAN_NOT_FOUND }),
      });
    });

    it("rejects partial update that breaks daily threshold ordering against existing plan values", async () => {
      prisma.subscriptionPlan.findUnique.mockResolvedValue(
        makePlanRecord({
          id: premiumPlanId,
          code: "PREMIUM",
          dailyUnlockWarnAt: 10,
          dailyUnlockMonitorAt: 15,
          dailyUnlockBlockAt: 20,
        }),
      );

      await expect(
        service.updatePlan(adminId, premiumPlanId, { dailyUnlockWarnAt: 18 }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.updatePlan(adminId, premiumPlanId, { dailyUnlockMonitorAt: 22 }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }),
      });

      prisma.subscriptionPlan.findUnique.mockResolvedValue(
        makePlanRecord({
          id: premiumPlanId,
          code: "PREMIUM",
          dailyUnlockWarnAt: 5,
          dailyUnlockMonitorAt: null,
          dailyUnlockBlockAt: 10,
        }),
      );
      await expect(
        service.updatePlan(adminId, premiumPlanId, { dailyUnlockWarnAt: 10 }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }),
      });
    });

    it("throws ConflictException when renaming plan code to a conflicting existing code", async () => {
      prisma.subscriptionPlan.findUnique
        .mockResolvedValueOnce(makePlanRecord({ id: basicPlanId, code: "BASIC" }))
        .mockResolvedValueOnce(makePlanRecord({ id: premiumPlanId, code: "PREMIUM" }));

      await expect(
        service.updatePlan(adminId, basicPlanId, { code: "PREMIUM" }),
      ).rejects.toThrow(ConflictException);
    });

    it("updates plan price/currency/thresholds and writes AdminAuditLog with previous and changed values", async () => {
      const existing = makePlanRecord();
      const updated = makePlanRecord({
        name: "Basic NGN",
        priceMinor: 7500000n,
        currencyId: currencyNgnId,
        currency: { id: currencyNgnId, code: "NGN", minorUnitExponent: 2 },
        contactQuota: 10,
        dailyUnlockBlockAt: 5,
      });

      prisma.subscriptionPlan.findUnique.mockResolvedValueOnce(existing);
      prisma.subscriptionPlan.update.mockResolvedValue(updated);

      const res = await service.updatePlan(adminId, basicPlanId, {
        name: "Basic NGN",
        price: { amountMinor: 7500000, currency: "NGN" },
        contactQuota: 10,
        dailyUnlockBlockAt: 5,
      });

      expect(geo.requireCurrency).toHaveBeenCalledWith("NGN");
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.subscriptionPlan.update).toHaveBeenCalledWith({
        where: { id: basicPlanId },
        data: {
          name: "Basic NGN",
          priceMinor: 7500000n,
          currencyId: currencyNgnId,
          contactQuota: 10,
          dailyUnlockBlockAt: 5,
        },
        include: { currency: true },
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "UPDATE_SUBSCRIPTION_PLAN",
          targetType: "SubscriptionPlan",
          targetId: basicPlanId,
          metadata: expect.objectContaining({
            previous: expect.objectContaining({
              priceMinor: "5000",
              currencyCode: "USD",
              contactQuota: 5,
            }),
            changes: expect.objectContaining({
              name: "Basic NGN",
              contactQuota: 10,
              dailyUnlockBlockAt: 5,
            }),
          }),
        }),
      });
      expect(res.price).toEqual({ amountMinor: 7500000, currency: "NGN" });
    });
  });

  describe("createSubscription()", () => {
    it("throws SUBSCRIPTION_PLAN_NOT_FOUND when plan does not exist", async () => {
      prisma.subscriptionPlan.findUnique.mockResolvedValue(null);

      await expect(service.createSubscription(userId, basicPlanId)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.createSubscription(userId, basicPlanId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_PLAN_NOT_FOUND }),
      });
    });

    it("throws SUBSCRIPTION_PLAN_INACTIVE when plan is inactive", async () => {
      prisma.subscriptionPlan.findUnique.mockResolvedValue(makePlanRecord({ isActive: false }));

      await expect(service.createSubscription(userId, basicPlanId)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.createSubscription(userId, basicPlanId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_PLAN_INACTIVE }),
      });
    });

    it("throws AUTH_FORBIDDEN when plan is restricted to a different role (including user lookup fallback)", async () => {
      prisma.subscriptionPlan.findUnique.mockResolvedValue(
        makePlanRecord({ role: Role.SUPPLIER }),
      );

      await expect(
        service.createSubscription(userId, basicPlanId, Role.BUYER),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.createSubscription(userId, basicPlanId, Role.BUYER),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });

      prisma.user.findUnique.mockResolvedValue({ role: Role.BUYER });
      await expect(service.createSubscription(userId, basicPlanId)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: userId },
        select: { role: true },
      });
    });

    it("auto-activates a Free plan with durationDays by setting endsAt accordingly", async () => {
      const trialFreePlan = makePlanRecord({
        id: freePlanId,
        code: "FREE_TRIAL",
        name: "Free Trial",
        priceMinor: 0n,
        durationDays: 14,
        contactQuota: 2,
        dailyUnlockWarnAt: null,
        dailyUnlockMonitorAt: null,
        dailyUnlockBlockAt: 2,
      });
      prisma.subscriptionPlan.findUnique.mockResolvedValue(trialFreePlan);
      prisma.subscription.create.mockImplementation(async ({ data }: any) => ({
        id: subId,
        ...data,
        plan: { id: trialFreePlan.id, code: trialFreePlan.code, name: trialFreePlan.name, searchBoost: 0 },
        currency: trialFreePlan.currency,
        createdAt: now,
      }));

      const res = await service.createSubscription(userId, freePlanId);
      expect(res.status).toBe(SubscriptionStatus.ACTIVE);
      expect(res.startsAt).not.toBeNull();
      expect(res.endsAt).not.toBeNull();
      expect(
        new Date(res.endsAt!).getTime() - new Date(res.startsAt!).getTime(),
      ).toBe(14 * 86_400_000);
    });

    it("auto-activates a Free plan (priceMinor === 0n), expires prior active subscriptions, and snapshots all 6 fields", async () => {
      const freePlan = makePlanRecord({
        id: freePlanId,
        code: "FREE",
        name: "Free",
        priceMinor: 0n,
        durationDays: null,
        contactQuota: 0,
        dailyUnlockWarnAt: null,
        dailyUnlockMonitorAt: null,
        dailyUnlockBlockAt: 0,
        searchBoost: 0,
      });
      prisma.subscriptionPlan.findUnique.mockResolvedValue(freePlan);
      prisma.subscription.create.mockImplementation(async ({ data }: any) => ({
        id: subId,
        ...data,
        plan: { id: freePlan.id, code: freePlan.code, name: freePlan.name, searchBoost: 0 },
        currency: freePlan.currency,
        createdAt: now,
      }));

      const result = await service.createSubscription(userId, freePlanId);

      expect(prisma.subscription.updateMany).toHaveBeenCalledWith({
        where: { userId, status: SubscriptionStatus.ACTIVE },
        data: { status: SubscriptionStatus.EXPIRED },
      });
      expect(prisma.subscription.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId,
          planId: freePlanId,
          status: SubscriptionStatus.ACTIVE,
          endsAt: null,
          priceMinorSnapshot: 0n,
          currencyId: currencyUsdId,
          durationDaysSnapshot: null,
          contactQuotaSnapshot: 0,
          dailyUnlockWarnAtSnapshot: null,
          dailyUnlockMonitorAtSnapshot: null,
          dailyUnlockBlockAtSnapshot: 0,
        }),
        include: { plan: true, currency: true },
      });
      expect(result.status).toBe(SubscriptionStatus.ACTIVE);
      expect(result.startsAt).not.toBeNull();
      expect(result.endsAt).toBeNull();
      expect(result.remainingQuota).toBe(0);
      expect(SubscriptionDtoSchema.parse(result)).toEqual(result);
    });

    it("creates a paid plan as PENDING_PAYMENT without expiring prior active subscription and snapshots all 6 plan terms", async () => {
      const premiumPlan = makePlanRecord({
        id: premiumPlanId,
        code: "PREMIUM",
        name: "Premium",
        priceMinor: 10000n,
        durationDays: 365,
        contactQuota: null,
        dailyUnlockWarnAt: 10,
        dailyUnlockMonitorAt: 15,
        dailyUnlockBlockAt: 20,
        searchBoost: 25,
      });
      prisma.subscriptionPlan.findUnique.mockResolvedValue(premiumPlan);
      prisma.subscription.create.mockImplementation(async ({ data }: any) => ({
        id: subId,
        ...data,
        plan: {
          id: premiumPlan.id,
          code: premiumPlan.code,
          name: premiumPlan.name,
          searchBoost: 25,
        },
        currency: premiumPlan.currency,
        createdAt: now,
      }));

      const result = await service.createSubscription(userId, premiumPlanId);

      expect(prisma.subscription.updateMany).not.toHaveBeenCalled();
      expect(prisma.subscription.create).toHaveBeenCalledWith({
        data: {
          userId,
          planId: premiumPlanId,
          status: SubscriptionStatus.PENDING_PAYMENT,
          startsAt: null,
          endsAt: null,
          priceMinorSnapshot: 10000n,
          currencyId: currencyUsdId,
          durationDaysSnapshot: 365,
          contactQuotaSnapshot: null,
          dailyUnlockWarnAtSnapshot: 10,
          dailyUnlockMonitorAtSnapshot: 15,
          dailyUnlockBlockAtSnapshot: 20,
        },
        include: { plan: true, currency: true },
      });
      expect(result.status).toBe(SubscriptionStatus.PENDING_PAYMENT);
      expect(result.priceSnapshot).toEqual({ amountMinor: 10000, currency: "USD" });
      expect(result.durationDaysSnapshot).toBe(365);
      expect(result.contactQuotaSnapshot).toBeNull();
      expect(result.dailyUnlockWarnAtSnapshot).toBe(10);
      expect(result.dailyUnlockMonitorAtSnapshot).toBe(15);
      expect(result.dailyUnlockBlockAtSnapshot).toBe(20);
      expect(result.remainingQuota).toBeNull();
      expect(SubscriptionDtoSchema.parse(result)).toEqual(result);
    });

    it("preserves immutable Subscription snapshots even after admin updates the plan's price, quota, and thresholds", async () => {
      // Stateful in-memory store for plan and subscription to prove snapshot immutability
      let storedPlan = makePlanRecord({
        id: basicPlanId,
        code: "BASIC",
        priceMinor: 5000n,
        durationDays: 365,
        contactQuota: 5,
        dailyUnlockWarnAt: 1,
        dailyUnlockMonitorAt: 2,
        dailyUnlockBlockAt: 3,
      });
      let storedSub: any = null;

      prisma.subscriptionPlan.findUnique.mockImplementation(async () => storedPlan);
      prisma.subscriptionPlan.update.mockImplementation(async ({ data }: any) => {
        storedPlan = {
          ...storedPlan,
          ...data,
          currency:
            data.currencyId === currencyNgnId
              ? { id: currencyNgnId, code: "NGN", minorUnitExponent: 2 }
              : storedPlan.currency,
        };
        return storedPlan;
      });
      prisma.subscription.create.mockImplementation(async ({ data }: any) => {
        storedSub = {
          id: subId,
          ...data,
          status: SubscriptionStatus.ACTIVE,
          startsAt: now,
          endsAt: new Date(now.getTime() + 365 * 86_400_000),
          plan: storedPlan,
          currency: storedPlan.currency,
          createdAt: now,
        };
        return storedSub;
      });
      prisma.subscription.findFirst.mockImplementation(async () => ({
        ...storedSub,
        plan: storedPlan,
      }));
      prisma.contactUnlock.count.mockResolvedValue(1);

      // 1. User subscribes under original plan terms
      await service.createSubscription(userId, basicPlanId);

      // 2. Admin drastically edits the plan's price, currency, duration, quota, and thresholds
      await service.updatePlan(adminId, basicPlanId, {
        price: { amountMinor: 9990000, currency: "NGN" },
        durationDays: 30,
        contactQuota: 50,
        dailyUnlockWarnAt: 10,
        dailyUnlockMonitorAt: 20,
        dailyUnlockBlockAt: 30,
      });

      // 3. Active subscription still carries original snapshot terms
      const active = await service.getMyActiveSubscription(userId);
      expect(active).not.toBeNull();
      expect(active!.priceSnapshot).toEqual({ amountMinor: 5000, currency: "USD" });
      expect(active!.durationDaysSnapshot).toBe(365);
      expect(active!.contactQuotaSnapshot).toBe(5);
      expect(active!.dailyUnlockWarnAtSnapshot).toBe(1);
      expect(active!.dailyUnlockMonitorAtSnapshot).toBe(2);
      expect(active!.dailyUnlockBlockAtSnapshot).toBe(3);
      expect(active!.remainingQuota).toBe(4);
    });
  });

  describe("getMyActiveSubscription()", () => {
    it("returns null when user has no active subscription", async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);

      const res = await service.getMyActiveSubscription(userId);
      expect(res).toBeNull();
    });

    it("lazily marks an expired ACTIVE subscription as EXPIRED and returns null", async () => {
      const expiredEndsAt = new Date(Date.now() - 60_000);
      prisma.subscription.findFirst.mockResolvedValue({
        id: subId,
        userId,
        planId: basicPlanId,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(Date.now() - 86_400_000),
        endsAt: expiredEndsAt,
        priceMinorSnapshot: 5000n,
        currencyId: currencyUsdId,
        currency: { id: currencyUsdId, code: "USD", minorUnitExponent: 2 },
        plan: { id: basicPlanId, code: "BASIC", name: "Basic", searchBoost: 10 },
        durationDaysSnapshot: 1,
        contactQuotaSnapshot: 5,
        dailyUnlockWarnAtSnapshot: null,
        dailyUnlockMonitorAtSnapshot: null,
        dailyUnlockBlockAtSnapshot: 3,
        createdAt: now,
      });

      const res = await service.getMyActiveSubscription(userId);

      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { id: subId },
        data: { status: SubscriptionStatus.EXPIRED },
      });
      expect(res).toBeNull();
    });

    it("computes remainingQuota and dailyUnlocksUsed for quota-limited and unlimited plans", async () => {
      const futureEndsAt = new Date(Date.now() + 30 * 86_400_000);
      prisma.subscription.findFirst.mockResolvedValue({
        id: subId,
        userId,
        planId: basicPlanId,
        status: SubscriptionStatus.ACTIVE,
        startsAt: now,
        endsAt: futureEndsAt,
        priceMinorSnapshot: 5000n,
        currencyId: currencyUsdId,
        currency: { id: currencyUsdId, code: "USD", minorUnitExponent: 2 },
        plan: { id: basicPlanId, code: "BASIC", name: "Basic", searchBoost: 10 },
        durationDaysSnapshot: 365,
        contactQuotaSnapshot: 5,
        dailyUnlockWarnAtSnapshot: null,
        dailyUnlockMonitorAtSnapshot: null,
        dailyUnlockBlockAtSnapshot: 3,
        createdAt: now,
      });
      prisma.contactUnlock.count
        .mockResolvedValueOnce(3) // unlocksUsed for subscriptionId
        .mockResolvedValueOnce(2); // dailyUnlocksUsed in last 24h

      const res = await service.getMyActiveSubscription(userId);

      expect(res).not.toBeNull();
      expect(res!.remainingQuota).toBe(2);
      expect(res!.dailyUnlocksUsed).toBe(2);
      expect(SubscriptionDtoSchema.parse(res)).toEqual(res);

      // Unlimited plan (contactQuotaSnapshot === null)
      prisma.subscription.findFirst.mockResolvedValue({
        id: subId,
        userId,
        planId: premiumPlanId,
        status: SubscriptionStatus.ACTIVE,
        startsAt: now,
        endsAt: futureEndsAt,
        priceMinorSnapshot: 10000n,
        currencyId: currencyUsdId,
        currency: { id: currencyUsdId, code: "USD", minorUnitExponent: 2 },
        plan: { id: premiumPlanId, code: "PREMIUM", name: "Premium", searchBoost: 25 },
        durationDaysSnapshot: 365,
        contactQuotaSnapshot: null,
        dailyUnlockWarnAtSnapshot: 10,
        dailyUnlockMonitorAtSnapshot: 15,
        dailyUnlockBlockAtSnapshot: 20,
        createdAt: now,
      });
      prisma.contactUnlock.count
        .mockResolvedValueOnce(25)
        .mockResolvedValueOnce(4);

      const unlimited = await service.getMyActiveSubscription(userId);
      expect(unlimited!.remainingQuota).toBeNull();
      expect(unlimited!.dailyUnlocksUsed).toBe(4);
    });
  });

  describe("SubscriptionsController & SubscriptionsModule", () => {
    it("annotates public, authenticated, and admin routes properly", () => {
      const tags = Reflect.getMetadata(SWAGGER_API_TAGS, SubscriptionsController);
      expect(tags).toEqual(["Subscriptions"]);

      const proto = SubscriptionsController.prototype;
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.listActivePlans)).toBe(true);
      expect(Reflect.getMetadata(ROLES_KEY, proto.listActivePlans)).toBeUndefined();

      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.getMySubscription)).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, proto.getMySubscription)).toBeUndefined();

      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.createSubscription)).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, proto.createSubscription)).toBeUndefined();

      for (const method of ["listAllPlansAdmin", "createPlan", "updatePlan"] as const) {
        expect(Reflect.getMetadata(ROLES_KEY, proto[method])).toEqual([Role.ADMIN]);
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, proto[method])).toBeDefined();
      }
    });

    it("delegates controller methods to SubscriptionsService", async () => {
      const buyerUser: JwtUser = { sub: userId, role: Role.BUYER };
      const adminUser: JwtUser = { sub: adminId, role: Role.ADMIN };

      const listSpy = jest.spyOn(service, "listActivePlans").mockResolvedValue([]);
      const mineSpy = jest.spyOn(service, "getMyActiveSubscription").mockResolvedValue(null);
      const createSubSpy = jest.spyOn(service, "createSubscription").mockResolvedValue({} as any);
      const adminListSpy = jest.spyOn(service, "listAllPlansAdmin").mockResolvedValue([]);
      const createPlanSpy = jest.spyOn(service, "createPlan").mockResolvedValue({} as any);
      const updatePlanSpy = jest.spyOn(service, "updatePlan").mockResolvedValue({} as any);

      await controller.listActivePlans(Role.BUYER);
      expect(listSpy).toHaveBeenCalledWith(Role.BUYER);

      await controller.getMySubscription(buyerUser);
      expect(mineSpy).toHaveBeenCalledWith(userId);

      await controller.createSubscription(buyerUser, {
        planId: basicPlanId,
      } as CreateSubscriptionDto);
      expect(createSubSpy).toHaveBeenCalledWith(userId, basicPlanId, Role.BUYER);

      await controller.listAllPlansAdmin();
      expect(adminListSpy).toHaveBeenCalledTimes(1);

      const planDto = { code: "PRO", name: "Pro" } as CreateSubscriptionPlanDto;
      await controller.createPlan(adminUser, planDto);
      expect(createPlanSpy).toHaveBeenCalledWith(adminId, planDto);

      const updateDto = { name: "Pro 2" } as UpdateSubscriptionPlanDto;
      await controller.updatePlan(adminUser, basicPlanId, updateDto);
      expect(updatePlanSpy).toHaveBeenCalledWith(adminId, basicPlanId, updateDto);
    });

    it("compiles SubscriptionsModule and exports SubscriptionsService", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [PrismaModule, SubscriptionsModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile();

      expect(moduleRef.get(SubscriptionsService)).toBeInstanceOf(SubscriptionsService);
      expect(moduleRef.get(SubscriptionsController)).toBeInstanceOf(SubscriptionsController);
      await moduleRef.close();
    });

    it("validates DTO Zod schemas for plan CRUD, subscription creation, and contact unlock", () => {
      expect(
        CreateSubscriptionPlanDto.schema.safeParse({
          code: "invalid-code",
          name: "Bad",
          price: { amountMinor: 100, currency: "USD" },
          durationDays: 30,
          contactQuota: 5,
        }).success,
      ).toBe(false);

      expect(
        UpdateSubscriptionPlanDto.schema.safeParse({ name: "Updated Plan" }).success,
      ).toBe(true);

      expect(
        CreateSubscriptionDto.schema.safeParse({ planId: basicPlanId }).success,
      ).toBe(true);
      expect(
        CreateSubscriptionDto.schema.safeParse({ planId: "not-a-uuid" }).success,
      ).toBe(false);

      expect(
        UnlockContactDto.schema.safeParse({
          targetUserId: userId,
          sourceType: "REQUIREMENT",
          sourceId: basicPlanId,
        }).success,
      ).toBe(true);
    });
  });
});
