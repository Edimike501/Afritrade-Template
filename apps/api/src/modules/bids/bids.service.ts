import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  AccountStatus,
  bigintToSafeInt,
  BidStatus,
  ErrorCode,
  KybStatus,
  MediaModerationStatus,
  minorToDecimalString,
  NOTIFICATION_TYPES,
  OrderSource,
  OrderStatus,
  RequirementStatus,
  Role,
  UnlockSource,
  type BidDto,
  type CreateBidInput,
  type MediaAssetDto,
  type OrderDto,
  type RejectBidInput,
  type UnlockedContactDto,
} from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import { MediaService } from "../media/media.service";
import { SettingsService } from "../settings/settings.service";
import { ContactUnlockService } from "../subscriptions/contact-unlock.service";

const MS_PER_DAY = 86_400_000;
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

const BID_INCLUDE = {
  businessProfile: {
    select: {
      id: true,
      userId: true,
      businessName: true,
      kybStatus: true,
    },
  },
  currency: {
    select: {
      id: true,
      code: true,
      minorUnitExponent: true,
    },
  },
  images: {
    orderBy: { sortOrder: "asc" as const },
  },
} as const;

type BidWithRelations = Prisma.BidGetPayload<{
  include: typeof BID_INCLUDE;
}>;

class BidExpiredDetectedError extends Error {
  constructor() {
    super("Bid validity window has expired");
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
export class BidsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly geo: GeoService,
    private readonly mediaService: MediaService,
    private readonly contactUnlock: ContactUnlockService,
  ) {}

  async submitBid(
    supplierUserId: string,
    requirementId: string,
    input: CreateBidInput,
  ): Promise<BidDto> {
    const profile = await this.prisma.businessProfile.findUnique({
      where: { userId: supplierUserId },
      include: {
        user: { select: { id: true, status: true } },
      },
    });

    if (
      profile?.user?.status &&
      (profile.user.status as unknown as AccountStatus) !== AccountStatus.ACTIVE
    ) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "Account is suspended or blacklisted",
      });
    }

    if (!profile || (profile.kybStatus as unknown as KybStatus) !== KybStatus.APPROVED) {
      throw new ForbiddenException({
        code: ErrorCode.KYB_SUPPLIER_NOT_APPROVED,
        message: "Only KYB-approved suppliers can submit bids",
      });
    }

    const requirement = await this.prisma.requirement.findUnique({
      where: { id: requirementId },
      select: {
        id: true,
        buyerId: true,
        title: true,
        status: true,
        expiresAt: true,
      },
    });

    if (!requirement) {
      throw new NotFoundException({
        code: ErrorCode.REQUIREMENT_NOT_FOUND,
        message: "Requirement not found",
      });
    }

    const now = new Date();
    if (
      (requirement.status as unknown as RequirementStatus) !== RequirementStatus.OPEN ||
      requirement.expiresAt <= now
    ) {
      throw new BadRequestException({
        code: ErrorCode.REQUIREMENT_NOT_OPEN,
        message: "Requirement is not open for bidding",
      });
    }

    if (requirement.buyerId === supplierUserId) {
      throw new ForbiddenException({
        code: ErrorCode.BID_FORBIDDEN,
        message: "You cannot submit a bid on your own requirement",
      });
    }

    const [currency, validityDays] = await Promise.all([
      this.geo.requireCurrency(input.unitPrice.currency),
      this.settings.get("bids.validity_days"),
    ]);

    const unitPriceMinor = BigInt(input.unitPrice.amountMinor);
    const totalMinor = unitPriceMinor * BigInt(input.quantity);
    if (totalMinor > MAX_SAFE_BIGINT) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "Bid total exceeds safe monetary limit",
      });
    }

    const validUntil = new Date(now.getTime() + validityDays * MS_PER_DAY);

    const { bid, unlockedBuyerContact, attachedImages } = await this.prisma.$transaction(
      async (tx) => {
        const existingBid = await tx.bid.findUnique({
          where: {
            requirementId_businessProfileId: {
              requirementId,
              businessProfileId: profile.id,
            },
          },
          select: { id: true, status: true },
        });

        if (existingBid) {
          const existingStatus = existingBid.status as unknown as BidStatus;
          if (
            existingStatus === BidStatus.SUBMITTED ||
            existingStatus === BidStatus.ACCEPTED ||
            existingStatus === BidStatus.NOT_SELECTED
          ) {
            throw new ConflictException({
              code: ErrorCode.BID_ALREADY_EXISTS,
              message: "You have already submitted an active bid for this requirement",
            });
          }
        }

        let persistedBid: BidWithRelations;
        if (existingBid) {
          await tx.mediaAsset.updateMany({
            where: { bidId: existingBid.id },
            data: { bidId: null },
          });

          persistedBid = await tx.bid.update({
            where: { id: existingBid.id },
            data: {
              unitPriceMinor,
              quantity: input.quantity,
              totalMinor,
              currencyId: currency.id,
              leadTimeDays: input.leadTimeDays,
              note: input.note ?? null,
              validUntil,
              status: BidStatus.SUBMITTED,
              acceptedAt: null,
            },
            include: BID_INCLUDE,
          });
        } else {
          try {
            persistedBid = await tx.bid.create({
              data: {
                requirementId,
                businessProfileId: profile.id,
                unitPriceMinor,
                quantity: input.quantity,
                totalMinor,
                currencyId: currency.id,
                leadTimeDays: input.leadTimeDays,
                note: input.note ?? null,
                validUntil,
                status: BidStatus.SUBMITTED,
              },
              include: BID_INCLUDE,
            });
          } catch (error) {
            if (isPrismaUniqueError(error)) {
              throw new ConflictException({
                code: ErrorCode.BID_ALREADY_EXISTS,
                message: "You have already submitted a bid for this requirement",
              });
            }
            throw error;
          }
        }

        // Atomic contact unlock inside the same DB transaction: failure rolls back bid creation.
        const unlocked = await this.contactUnlock.unlockContact(
          {
            unlockerId: supplierUserId,
            targetUserId: requirement.buyerId,
            sourceType: UnlockSource.BID,
            sourceId: persistedBid.id,
          },
          tx,
        );

        const attached = input.mediaAssetIds?.length
          ? await this.mediaService.attachAssets(
              {
                ownerId: supplierUserId,
                assetIds: input.mediaAssetIds,
                target: { type: "bid", id: persistedBid.id },
              },
              tx,
            )
          : undefined;

        await tx.notification.create({
          data: {
            userId: requirement.buyerId,
            type: NOTIFICATION_TYPES.BID_RECEIVED,
            title: "New bid received",
            body: `${profile.businessName} submitted a bid for "${requirement.title}".`,
            payload: {
              requirementId,
              bidId: persistedBid.id,
            },
          },
        });

        return {
          bid: persistedBid,
          unlockedBuyerContact: unlocked,
          attachedImages: attached,
        };
      },
    );

    return this.toBidDto(bid, {
      unlockedBuyerContact,
      overrideImages: attachedImages && attachedImages.length > 0 ? attachedImages : undefined,
    });
  }

  async listForRequirement(
    callerUserId: string,
    requirementId: string,
    callerRole: Role = Role.BUYER,
  ): Promise<BidDto[]> {
    const requirement = await this.prisma.requirement.findUnique({
      where: { id: requirementId },
      select: { id: true, buyerId: true },
    });

    if (!requirement) {
      throw new NotFoundException({
        code: ErrorCode.REQUIREMENT_NOT_FOUND,
        message: "Requirement not found",
      });
    }

    if (callerRole !== Role.ADMIN && requirement.buyerId !== callerUserId) {
      throw new ForbiddenException({
        code: ErrorCode.REQUIREMENT_FORBIDDEN,
        message: "You can only view bids on your own requirements",
      });
    }

    const bids = await this.prisma.bid.findMany({
      where: { requirementId },
      include: BID_INCLUDE,
      orderBy: [{ createdAt: "desc" }],
    });

    return bids.map((bid) =>
      this.toBidDto(bid, {
        publicImagesOnly: callerRole !== Role.ADMIN,
      }),
    );
  }

  async listMyBids(supplierUserId: string): Promise<BidDto[]> {
    const profile = await this.prisma.businessProfile.findUnique({
      where: { userId: supplierUserId },
      select: { id: true },
    });

    if (!profile) {
      return [];
    }

    const bids = await this.prisma.bid.findMany({
      where: { businessProfileId: profile.id },
      include: BID_INCLUDE,
      orderBy: [{ createdAt: "desc" }],
    });

    return bids.map((bid) => this.toBidDto(bid));
  }

  async withdrawBid(supplierUserId: string, bidId: string): Promise<BidDto> {
    const existing = await this.prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        ...BID_INCLUDE,
        requirement: {
          select: { id: true, buyerId: true, title: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.BID_NOT_FOUND,
        message: "Bid not found",
      });
    }

    if (existing.businessProfile.userId !== supplierUserId) {
      throw new ForbiddenException({
        code: ErrorCode.BID_FORBIDDEN,
        message: "You can only withdraw your own bids",
      });
    }

    if ((existing.status as unknown as BidStatus) !== BidStatus.SUBMITTED) {
      throw new BadRequestException({
        code: ErrorCode.BID_NOT_SUBMITTED,
        message: `Cannot withdraw bid in status ${existing.status}`,
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.bid.updateMany({
        where: { id: bidId, status: BidStatus.SUBMITTED },
        data: { status: BidStatus.WITHDRAWN },
      });

      if (res.count !== 1) {
        throw new BadRequestException({
          code: ErrorCode.BID_NOT_SUBMITTED,
          message: "Bid is no longer in SUBMITTED status",
        });
      }

      const saved = await tx.bid.findUnique({
        where: { id: bidId },
        include: BID_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: existing.requirement.buyerId,
          type: NOTIFICATION_TYPES.BID_WITHDRAWN,
          title: "Bid withdrawn",
          body: `${existing.businessProfile.businessName} withdrew their bid on "${existing.requirement.title}".`,
          payload: {
            requirementId: existing.requirementId,
            bidId: existing.id,
          },
        },
      });

      return saved!;
    });

    return this.toBidDto(updated);
  }

  async rejectBid(
    buyerId: string,
    bidId: string,
    input?: RejectBidInput,
  ): Promise<BidDto> {
    const existing = await this.prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        ...BID_INCLUDE,
        requirement: {
          select: { id: true, buyerId: true, title: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.BID_NOT_FOUND,
        message: "Bid not found",
      });
    }

    if (existing.requirement.buyerId !== buyerId) {
      throw new ForbiddenException({
        code: ErrorCode.REQUIREMENT_FORBIDDEN,
        message: "You can only reject bids on your own requirements",
      });
    }

    if ((existing.status as unknown as BidStatus) !== BidStatus.SUBMITTED) {
      throw new BadRequestException({
        code: ErrorCode.BID_NOT_SUBMITTED,
        message: `Cannot reject bid in status ${existing.status}`,
      });
    }

    const reason = input?.reason?.trim();

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.bid.updateMany({
        where: { id: bidId, status: BidStatus.SUBMITTED },
        data: { status: BidStatus.REJECTED },
      });

      if (res.count !== 1) {
        throw new BadRequestException({
          code: ErrorCode.BID_NOT_SUBMITTED,
          message: "Bid is no longer in SUBMITTED status",
        });
      }

      const saved = await tx.bid.findUnique({
        where: { id: bidId },
        include: BID_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: existing.businessProfile.userId,
          type: NOTIFICATION_TYPES.BID_REJECTED,
          title: "Bid rejected",
          body: reason
            ? `Your bid on "${existing.requirement.title}" was rejected: ${reason}`
            : `Your bid on "${existing.requirement.title}" was rejected by the buyer.`,
          payload: {
            requirementId: existing.requirementId,
            bidId: existing.id,
            ...(reason ? { reason } : {}),
          },
        },
      });

      return saved!;
    });

    return this.toBidDto(updated, { publicImagesOnly: true });
  }

  async acceptBid(
    buyerId: string,
    requirementId: string,
    bidId: string,
  ): Promise<{ bid: BidDto; order: OrderDto }> {
    const now = new Date();

    try {
      return await this.prisma.$transaction(async (tx) => {
        const [requirement, bid] = await Promise.all([
          tx.requirement.findUnique({
            where: { id: requirementId },
            select: {
              id: true,
              buyerId: true,
              title: true,
              status: true,
            },
          }),
          tx.bid.findUnique({
            where: { id: bidId },
            include: BID_INCLUDE,
          }),
        ]);

        if (!requirement) {
          throw new NotFoundException({
            code: ErrorCode.REQUIREMENT_NOT_FOUND,
            message: "Requirement not found",
          });
        }

        if (requirement.buyerId !== buyerId) {
          throw new ForbiddenException({
            code: ErrorCode.REQUIREMENT_FORBIDDEN,
            message: "You can only accept bids on your own requirements",
          });
        }

        if (!bid || bid.requirementId !== requirementId) {
          throw new NotFoundException({
            code: ErrorCode.BID_NOT_FOUND,
            message: "Bid not found for this requirement",
          });
        }

        if ((requirement.status as unknown as RequirementStatus) !== RequirementStatus.OPEN) {
          throw new BadRequestException({
            code: ErrorCode.REQUIREMENT_NOT_OPEN,
            message: `Cannot accept bid while requirement is in status ${requirement.status}`,
          });
        }

        if ((bid.status as unknown as BidStatus) !== BidStatus.SUBMITTED) {
          throw new BadRequestException({
            code: ErrorCode.BID_NOT_SUBMITTED,
            message: `Cannot accept bid in status ${bid.status}`,
          });
        }

        if (bid.validUntil <= now) {
          throw new BidExpiredDetectedError();
        }

        // Atomic conditional update prevents concurrent double-accept races on the same requirement.
        const reqUpdate = await tx.requirement.updateMany({
          where: {
            id: requirementId,
            status: RequirementStatus.OPEN,
          },
          data: {
            status: RequirementStatus.AWARDED,
          },
        });

        if (reqUpdate.count === 0) {
          throw new ConflictException({
            code: ErrorCode.BID_ALREADY_ACCEPTED,
            message: "A bid has already been accepted for this requirement",
          });
        }

        const bidUpdate = await tx.bid.updateMany({
          where: {
            id: bidId,
            status: BidStatus.SUBMITTED,
          },
          data: {
            status: BidStatus.ACCEPTED,
            acceptedAt: now,
          },
        });

        if (bidUpdate.count === 0) {
          throw new BadRequestException({
            code: ErrorCode.BID_NOT_SUBMITTED,
            message: "Bid is no longer in SUBMITTED status",
          });
        }

        const acceptedBid = await tx.bid.findUnique({
          where: { id: bidId },
          include: BID_INCLUDE,
        });

        const competingSubmittedBids = await tx.bid.findMany({
          where: {
            requirementId,
            id: { not: bidId },
            status: BidStatus.SUBMITTED,
          },
          select: {
            id: true,
            businessProfile: {
              select: { userId: true },
            },
          },
        });

        if (competingSubmittedBids.length > 0) {
          await tx.bid.updateMany({
            where: {
              requirementId,
              id: { not: bidId },
              status: BidStatus.SUBMITTED,
            },
            data: { status: BidStatus.NOT_SELECTED },
          });

          await Promise.all(
            competingSubmittedBids.map((competing) =>
              tx.notification.create({
                data: {
                  userId: competing.businessProfile.userId,
                  type: NOTIFICATION_TYPES.BID_NOT_SELECTED,
                  title: "Bid not selected",
                  body: `Another supplier's bid was accepted for "${requirement.title}".`,
                  payload: {
                    requirementId,
                    bidId: competing.id,
                  },
                },
              }),
            ),
          );
        }

        const totalAmountStr = minorToDecimalString(
          bid.totalMinor,
          bid.currency.minorUnitExponent,
        );

        let createdOrder;
        try {
          createdOrder = await tx.order.create({
            data: {
              source: OrderSource.BID,
              buyerId,
              sellerId: bid.businessProfileId,
              requirementId,
              bidId: bid.id,
              status: OrderStatus.PAYMENT_PENDING,
              currencyId: bid.currencyId,
              totalAmount: totalAmountStr,
            },
            include: {
              currency: true,
            },
          });
        } catch (error) {
          if (isPrismaUniqueError(error)) {
            throw new ConflictException({
              code: ErrorCode.BID_ALREADY_ACCEPTED,
              message: "An order has already been created for this bid",
            });
          }
          throw error;
        }

        const createdShipment = await tx.shipment.create({
          data: {
            orderId: createdOrder.id,
            status: OrderStatus.PAYMENT_PENDING,
          },
        });

        await tx.shipmentEvent.create({
          data: {
            shipmentId: createdShipment.id,
            status: OrderStatus.PAYMENT_PENDING,
            note: "Order created from accepted bid",
            actorId: buyerId,
            actorRole: Role.BUYER,
          },
        });

        await tx.notification.create({
          data: {
            userId: bid.businessProfile.userId,
            type: NOTIFICATION_TYPES.BID_ACCEPTED,
            title: "Bid accepted — order created",
            body: `Your bid on "${requirement.title}" was accepted. Order is awaiting buyer payment.`,
            payload: {
              requirementId,
              bidId: bid.id,
              orderId: createdOrder.id,
            },
          },
        });

        return {
          bid: this.toBidDto(acceptedBid!, { publicImagesOnly: true }),
          order: this.toBidOrderDto(
            createdOrder,
            createdShipment,
            bid.currency.code,
            totalAmountStr,
          ),
        };
      });
    } catch (error) {
      if (error instanceof BidExpiredDetectedError) {
        // Persist EXPIRED outside the rolled-back transaction so PostgreSQL does not undo it.
        await this.prisma.bid.updateMany({
          where: { id: bidId, status: BidStatus.SUBMITTED },
          data: { status: BidStatus.EXPIRED },
        });
        throw new BadRequestException({
          code: ErrorCode.BID_EXPIRED,
          message: "Bid validity window has expired",
        });
      }
      throw error;
    }
  }

  private toBidDto(
    record: BidWithRelations,
    options?: {
      unlockedBuyerContact?: UnlockedContactDto;
      overrideImages?: MediaAssetDto[];
      publicImagesOnly?: boolean;
    },
  ): BidDto {
    const rawImages = options?.overrideImages ?? record.images ?? [];
    const visibleImages = options?.publicImagesOnly
      ? rawImages.filter(
          (img) =>
            (img.moderationStatus as unknown as MediaModerationStatus) ===
            MediaModerationStatus.APPROVED,
        )
      : rawImages;

    return {
      id: record.id,
      requirementId: record.requirementId,
      businessProfileId: record.businessProfileId,
      supplierUserId: record.businessProfile.userId,
      supplierName: record.businessProfile.businessName,
      unitPrice: {
        amountMinor: bigintToSafeInt(record.unitPriceMinor),
        currency: record.currency.code,
      },
      quantity: record.quantity,
      total: {
        amountMinor: bigintToSafeInt(record.totalMinor),
        currency: record.currency.code,
      },
      leadTimeDays: record.leadTimeDays,
      note: record.note ?? null,
      validUntil:
        record.validUntil instanceof Date
          ? record.validUntil.toISOString()
          : String(record.validUntil),
      status: record.status as unknown as BidStatus,
      acceptedAt: record.acceptedAt
        ? record.acceptedAt instanceof Date
          ? record.acceptedAt.toISOString()
          : String(record.acceptedAt)
        : null,
      images: visibleImages.map((img) => this.mediaService.toMediaAssetDto(img)),
      ...(options?.unlockedBuyerContact !== undefined
        ? { unlockedBuyerContact: options.unlockedBuyerContact }
        : {}),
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

  private toBidOrderDto(
    order: {
      id: string;
      buyerId: string;
      sellerId: string | null;
      requirementId: string | null;
      bidId: string | null;
      status: unknown;
      createdAt: Date | string;
    },
    shipment: {
      id: string;
      status: unknown;
    },
    currencyCode: string,
    totalAmountStr: string,
  ): OrderDto {
    return {
      id: order.id,
      source: OrderSource.BID,
      buyerId: order.buyerId,
      sellerId: order.sellerId ?? null,
      requirementId: order.requirementId ?? null,
      bidId: order.bidId ?? null,
      status: order.status as unknown as OrderStatus,
      currency: currencyCode,
      totalAmount: totalAmountStr,
      items: [],
      shipment: {
        id: shipment.id,
        status: shipment.status as unknown as OrderStatus,
        logisticsPartner: null,
      },
      payment: null,
      createdAt:
        order.createdAt instanceof Date
          ? order.createdAt.toISOString()
          : String(order.createdAt),
    };
  }
}
