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
  ErrorCode,
  NOTIFICATION_TYPES,
  Role,
  TICKET_REASONS,
  TicketStatus,
  TrustLevel,
  type CreateTicketInput,
  type CreateTicketMessageInput,
  type TicketDto,
  type TicketMessageDto,
  type TicketQuery,
  type TicketReason,
  type UpdateTicketAdminInput,
} from "@afritrade/shared";
import { Paginated } from "../../common/paginated";
import { PrismaService } from "../../prisma/prisma.service";
import { MediaService } from "../media/media.service";
import { SettingsService } from "../settings/settings.service";

const MS_PER_HOUR = 3_600_000;
const VALID_TICKET_REASON_SET = new Set<string>(Object.values(TICKET_REASONS));

const TICKET_INCLUDE = {
  reporter: {
    select: {
      id: true,
      fullName: true,
    },
  },
  messages: {
    orderBy: { createdAt: "asc" as const },
    include: {
      mediaAsset: true,
    },
  },
} as const;

const TICKET_TARGET_RESOLVE_INCLUDE = {
  ...TICKET_INCLUDE,
  requirement: { select: { buyerId: true } },
  product: { select: { businessProfile: { select: { userId: true } } } },
  bid: { select: { businessProfile: { select: { userId: true } } } },
  order: {
    select: {
      buyerId: true,
      seller: { select: { userId: true } },
      items: {
        take: 1,
        select: {
          product: { select: { businessProfile: { select: { userId: true } } } },
        },
      },
    },
  },
  shipment: {
    select: {
      provider: { select: { businessProfile: { select: { userId: true } } } },
    },
  },
} as const;

type AuthorSummary = {
  id: string;
  fullName: string;
  role: Role | string;
};

type DbClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly mediaService: MediaService,
  ) {}

  async create(reporterId: string, input: CreateTicketInput): Promise<TicketDto> {
    const hasTarget = Boolean(
      input.orderId ||
        input.requirementId ||
        input.bidId ||
        input.productId ||
        input.shipmentId ||
        input.reportedUserId,
    );
    if (!hasTarget) {
      throw new BadRequestException({
        code: ErrorCode.TICKET_TARGET_REQUIRED,
        message:
          "At least one target reference (orderId, requirementId, bidId, productId, shipmentId, or reportedUserId) is required",
      });
    }

    if (!VALID_TICKET_REASON_SET.has(input.reason)) {
      throw new BadRequestException({
        code: ErrorCode.TICKET_INVALID_REASON,
        message: `Invalid ticket reason: ${String(input.reason)}`,
      });
    }

    const reporter = await this.prisma.user.findUnique({
      where: { id: reporterId },
      select: { id: true, fullName: true, status: true },
    });
    if (!reporter) {
      throw new NotFoundException({
        code: ErrorCode.USER_NOT_FOUND,
        message: "Reporter account not found",
      });
    }
    if (
      reporter.status &&
      (reporter.status as unknown as AccountStatus) !== AccountStatus.ACTIVE
    ) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "Account is suspended or blacklisted",
      });
    }

    await this.assertTargetsExist(input);

    const [firstResponseHours, resolutionHours] = await Promise.all([
      this.settings.get("tickets.first_response_hours"),
      this.settings.get("tickets.resolution_hours"),
    ]);

    const now = new Date();
    const firstResponseDueAt = new Date(now.getTime() + firstResponseHours * MS_PER_HOUR);
    const resolutionDueAt = new Date(now.getTime() + resolutionHours * MS_PER_HOUR);

    const created = await this.prisma.$transaction(async (tx) => {
      if (input.mediaAssetId) {
        await this.assertEvidenceAssetAvailable(tx, input.mediaAssetId, reporterId);
      }

      const ticket = await tx.supportTicket.create({
        data: {
          reporterId,
          reason: input.reason,
          description: input.description,
          status: TicketStatus.OPEN,
          orderId: input.orderId ?? null,
          requirementId: input.requirementId ?? null,
          bidId: input.bidId ?? null,
          productId: input.productId ?? null,
          shipmentId: input.shipmentId ?? null,
          reportedUserId: input.reportedUserId ?? null,
          firstResponseDueAt,
          resolutionDueAt,
        },
      });

      if (input.mediaAssetId) {
        await tx.ticketMessage.create({
          data: {
            ticketId: ticket.id,
            authorId: reporterId,
            body: input.description,
            mediaAssetId: input.mediaAssetId,
          },
        });
      }

      const activeAdmins = await tx.user.findMany({
        where: { role: Role.ADMIN, status: AccountStatus.ACTIVE },
        select: { id: true },
      });

      await Promise.all(
        activeAdmins
          .filter((admin) => admin.id !== reporterId)
          .map((admin) =>
            tx.notification.create({
              data: {
                userId: admin.id,
                type: NOTIFICATION_TYPES.TICKET_CREATED,
                title: "New support ticket opened",
                body: `A ${input.reason} support ticket was submitted.`,
                payload: {
                  ticketId: ticket.id,
                  reason: input.reason,
                  reporterId,
                  ...(input.orderId ? { orderId: input.orderId } : {}),
                  ...(input.requirementId ? { requirementId: input.requirementId } : {}),
                  ...(input.bidId ? { bidId: input.bidId } : {}),
                  ...(input.productId ? { productId: input.productId } : {}),
                  ...(input.shipmentId ? { shipmentId: input.shipmentId } : {}),
                  ...(input.reportedUserId ? { reportedUserId: input.reportedUserId } : {}),
                },
              },
            }),
          ),
      );

      return tx.supportTicket.findUnique({
        where: { id: ticket.id },
        include: TICKET_INCLUDE,
      });
    });

    const [hydrated] = await this.hydrateTickets(created ? [created] : []);
    return hydrated;
  }

  async listMine(userId: string, query: TicketQuery): Promise<Paginated<TicketDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = this.buildFilterWhere(query, { reporterId: userId });

    const [total, items] = await Promise.all([
      this.prisma.supportTicket.count({ where }),
      this.prisma.supportTicket.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: TICKET_INCLUDE,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const dtos = await this.hydrateTickets(items);
    return new Paginated(dtos, { page, limit, total });
  }

  async listAllAdmin(query: TicketQuery): Promise<Paginated<TicketDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = this.buildFilterWhere(query);

    const [total, items] = await Promise.all([
      this.prisma.supportTicket.count({ where }),
      this.prisma.supportTicket.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: TICKET_INCLUDE,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const dtos = await this.hydrateTickets(items);
    return new Paginated(dtos, { page, limit, total });
  }

  async getById(ticketId: string, userId: string, role: Role): Promise<TicketDto> {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: TICKET_INCLUDE,
    });

    if (!ticket) {
      throw new NotFoundException({
        code: ErrorCode.TICKET_NOT_FOUND,
        message: "Support ticket not found",
      });
    }

    if (ticket.reporterId !== userId && role !== Role.ADMIN) {
      throw new ForbiddenException({
        code: ErrorCode.TICKET_FORBIDDEN,
        message: "You do not have permission to view this support ticket",
      });
    }

    const [dto] = await this.hydrateTickets([ticket]);
    return dto;
  }

  async addMessage(
    ticketId: string,
    authorId: string,
    role: Role,
    input: CreateTicketMessageInput,
  ): Promise<TicketMessageDto> {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        reporterId: true,
        assignedAdminId: true,
        status: true,
      },
    });

    if (!ticket) {
      throw new NotFoundException({
        code: ErrorCode.TICKET_NOT_FOUND,
        message: "Support ticket not found",
      });
    }

    if (ticket.reporterId !== authorId && role !== Role.ADMIN) {
      throw new ForbiddenException({
        code: ErrorCode.TICKET_FORBIDDEN,
        message: "You do not have permission to reply to this support ticket",
      });
    }

    const currentStatus = ticket.status as unknown as TicketStatus;
    if (currentStatus === TicketStatus.RESOLVED || currentStatus === TicketStatus.DISMISSED) {
      throw new BadRequestException({
        code: ErrorCode.TICKET_ALREADY_CLOSED,
        message: `Cannot add messages to a ticket in status ${currentStatus}`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      if (input.mediaAssetId) {
        await this.assertEvidenceAssetAvailable(tx, input.mediaAssetId, authorId);
      }

      const message = await tx.ticketMessage.create({
        data: {
          ticketId,
          authorId,
          body: input.body,
          mediaAssetId: input.mediaAssetId ?? null,
        },
        include: { mediaAsset: true },
      });

      let nextStatus = currentStatus;
      if (role === Role.ADMIN && currentStatus === TicketStatus.OPEN) {
        nextStatus = TicketStatus.IN_REVIEW;
        await tx.supportTicket.update({
          where: { id: ticketId },
          data: { status: TicketStatus.IN_REVIEW },
        });
      }

      if (role === Role.ADMIN && ticket.reporterId !== authorId) {
        await tx.notification.create({
          data: {
            userId: ticket.reporterId,
            type: NOTIFICATION_TYPES.TICKET_UPDATED,
            title: "Support ticket updated",
            body: "An administrator replied to your support ticket.",
            payload: {
              ticketId,
              messageId: message.id,
              status: nextStatus,
            },
          },
        });
      } else if (ticket.assignedAdminId && ticket.assignedAdminId !== authorId) {
        await tx.notification.create({
          data: {
            userId: ticket.assignedAdminId,
            type: NOTIFICATION_TYPES.TICKET_UPDATED,
            title: "Support ticket reply received",
            body: "The ticket reporter added a new message.",
            payload: {
              ticketId,
              messageId: message.id,
              status: nextStatus,
            },
          },
        });
      } else {
        const activeAdmins = await tx.user.findMany({
          where: { role: Role.ADMIN, status: AccountStatus.ACTIVE },
          select: { id: true },
        });
        await Promise.all(
          activeAdmins
            .filter((admin) => admin.id !== authorId)
            .map((admin) =>
              tx.notification.create({
                data: {
                  userId: admin.id,
                  type: NOTIFICATION_TYPES.TICKET_UPDATED,
                  title: "Support ticket reply received",
                  body: "The ticket reporter added a new message.",
                  payload: {
                    ticketId,
                    messageId: message.id,
                    status: nextStatus,
                  },
                },
              }),
            ),
        );
      }

      const author = await tx.user.findUnique({
        where: { id: authorId },
        select: { id: true, fullName: true, role: true },
      });

      return this.toTicketMessageDto(message, author ?? undefined);
    });
  }

  async updateAdmin(
    ticketId: string,
    adminId: string,
    input: UpdateTicketAdminInput,
  ): Promise<TicketDto> {
    const existing = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: TICKET_TARGET_RESOLVE_INCLUDE,
    });

    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.TICKET_NOT_FOUND,
        message: "Support ticket not found",
      });
    }

    if (input.assignedAdminId) {
      const assignee = await this.prisma.user.findUnique({
        where: { id: input.assignedAdminId },
        select: { id: true, role: true },
      });
      if (!assignee) {
        throw new NotFoundException({
          code: ErrorCode.USER_NOT_FOUND,
          message: "Assigned administrator account not found",
        });
      }
      if ((assignee.role as unknown as Role) !== Role.ADMIN) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_FAILED,
          message: "Tickets may only be assigned to ADMIN accounts",
        });
      }
    }

    if (input.confirmReport === true && input.status === TicketStatus.DISMISSED) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "Cannot confirm a report while dismissing the ticket",
      });
    }

    const currentStatus = existing.status as unknown as TicketStatus;
    const nextStatus: TicketStatus =
      input.status ?? (input.confirmReport === true ? TicketStatus.RESOLVED : currentStatus);

    const isClosingStatus =
      nextStatus === TicketStatus.RESOLVED || nextStatus === TicketStatus.DISMISSED;

    const demoteThreshold = input.confirmReport
      ? await this.settings.get("trust.demote_on_confirmed_reports")
      : null;

    const resolvedTargetUserId =
      input.confirmReport === true ? this.resolveReportedUserId(existing) : null;

    const now = new Date();

    const updatedTicket = await this.prisma.$transaction(async (tx) => {
      const updateData: Prisma.SupportTicketUncheckedUpdateInput = {
        ...(input.status !== undefined || input.confirmReport === true
          ? { status: nextStatus }
          : {}),
        ...(input.assignedAdminId !== undefined
          ? { assignedAdminId: input.assignedAdminId }
          : {}),
        ...(input.resolution !== undefined ? { resolution: input.resolution } : {}),
        ...(isClosingStatus
          ? { resolvedAt: existing.resolvedAt ?? now }
          : input.status !== undefined
            ? { resolvedAt: null }
            : {}),
        ...(input.confirmReport === true && !existing.reportedUserId && resolvedTargetUserId
          ? { reportedUserId: resolvedTargetUserId }
          : {}),
      };

      const saved = await tx.supportTicket.update({
        where: { id: ticketId },
        data: updateData,
        include: TICKET_INCLUDE,
      });

      const auditAction =
        nextStatus === TicketStatus.RESOLVED
          ? "TICKET_RESOLVED"
          : nextStatus === TicketStatus.DISMISSED
            ? "TICKET_DISMISSED"
            : "TICKET_UPDATED";

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: auditAction,
          targetType: "SupportTicket",
          targetId: ticketId,
          reason: input.resolution ?? null,
          metadata: {
            previousStatus: currentStatus,
            newStatus: nextStatus,
            assignedAdminId:
              input.assignedAdminId !== undefined
                ? input.assignedAdminId
                : existing.assignedAdminId,
            confirmReport: Boolean(input.confirmReport),
            ...(resolvedTargetUserId ? { reportedUserId: resolvedTargetUserId } : {}),
          },
        },
      });

      let demotedToVerified = false;

      if (
        input.confirmReport === true &&
        nextStatus === TicketStatus.RESOLVED &&
        resolvedTargetUserId &&
        demoteThreshold !== null
      ) {
        const confirmedReportsCount = await tx.supportTicket.count({
          where: {
            status: TicketStatus.RESOLVED,
            OR: [
              { reportedUserId: resolvedTargetUserId },
              { requirement: { buyerId: resolvedTargetUserId } },
              { product: { businessProfile: { userId: resolvedTargetUserId } } },
              { bid: { businessProfile: { userId: resolvedTargetUserId } } },
              { shipment: { provider: { businessProfile: { userId: resolvedTargetUserId } } } },
            ],
          },
        });

        if (confirmedReportsCount >= demoteThreshold) {
          const targetUser = await tx.user.findUnique({
            where: { id: resolvedTargetUserId },
            select: { id: true, trustLevel: true },
          });

          if (
            targetUser &&
            (targetUser.trustLevel as unknown as TrustLevel) === TrustLevel.TRUSTED
          ) {
            const demoteRes = await tx.user.updateMany({
              where: { id: resolvedTargetUserId, trustLevel: TrustLevel.TRUSTED },
              data: { trustLevel: TrustLevel.VERIFIED },
            });

            if (demoteRes.count === 1) {
              demotedToVerified = true;
              await tx.adminAuditLog.create({
                data: {
                  adminId,
                  action: "USER_TRUST_DEMOTED",
                  targetType: "User",
                  targetId: resolvedTargetUserId,
                  reason: `Automatic trust demotion after ${confirmedReportsCount} confirmed reports (threshold: ${demoteThreshold})`,
                  metadata: {
                    ticketId,
                    previousTrustLevel: TrustLevel.TRUSTED,
                    newTrustLevel: TrustLevel.VERIFIED,
                    confirmedReportsCount,
                    threshold: demoteThreshold,
                  },
                },
              });
            }
          }
        }
      }

      if (existing.reporterId !== adminId) {
        await tx.notification.create({
          data: {
            userId: existing.reporterId,
            type: isClosingStatus
              ? NOTIFICATION_TYPES.TICKET_RESOLVED
              : NOTIFICATION_TYPES.TICKET_UPDATED,
            title:
              nextStatus === TicketStatus.RESOLVED
                ? "Support ticket resolved"
                : nextStatus === TicketStatus.DISMISSED
                  ? "Support ticket dismissed"
                  : "Support ticket updated",
            body: input.resolution
              ? `Ticket update (${nextStatus}): ${input.resolution}`
              : `Your support ticket status is now ${nextStatus}.`,
            payload: {
              ticketId,
              previousStatus: currentStatus,
              status: nextStatus,
              ...(input.resolution ? { resolution: input.resolution } : {}),
              ...(demotedToVerified ? { reportedUserDemoted: true } : {}),
            },
          },
        });
      }

      return saved;
    });

    const [dto] = await this.hydrateTickets([updatedTicket]);
    return dto;
  }

  private async assertTargetsExist(input: CreateTicketInput): Promise<void> {
    if (input.orderId) {
      const order = await this.prisma.order.findUnique({
        where: { id: input.orderId },
        select: { id: true },
      });
      if (!order) {
        throw new NotFoundException({
          code: ErrorCode.ORDER_NOT_FOUND,
          message: "Referenced order not found",
        });
      }
    }

    if (input.requirementId) {
      const requirement = await this.prisma.requirement.findUnique({
        where: { id: input.requirementId },
        select: { id: true },
      });
      if (!requirement) {
        throw new NotFoundException({
          code: ErrorCode.REQUIREMENT_NOT_FOUND,
          message: "Referenced requirement not found",
        });
      }
    }

    if (input.bidId) {
      const bid = await this.prisma.bid.findUnique({
        where: { id: input.bidId },
        select: { id: true },
      });
      if (!bid) {
        throw new NotFoundException({
          code: ErrorCode.BID_NOT_FOUND,
          message: "Referenced bid not found",
        });
      }
    }

    if (input.productId) {
      const product = await this.prisma.product.findUnique({
        where: { id: input.productId },
        select: { id: true },
      });
      if (!product) {
        throw new NotFoundException({
          code: ErrorCode.CATALOG_PRODUCT_NOT_FOUND,
          message: "Referenced product not found",
        });
      }
    }

    if (input.shipmentId) {
      const shipment = await this.prisma.shipment.findUnique({
        where: { id: input.shipmentId },
        select: { id: true },
      });
      if (!shipment) {
        throw new NotFoundException({
          code: ErrorCode.SHIPMENT_NOT_FOUND,
          message: "Referenced shipment not found",
        });
      }
    }

    if (input.reportedUserId) {
      const reportedUser = await this.prisma.user.findUnique({
        where: { id: input.reportedUserId },
        select: { id: true },
      });
      if (!reportedUser) {
        throw new NotFoundException({
          code: ErrorCode.USER_NOT_FOUND,
          message: "Reported user account not found",
        });
      }
    }
  }

  private async assertEvidenceAssetAvailable(
    db: DbClient,
    assetId: string,
    ownerId: string,
  ): Promise<void> {
    const asset = await db.mediaAsset.findUnique({ where: { id: assetId } });
    if (!asset) {
      throw new NotFoundException({
        code: ErrorCode.MEDIA_NOT_FOUND,
        message: `Media asset ${assetId} not found`,
      });
    }
    if (asset.ownerId !== ownerId) {
      throw new ForbiddenException({
        code: ErrorCode.MEDIA_FORBIDDEN,
        message: "You do not own the attached media asset",
      });
    }
    if (asset.productId != null || asset.requirementId != null || asset.bidId != null) {
      throw new ConflictException({
        code: ErrorCode.MEDIA_ALREADY_ATTACHED,
        message: "Media asset is already attached to another post",
      });
    }
  }

  private resolveReportedUserId(ticket: {
    reporterId: string;
    reportedUserId?: string | null;
    requirement?: { buyerId?: string | null } | null;
    product?: { businessProfile?: { userId?: string | null } | null } | null;
    bid?: { businessProfile?: { userId?: string | null } | null } | null;
    shipment?: { provider?: { businessProfile?: { userId?: string | null } | null } | null } | null;
    order?: {
      buyerId?: string | null;
      seller?: { userId?: string | null } | null;
      items?: Array<{ product?: { businessProfile?: { userId?: string | null } | null } | null }>;
    } | null;
  }): string | null {
    if (ticket.reportedUserId) {
      return ticket.reportedUserId;
    }
    if (ticket.product?.businessProfile?.userId) {
      return ticket.product.businessProfile.userId;
    }
    if (ticket.bid?.businessProfile?.userId) {
      return ticket.bid.businessProfile.userId;
    }
    if (ticket.requirement?.buyerId) {
      return ticket.requirement.buyerId;
    }
    if (ticket.shipment?.provider?.businessProfile?.userId) {
      return ticket.shipment.provider.businessProfile.userId;
    }
    if (ticket.order) {
      const sellerUserId =
        ticket.order.seller?.userId ??
        ticket.order.items?.[0]?.product?.businessProfile?.userId ??
        null;
      const buyerUserId = ticket.order.buyerId ?? null;
      if (ticket.reporterId === buyerUserId && sellerUserId) {
        return sellerUserId;
      }
      if (ticket.reporterId === sellerUserId && buyerUserId) {
        return buyerUserId;
      }
      return sellerUserId ?? buyerUserId;
    }
    return null;
  }

  private buildFilterWhere(
    query: TicketQuery,
    base: Prisma.SupportTicketWhereInput = {},
  ): Prisma.SupportTicketWhereInput {
    return {
      ...base,
      ...(query.status ? { status: query.status } : {}),
      ...(query.reason ? { reason: query.reason } : {}),
      ...(query.orderId ? { orderId: query.orderId } : {}),
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.requirementId ? { requirementId: query.requirementId } : {}),
      ...(query.bidId ? { bidId: query.bidId } : {}),
      ...(query.shipmentId ? { shipmentId: query.shipmentId } : {}),
    };
  }

  private async hydrateTickets(records: any[]): Promise<TicketDto[]> {
    if (records.length === 0) {
      return [];
    }

    const authorIds = Array.from(
      new Set(
        records.flatMap((ticket) =>
          (ticket.messages ?? []).map((msg: { authorId: string }) => msg.authorId),
        ),
      ),
    );

    const authors =
      authorIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: authorIds } },
            select: { id: true, fullName: true, role: true },
          })
        : [];
    const authorsById = new Map<string, AuthorSummary>(authors.map((a) => [a.id, a]));

    return records.map((record) => this.toTicketDto(record, authorsById));
  }

  private toTicketDto(record: any, authorsById: Map<string, AuthorSummary>): TicketDto {
    const messages: TicketMessageDto[] | undefined = Array.isArray(record.messages)
      ? record.messages.map((msg: any) =>
          this.toTicketMessageDto(msg, authorsById.get(msg.authorId)),
        )
      : undefined;

    return {
      id: record.id,
      reporterId: record.reporterId,
      ...(record.reporter?.fullName ? { reporterName: record.reporter.fullName } : {}),
      reason: record.reason as TicketReason,
      description: record.description,
      status: record.status as unknown as TicketStatus,
      orderId: record.orderId ?? null,
      requirementId: record.requirementId ?? null,
      bidId: record.bidId ?? null,
      productId: record.productId ?? null,
      shipmentId: record.shipmentId ?? null,
      reportedUserId: record.reportedUserId ?? null,
      assignedAdminId: record.assignedAdminId ?? null,
      resolution: record.resolution ?? null,
      firstResponseDueAt:
        record.firstResponseDueAt instanceof Date
          ? record.firstResponseDueAt.toISOString()
          : String(record.firstResponseDueAt),
      resolutionDueAt:
        record.resolutionDueAt instanceof Date
          ? record.resolutionDueAt.toISOString()
          : String(record.resolutionDueAt),
      resolvedAt: record.resolvedAt
        ? record.resolvedAt instanceof Date
          ? record.resolvedAt.toISOString()
          : String(record.resolvedAt)
        : null,
      ...(messages !== undefined ? { messages } : {}),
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

  private toTicketMessageDto(msg: any, author?: AuthorSummary): TicketMessageDto {
    return {
      id: msg.id,
      ticketId: msg.ticketId,
      authorId: msg.authorId,
      ...(author?.fullName ? { authorName: author.fullName } : {}),
      ...(author?.role ? { authorRole: author.role as Role } : {}),
      body: msg.body,
      mediaAssetId: msg.mediaAssetId ?? null,
      mediaAsset: msg.mediaAsset ? this.mediaService.toMediaAssetDto(msg.mediaAsset) : null,
      createdAt:
        msg.createdAt instanceof Date ? msg.createdAt.toISOString() : String(msg.createdAt),
    };
  }
}
