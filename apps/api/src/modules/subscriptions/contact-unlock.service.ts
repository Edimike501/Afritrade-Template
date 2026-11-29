import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, UnlockSource as PrismaUnlockSource } from "@prisma/client";
import {
  AccountStatus,
  ErrorCode,
  NOTIFICATION_TYPES,
  Role,
  SubscriptionStatus,
  UnlockSource,
  type UnlockedContactDto,
} from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";

const MS_PER_DAY = 86_400_000;

type DbClient = Prisma.TransactionClient | PrismaService;

type TargetUserWithProfile = Prisma.UserGetPayload<{
  include: { businessProfile: true };
}>;

export interface MyContactUnlockItem {
  id: string;
  targetUserId: string;
  sourceType: UnlockSource;
  sourceId: string;
  subscriptionId: string;
  unlockedAt: string;
  fullName: string;
  email: string;
  phone: string | null;
  businessName: string | null;
  businessEmail: string | null;
  contactPhone: string | null;
  businessAddress: string | null;
}

export interface FairUseDecision {
  blocked: boolean;
  stage: 0 | 1 | 2 | 3;
  notifyAdmins: boolean;
  fairUseWarning: string | null;
}

export function evaluateDailyFairUseLadder(params: {
  dailyUnlocksBefore: number;
  warnAt: number | null;
  monitorAt: number | null;
  blockAt: number | null;
}): FairUseDecision {
  const { dailyUnlocksBefore, warnAt, monitorAt, blockAt } = params;

  if (blockAt !== null && dailyUnlocksBefore >= blockAt) {
    return {
      blocked: true,
      stage: 3,
      notifyAdmins: false,
      fairUseWarning: null,
    };
  }

  const dailyUnlocksAfter = dailyUnlocksBefore + 1;
  const limitLabel = blockAt !== null ? String(blockAt) : "unlimited";

  if (monitorAt !== null && dailyUnlocksAfter >= monitorAt) {
    return {
      blocked: false,
      stage: 2,
      notifyAdmins: true,
      fairUseWarning: `Fair-use warning: you have unlocked ${dailyUnlocksAfter} of ${limitLabel} daily contacts. Activity has been flagged for monitoring.`,
    };
  }

  if (warnAt !== null && dailyUnlocksAfter >= warnAt) {
    return {
      blocked: false,
      stage: 1,
      notifyAdmins: false,
      fairUseWarning: `Fair-use warning: you have unlocked ${dailyUnlocksAfter} of ${limitLabel} daily contacts.`,
    };
  }

  return {
    blocked: false,
    stage: 0,
    notifyAdmins: false,
    fairUseWarning: null,
  };
}

class ConcurrentUnlockRaceError extends Error {
  constructor(readonly originalError: unknown) {
    super("Concurrent contact unlock race detected");
  }
}

function isPrismaUniqueError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

@Injectable()
export class ContactUnlockService {
  constructor(private readonly prisma: PrismaService) {}

  async unlockContact(
    params: {
      unlockerId: string;
      targetUserId: string;
      sourceType: UnlockSource;
      sourceId: string;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<UnlockedContactDto> {
    if (params.unlockerId === params.targetUserId) {
      throw new BadRequestException({
        code: ErrorCode.UNLOCK_SELF_FORBIDDEN,
        message: "You cannot unlock your own contact",
      });
    }

    if (tx) {
      return this.executeUnlock(tx, params, true);
    }

    try {
      return await this.prisma.$transaction((client) =>
        this.executeUnlock(client, params, false),
      );
    } catch (error) {
      if (error instanceof ConcurrentUnlockRaceError) {
        const now = new Date();
        const existing = await this.prisma.contactUnlock.findUnique({
          where: {
            unlockerId_targetUserId: {
              unlockerId: params.unlockerId,
              targetUserId: params.targetUserId,
            },
          },
        });
        const targetUser = await this.prisma.user.findUnique({
          where: { id: params.targetUserId },
          include: { businessProfile: true },
        });
        if (existing && targetUser && targetUser.status === AccountStatus.ACTIVE) {
          return this.buildAlreadyUnlockedResponse(
            this.prisma,
            params.unlockerId,
            targetUser,
            now,
          );
        }
        throw error.originalError;
      }
      throw error;
    }
  }

  async hasUnlocked(unlockerId: string, targetUserId: string): Promise<boolean> {
    const existing = await this.prisma.contactUnlock.findUnique({
      where: {
        unlockerId_targetUserId: { unlockerId, targetUserId },
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async listMyUnlocks(unlockerId: string): Promise<MyContactUnlockItem[]> {
    const unlocks = await this.prisma.contactUnlock.findMany({
      where: { unlockerId },
      include: {
        target: {
          include: { businessProfile: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return unlocks.map((unlock) => ({
      id: unlock.id,
      targetUserId: unlock.targetUserId,
      sourceType: unlock.sourceType as UnlockSource,
      sourceId: unlock.sourceId,
      subscriptionId: unlock.subscriptionId,
      unlockedAt: unlock.createdAt.toISOString(),
      fullName: unlock.target.fullName,
      email: unlock.target.email,
      phone: unlock.target.phone ?? null,
      businessName: unlock.target.businessProfile?.businessName ?? null,
      businessEmail: unlock.target.businessProfile?.businessEmail ?? null,
      contactPhone: unlock.target.businessProfile?.contactPhone ?? null,
      businessAddress: unlock.target.businessProfile?.businessAddress ?? null,
    }));
  }

  private async executeUnlock(
    db: DbClient,
    params: {
      unlockerId: string;
      targetUserId: string;
      sourceType: UnlockSource;
      sourceId: string;
    },
    hasExternalTx: boolean,
  ): Promise<UnlockedContactDto> {
    const { unlockerId, targetUserId, sourceType, sourceId } = params;
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - MS_PER_DAY);

    // 2. Target lookup
    const targetUser = await db.user.findUnique({
      where: { id: targetUserId },
      include: { businessProfile: true },
    });

    if (!targetUser || targetUser.status !== AccountStatus.ACTIVE) {
      throw new NotFoundException({
        code: ErrorCode.UNLOCK_TARGET_NOT_FOUND,
        message: "Target user not found",
      });
    }

    // 3. Idempotency check FIRST (re-viewing never costs a credit or hits daily cap)
    const existingUnlock = await db.contactUnlock.findUnique({
      where: {
        unlockerId_targetUserId: { unlockerId, targetUserId },
      },
    });

    if (existingUnlock) {
      return this.buildAlreadyUnlockedResponse(db, unlockerId, targetUser, now);
    }

    // 4. Serialize concurrent unlocks for this user/subscription (RULES §8), then check active subscription & quota
    const canQueryRaw = typeof (db as { $queryRaw?: unknown }).$queryRaw === "function";
    if (canQueryRaw) {
      await db.$queryRaw`SELECT id FROM "User" WHERE id = ${unlockerId} FOR UPDATE`;
    }

    const subscription = await this.findActiveSubscription(db, unlockerId, now);
    if (!subscription || subscription.contactQuotaSnapshot === 0) {
      throw new ForbiddenException({
        code: ErrorCode.SUBSCRIPTION_REQUIRED,
        message: "An active paid subscription is required to unlock contact details",
      });
    }

    if (canQueryRaw) {
      await db.$queryRaw`SELECT id FROM "Subscription" WHERE id = ${subscription.id} FOR UPDATE`;
    }

    const totalUnlocksUsed = await db.contactUnlock.count({
      where: { subscriptionId: subscription.id },
    });

    if (
      subscription.contactQuotaSnapshot !== null &&
      totalUnlocksUsed >= subscription.contactQuotaSnapshot
    ) {
      throw new ForbiddenException({
        code: ErrorCode.UNLOCK_QUOTA_EXHAUSTED,
        message: "Your subscription contact unlock quota has been exhausted",
      });
    }

    // 5. 3-Stage Per-Plan Daily Fair-Use Ladder (rolling 24-hour window)
    const dailyUnlocksBefore = await db.contactUnlock.count({
      where: {
        unlockerId,
        createdAt: { gte: twentyFourHoursAgo },
      },
    });

    const decision = evaluateDailyFairUseLadder({
      dailyUnlocksBefore,
      warnAt: subscription.dailyUnlockWarnAtSnapshot ?? null,
      monitorAt: subscription.dailyUnlockMonitorAtSnapshot ?? null,
      blockAt: subscription.dailyUnlockBlockAtSnapshot ?? null,
    });

    if (decision.blocked) {
      throw new HttpException(
        {
          code: ErrorCode.UNLOCK_DAILY_FAIR_USE_BLOCKED,
          message: "Daily fair-use unlock limit reached. Please try again in 24 hours.",
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Create append-only ContactUnlock row (with PostgreSQL SAVEPOINT inside external tx to prevent 25P02 on P2002)
    const canUseSavepoint =
      hasExternalTx && typeof (db as { $executeRawUnsafe?: unknown }).$executeRawUnsafe === "function";

    if (canUseSavepoint) {
      await db.$executeRawUnsafe("SAVEPOINT contact_unlock_insert");
    }

    try {
      await db.contactUnlock.create({
        data: {
          unlockerId,
          targetUserId,
          sourceType: sourceType as PrismaUnlockSource,
          sourceId,
          subscriptionId: subscription.id,
        },
      });
      if (canUseSavepoint) {
        await db.$executeRawUnsafe("RELEASE SAVEPOINT contact_unlock_insert");
      }
    } catch (error) {
      if (isPrismaUniqueError(error)) {
        if (!hasExternalTx) {
          throw new ConcurrentUnlockRaceError(error);
        }
        if (canUseSavepoint) {
          await db.$executeRawUnsafe("ROLLBACK TO SAVEPOINT contact_unlock_insert");
          await db.$executeRawUnsafe("RELEASE SAVEPOINT contact_unlock_insert");
        }
        const racedUnlock = await db.contactUnlock.findUnique({
          where: {
            unlockerId_targetUserId: { unlockerId, targetUserId },
          },
        });
        if (racedUnlock) {
          return this.buildAlreadyUnlockedResponse(db, unlockerId, targetUser, now);
        }
      } else if (canUseSavepoint) {
        try {
          await db.$executeRawUnsafe("ROLLBACK TO SAVEPOINT contact_unlock_insert");
          await db.$executeRawUnsafe("RELEASE SAVEPOINT contact_unlock_insert");
        } catch {
          // Preserve original error if transaction connection is already broken
        }
      }
      throw error;
    }

    const dailyUnlocksAfter = dailyUnlocksBefore + 1;

    if (decision.notifyAdmins) {
      const activeAdmins = await db.user.findMany({
        where: { role: Role.ADMIN, status: AccountStatus.ACTIVE },
        select: { id: true },
      });

      const blockAt = subscription.dailyUnlockBlockAtSnapshot ?? null;
      await Promise.all(
        activeAdmins.map((admin) =>
          db.notification.create({
            data: {
              userId: admin.id,
              type: NOTIFICATION_TYPES.FAIR_USE_ADMIN_ALERT,
              title: "Daily contact unlock fair-use threshold reached",
              body: `User ${unlockerId} has unlocked ${dailyUnlocksAfter} of ${blockAt ?? "unlimited"} daily contacts.`,
              payload: {
                unlockerId,
                dailyUnlocksAfter,
                blockAt,
              },
            },
          }),
        ),
      );
    }

    const remainingQuota =
      subscription.contactQuotaSnapshot === null
        ? null
        : Math.max(0, subscription.contactQuotaSnapshot - (totalUnlocksUsed + 1));

    return this.toUnlockedContactDto({
      targetUser,
      alreadyUnlocked: false,
      fairUseWarning: decision.fairUseWarning,
      dailyUnlocksUsed: dailyUnlocksAfter,
      dailyUnlockBlockAt: subscription.dailyUnlockBlockAtSnapshot ?? null,
      remainingQuota,
    });
  }

  private async findActiveSubscription(db: DbClient, userId: string, now: Date) {
    const subscription = await db.subscription.findFirst({
      where: {
        userId,
        status: SubscriptionStatus.ACTIVE,
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }],
    });

    if (!subscription) {
      return null;
    }

    if (subscription.endsAt !== null && subscription.endsAt <= now) {
      return null;
    }

    return subscription;
  }

  private async buildAlreadyUnlockedResponse(
    db: DbClient,
    unlockerId: string,
    targetUser: TargetUserWithProfile,
    now: Date,
  ): Promise<UnlockedContactDto> {
    const twentyFourHoursAgo = new Date(now.getTime() - MS_PER_DAY);
    const [activeSubscription, dailyUnlocksUsed] = await Promise.all([
      this.findActiveSubscription(db, unlockerId, now),
      db.contactUnlock.count({
        where: {
          unlockerId,
          createdAt: { gte: twentyFourHoursAgo },
        },
      }),
    ]);

    let remainingQuota: number | null = 0;
    if (activeSubscription) {
      if (activeSubscription.contactQuotaSnapshot === null) {
        remainingQuota = null;
      } else {
        const totalUsed = await db.contactUnlock.count({
          where: { subscriptionId: activeSubscription.id },
        });
        remainingQuota = Math.max(0, activeSubscription.contactQuotaSnapshot - totalUsed);
      }
    }

    return this.toUnlockedContactDto({
      targetUser,
      alreadyUnlocked: true,
      fairUseWarning: null,
      dailyUnlocksUsed,
      dailyUnlockBlockAt: activeSubscription?.dailyUnlockBlockAtSnapshot ?? null,
      remainingQuota,
    });
  }

  private toUnlockedContactDto(input: {
    targetUser: TargetUserWithProfile;
    alreadyUnlocked: boolean;
    fairUseWarning: string | null;
    dailyUnlocksUsed: number;
    dailyUnlockBlockAt: number | null;
    remainingQuota: number | null;
  }): UnlockedContactDto {
    const {
      targetUser,
      alreadyUnlocked,
      fairUseWarning,
      dailyUnlocksUsed,
      dailyUnlockBlockAt,
      remainingQuota,
    } = input;

    return {
      targetUserId: targetUser.id,
      fullName: targetUser.fullName,
      email: targetUser.email,
      phone: targetUser.phone ?? null,
      businessName: targetUser.businessProfile?.businessName ?? null,
      businessEmail: targetUser.businessProfile?.businessEmail ?? null,
      contactPhone: targetUser.businessProfile?.contactPhone ?? null,
      businessAddress: targetUser.businessProfile?.businessAddress ?? null,
      alreadyUnlocked,
      fairUseWarning,
      dailyUnlocksUsed,
      dailyUnlockBlockAt,
      remainingQuota,
    };
  }
}
