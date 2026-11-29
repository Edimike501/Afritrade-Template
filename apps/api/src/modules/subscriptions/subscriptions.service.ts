import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, Role as PrismaRole } from "@prisma/client";
import {
  bigintToSafeInt,
  ErrorCode,
  Role,
  RoleSchema,
  SubscriptionStatus,
  type CreateSubscriptionPlanInput,
  type SubscriptionDto,
  type SubscriptionPlanDto,
  type UpdateSubscriptionPlanInput,
} from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";

const MS_PER_DAY = 86_400_000;

type PlanWithCurrency = Prisma.SubscriptionPlanGetPayload<{
  include: { currency: true };
}>;

type SubscriptionWithPlanAndCurrency = Prisma.SubscriptionGetPayload<{
  include: { plan: true; currency: true };
}>;

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geo: GeoService,
  ) {}

  async listActivePlans(role?: Role): Promise<SubscriptionPlanDto[]> {
    if (role !== undefined) {
      const parsedRole = RoleSchema.safeParse(role);
      if (!parsedRole.success) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Invalid role filter: ${String(role)}`,
        });
      }
    }

    const plans = await this.prisma.subscriptionPlan.findMany({
      where: {
        isActive: true,
        ...(role ? { OR: [{ role: null }, { role }] } : {}),
      },
      include: { currency: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return plans.map((plan) => this.toPlanDto(plan));
  }

  async listAllPlansAdmin(): Promise<SubscriptionPlanDto[]> {
    const plans = await this.prisma.subscriptionPlan.findMany({
      include: { currency: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return plans.map((plan) => this.toPlanDto(plan));
  }

  async createPlan(
    adminId: string,
    input: CreateSubscriptionPlanInput,
  ): Promise<SubscriptionPlanDto> {
    const currency = await this.geo.requireCurrency(input.price.currency);

    const existing = await this.prisma.subscriptionPlan.findUnique({
      where: { code: input.code },
    });
    if (existing) {
      throw new ConflictException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Subscription plan code "${input.code}" already exists`,
      });
    }

    this.assertValidDailyThresholds(
      input.dailyUnlockWarnAt ?? null,
      input.dailyUnlockMonitorAt ?? null,
      input.dailyUnlockBlockAt ?? null,
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const plan = await tx.subscriptionPlan.create({
        data: {
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          role: (input.role ?? null) as PrismaRole | null,
          priceMinor: BigInt(input.price.amountMinor),
          currencyId: currency.id,
          durationDays: input.durationDays,
          contactQuota: input.contactQuota,
          dailyUnlockWarnAt: input.dailyUnlockWarnAt ?? null,
          dailyUnlockMonitorAt: input.dailyUnlockMonitorAt ?? null,
          dailyUnlockBlockAt: input.dailyUnlockBlockAt ?? null,
          searchBoost: input.searchBoost ?? 0,
          isActive: input.isActive ?? true,
          sortOrder: input.sortOrder ?? 0,
        },
        include: { currency: true },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "CREATE_SUBSCRIPTION_PLAN",
          targetType: "SubscriptionPlan",
          targetId: plan.id,
          metadata: {
            code: plan.code,
            name: plan.name,
            role: plan.role,
            priceMinor: plan.priceMinor.toString(),
            currencyCode: currency.code,
            durationDays: plan.durationDays,
            contactQuota: plan.contactQuota,
            dailyUnlockWarnAt: plan.dailyUnlockWarnAt,
            dailyUnlockMonitorAt: plan.dailyUnlockMonitorAt,
            dailyUnlockBlockAt: plan.dailyUnlockBlockAt,
            searchBoost: plan.searchBoost,
            isActive: plan.isActive,
            sortOrder: plan.sortOrder,
          },
        },
      });

      return plan;
    });

    return this.toPlanDto(created);
  }

  async updatePlan(
    adminId: string,
    planId: string,
    input: UpdateSubscriptionPlanInput,
  ): Promise<SubscriptionPlanDto> {
    const existing = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
      include: { currency: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.SUBSCRIPTION_PLAN_NOT_FOUND,
        message: `Subscription plan ${planId} not found`,
      });
    }

    if (input.code !== undefined && input.code !== existing.code) {
      const conflicting = await this.prisma.subscriptionPlan.findUnique({
        where: { code: input.code },
      });
      if (conflicting) {
        throw new ConflictException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Subscription plan code "${input.code}" already exists`,
        });
      }
    }

    const currency =
      input.price !== undefined
        ? await this.geo.requireCurrency(input.price.currency)
        : existing.currency;

    const nextWarnAt =
      input.dailyUnlockWarnAt !== undefined ? input.dailyUnlockWarnAt : existing.dailyUnlockWarnAt;
    const nextMonitorAt =
      input.dailyUnlockMonitorAt !== undefined
        ? input.dailyUnlockMonitorAt
        : existing.dailyUnlockMonitorAt;
    const nextBlockAt =
      input.dailyUnlockBlockAt !== undefined
        ? input.dailyUnlockBlockAt
        : existing.dailyUnlockBlockAt;
    this.assertValidDailyThresholds(nextWarnAt, nextMonitorAt, nextBlockAt);

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.subscriptionPlan.update({
        where: { id: planId },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.role !== undefined ? { role: input.role as PrismaRole | null } : {}),
          ...(input.price !== undefined
            ? {
                priceMinor: BigInt(input.price.amountMinor),
                currencyId: currency.id,
              }
            : {}),
          ...(input.durationDays !== undefined ? { durationDays: input.durationDays } : {}),
          ...(input.contactQuota !== undefined ? { contactQuota: input.contactQuota } : {}),
          ...(input.dailyUnlockWarnAt !== undefined
            ? { dailyUnlockWarnAt: input.dailyUnlockWarnAt }
            : {}),
          ...(input.dailyUnlockMonitorAt !== undefined
            ? { dailyUnlockMonitorAt: input.dailyUnlockMonitorAt }
            : {}),
          ...(input.dailyUnlockBlockAt !== undefined
            ? { dailyUnlockBlockAt: input.dailyUnlockBlockAt }
            : {}),
          ...(input.searchBoost !== undefined ? { searchBoost: input.searchBoost } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        },
        include: { currency: true },
      });

      const auditChanges: Prisma.InputJsonObject = {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.price !== undefined
          ? {
              price: {
                amountMinor: input.price.amountMinor,
                currency: currency.code,
              },
            }
          : {}),
        ...(input.durationDays !== undefined ? { durationDays: input.durationDays } : {}),
        ...(input.contactQuota !== undefined ? { contactQuota: input.contactQuota } : {}),
        ...(input.dailyUnlockWarnAt !== undefined
          ? { dailyUnlockWarnAt: input.dailyUnlockWarnAt }
          : {}),
        ...(input.dailyUnlockMonitorAt !== undefined
          ? { dailyUnlockMonitorAt: input.dailyUnlockMonitorAt }
          : {}),
        ...(input.dailyUnlockBlockAt !== undefined
          ? { dailyUnlockBlockAt: input.dailyUnlockBlockAt }
          : {}),
        ...(input.searchBoost !== undefined ? { searchBoost: input.searchBoost } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      };

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "UPDATE_SUBSCRIPTION_PLAN",
          targetType: "SubscriptionPlan",
          targetId: planId,
          metadata: {
            previous: {
              code: existing.code,
              name: existing.name,
              role: existing.role,
              priceMinor: existing.priceMinor.toString(),
              currencyCode: existing.currency.code,
              durationDays: existing.durationDays,
              contactQuota: existing.contactQuota,
              dailyUnlockWarnAt: existing.dailyUnlockWarnAt,
              dailyUnlockMonitorAt: existing.dailyUnlockMonitorAt,
              dailyUnlockBlockAt: existing.dailyUnlockBlockAt,
              searchBoost: existing.searchBoost,
              isActive: existing.isActive,
              sortOrder: existing.sortOrder,
            },
            changes: auditChanges,
          },
        },
      });

      return saved;
    });

    return this.toPlanDto(updated);
  }

  async createSubscription(
    userId: string,
    planId: string,
    userRole?: Role,
  ): Promise<SubscriptionDto> {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
      include: { currency: true },
    });

    if (!plan) {
      throw new NotFoundException({
        code: ErrorCode.SUBSCRIPTION_PLAN_NOT_FOUND,
        message: `Subscription plan ${planId} not found`,
      });
    }

    if (!plan.isActive) {
      throw new BadRequestException({
        code: ErrorCode.SUBSCRIPTION_PLAN_INACTIVE,
        message: `Subscription plan "${plan.code}" is no longer active`,
      });
    }

    if (plan.role !== null) {
      const resolvedRole =
        userRole ??
        (
          await this.prisma.user.findUnique({
            where: { id: userId },
            select: { role: true },
          })
        )?.role;

      if (resolvedRole !== plan.role) {
        throw new ForbiddenException({
          code: ErrorCode.AUTH_FORBIDDEN,
          message: `Subscription plan "${plan.code}" is restricted to ${plan.role} accounts`,
        });
      }
    }

    const isFreePlan = plan.priceMinor === 0n;
    const now = new Date();
    const endsAt =
      isFreePlan && plan.durationDays !== null && plan.durationDays !== undefined
        ? new Date(now.getTime() + plan.durationDays * MS_PER_DAY)
        : null;

    const snapshotData = {
      userId,
      planId: plan.id,
      status: isFreePlan ? SubscriptionStatus.ACTIVE : SubscriptionStatus.PENDING_PAYMENT,
      startsAt: isFreePlan ? now : null,
      endsAt: isFreePlan ? endsAt : null,
      priceMinorSnapshot: plan.priceMinor,
      currencyId: plan.currencyId,
      durationDaysSnapshot: plan.durationDays,
      contactQuotaSnapshot: plan.contactQuota,
      dailyUnlockWarnAtSnapshot: plan.dailyUnlockWarnAt,
      dailyUnlockMonitorAtSnapshot: plan.dailyUnlockMonitorAt,
      dailyUnlockBlockAtSnapshot: plan.dailyUnlockBlockAt,
    };

    const created = isFreePlan
      ? await this.prisma.$transaction(async (tx) => {
          await tx.subscription.updateMany({
            where: { userId, status: SubscriptionStatus.ACTIVE },
            data: { status: SubscriptionStatus.EXPIRED },
          });

          return tx.subscription.create({
            data: snapshotData,
            include: { plan: true, currency: true },
          });
        })
      : await this.prisma.subscription.create({
          data: snapshotData,
          include: { plan: true, currency: true },
        });

    return this.toSubscriptionDto(created, 0, 0);
  }

  async getMyActiveSubscription(userId: string): Promise<SubscriptionDto | null> {
    const active = await this.prisma.subscription.findFirst({
      where: {
        userId,
        status: SubscriptionStatus.ACTIVE,
      },
      include: { plan: true, currency: true },
      orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }],
    });

    if (!active) {
      return null;
    }

    const now = new Date();
    if (active.endsAt !== null && active.endsAt <= now) {
      await this.prisma.subscription.update({
        where: { id: active.id },
        data: { status: SubscriptionStatus.EXPIRED },
      });
      return null;
    }

    const since24h = new Date(now.getTime() - MS_PER_DAY);
    const [unlocksUsed, dailyUnlocksUsed] = await Promise.all([
      this.prisma.contactUnlock.count({
        where: { subscriptionId: active.id },
      }),
      this.prisma.contactUnlock.count({
        where: {
          unlockerId: userId,
          createdAt: { gte: since24h },
        },
      }),
    ]);

    return this.toSubscriptionDto(active, unlocksUsed, dailyUnlocksUsed);
  }

  private assertValidDailyThresholds(
    warnAt: number | null,
    monitorAt: number | null,
    blockAt: number | null,
  ): void {
    if (warnAt !== null && monitorAt !== null && !(warnAt < monitorAt)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "dailyUnlockWarnAt must be strictly less than dailyUnlockMonitorAt",
      });
    }
    if (monitorAt !== null && blockAt !== null && !(monitorAt < blockAt)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "dailyUnlockMonitorAt must be strictly less than dailyUnlockBlockAt",
      });
    }
    if (warnAt !== null && blockAt !== null && !(warnAt < blockAt)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "dailyUnlockWarnAt must be strictly less than dailyUnlockBlockAt",
      });
    }
  }

  private toPlanDto(plan: PlanWithCurrency): SubscriptionPlanDto {
    return {
      id: plan.id,
      code: plan.code,
      name: plan.name,
      description: plan.description ?? null,
      role: (plan.role as Role | null) ?? null,
      price: {
        amountMinor: bigintToSafeInt(plan.priceMinor),
        currency: plan.currency.code,
      },
      durationDays: plan.durationDays ?? null,
      contactQuota: plan.contactQuota ?? null,
      dailyUnlockWarnAt: plan.dailyUnlockWarnAt ?? null,
      dailyUnlockMonitorAt: plan.dailyUnlockMonitorAt ?? null,
      dailyUnlockBlockAt: plan.dailyUnlockBlockAt ?? null,
      searchBoost: plan.searchBoost,
      isActive: plan.isActive,
      sortOrder: plan.sortOrder,
      createdAt: plan.createdAt.toISOString(),
      updatedAt: plan.updatedAt.toISOString(),
    };
  }

  private toSubscriptionDto(
    subscription: SubscriptionWithPlanAndCurrency,
    unlocksUsed: number,
    dailyUnlocksUsed: number,
  ): SubscriptionDto {
    const remainingQuota =
      subscription.contactQuotaSnapshot === null
        ? null
        : Math.max(0, subscription.contactQuotaSnapshot - unlocksUsed);

    return {
      id: subscription.id,
      userId: subscription.userId,
      planId: subscription.planId,
      ...(subscription.plan
        ? {
            plan: {
              id: subscription.plan.id,
              code: subscription.plan.code,
              name: subscription.plan.name,
              searchBoost: subscription.plan.searchBoost,
            },
          }
        : {}),
      status: subscription.status as SubscriptionStatus,
      startsAt: subscription.startsAt ? subscription.startsAt.toISOString() : null,
      endsAt: subscription.endsAt ? subscription.endsAt.toISOString() : null,
      priceSnapshot: {
        amountMinor: bigintToSafeInt(subscription.priceMinorSnapshot),
        currency: subscription.currency.code,
      },
      durationDaysSnapshot: subscription.durationDaysSnapshot ?? null,
      contactQuotaSnapshot: subscription.contactQuotaSnapshot ?? null,
      dailyUnlockWarnAtSnapshot: subscription.dailyUnlockWarnAtSnapshot ?? null,
      dailyUnlockMonitorAtSnapshot: subscription.dailyUnlockMonitorAtSnapshot ?? null,
      dailyUnlockBlockAtSnapshot: subscription.dailyUnlockBlockAtSnapshot ?? null,
      remainingQuota,
      dailyUnlocksUsed,
      createdAt: subscription.createdAt.toISOString(),
    };
  }
}
