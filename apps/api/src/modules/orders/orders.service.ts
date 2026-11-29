import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  canActorTransitionOrder,
  canTransition,
  decimalStringToMinor,
  ErrorCode,
  LedgerEntryType,
  minorToDecimalString,
  NOTIFICATION_TYPES,
  OrderSource,
  OrderStatus,
  PaymentStatus,
  Role,
  type CreateOrderInput,
  type OrderDto,
  type SupplierOrderStatusUpdateInput,
} from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";

function isPrismaRecordNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2025"
  );
}

export const orderInclude = {
  currency: true,
  buyer: { select: { id: true, fullName: true, email: true } },
  seller: { select: { id: true, userId: true, businessName: true } },
  items: { include: { product: true } },
  bid: { include: { currency: true } },
  requirement: {
    select: {
      id: true,
      title: true,
      quantity: true,
      destinationCity: true,
      destinationCountry: true,
    },
  },
  shipment: {
    include: {
      provider: {
        include: {
          businessProfile: { select: { userId: true } },
        },
      },
      events: { orderBy: { createdAt: "asc" as const } },
      assignments: {
        include: {
          provider: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" as const },
      },
    },
  },
  payment: {
    include: {
      ledgerEntries: { orderBy: { createdAt: "asc" as const } },
    },
  },
} as const satisfies Prisma.OrderInclude;

export function toOrderDto(
  order: any,
  options?: {
    includeAdminDetails?: boolean;
    adminAuditLogs?: any[];
    actorDirectory?: Map<string, { fullName: string; email?: string | null }>;
  },
): OrderDto {
  const includeAdminDetails = Boolean(options?.includeAdminDetails);
  const actorDirectory = options?.actorDirectory;
  const currencyCode = order.currency?.code ?? order.bid?.currency?.code ?? "";
  const provider = order.shipment?.provider ?? order.shipment?.logisticsPartner ?? null;

  const shipment: OrderDto["shipment"] = order.shipment
    ? {
        id: order.shipment.id,
        status: order.shipment.status,
        logisticsPartner: provider ? { id: provider.id, name: provider.name } : null,
        ...(order.shipment.assignmentDueAt
          ? {
              assignmentDueAt:
                order.shipment.assignmentDueAt instanceof Date
                  ? order.shipment.assignmentDueAt.toISOString()
                  : String(order.shipment.assignmentDueAt),
            }
          : {}),
        ...(includeAdminDetails && order.shipment.lastUpdatedBy
          ? { lastUpdatedBy: order.shipment.lastUpdatedBy }
          : {}),
        ...(Array.isArray(order.shipment.events)
          ? {
              events: order.shipment.events.map((e: any) => {
                const actor =
                  includeAdminDetails && e.actorId
                    ? actorDirectory?.get(e.actorId)
                    : undefined;
                return {
                  id: e.id,
                  shipmentId: e.shipmentId,
                  status: e.status,
                  note: e.note ?? null,
                  actorId: e.actorId ?? null,
                  actorRole: e.actorRole ?? null,
                  ...(actor
                    ? {
                        actorName: actor.fullName,
                        ...(actor.email ? { actorEmail: actor.email } : {}),
                      }
                    : {}),
                  createdAt:
                    e.createdAt instanceof Date ? e.createdAt.toISOString() : String(e.createdAt),
                };
              }),
            }
          : {}),
        ...(includeAdminDetails && Array.isArray(order.shipment.assignments)
          ? {
              assignments: order.shipment.assignments.map((a: any) => {
                const assigner = a.assignedById
                  ? actorDirectory?.get(a.assignedById)
                  : undefined;
                return {
                  id: a.id,
                  providerId: a.providerId,
                  providerName: a.provider?.name ?? null,
                  assignedById: a.assignedById,
                  assignedByRole: a.assignedByRole,
                  ...(assigner
                    ? {
                        assignedByName: assigner.fullName,
                        ...(assigner.email ? { assignedByEmail: assigner.email } : {}),
                      }
                    : {}),
                  wasSuggested: Boolean(a.wasSuggested),
                  corridorMatched: Boolean(a.corridorMatched),
                  matchScore: typeof a.matchScore === "number" ? a.matchScore : null,
                  status: a.status,
                  respondedAt: a.respondedAt
                    ? a.respondedAt instanceof Date
                      ? a.respondedAt.toISOString()
                      : String(a.respondedAt)
                    : null,
                  createdAt:
                    a.createdAt instanceof Date ? a.createdAt.toISOString() : String(a.createdAt),
                };
              }),
            }
          : {}),
      }
    : null;

  return {
    id: order.id,
    source: (order.source as OrderSource) ?? OrderSource.DIRECT,
    buyerId: order.buyerId,
    sellerId: order.sellerId ?? null,
    requirementId: order.requirementId ?? null,
    bidId: order.bidId ?? null,
    status: order.status,
    currency: currencyCode,
    totalAmount: String(order.totalAmount),
    items: (order.items ?? []).map((i: any) => ({
      id: i.id,
      productId: i.productId,
      productName: i.product?.name ?? "",
      quantity: i.quantity,
      unitPrice: String(i.unitPrice),
      currency: currencyCode,
    })),
    ...(includeAdminDetails && order.buyer
      ? {
          buyer: {
            id: order.buyer.id,
            fullName: order.buyer.fullName,
            ...(order.buyer.email ? { email: order.buyer.email } : {}),
          },
        }
      : {}),
    ...(includeAdminDetails && order.seller
      ? {
          seller: {
            id: order.seller.id,
            ...(order.seller.userId ? { userId: order.seller.userId } : {}),
            businessName: order.seller.businessName,
          },
        }
      : {}),
    shipment,
    payment: order.payment
      ? {
          id: order.payment.id,
          reference: order.payment.reference,
          status: order.payment.status,
          provider: order.payment.provider,
          ...(includeAdminDetails && order.payment.amount !== undefined
            ? { amount: String(order.payment.amount) }
            : {}),
          ...(includeAdminDetails && order.payment.createdAt
            ? {
                createdAt:
                  order.payment.createdAt instanceof Date
                    ? order.payment.createdAt.toISOString()
                    : String(order.payment.createdAt),
              }
            : {}),
          ...(includeAdminDetails && Array.isArray(order.payment.ledgerEntries)
            ? {
                ledgerEntries: order.payment.ledgerEntries.map((le: any) => ({
                  id: le.id,
                  type: le.type,
                  amount: String(le.amount),
                  reference: le.reference,
                  reason: le.reason ?? null,
                  createdAt:
                    le.createdAt instanceof Date
                      ? le.createdAt.toISOString()
                      : String(le.createdAt),
                })),
              }
            : {}),
        }
      : null,
    ...(includeAdminDetails && Array.isArray(options?.adminAuditLogs)
      ? {
          adminAuditLogs: options!.adminAuditLogs.map((log: any) => ({
            id: log.id,
            adminId: log.adminId,
            adminName:
              (log.adminId ? actorDirectory?.get(log.adminId)?.fullName : undefined) ??
              log.admin?.fullName ??
              null,
            action: log.action,
            targetType: log.targetType,
            targetId: log.targetId,
            reason: log.reason ?? null,
            createdAt:
              log.createdAt instanceof Date ? log.createdAt.toISOString() : String(log.createdAt),
          })),
        }
      : {}),
    createdAt: order.createdAt instanceof Date ? order.createdAt.toISOString() : String(order.createdAt),
  };
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(buyerId: string, input: CreateOrderInput): Promise<OrderDto> {
    if (!input.items || input.items.length === 0) {
      throw new BadRequestException({
        code: ErrorCode.ORDER_EMPTY_ITEMS,
        message: "Order must contain at least one item",
      });
    }

    const uniqueProductIds = Array.from(new Set(input.items.map((i) => i.productId)));
    const products = await this.prisma.product.findMany({
      where: { id: { in: uniqueProductIds }, isActive: true },
      include: { currency: true },
    });

    if (products.length !== uniqueProductIds.length) {
      throw new NotFoundException({
        code: ErrorCode.CATALOG_PRODUCT_NOT_FOUND,
        message: "One or more products were not found or are inactive",
      });
    }

    // Enforce single currency rule (RULES §1)
    const currencyIds = new Set(products.map((p) => p.currencyId));
    if (currencyIds.size > 1) {
      throw new BadRequestException({
        code: ErrorCode.ORDER_CROSS_CURRENCY_REJECTED,
        message: "All products in an order must use the same currency",
      });
    }

    // Enforce single seller per direct order so sellerId is unambiguous
    const sellerIds = new Set(
      products
        .map((p) => p.businessProfileId)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    );
    if (sellerIds.size > 1) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "All products in a direct order must belong to the same supplier",
      });
    }

    const sellerId = products[0].businessProfileId ?? null;
    const currency = products[0].currency;
    const exponent = currency.minorUnitExponent ?? 2;

    let totalMinor = 0n;
    const itemsData = input.items.map((item) => {
      const prod = products.find((p) => p.id === item.productId)!;
      const unitPriceMinor = decimalStringToMinor(String(prod.price), exponent);
      totalMinor += unitPriceMinor * BigInt(item.quantity);
      return {
        productId: prod.id,
        quantity: item.quantity,
        unitPrice: minorToDecimalString(unitPriceMinor, exponent),
      };
    });

    const totalAmount = minorToDecimalString(totalMinor, exponent);

    const order = await this.prisma.order.create({
      data: {
        source: OrderSource.DIRECT,
        buyerId,
        sellerId,
        currencyId: currency.id,
        totalAmount,
        status: OrderStatus.ORDER_PLACED,
        items: { create: itemsData },
        shipment: {
          create: {
            status: OrderStatus.ORDER_PLACED,
            events: {
              create: {
                status: OrderStatus.ORDER_PLACED,
                note: "Direct order placed",
                actorId: buyerId,
                actorRole: Role.BUYER,
              },
            },
          },
        },
      },
      include: orderInclude,
    });

    return toOrderDto(order);
  }

  async updateSupplierStatus(
    orderId: string,
    supplierUserId: string,
    input: SupplierOrderStatusUpdateInput,
  ): Promise<OrderDto> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });
    if (!order) {
      throw new NotFoundException({
        code: ErrorCode.ORDER_NOT_FOUND,
        message: "Order not found",
      });
    }

    const profile = await this.prisma.businessProfile.findUnique({
      where: { userId: supplierUserId },
      select: { id: true },
    });

    const ownsOrder =
      Boolean(profile) &&
      (order.sellerId === profile!.id ||
        (!order.sellerId &&
          (order.items ?? []).some((i: any) => i.product?.businessProfileId === profile!.id)));

    if (!ownsOrder) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "You do not have permission to update this order",
      });
    }

    const currentStatus = order.status as unknown as OrderStatus;
    const targetStatus = input.status as unknown as OrderStatus;

    if (!canActorTransitionOrder(currentStatus, targetStatus, Role.SUPPLIER)) {
      const isSupplierAllowedTarget =
        targetStatus === OrderStatus.PREPARING || targetStatus === OrderStatus.READY_FOR_PICKUP;

      if (!isSupplierAllowedTarget || canTransition(currentStatus, targetStatus)) {
        throw new ForbiddenException({
          code: ErrorCode.ORDER_ACTOR_FORBIDDEN,
          message: `Suppliers are not permitted to transition an order from ${currentStatus} to ${targetStatus}`,
        });
      }

      throw new BadRequestException({
        code: ErrorCode.ORDER_INVALID_TRANSITION,
        message: `Invalid order status transition from ${currentStatus} to ${targetStatus}`,
      });
    }

    const note = input.note?.trim() || `Supplier marked order as ${targetStatus}`;

    return this.prisma.$transaction(async (tx) => {
      try {
        await tx.order.update({
          where: { id: orderId, status: currentStatus },
          data: { status: targetStatus },
        });
      } catch (error) {
        if (isPrismaRecordNotFoundError(error)) {
          throw new BadRequestException({
            code: ErrorCode.ORDER_INVALID_TRANSITION,
            message: "Order status changed concurrently",
          });
        }
        throw error;
      }

      if (order.shipment) {
        await tx.shipment.update({
          where: { id: order.shipment.id },
          data: {
            status: targetStatus,
            lastUpdatedBy: supplierUserId,
          },
        });

        await tx.shipmentEvent.create({
          data: {
            shipmentId: order.shipment.id,
            status: targetStatus,
            note,
            actorId: supplierUserId,
            actorRole: Role.SUPPLIER,
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: order.buyerId,
          type: NOTIFICATION_TYPES.ORDER_STATUS_UPDATED,
          title: "Order status updated",
          body: `Order ${order.id} is now ${targetStatus}.`,
          payload: {
            orderId: order.id,
            previousStatus: currentStatus,
            status: targetStatus,
            ...(input.note?.trim() ? { note: input.note.trim() } : {}),
          },
        },
      });

      const updated = await tx.order.findUnique({
        where: { id: orderId },
        include: orderInclude,
      });

      return toOrderDto(updated);
    });
  }

  async confirmReceipt(orderId: string, buyerId: string): Promise<OrderDto> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });
    if (!order) {
      throw new NotFoundException({
        code: ErrorCode.ORDER_NOT_FOUND,
        message: "Order not found",
      });
    }

    if (order.buyerId !== buyerId) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "You can only confirm receipt for your own orders",
      });
    }

    const currentStatus = order.status as unknown as OrderStatus;
    if (!canActorTransitionOrder(currentStatus, OrderStatus.COMPLETED, Role.BUYER)) {
      throw new BadRequestException({
        code: ErrorCode.ORDER_INVALID_TRANSITION,
        message: `Order must be in DELIVERED status to confirm receipt (current: ${currentStatus})`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      try {
        await tx.order.update({
          where: { id: orderId, status: currentStatus },
          data: { status: OrderStatus.COMPLETED },
        });
      } catch (error) {
        if (isPrismaRecordNotFoundError(error)) {
          throw new BadRequestException({
            code: ErrorCode.ORDER_INVALID_TRANSITION,
            message: "Order status changed concurrently",
          });
        }
        throw error;
      }

      if (order.shipment) {
        await tx.shipment.update({
          where: { id: order.shipment.id },
          data: {
            status: OrderStatus.COMPLETED,
            lastUpdatedBy: buyerId,
          },
        });

        await tx.shipmentEvent.create({
          data: {
            shipmentId: order.shipment.id,
            status: OrderStatus.COMPLETED,
            note: "Buyer confirmed delivery receipt",
            actorId: buyerId,
            actorRole: Role.BUYER,
          },
        });
      }

      let sellerUserId: string | null = order.seller?.userId ?? null;
      if (!sellerUserId) {
        const sellerProfileId =
          order.sellerId ??
          (order.items ?? []).find((i: any) => i.product?.businessProfileId)?.product
            ?.businessProfileId ??
          null;
        if (sellerProfileId) {
          const sellerProfile = await tx.businessProfile.findUnique({
            where: { id: sellerProfileId },
            select: { userId: true },
          });
          sellerUserId = sellerProfile?.userId ?? null;
        }
      }

      if (sellerUserId) {
        await tx.notification.create({
          data: {
            userId: sellerUserId,
            type: NOTIFICATION_TYPES.ORDER_STATUS_UPDATED,
            title: "Order completed — delivery confirmed",
            body: `Buyer confirmed receipt for order ${order.id}.`,
            payload: {
              orderId: order.id,
              previousStatus: currentStatus,
              status: OrderStatus.COMPLETED,
            },
          },
        });
      }

      const updated = await tx.order.findUnique({
        where: { id: orderId },
        include: orderInclude,
      });

      return toOrderDto(updated);
    });
  }

  async cancel(orderId: string, userId: string, role: string, reason: string): Promise<OrderDto> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });

    if (!order) {
      throw new NotFoundException({
        code: ErrorCode.ORDER_NOT_FOUND,
        message: "Order not found",
      });
    }

    if (role === Role.BUYER && order.buyerId !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "You can only cancel your own orders",
      });
    }

    const currentStatus = order.status as unknown as OrderStatus;
    const actorRole = role as Role;

    if (!canActorTransitionOrder(currentStatus, OrderStatus.CANCELLED, actorRole)) {
      if (
        (actorRole !== Role.BUYER && actorRole !== Role.ADMIN) ||
        canTransition(currentStatus, OrderStatus.CANCELLED)
      ) {
        throw new ForbiddenException({
          code: ErrorCode.ORDER_ACTOR_FORBIDDEN,
          message: `Role ${role} is not permitted to cancel an order in status ${currentStatus}`,
        });
      }

      throw new BadRequestException({
        code: ErrorCode.ORDER_CANNOT_BE_CANCELLED,
        message: `Order cannot be cancelled in status ${currentStatus}`,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      try {
        await tx.order.update({
          where: { id: order.id, status: currentStatus },
          data: {
            status: OrderStatus.CANCELLED,
            cancelReason: reason,
            cancelledByRole: actorRole,
          },
        });
      } catch (error) {
        if (isPrismaRecordNotFoundError(error)) {
          throw new BadRequestException({
            code: ErrorCode.ORDER_CANNOT_BE_CANCELLED,
            message: "Order status changed concurrently",
          });
        }
        throw error;
      }

      if (order.shipment) {
        await tx.shipment.update({
          where: { id: order.shipment.id },
          data: {
            status: OrderStatus.CANCELLED,
            lastUpdatedBy: userId,
          },
        });

        await tx.shipmentEvent.create({
          data: {
            shipmentId: order.shipment.id,
            status: OrderStatus.CANCELLED,
            note: `Order cancelled by ${role}: ${reason}`,
            actorId: userId,
            actorRole,
          },
        });
      }

      // Write reversing ledger entry if payment was confirmed (RULES §2)
      if (order.payment && order.payment.status === PaymentStatus.SUCCESS) {
        await tx.paymentLedgerEntry.create({
          data: {
            paymentId: order.payment.id,
            type: LedgerEntryType.REFUND,
            amount: order.totalAmount,
            currencyId: order.currencyId,
            reference: `REFUND-${Date.now()}-${order.id.slice(0, 8)}`,
            reason: `Order cancelled: ${reason}`,
          },
        });
      }
    });

    const updated = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });
    return toOrderDto(updated);
  }

  async listForBuyer(buyerId: string, page = 1, limit = 20): Promise<OrderDto[]> {
    const orders = await this.prisma.order.findMany({
      where: { buyerId },
      include: orderInclude,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
    });
    return orders.map((order) => toOrderDto(order));
  }

  async listForSupplier(userId: string, page = 1, limit = 20): Promise<OrderDto[]> {
    const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
    if (!profile) return [];

    const orders = await this.prisma.order.findMany({
      where: {
        OR: [
          { sellerId: profile.id },
          {
            items: {
              some: {
                product: { businessProfileId: profile.id },
              },
            },
          },
        ],
      },
      include: orderInclude,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
    });
    return orders.map((order) => toOrderDto(order));
  }

  async listAll(page = 1, limit = 20, status?: string): Promise<OrderDto[]> {
    const where: Prisma.OrderWhereInput = {};
    if (status) where.status = status as OrderStatus;

    const orders = await this.prisma.order.findMany({
      where,
      include: orderInclude,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
    });
    return orders.map((order) => toOrderDto(order));
  }

  async getById(orderId: string, userId: string, role: string): Promise<OrderDto> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });
    if (!order) {
      throw new NotFoundException({
        code: ErrorCode.ORDER_NOT_FOUND,
        message: "Order not found",
      });
    }

    if (role === Role.ADMIN) {
      const adminAuditLogs =
        typeof this.prisma.adminAuditLog?.findMany === "function"
          ? await this.prisma.adminAuditLog.findMany({
              where: {
                OR: [
                  { targetType: "Order", targetId: order.id },
                  ...(order.shipment
                    ? [{ targetType: "Shipment", targetId: order.shipment.id }]
                    : []),
                ],
              },
              orderBy: { createdAt: "desc" },
            })
          : [];

      const actorIds = new Set<string>();
      for (const ev of order.shipment?.events ?? []) {
        if (typeof ev.actorId === "string" && ev.actorId) actorIds.add(ev.actorId);
      }
      for (const asgn of order.shipment?.assignments ?? []) {
        if (typeof asgn.assignedById === "string" && asgn.assignedById) {
          actorIds.add(asgn.assignedById);
        }
      }
      for (const log of adminAuditLogs) {
        if (typeof log.adminId === "string" && log.adminId) {
          actorIds.add(log.adminId);
        }
      }
      const actorDirectory = new Map<string, { fullName: string; email?: string | null }>();
      if (actorIds.size > 0 && typeof this.prisma.user?.findMany === "function") {
        const users = await this.prisma.user.findMany({
          where: { id: { in: Array.from(actorIds) } },
          select: { id: true, fullName: true, email: true },
        });
        for (const u of users ?? []) {
          actorDirectory.set(u.id, { fullName: u.fullName, email: u.email });
        }
      }

      return toOrderDto(order, {
        includeAdminDetails: true,
        adminAuditLogs,
        actorDirectory,
      });
    }
    if (role === Role.BUYER && order.buyerId === userId) return toOrderDto(order);
    if (role === Role.SUPPLIER) {
      const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
      const isSeller = Boolean(profile && order.sellerId === profile.id);
      const hasProduct = Boolean(
        profile &&
          (order.items ?? []).some((i: any) => i.product?.businessProfileId === profile.id),
      );
      if (isSeller || hasProduct) return toOrderDto(order);
    }
    if (role === Role.LOGISTICS && order.shipment?.provider?.businessProfile?.userId === userId) {
      return toOrderDto(order);
    }

    throw new ForbiddenException({
      code: ErrorCode.AUTH_FORBIDDEN,
      message: "You do not have permission to view this order",
    });
  }

  async getForUser(id: string, userId: string, role: string): Promise<OrderDto> {
    return this.getById(id, userId, role);
  }
}
