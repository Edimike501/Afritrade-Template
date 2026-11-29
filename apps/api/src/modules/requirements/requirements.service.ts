import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  AccountStatus,
  bigintToSafeInt,
  ErrorCode,
  MediaModerationStatus,
  NOTIFICATION_TYPES,
  RequirementStatus,
  TicketStatus,
  TrustLevel,
  type CreateRequirementInput,
  type MediaAssetDto,
  type ModerateRequirementInput,
  type RequirementDto,
  type RequirementQuery,
  type UpdateRequirementInput,
} from "@afritrade/shared";
import { Paginated } from "../../common/paginated";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import { MediaService } from "../media/media.service";
import { SettingsService } from "../settings/settings.service";
import { containsContactLeak } from "./contact-leak.validator";

const MS_PER_DAY = 86_400_000;

const REQUIREMENT_INCLUDE = {
  buyer: {
    select: {
      id: true,
      fullName: true,
      trustLevel: true,
      status: true,
    },
  },
  category: {
    select: {
      id: true,
      slug: true,
      name: true,
    },
  },
  unit: {
    select: {
      id: true,
      code: true,
      label: true,
    },
  },
  destinationCountry: {
    select: {
      id: true,
      isoCode: true,
      name: true,
    },
  },
  budgetCurrency: {
    select: {
      id: true,
      code: true,
    },
  },
  images: {
    orderBy: { sortOrder: "asc" as const },
  },
  _count: {
    select: { bids: true },
  },
} as const;

type RequirementWithRelations = Prisma.RequirementGetPayload<{
  include: typeof REQUIREMENT_INCLUDE;
}>;

@Injectable()
export class RequirementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly geo: GeoService,
    private readonly mediaService: MediaService,
  ) {}

  async create(buyerId: string, input: CreateRequirementInput): Promise<RequirementDto> {
    this.assertNoContactLeak(input.title, input.description);

    const buyer = await this.prisma.user.findUnique({
      where: { id: buyerId },
      select: { id: true, fullName: true, trustLevel: true, status: true },
    });
    if (!buyer) {
      throw new NotFoundException({
        code: ErrorCode.USER_NOT_FOUND,
        message: "Buyer account not found",
      });
    }
    if ((buyer.status as unknown as AccountStatus) !== AccountStatus.ACTIVE) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "Account is suspended or blacklisted",
      });
    }

    const [category, unit, country, currency, defaultExpiryDays] = await Promise.all([
      this.geo.requireCategory(input.categoryId),
      this.geo.requireMeasureUnit(input.unitId),
      this.geo.requireCountry(input.destinationCountryCode),
      input.targetBudget ? this.geo.requireCurrency(input.targetBudget.currency) : Promise.resolve(null),
      this.settings.get("requirements.default_expiry_days"),
    ]);

    const initialStatus =
      (buyer.trustLevel as unknown as TrustLevel) === TrustLevel.TRUSTED
        ? RequirementStatus.OPEN
        : RequirementStatus.PENDING_REVIEW;

    const now = new Date();
    const expiresAt = new Date(now.getTime() + defaultExpiryDays * MS_PER_DAY);

    const { created, attachedImages } = await this.prisma.$transaction(async (tx) => {
      const record = await tx.requirement.create({
        data: {
          buyerId,
          title: input.title,
          description: input.description,
          categoryId: category.id,
          quantity: input.quantity,
          unitId: unit.id,
          isRecurring: input.isRecurring ?? false,
          destinationCountryId: country.id,
          destinationCity: input.destinationCity,
          deliveryPort: input.deliveryPort ?? null,
          targetBudgetMinor: input.targetBudget ? BigInt(input.targetBudget.amountMinor) : null,
          budgetCurrencyId: currency ? currency.id : null,
          status: initialStatus,
          expiresAt,
        },
        include: REQUIREMENT_INCLUDE,
      });

      const attached = input.mediaAssetIds?.length
        ? await this.mediaService.attachAssets(
            {
              ownerId: buyerId,
              assetIds: input.mediaAssetIds,
              target: { type: "requirement", id: record.id },
            },
            tx,
          )
        : undefined;

      if (
        initialStatus === RequirementStatus.OPEN &&
        attached &&
        attached.length > 0
      ) {
        await tx.mediaAsset.updateMany({
          where: { id: { in: attached.map((a) => a.id) } },
          data: { moderationStatus: MediaModerationStatus.APPROVED },
        });
      }

      return { created: record, attachedImages: attached };
    });

    return this.toRequirementDto(created, {
      overrideImages: attachedImages && attachedImages.length > 0 ? attachedImages : undefined,
    });
  }

  async listPublic(query: RequirementQuery): Promise<Paginated<RequirementDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    if (query.status && query.status !== RequirementStatus.OPEN) {
      return new Paginated([], { page, limit, total: 0 });
    }

    const now = new Date();
    const where = this.buildFilterWhere(query, {
      status: RequirementStatus.OPEN,
      expiresAt: { gt: now },
    });

    const [total, items] = await Promise.all([
      this.prisma.requirement.count({ where }),
      this.prisma.requirement.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: REQUIREMENT_INCLUDE,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return new Paginated(
      items.map((item) => this.toRequirementDto(item, { publicView: true })),
      { page, limit, total },
    );
  }

  async getPublicById(id: string): Promise<RequirementDto> {
    const now = new Date();
    const record = await this.prisma.requirement.findUnique({
      where: { id },
      include: REQUIREMENT_INCLUDE,
    });

    if (
      !record ||
      (record.status as unknown as RequirementStatus) !== RequirementStatus.OPEN ||
      record.expiresAt <= now
    ) {
      throw new NotFoundException({
        code: ErrorCode.REQUIREMENT_NOT_FOUND,
        message: "Requirement not found",
      });
    }

    return this.toRequirementDto(record, { publicView: true });
  }

  async listMine(buyerId: string, query: RequirementQuery): Promise<Paginated<RequirementDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where = this.buildFilterWhere(query, {
      buyerId,
      ...(query.status ? { status: query.status } : {}),
    });

    const [total, items] = await Promise.all([
      this.prisma.requirement.count({ where }),
      this.prisma.requirement.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: REQUIREMENT_INCLUDE,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return new Paginated(
      items.map((item) => this.toRequirementDto(item)),
      { page, limit, total },
    );
  }

  async update(
    buyerId: string,
    id: string,
    input: UpdateRequirementInput,
  ): Promise<RequirementDto> {
    const existing = await this.prisma.requirement.findUnique({
      where: { id },
      include: REQUIREMENT_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.REQUIREMENT_NOT_FOUND,
        message: "Requirement not found",
      });
    }
    if (existing.buyerId !== buyerId) {
      throw new ForbiddenException({
        code: ErrorCode.REQUIREMENT_FORBIDDEN,
        message: "You can only update your own requirements",
      });
    }

    const currentStatus = existing.status as unknown as RequirementStatus;
    if (
      currentStatus !== RequirementStatus.PENDING_REVIEW &&
      currentStatus !== RequirementStatus.OPEN
    ) {
      throw new BadRequestException({
        code: ErrorCode.REQUIREMENT_NOT_OPEN,
        message: `Cannot edit requirement in status ${currentStatus}`,
      });
    }

    this.assertNoContactLeak(input.title, input.description);

    const [category, unit, country, currency] = await Promise.all([
      input.categoryId !== undefined ? this.geo.requireCategory(input.categoryId) : Promise.resolve(null),
      input.unitId !== undefined ? this.geo.requireMeasureUnit(input.unitId) : Promise.resolve(null),
      input.destinationCountryCode !== undefined
        ? this.geo.requireCountry(input.destinationCountryCode)
        : Promise.resolve(null),
      input.targetBudget !== undefined
        ? this.geo.requireCurrency(input.targetBudget.currency)
        : Promise.resolve(null),
    ]);

    const existingAssetIds = new Set((existing.images ?? []).map((img) => img.id));
    const newAssetIds = (input.mediaAssetIds ?? []).filter(
      (assetId) => !existingAssetIds.has(assetId),
    );

    const { updated, attachedImages } = await this.prisma.$transaction(async (tx) => {
      const attached =
        newAssetIds.length > 0
          ? await this.mediaService.attachAssets(
              {
                ownerId: buyerId,
                assetIds: newAssetIds,
                target: { type: "requirement", id },
              },
              tx,
            )
          : [];

      const saved = await tx.requirement.update({
        where: { id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(category ? { categoryId: category.id } : {}),
          ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
          ...(unit ? { unitId: unit.id } : {}),
          ...(input.isRecurring !== undefined ? { isRecurring: input.isRecurring } : {}),
          ...(country ? { destinationCountryId: country.id } : {}),
          ...(input.destinationCity !== undefined ? { destinationCity: input.destinationCity } : {}),
          ...(input.deliveryPort !== undefined ? { deliveryPort: input.deliveryPort } : {}),
          ...(input.targetBudget !== undefined && currency
            ? {
                targetBudgetMinor: BigInt(input.targetBudget.amountMinor),
                budgetCurrencyId: currency.id,
              }
            : {}),
        },
        include: REQUIREMENT_INCLUDE,
      });

      return { updated: saved, attachedImages: attached };
    });

    if (attachedImages.length > 0) {
      const existingIds = new Set((updated.images ?? []).map((img) => img.id));
      const mergedImages = [
        ...(updated.images ?? []).map((img) => this.mediaService.toMediaAssetDto(img)),
        ...attachedImages.filter((img) => !existingIds.has(img.id)),
      ];
      return this.toRequirementDto(updated, { overrideImages: mergedImages });
    }

    return this.toRequirementDto(updated);
  }

  async renew(buyerId: string, id: string): Promise<RequirementDto> {
    const existing = await this.prisma.requirement.findUnique({
      where: { id },
      include: REQUIREMENT_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.REQUIREMENT_NOT_FOUND,
        message: "Requirement not found",
      });
    }
    if (existing.buyerId !== buyerId) {
      throw new ForbiddenException({
        code: ErrorCode.REQUIREMENT_FORBIDDEN,
        message: "You can only renew your own requirements",
      });
    }
    if (
      existing.buyer?.status &&
      (existing.buyer.status as unknown as AccountStatus) !== AccountStatus.ACTIVE
    ) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "Account is suspended or blacklisted",
      });
    }

    const currentStatus = existing.status as unknown as RequirementStatus;
    if (
      currentStatus !== RequirementStatus.OPEN &&
      currentStatus !== RequirementStatus.EXPIRED
    ) {
      throw new BadRequestException({
        code: ErrorCode.REQUIREMENT_CANNOT_RENEW,
        message: `Requirement in status ${currentStatus} cannot be renewed`,
      });
    }

    const defaultExpiryDays = await this.settings.get("requirements.default_expiry_days");
    const now = new Date();
    const expiresAt = new Date(now.getTime() + defaultExpiryDays * MS_PER_DAY);

    const updated = await this.prisma.requirement.update({
      where: { id },
      data: {
        status: RequirementStatus.OPEN,
        expiresAt,
        renewedAt: now,
        renewalCount: { increment: 1 },
        lastExpiryWarningDay: null,
      },
      include: REQUIREMENT_INCLUDE,
    });

    return this.toRequirementDto(updated);
  }

  async listPendingModeration(query: RequirementQuery): Promise<Paginated<RequirementDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where = this.buildFilterWhere(query, {
      status: query.status ?? RequirementStatus.PENDING_REVIEW,
    });

    const [total, items] = await Promise.all([
      this.prisma.requirement.count({ where }),
      this.prisma.requirement.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: REQUIREMENT_INCLUDE,
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return new Paginated(
      items.map((item) => this.toRequirementDto(item)),
      { page, limit, total },
    );
  }

  async listAllAdmin(query: RequirementQuery): Promise<Paginated<RequirementDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where = this.buildFilterWhere(
      query,
      query.status ? { status: query.status } : {},
    );

    const [total, items] = await Promise.all([
      this.prisma.requirement.count({ where }),
      this.prisma.requirement.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: REQUIREMENT_INCLUDE,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return new Paginated(
      items.map((item) => this.toRequirementDto(item)),
      { page, limit, total },
    );
  }

  async moderate(
    adminId: string,
    id: string,
    input: ModerateRequirementInput,
  ): Promise<RequirementDto> {
    const existing = await this.prisma.requirement.findUnique({
      where: { id },
      include: REQUIREMENT_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.REQUIREMENT_NOT_FOUND,
        message: "Requirement not found",
      });
    }

    if ((existing.status as unknown as RequirementStatus) !== RequirementStatus.PENDING_REVIEW) {
      throw new BadRequestException({
        code: ErrorCode.REQUIREMENT_NOT_OPEN,
        message: `Requirement in status ${existing.status} cannot be moderated`,
      });
    }

    if (input.decision === "REJECTED") {
      const rejectReason = input.rejectReason?.trim();
      if (!rejectReason || rejectReason.length < 3) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_FAILED,
          message: "rejectReason is required when rejecting a requirement",
        });
      }

      const now = new Date();
      const rejected = await this.prisma.$transaction(async (tx) => {
        await tx.mediaAsset.updateMany({
          where: {
            requirementId: id,
            moderationStatus: MediaModerationStatus.PENDING,
          },
          data: {
            moderationStatus: MediaModerationStatus.REJECTED,
            reviewedById: adminId,
            reviewedAt: now,
            rejectReason,
          },
        });

        const saved = await tx.requirement.update({
          where: { id },
          data: {
            status: RequirementStatus.REJECTED,
            rejectReason,
            reviewedById: adminId,
            reviewedAt: now,
          },
          include: REQUIREMENT_INCLUDE,
        });

        await tx.adminAuditLog.create({
          data: {
            adminId,
            action: "REQUIREMENT_REJECT",
            targetType: "Requirement",
            targetId: id,
            reason: rejectReason,
            metadata: {
              buyerId: existing.buyerId,
              previousStatus: existing.status,
              newStatus: RequirementStatus.REJECTED,
            },
          },
        });

        await tx.notification.create({
          data: {
            userId: existing.buyerId,
            type: NOTIFICATION_TYPES.REQUIREMENT_REJECTED,
            title: "Requirement rejected",
            body: `Your requirement "${existing.title}" was rejected: ${rejectReason}`,
            payload: {
              requirementId: id,
              rejectReason,
            },
          },
        });

        return saved;
      });

      return this.toRequirementDto(rejected);
    }

    const [defaultExpiryDays, minApprovedPosts, demoteThreshold] = await Promise.all([
      this.settings.get("requirements.default_expiry_days"),
      this.settings.get("trust.trusted_min_approved_posts"),
      this.settings.get("trust.demote_on_confirmed_reports"),
    ]);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + defaultExpiryDays * MS_PER_DAY);

    const { approvedRecord, promotedToTrusted } = await this.prisma.$transaction(async (tx) => {
      await tx.mediaAsset.updateMany({
        where: {
          requirementId: id,
          moderationStatus: MediaModerationStatus.PENDING,
        },
        data: {
          moderationStatus: MediaModerationStatus.APPROVED,
          reviewedById: adminId,
          reviewedAt: now,
          rejectReason: null,
        },
      });

      const saved = await tx.requirement.update({
        where: { id },
        data: {
          status: RequirementStatus.OPEN,
          reviewedById: adminId,
          reviewedAt: now,
          rejectReason: null,
          expiresAt,
          lastExpiryWarningDay: null,
        },
        include: REQUIREMENT_INCLUDE,
      });

      const [approvedCount, confirmedReportsCount] = await Promise.all([
        tx.requirement.count({
          where: {
            buyerId: existing.buyerId,
            status: {
              in: [
                RequirementStatus.OPEN,
                RequirementStatus.AWARDED,
                RequirementStatus.EXPIRED,
              ],
            },
          },
        }),
        tx.supportTicket.count({
          where: {
            reportedUserId: existing.buyerId,
            status: TicketStatus.RESOLVED,
          },
        }),
      ]);

      const buyerTrust = existing.buyer?.trustLevel as unknown as TrustLevel | undefined;
      const buyerStatus = existing.buyer?.status as unknown as AccountStatus | undefined;
      const shouldPromote =
        buyerTrust !== TrustLevel.TRUSTED &&
        (!buyerStatus || buyerStatus === AccountStatus.ACTIVE) &&
        approvedCount >= minApprovedPosts &&
        confirmedReportsCount < demoteThreshold;

      if (shouldPromote) {
        await tx.user.update({
          where: { id: existing.buyerId },
          data: { trustLevel: TrustLevel.TRUSTED },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "REQUIREMENT_APPROVE",
          targetType: "Requirement",
          targetId: id,
          metadata: {
            buyerId: existing.buyerId,
            previousStatus: existing.status,
            newStatus: RequirementStatus.OPEN,
            expiresAt: expiresAt.toISOString(),
            buyerPromotedToTrusted: shouldPromote,
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: existing.buyerId,
          type: NOTIFICATION_TYPES.REQUIREMENT_APPROVED,
          title: "Requirement approved",
          body: `Your requirement "${existing.title}" is now live and open for supplier bids.`,
          payload: {
            requirementId: id,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });

      return { approvedRecord: saved, promotedToTrusted: shouldPromote };
    });

    return this.toRequirementDto(approvedRecord, {
      overrideBuyerTrustLevel: promotedToTrusted ? TrustLevel.TRUSTED : undefined,
    });
  }

  async processExpiriesAndWarnings(
    now = new Date(),
  ): Promise<{ expiredCount: number; warningsSent: number }> {
    const warningDays = await this.settings.get("requirements.expiry_warning_days_before");

    // 1) Transition OPEN requirements whose expiresAt has passed -> EXPIRED
    const expiredCandidates = await this.prisma.requirement.findMany({
      where: {
        status: RequirementStatus.OPEN,
        expiresAt: { lte: now },
      },
      select: {
        id: true,
        buyerId: true,
        title: true,
        expiresAt: true,
      },
    });

    let expiredCount = 0;
    for (const req of expiredCandidates) {
      const transitioned = await this.prisma.$transaction(async (tx) => {
        const res = await tx.requirement.updateMany({
          where: {
            id: req.id,
            status: RequirementStatus.OPEN,
            expiresAt: { lte: now },
          },
          data: {
            status: RequirementStatus.EXPIRED,
          },
        });
        if (res.count !== 1) {
          return false;
        }

        await tx.notification.create({
          data: {
            userId: req.buyerId,
            type: NOTIFICATION_TYPES.REQUIREMENT_EXPIRED,
            title: "Requirement expired",
            body: `Your requirement "${req.title}" has expired. Click Republish to renew it for another full window.`,
            payload: {
              requirementId: req.id,
              expiredAt: req.expiresAt.toISOString(),
            },
          },
        });
        return true;
      });
      if (transitioned) {
        expiredCount++;
      }
    }

    // 2) Daily countdown warnings for OPEN requirements in the final `warningDays` window
    const warningCutoff = new Date(now.getTime() + warningDays * MS_PER_DAY);
    const expiringSoon = await this.prisma.requirement.findMany({
      where: {
        status: RequirementStatus.OPEN,
        expiresAt: {
          gt: now,
          lte: warningCutoff,
        },
      },
      select: {
        id: true,
        buyerId: true,
        title: true,
        expiresAt: true,
        lastExpiryWarningDay: true,
      },
    });

    let warningsSent = 0;
    for (const req of expiringSoon) {
      const daysRemaining = Math.ceil((req.expiresAt.getTime() - now.getTime()) / MS_PER_DAY);
      if (daysRemaining <= 0 || daysRemaining > warningDays) {
        continue;
      }
      if (req.lastExpiryWarningDay !== null && req.lastExpiryWarningDay <= daysRemaining) {
        continue;
      }

      const warned = await this.prisma.$transaction(async (tx) => {
        const res = await tx.requirement.updateMany({
          where: {
            id: req.id,
            status: RequirementStatus.OPEN,
            OR: [
              { lastExpiryWarningDay: null },
              { lastExpiryWarningDay: { gt: daysRemaining } },
            ],
          },
          data: {
            lastExpiryWarningDay: daysRemaining,
          },
        });
        if (res.count !== 1) {
          return false;
        }

        await tx.notification.create({
          data: {
            userId: req.buyerId,
            type: NOTIFICATION_TYPES.REQUIREMENT_EXPIRING_SOON,
            title: `Requirement closes in ${daysRemaining} day(s)`,
            body: `Your requirement closes in ${daysRemaining} day(s). Click Republish to renew it for another full window.`,
            payload: {
              requirementId: req.id,
              daysRemaining,
              expiresAt: req.expiresAt.toISOString(),
            },
          },
        });
        return true;
      });
      if (warned) {
        warningsSent++;
      }
    }

    return { expiredCount, warningsSent };
  }

  private assertNoContactLeak(title?: string, description?: string): void {
    if (
      (title !== undefined && containsContactLeak(title)) ||
      (description !== undefined && containsContactLeak(description))
    ) {
      throw new BadRequestException({
        code: ErrorCode.REQUIREMENT_CONTACT_LEAK_DETECTED,
        message:
          "Do not include email addresses, phone numbers, or direct contact details in requirement text",
      });
    }
  }

  private buildFilterWhere(
    query: RequirementQuery,
    base: Prisma.RequirementWhereInput,
  ): Prisma.RequirementWhereInput {
    const where: Prisma.RequirementWhereInput = { ...base };
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    if (query.country) {
      where.destinationCountry = { isoCode: query.country.toUpperCase() };
    }
    if (query.q) {
      where.OR = [
        { title: { contains: query.q, mode: "insensitive" } },
        { description: { contains: query.q, mode: "insensitive" } },
      ];
    }
    return where;
  }

  private toRequirementDto(
    record: RequirementWithRelations,
    options?: {
      publicView?: boolean;
      overrideImages?: MediaAssetDto[];
      overrideBuyerTrustLevel?: TrustLevel;
    },
  ): RequirementDto {
    const buyerDisplayName = (record.buyer?.fullName ?? "").trim() || "Buyer";
    const buyerTrustLevel =
      options?.overrideBuyerTrustLevel ??
      (record.buyer?.trustLevel as unknown as TrustLevel | undefined);

    const rawImages = options?.overrideImages ?? record.images ?? [];
    const filteredImages = options?.publicView
      ? rawImages.filter(
          (img) =>
            (img.moderationStatus as unknown as MediaModerationStatus) ===
            MediaModerationStatus.APPROVED,
        )
      : rawImages;

    const images: MediaAssetDto[] = filteredImages.map((img) =>
      this.mediaService.toMediaAssetDto(img),
    );

    const targetBudget =
      record.targetBudgetMinor !== null &&
      record.targetBudgetMinor !== undefined &&
      record.budgetCurrency
        ? {
            amountMinor: bigintToSafeInt(record.targetBudgetMinor),
            currency: record.budgetCurrency.code,
          }
        : null;

    return {
      id: record.id,
      buyerId: record.buyerId,
      buyerDisplayName,
      ...(buyerTrustLevel !== undefined ? { buyerTrustLevel } : {}),
      title: record.title,
      description: record.description,
      category: {
        id: record.category.id,
        slug: record.category.slug,
        name: record.category.name,
      },
      quantity: record.quantity,
      unit: {
        id: record.unit.id,
        code: record.unit.code,
        label: record.unit.label,
      },
      isRecurring: record.isRecurring,
      destinationCountry: {
        id: record.destinationCountry.id,
        isoCode: record.destinationCountry.isoCode,
        name: record.destinationCountry.name,
      },
      destinationCity: record.destinationCity,
      deliveryPort: record.deliveryPort ?? null,
      targetBudget,
      status: record.status as unknown as RequirementStatus,
      rejectReason: options?.publicView ? null : (record.rejectReason ?? null),
      expiresAt:
        record.expiresAt instanceof Date
          ? record.expiresAt.toISOString()
          : String(record.expiresAt),
      renewedAt: record.renewedAt
        ? record.renewedAt instanceof Date
          ? record.renewedAt.toISOString()
          : String(record.renewedAt)
        : null,
      renewalCount: record.renewalCount,
      bidCount: record._count?.bids ?? 0,
      images,
      createdAt:
        record.createdAt instanceof Date
          ? record.createdAt.toISOString()
          : String(record.createdAt),
      updatedAt:
        record.updatedAt instanceof Date
          ? record.updatedAt.toISOString()
          : String(record.updatedAt),
    };
  }
}
