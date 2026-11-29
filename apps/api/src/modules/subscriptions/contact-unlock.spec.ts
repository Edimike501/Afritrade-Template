import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  AccountStatus,
  ErrorCode,
  KybStatus,
  NOTIFICATION_TYPES,
  Role,
  SubscriptionStatus,
  UnlockSource,
  UnlockedContactDtoSchema,
} from "@afritrade/shared";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import type { JwtUser } from "../../common/decorators/current-user.decorator";
import { PrismaModule } from "../../prisma/prisma.module";
import { PrismaService } from "../../prisma/prisma.service";
import {
  ContactUnlockService,
  evaluateDailyFairUseLadder,
} from "./contact-unlock.service";
import { UnlockContactDto } from "./dto/subscriptions.dto";
import { SubscriptionsController } from "./subscriptions.controller";
import { SubscriptionsModule } from "./subscriptions.module";
import { SubscriptionsService } from "./subscriptions.service";

describe("ContactUnlockService (Quota + 3-Stage Daily Fair-Use Ladder)", () => {
  const unlockerId = "11111111-1111-4111-8111-111111111111";
  const targetUserId = "22222222-2222-4222-8222-222222222222";
  const sourceId = "33333333-3333-4333-8333-333333333333";
  const subscriptionId = "44444444-4444-4444-8444-444444444444";
  const admin1Id = "55555555-5555-4555-8555-555555555555";
  const admin2Id = "66666666-6666-4666-8666-666666666666";
  const planId = "77777777-7777-4777-8777-777777777777";
  const unlockId = "88888888-8888-4888-8888-888888888888";

  const now = new Date("2026-11-22T12:00:00.000Z");

  let service: ContactUnlockService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
    };
    contactUnlock: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
    };
    subscription: {
      findFirst: jest.Mock;
    };
    notification: {
      create: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const makeTargetUser = (overrides: Record<string, unknown> = {}) => ({
    id: targetUserId,
    email: "supplier@africocoa.ng",
    fullName: "Adaeze Okafor",
    phone: "+2348012345678",
    role: Role.SUPPLIER,
    status: AccountStatus.ACTIVE,
    businessProfile: {
      id: "99999999-9999-4999-8999-999999999999",
      userId: targetUserId,
      businessName: "AfriCocoa Exports Ltd",
      businessEmail: "trade@africocoa.ng",
      contactPhone: "+2348099999999",
      businessAddress: "12 Marina Road, Lagos",
      kybStatus: KybStatus.APPROVED,
    },
    ...overrides,
  });

  const makeSubscription = (overrides: Record<string, unknown> = {}) => ({
    id: subscriptionId,
    userId: unlockerId,
    planId,
    status: SubscriptionStatus.ACTIVE,
    startsAt: new Date("2026-11-01T00:00:00.000Z"),
    endsAt: new Date("2027-11-01T00:00:00.000Z"),
    contactQuotaSnapshot: 5,
    dailyUnlockWarnAtSnapshot: null,
    dailyUnlockMonitorAtSnapshot: null,
    dailyUnlockBlockAtSnapshot: 3,
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    ...overrides,
  });

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);

    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(makeTargetUser()),
        findMany: jest.fn().mockResolvedValue([{ id: admin1Id }, { id: admin2Id }]),
      },
      contactUnlock: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: unlockId,
          ...data,
          createdAt: now,
        })),
      },
      subscription: {
        findFirst: jest.fn().mockResolvedValue(makeSubscription()),
      },
      notification: {
        create: jest.fn().mockResolvedValue({ id: "notif-1" }),
      },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)),
    };

    service = new ContactUnlockService(prisma as unknown as PrismaService);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("Preconditions: self-unlock & target validation", () => {
    it("rejects self-unlock with BadRequestException(UNLOCK_SELF_FORBIDDEN) without querying or writing", async () => {
      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId: unlockerId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId: unlockerId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.UNLOCK_SELF_FORBIDDEN }),
      });

      expect(prisma.contactUnlock.create).not.toHaveBeenCalled();
    });

    it("rejects missing target user with NotFoundException(UNLOCK_TARGET_NOT_FOUND)", async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toThrow(NotFoundException);

      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.UNLOCK_TARGET_NOT_FOUND }),
      });
    });

    it("rejects suspended or blacklisted target user with NotFoundException(UNLOCK_TARGET_NOT_FOUND)", async () => {
      prisma.user.findUnique.mockResolvedValue(
        makeTargetUser({ status: AccountStatus.SUSPENDED }),
      );

      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.REQUIREMENT,
          sourceId,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.UNLOCK_TARGET_NOT_FOUND }),
      });

      prisma.user.findUnique.mockResolvedValue(
        makeTargetUser({ status: AccountStatus.BLACKLISTED }),
      );

      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.REQUIREMENT,
          sourceId,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.UNLOCK_TARGET_NOT_FOUND }),
      });
    });
  });

  describe("Idempotency check first (repeat unlock never costs credit or hits daily cap)", () => {
    it("returns alreadyUnlocked: true and fairUseWarning: null without inserting even when daily cap is full", async () => {
      prisma.contactUnlock.findUnique.mockResolvedValue({
        id: unlockId,
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.LISTING,
        sourceId,
        subscriptionId,
        createdAt: new Date("2026-11-22T01:00:00.000Z"),
      });
      prisma.subscription.findFirst.mockResolvedValue(
        makeSubscription({ contactQuotaSnapshot: 5, dailyUnlockBlockAtSnapshot: 3 }),
      );
      prisma.contactUnlock.count
        .mockResolvedValueOnce(3) // dailyUnlocksUsed
        .mockResolvedValueOnce(5); // totalUnlocksUsed (quota also full!)

      const result = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.BID,
        sourceId,
      });

      expect(prisma.contactUnlock.create).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(result).toEqual({
        targetUserId,
        fullName: "Adaeze Okafor",
        email: "supplier@africocoa.ng",
        phone: "+2348012345678",
        businessName: "AfriCocoa Exports Ltd",
        businessEmail: "trade@africocoa.ng",
        contactPhone: "+2348099999999",
        businessAddress: "12 Marina Road, Lagos",
        alreadyUnlocked: true,
        fairUseWarning: null,
        dailyUnlocksUsed: 3,
        dailyUnlockBlockAt: 3,
        remainingQuota: 0,
      });
      expect(UnlockedContactDtoSchema.parse(result)).toEqual(result);
    });

    it("returns alreadyUnlocked: true even when user currently has Free quota 0 or no active subscription", async () => {
      prisma.contactUnlock.findUnique.mockResolvedValue({
        id: unlockId,
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.PROFILE,
        sourceId,
        subscriptionId,
        createdAt: new Date("2026-10-15T10:00:00.000Z"),
      });
      prisma.subscription.findFirst.mockResolvedValue(null);
      prisma.contactUnlock.count.mockResolvedValueOnce(0);

      const result = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.PROFILE,
        sourceId,
      });

      expect(prisma.contactUnlock.create).not.toHaveBeenCalled();
      expect(result.alreadyUnlocked).toBe(true);
      expect(result.fairUseWarning).toBeNull();
      expect(result.dailyUnlockBlockAt).toBeNull();
      expect(result.remainingQuota).toBe(0);
      expect(UnlockedContactDtoSchema.parse(result)).toEqual(result);
    });

    it("handles concurrent P2002 unique race cleanly by returning alreadyUnlocked: true", async () => {
      prisma.contactUnlock.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: unlockId,
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
          subscriptionId,
          createdAt: now,
        });
      prisma.contactUnlock.count
        .mockResolvedValueOnce(1) // totalUnlocksUsed in step 4
        .mockResolvedValueOnce(1) // dailyUnlocksBefore in step 5
        .mockResolvedValueOnce(2) // dailyUnlocksUsed on race recovery
        .mockResolvedValueOnce(2); // totalUnlocksUsed on race recovery
      prisma.contactUnlock.create.mockRejectedValueOnce(
        Object.assign(new Error("Unique constraint failed"), { code: "P2002" }),
      );

      const result = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.LISTING,
        sourceId,
      });

      expect(result.alreadyUnlocked).toBe(true);
      expect(result.fairUseWarning).toBeNull();
      expect(result.targetUserId).toBe(targetUserId);
      expect(UnlockedContactDtoSchema.parse(result)).toEqual(result);
    });
  });

  describe("Subscription & total quota enforcement", () => {
    it("rejects user with no active subscription with ForbiddenException(SUBSCRIPTION_REQUIRED)", async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);

      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_REQUIRED }),
      });
    });

    it("rejects Free user (contactQuotaSnapshot = 0) with ForbiddenException(SUBSCRIPTION_REQUIRED)", async () => {
      prisma.subscription.findFirst.mockResolvedValue(
        makeSubscription({
          contactQuotaSnapshot: 0,
          dailyUnlockBlockAtSnapshot: 0,
          endsAt: null,
        }),
      );

      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_REQUIRED }),
      });

      expect(prisma.contactUnlock.create).not.toHaveBeenCalled();
    });

    it("rejects expired subscription (endsAt <= now) with ForbiddenException(SUBSCRIPTION_REQUIRED)", async () => {
      prisma.subscription.findFirst.mockResolvedValue(
        makeSubscription({
          endsAt: new Date("2026-11-22T12:00:00.000Z"), // exactly now => expired
        }),
      );

      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_REQUIRED }),
      });
    });
  });

  describe("Basic plan flow (quota = 5, dailyUnlockBlockAt = 3)", () => {
    beforeEach(() => {
      prisma.subscription.findFirst.mockResolvedValue(
        makeSubscription({
          contactQuotaSnapshot: 5,
          dailyUnlockWarnAtSnapshot: null,
          dailyUnlockMonitorAtSnapshot: null,
          dailyUnlockBlockAtSnapshot: 3,
        }),
      );
    });

    it("allows unlocks 1, 2, 3 in the same 24h window and decrements remainingQuota", async () => {
      for (const idx of [0, 1, 2]) {
        prisma.contactUnlock.count
          .mockResolvedValueOnce(idx) // totalUnlocksUsed
          .mockResolvedValueOnce(idx); // dailyUnlocksBefore

        const res = await service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        });

        expect(res.alreadyUnlocked).toBe(false);
        expect(res.fairUseWarning).toBeNull();
        expect(res.dailyUnlocksUsed).toBe(idx + 1);
        expect(res.dailyUnlockBlockAt).toBe(3);
        expect(res.remainingQuota).toBe(5 - (idx + 1));
        expect(UnlockedContactDtoSchema.parse(res)).toEqual(res);
      }

      expect(prisma.contactUnlock.create).toHaveBeenCalledTimes(3);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it("blocks the 4th unlock in the same 24h window with 429 UNLOCK_DAILY_FAIR_USE_BLOCKED", async () => {
      prisma.contactUnlock.count
        .mockResolvedValueOnce(3) // totalUnlocksUsed (< 5)
        .mockResolvedValueOnce(3); // dailyUnlocksBefore (>= blockAt 3)

      let caught: unknown;
      try {
        await service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(HttpException);
      expect((caught as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect((caught as HttpException).getResponse()).toMatchObject({
        code: ErrorCode.UNLOCK_DAILY_FAIR_USE_BLOCKED,
      });
      expect(prisma.contactUnlock.create).not.toHaveBeenCalled();
    });

    it("allows 4th and 5th unlocks after 24h window resets, then rejects 6th with UNLOCK_QUOTA_EXHAUSTED", async () => {
      // 4th unlock (next day: 3 used total, 0 in last 24h)
      prisma.contactUnlock.count
        .mockResolvedValueOnce(3) // totalUnlocksUsed
        .mockResolvedValueOnce(0); // dailyUnlocksBefore
      const fourth = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.LISTING,
        sourceId,
      });
      expect(fourth.remainingQuota).toBe(1);
      expect(fourth.dailyUnlocksUsed).toBe(1);

      // 5th unlock (4 used total, 1 in last 24h)
      prisma.contactUnlock.count
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(1);
      const fifth = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.LISTING,
        sourceId,
      });
      expect(fifth.remainingQuota).toBe(0);
      expect(fifth.dailyUnlocksUsed).toBe(2);

      // 6th unlock (5 used total === quota 5)
      prisma.contactUnlock.count.mockResolvedValueOnce(5);
      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toThrow(ForbiddenException);

      prisma.contactUnlock.count.mockResolvedValueOnce(5);
      await expect(
        service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.UNLOCK_QUOTA_EXHAUSTED }),
      });

      // Only 4th and 5th created records
      expect(prisma.contactUnlock.create).toHaveBeenCalledTimes(2);
    });
  });

  describe("Premium 3-Stage Fair-Use Ladder (quota = null, warnAt = 10, monitorAt = 15, blockAt = 20)", () => {
    beforeEach(() => {
      prisma.subscription.findFirst.mockResolvedValue(
        makeSubscription({
          contactQuotaSnapshot: null,
          dailyUnlockWarnAtSnapshot: 10,
          dailyUnlockMonitorAtSnapshot: 15,
          dailyUnlockBlockAtSnapshot: 20,
        }),
      );
    });

    it("Unlock #9: succeeds with fairUseWarning === null and no admin notification", async () => {
      prisma.contactUnlock.count
        .mockResolvedValueOnce(50) // totalUnlocksUsed (ignored because quota === null)
        .mockResolvedValueOnce(8); // dailyUnlocksBefore => after = 9

      const res = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId,
      });

      expect(res.fairUseWarning).toBeNull();
      expect(res.dailyUnlocksUsed).toBe(9);
      expect(res.dailyUnlockBlockAt).toBe(20);
      expect(res.remainingQuota).toBeNull();
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(UnlockedContactDtoSchema.parse(res)).toEqual(res);
    });

    it("Unlock #10 (Stage 1): sets user fairUseWarning and sends no admin notification", async () => {
      prisma.contactUnlock.count
        .mockResolvedValueOnce(51)
        .mockResolvedValueOnce(9); // dailyUnlocksBefore => after = 10

      const res = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId,
      });

      expect(res.fairUseWarning).toBe(
        "Fair-use warning: you have unlocked 10 of 20 daily contacts.",
      );
      expect(res.dailyUnlocksUsed).toBe(10);
      expect(res.remainingQuota).toBeNull();
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(UnlockedContactDtoSchema.parse(res)).toEqual(res);
    });

    it("Unlock #15 (Stage 2): sets fairUseWarning AND creates FAIR_USE_ADMIN_ALERT notifications for all active ADMINs", async () => {
      prisma.contactUnlock.count
        .mockResolvedValueOnce(56)
        .mockResolvedValueOnce(14); // dailyUnlocksBefore => after = 15

      const res = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.BID,
        sourceId,
      });

      expect(res.fairUseWarning).toBeTruthy();
      expect(res.fairUseWarning).toContain("15");
      expect(res.dailyUnlocksUsed).toBe(15);
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { role: Role.ADMIN, status: AccountStatus.ACTIVE },
        select: { id: true },
      });
      expect(prisma.notification.create).toHaveBeenCalledTimes(2);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: admin1Id,
          type: NOTIFICATION_TYPES.FAIR_USE_ADMIN_ALERT,
          payload: {
            unlockerId,
            dailyUnlocksAfter: 15,
            blockAt: 20,
          },
        }),
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: admin2Id,
          type: NOTIFICATION_TYPES.FAIR_USE_ADMIN_ALERT,
          payload: {
            unlockerId,
            dailyUnlocksAfter: 15,
            blockAt: 20,
          },
        }),
      });
      expect(UnlockedContactDtoSchema.parse(res)).toEqual(res);
    });

    it("Unlock #20 (Stage 2 boundary): succeeds, warns user, and sends admin alert", async () => {
      prisma.contactUnlock.count
        .mockResolvedValueOnce(61)
        .mockResolvedValueOnce(19); // dailyUnlocksBefore => after = 20

      const res = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.LISTING,
        sourceId,
      });

      expect(res.dailyUnlocksUsed).toBe(20);
      expect(res.fairUseWarning).toBeTruthy();
      expect(res.fairUseWarning).toContain("20");
      expect(prisma.contactUnlock.create).toHaveBeenCalledTimes(1);
      expect(prisma.notification.create).toHaveBeenCalledTimes(2);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: NOTIFICATION_TYPES.FAIR_USE_ADMIN_ALERT,
          payload: {
            unlockerId,
            dailyUnlocksAfter: 20,
            blockAt: 20,
          },
        }),
      });
    });

    it("Unlock #21 (Stage 3): throws 429 UNLOCK_DAILY_FAIR_USE_BLOCKED automatically without admin action", async () => {
      prisma.contactUnlock.count
        .mockResolvedValueOnce(62)
        .mockResolvedValueOnce(20); // dailyUnlocksBefore === blockAt (20)

      let caught: unknown;
      try {
        await service.unlockContact({
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
        });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(HttpException);
      expect((caught as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect((caught as HttpException).getResponse()).toMatchObject({
        code: ErrorCode.UNLOCK_DAILY_FAIR_USE_BLOCKED,
      });
      expect(prisma.contactUnlock.create).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe("Buyer targets without BusinessProfile & rolling 24h window query", () => {
    it("returns null business fields cleanly when targetUser has no businessProfile and filters 24h window", async () => {
      prisma.user.findUnique.mockResolvedValue(
        makeTargetUser({
          role: Role.BUYER,
          phone: null,
          businessProfile: null,
        }),
      );
      prisma.contactUnlock.count
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0);

      const res = await service.unlockContact({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId,
      });

      const expectedSince = new Date(now.getTime() - 86_400_000);
      expect(prisma.contactUnlock.count).toHaveBeenNthCalledWith(2, {
        where: {
          unlockerId,
          createdAt: { gte: expectedSince },
        },
      });
      expect(res.businessName).toBeNull();
      expect(res.businessEmail).toBeNull();
      expect(res.contactPhone).toBeNull();
      expect(res.businessAddress).toBeNull();
      expect(res.phone).toBeNull();
      expect(UnlockedContactDtoSchema.parse(res)).toEqual(res);
    });
  });

  describe("External Prisma transaction (`tx`) pass-through for Step 3.2 BidsService", () => {
    it("acquires FOR UPDATE row locks via $queryRaw BEFORE counting total and daily unlocks", async () => {
      const callSequence: string[] = [];
      const tx = {
        $queryRaw: jest.fn().mockImplementation(async (strings: TemplateStringsArray) => {
          const sql = strings.join("?");
          if (sql.includes('"User"')) {
            callSequence.push("lock:User");
          } else if (sql.includes('"Subscription"')) {
            callSequence.push("lock:Subscription");
          } else {
            callSequence.push(`queryRaw:${sql}`);
          }
          return [{ id: subscriptionId }];
        }),
        user: {
          findUnique: jest.fn().mockResolvedValue(makeTargetUser()),
          findMany: jest.fn().mockResolvedValue([]),
        },
        contactUnlock: {
          findUnique: jest.fn().mockResolvedValue(null),
          count: jest.fn().mockImplementation(async () => {
            callSequence.push("contactUnlock.count");
            return 1;
          }),
          create: jest.fn().mockImplementation(async ({ data }) => {
            callSequence.push("contactUnlock.create");
            return { id: unlockId, ...data, createdAt: now };
          }),
        },
        subscription: {
          findFirst: jest.fn().mockImplementation(async () => {
            callSequence.push("subscription.findFirst");
            return makeSubscription();
          }),
        },
        notification: {
          create: jest.fn(),
        },
      };

      await service.unlockContact(
        {
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.BID,
          sourceId,
        },
        tx as never,
      );

      expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
      const userSql = (tx.$queryRaw.mock.calls[0][0] as TemplateStringsArray).join("?");
      const subSql = (tx.$queryRaw.mock.calls[1][0] as TemplateStringsArray).join("?");
      expect(userSql).toContain('FROM "User"');
      expect(userSql).toContain("FOR UPDATE");
      expect(tx.$queryRaw.mock.calls[0][1]).toBe(unlockerId);
      expect(subSql).toContain('FROM "Subscription"');
      expect(subSql).toContain("FOR UPDATE");
      expect(tx.$queryRaw.mock.calls[1][1]).toBe(subscriptionId);

      const lockSubIdx = callSequence.indexOf("lock:Subscription");
      const firstCountIdx = callSequence.indexOf("contactUnlock.count");
      expect(lockSubIdx).toBeGreaterThan(-1);
      expect(firstCountIdx).toBeGreaterThan(lockSubIdx);
    });

    it("executes all reads and writes directly on passed `tx` with SAVEPOINT/RELEASE SAVEPOINT on normal insert", async () => {
      const sqlOps: string[] = [];
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([]),
        $executeRawUnsafe: jest.fn().mockImplementation(async (sql: string) => {
          sqlOps.push(sql);
          return 0;
        }),
        user: {
          findUnique: jest.fn().mockResolvedValue(makeTargetUser()),
          findMany: jest.fn().mockResolvedValue([]),
        },
        contactUnlock: {
          findUnique: jest.fn().mockResolvedValue(null),
          count: jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(1),
          create: jest.fn().mockImplementation(async ({ data }) => {
            sqlOps.push("INSERT_CONTACT_UNLOCK");
            return {
              id: unlockId,
              ...data,
              createdAt: now,
            };
          }),
        },
        subscription: {
          findFirst: jest.fn().mockResolvedValue(makeSubscription()),
        },
        notification: {
          create: jest.fn(),
        },
      };

      const res = await service.unlockContact(
        {
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.BID,
          sourceId,
        },
        tx as never,
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(sqlOps).toEqual([
        "SAVEPOINT contact_unlock_insert",
        "INSERT_CONTACT_UNLOCK",
        "RELEASE SAVEPOINT contact_unlock_insert",
      ]);
      expect(tx.user.findUnique).toHaveBeenCalledWith({
        where: { id: targetUserId },
        include: { businessProfile: true },
      });
      expect(tx.contactUnlock.create).toHaveBeenCalledWith({
        data: {
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.BID,
          sourceId,
          subscriptionId,
        },
      });
      expect(res.alreadyUnlocked).toBe(false);
      expect(res.dailyUnlocksUsed).toBe(2);
      expect(res.remainingQuota).toBe(3);
    });

    it("rolls back to SAVEPOINT before re-reading on P2002 inside an external `tx` to prevent 25P02 aborted transaction", async () => {
      const sqlOps: string[] = [];
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([]),
        $executeRawUnsafe: jest.fn().mockImplementation(async (sql: string) => {
          sqlOps.push(sql);
          return 0;
        }),
        user: {
          findUnique: jest.fn().mockResolvedValue(makeTargetUser()),
          findMany: jest.fn(),
        },
        contactUnlock: {
          findUnique: jest
            .fn()
            .mockImplementationOnce(async () => {
              sqlOps.push("FIND_UNIQUE_INITIAL");
              return null;
            })
            .mockImplementationOnce(async () => {
              sqlOps.push("FIND_UNIQUE_RECOVERY");
              return {
                id: unlockId,
                unlockerId,
                targetUserId,
                sourceType: UnlockSource.BID,
                sourceId,
                subscriptionId,
                createdAt: now,
              };
            }),
          count: jest
            .fn()
            .mockResolvedValueOnce(1) // step 4
            .mockResolvedValueOnce(1) // step 5
            .mockResolvedValueOnce(2) // recovery dailyUnlocksUsed
            .mockResolvedValueOnce(2), // recovery totalUsed
          create: jest.fn().mockImplementationOnce(async () => {
            sqlOps.push("INSERT_P2002");
            throw Object.assign(new Error("Duplicate"), { code: "P2002" });
          }),
        },
        subscription: {
          findFirst: jest.fn().mockResolvedValue(makeSubscription()),
        },
        notification: {
          create: jest.fn(),
        },
      };

      const res = await service.unlockContact(
        {
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.BID,
          sourceId,
        },
        tx as never,
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(sqlOps).toEqual([
        "FIND_UNIQUE_INITIAL",
        "SAVEPOINT contact_unlock_insert",
        "INSERT_P2002",
        "ROLLBACK TO SAVEPOINT contact_unlock_insert",
        "RELEASE SAVEPOINT contact_unlock_insert",
        "FIND_UNIQUE_RECOVERY",
      ]);
      expect(res.alreadyUnlocked).toBe(true);
      expect(res.fairUseWarning).toBeNull();
      expect(res.remainingQuota).toBe(3);
    });
  });

  describe("Helper methods: hasUnlocked() & listMyUnlocks()", () => {
    it("hasUnlocked returns true when ContactUnlock row exists and false otherwise", async () => {
      prisma.contactUnlock.findUnique.mockResolvedValueOnce({ id: unlockId });
      await expect(service.hasUnlocked(unlockerId, targetUserId)).resolves.toBe(true);

      prisma.contactUnlock.findUnique.mockResolvedValueOnce(null);
      await expect(service.hasUnlocked(unlockerId, targetUserId)).resolves.toBe(false);
    });

    it("listMyUnlocks returns unlocked target summaries and contact details ordered newest first", async () => {
      const unlockedAt = new Date("2026-11-21T09:30:00.000Z");
      prisma.contactUnlock.findMany.mockResolvedValue([
        {
          id: unlockId,
          unlockerId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
          subscriptionId,
          createdAt: unlockedAt,
          target: {
            ...makeTargetUser(),
            passwordHash: "secret-hash-must-not-leak",
          },
        },
      ]);

      const items = await service.listMyUnlocks(unlockerId);

      expect(prisma.contactUnlock.findMany).toHaveBeenCalledWith({
        where: { unlockerId },
        include: {
          target: {
            include: { businessProfile: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });
      expect(items).toEqual([
        {
          id: unlockId,
          targetUserId,
          sourceType: UnlockSource.LISTING,
          sourceId,
          subscriptionId,
          unlockedAt: unlockedAt.toISOString(),
          fullName: "Adaeze Okafor",
          email: "supplier@africocoa.ng",
          phone: "+2348012345678",
          businessName: "AfriCocoa Exports Ltd",
          businessEmail: "trade@africocoa.ng",
          contactPhone: "+2348099999999",
          businessAddress: "12 Marina Road, Lagos",
        },
      ]);
      expect(items[0]).not.toHaveProperty("passwordHash");
    });
  });

  describe("SubscriptionsController & SubscriptionsModule integration", () => {
    it("exposes authenticated POST /contacts/unlock and GET /contacts/unlocked routes", async () => {
      const proto = SubscriptionsController.prototype;
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.unlockContact)).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, proto.unlockContact)).toBeUndefined();
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.listMyUnlocks)).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, proto.listMyUnlocks)).toBeUndefined();

      const subscriptionsService = {} as SubscriptionsService;
      const controller = new SubscriptionsController(subscriptionsService, service);

      const user: JwtUser = { sub: unlockerId, role: Role.BUYER };
      const unlockSpy = jest.spyOn(service, "unlockContact").mockResolvedValue({
        targetUserId,
        fullName: "Adaeze Okafor",
        email: "supplier@africocoa.ng",
        phone: "+2348012345678",
        businessName: "AfriCocoa Exports Ltd",
        businessEmail: "trade@africocoa.ng",
        contactPhone: "+2348099999999",
        businessAddress: "12 Marina Road, Lagos",
        alreadyUnlocked: false,
        fairUseWarning: null,
        dailyUnlocksUsed: 1,
        dailyUnlockBlockAt: 3,
        remainingQuota: 4,
      });
      const listSpy = jest.spyOn(service, "listMyUnlocks").mockResolvedValue([]);

      const dto = {
        targetUserId,
        sourceType: UnlockSource.LISTING,
        sourceId,
      } as UnlockContactDto;

      await controller.unlockContact(user, dto);
      expect(unlockSpy).toHaveBeenCalledWith({
        unlockerId,
        targetUserId,
        sourceType: UnlockSource.LISTING,
        sourceId,
      });

      await controller.listMyUnlocks(user);
      expect(listSpy).toHaveBeenCalledWith(unlockerId);
    });

    it("compiles SubscriptionsModule and exports ContactUnlockService", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [PrismaModule, SubscriptionsModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile();

      expect(moduleRef.get(ContactUnlockService)).toBeInstanceOf(ContactUnlockService);
      expect(moduleRef.get(SubscriptionsService)).toBeInstanceOf(SubscriptionsService);
      expect(moduleRef.get(SubscriptionsController)).toBeInstanceOf(SubscriptionsController);
      await moduleRef.close();
    });
  });

  describe("evaluateDailyFairUseLadder() pure decision logic", () => {
    it("returns stage 0 with no warning when below warnAt, and handles unlimited blockAt === null cleanly", () => {
      expect(
        evaluateDailyFairUseLadder({
          dailyUnlocksBefore: 5,
          warnAt: 10,
          monitorAt: 15,
          blockAt: 20,
        }),
      ).toEqual({
        blocked: false,
        stage: 0,
        notifyAdmins: false,
        fairUseWarning: null,
      });

      expect(
        evaluateDailyFairUseLadder({
          dailyUnlocksBefore: 9,
          warnAt: 10,
          monitorAt: null,
          blockAt: null,
        }),
      ).toEqual({
        blocked: false,
        stage: 1,
        notifyAdmins: false,
        fairUseWarning: "Fair-use warning: you have unlocked 10 of unlimited daily contacts.",
      });
    });
  });
});
