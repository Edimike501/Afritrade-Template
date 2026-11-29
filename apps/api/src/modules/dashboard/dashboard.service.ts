import { BadRequestException, Injectable } from "@nestjs/common";
import {
  ErrorCode,
  KybStatus,
  OrderSource,
  OrderStatus,
  Role,
  type DashboardSummaryDto,
} from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  getSummary(userId: string, role: Role): Promise<DashboardSummaryDto> {
    return this.summary(userId, role);
  }

  async summary(userId: string, role: Role): Promise<DashboardSummaryDto> {
    if (role === Role.BUYER) {
      const [totalOrders, activeOrders, deliveredOrders, paidOrders] = await Promise.all([
        this.prisma.order.count({ where: { buyerId: userId } }),
        this.prisma.order.count({
          where: {
            buyerId: userId,
            status: {
              notIn: [OrderStatus.DELIVERED, OrderStatus.COMPLETED, OrderStatus.CANCELLED],
            },
          },
        }),
        this.prisma.order.count({
          where: {
            buyerId: userId,
            status: { in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        }),
        this.prisma.order.findMany({
          where: { buyerId: userId, status: { not: OrderStatus.CANCELLED } },
          include: { currency: true },
        }),
      ]);

      const spendMap = new Map<string, number>();
      for (const ord of paidOrders) {
        const curr = ord.currency.code;
        spendMap.set(curr, (spendMap.get(curr) ?? 0) + Number(ord.totalAmount));
      }

      const spendByCurrency = Array.from(spendMap.entries()).map(([currency, total]) => ({
        currency,
        total: total.toFixed(2),
      }));

      return {
        role: "BUYER",
        totalOrders,
        activeOrders,
        deliveredOrders,
        spendByCurrency,
      };
    }

    if (role === Role.SUPPLIER) {
      const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
      const kybStatus = (profile?.kybStatus as unknown as KybStatus) ?? KybStatus.NOT_SUBMITTED;

      if (!profile) {
        return {
          role: "SUPPLIER",
          kybStatus,
          activeProducts: 0,
          incomingOrders: 0,
          revenueByCurrency: [],
        };
      }

      const supplierOrderFilter = {
        OR: [
          { sellerId: profile.id },
          { items: { some: { product: { businessProfileId: profile.id } } } },
        ],
      };

      const [activeProducts, incomingOrdersCount, incomingOrders] = await Promise.all([
        this.prisma.product.count({
          where: { businessProfileId: profile.id, isActive: true },
        }),
        this.prisma.order.count({
          where: supplierOrderFilter,
        }),
        this.prisma.order.findMany({
          where: {
            status: { not: OrderStatus.CANCELLED },
            ...supplierOrderFilter,
          },
          include: {
            currency: true,
            items: {
              where: { product: { businessProfileId: profile.id } },
            },
          },
        }),
      ]);

      const revenueMap = new Map<string, number>();
      for (const ord of incomingOrders) {
        const curr = ord.currency.code;
        const supplierItemSubtotal =
          ord.source === OrderSource.BID || !ord.items || ord.items.length === 0
            ? Number(ord.totalAmount ?? 0)
            : ord.items.reduce(
                (sum: number, item: { unitPrice: unknown; quantity: number }) =>
                  sum + Number(item.unitPrice) * item.quantity,
                0,
              );
        revenueMap.set(curr, (revenueMap.get(curr) ?? 0) + supplierItemSubtotal);
      }

      const revenueByCurrency = Array.from(revenueMap.entries()).map(([currency, total]) => ({
        currency,
        total: total.toFixed(2),
      }));

      return {
        role: "SUPPLIER",
        kybStatus,
        activeProducts,
        incomingOrders: incomingOrdersCount,
        revenueByCurrency,
      };
    }

    if (role === Role.LOGISTICS) {
      const businessProfile = await this.prisma.businessProfile.findUnique({
        where: { userId },
        select: { id: true, kybStatus: true },
      });
      const kybStatus =
        (businessProfile?.kybStatus as unknown as KybStatus) ?? KybStatus.NOT_SUBMITTED;

      if (!businessProfile) {
        return {
          role: "LOGISTICS",
          kybStatus,
          activeCorridors: 0,
          totalFleetVehicles: 0,
          assignedShipments: 0,
          inTransitShipments: 0,
          deliveredShipments: 0,
          recentShipments: [],
        };
      }

      const logisticsProfile = await this.prisma.logisticsProviderProfile.findUnique({
        where: { businessProfileId: businessProfile.id },
        select: { id: true },
      });

      if (!logisticsProfile) {
        return {
          role: "LOGISTICS",
          kybStatus,
          activeCorridors: 0,
          totalFleetVehicles: 0,
          assignedShipments: 0,
          inTransitShipments: 0,
          deliveredShipments: 0,
          recentShipments: [],
        };
      }

      const [
        activeCorridors,
        fleetAggregate,
        assignedShipments,
        inTransitShipments,
        deliveredShipments,
        recentShipmentRows,
      ] = await Promise.all([
        this.prisma.logisticsCorridor.count({
          where: { providerId: logisticsProfile.id, isActive: true },
        }),
        this.prisma.fleetEntry.aggregate({
          where: { providerId: logisticsProfile.id },
          _sum: { quantity: true },
        }),
        this.prisma.shipment.count({
          where: { providerId: logisticsProfile.id, status: OrderStatus.LOGISTICS_ASSIGNED },
        }),
        this.prisma.shipment.count({
          where: {
            providerId: logisticsProfile.id,
            status: {
              in: [OrderStatus.PICKED_UP, OrderStatus.IN_TRANSIT, OrderStatus.CUSTOMS],
            },
          },
        }),
        this.prisma.shipment.count({
          where: {
            providerId: logisticsProfile.id,
            status: { in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        }),
        this.prisma.shipment.findMany({
          where: { providerId: logisticsProfile.id },
          include: {
            order: {
              select: {
                id: true,
                source: true,
                status: true,
                totalAmount: true,
                currency: { select: { code: true } },
                buyer: {
                  select: {
                    id: true,
                    fullName: true,
                    country: { select: { isoCode: true, name: true } },
                  },
                },
                seller: {
                  select: {
                    id: true,
                    businessName: true,
                    country: { select: { isoCode: true, name: true } },
                  },
                },
                requirement: {
                  select: {
                    id: true,
                    title: true,
                    destinationCity: true,
                    destinationCountry: { select: { isoCode: true, name: true } },
                  },
                },
              },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: 5,
        }),
      ]);

      const recentShipments = recentShipmentRows.map((s) => {
        const destCountry = s.order?.requirement?.destinationCountry ?? s.order?.buyer?.country ?? null;
        const originCountry = s.order?.seller?.country ?? null;
        return {
          id: s.id,
          orderId: s.orderId,
          status: s.status as unknown as OrderStatus,
          assignmentDueAt: s.assignmentDueAt
            ? s.assignmentDueAt instanceof Date
              ? s.assignmentDueAt.toISOString()
              : String(s.assignmentDueAt)
            : null,
          updatedAt: s.updatedAt instanceof Date ? s.updatedAt.toISOString() : String(s.updatedAt),
          createdAt: s.createdAt instanceof Date ? s.createdAt.toISOString() : String(s.createdAt),
          order: s.order
            ? {
                id: s.order.id,
                source: s.order.source as unknown as OrderSource,
                status: s.order.status as unknown as OrderStatus,
                totalAmount: String(s.order.totalAmount),
                currency: s.order.currency?.code ?? "",
                buyerName: s.order.buyer?.fullName ?? null,
                sellerName: s.order.seller?.businessName ?? null,
                originCountry: originCountry
                  ? { isoCode: originCountry.isoCode, name: originCountry.name }
                  : null,
                destinationCountry: destCountry
                  ? { isoCode: destCountry.isoCode, name: destCountry.name }
                  : null,
                destinationCity: s.order.requirement?.destinationCity ?? null,
              }
            : null,
        };
      });

      return {
        role: "LOGISTICS",
        kybStatus,
        activeCorridors,
        totalFleetVehicles: fleetAggregate._sum?.quantity ?? 0,
        assignedShipments,
        inTransitShipments,
        deliveredShipments,
        recentShipments,
      };
    }

    if (role === Role.ADMIN) {
      const [
        buyers,
        suppliers,
        logistics,
        pendingKyb,
        activeProducts,
        totalOrders,
        nonCancelledOrders,
      ] = await Promise.all([
        this.prisma.user.count({ where: { role: Role.BUYER } }),
        this.prisma.user.count({ where: { role: Role.SUPPLIER } }),
        this.prisma.user.count({ where: { role: Role.LOGISTICS } }),
        this.prisma.businessProfile.count({ where: { kybStatus: KybStatus.PENDING } }),
        this.prisma.product.count({ where: { isActive: true } }),
        this.prisma.order.count(),
        this.prisma.order.findMany({
          where: { status: { not: OrderStatus.CANCELLED } },
          include: { currency: true },
        }),
      ]);

      const statusCounts = await this.prisma.order.groupBy({
        by: ["status"],
        _count: { status: true },
      });
      const ordersByStatus: Record<string, number> = {};
      for (const sc of statusCounts) {
        ordersByStatus[sc.status] = sc._count.status;
      }

      const volumeMap = new Map<string, number>();
      for (const ord of nonCancelledOrders) {
        const curr = ord.currency.code;
        volumeMap.set(curr, (volumeMap.get(curr) ?? 0) + Number(ord.totalAmount));
      }

      const tradeVolumeByCurrency = Array.from(volumeMap.entries()).map(([currency, total]) => ({
        currency,
        total: total.toFixed(2),
      }));

      return {
        role: "ADMIN",
        usersByRole: {
          [Role.BUYER]: buyers,
          [Role.SUPPLIER]: suppliers,
          [Role.LOGISTICS]: logistics,
        },
        pendingKyb,
        activeProducts,
        totalOrders,
        ordersByStatus,
        tradeVolumeByCurrency,
      };
    }

    throw new BadRequestException({
      code: ErrorCode.DASHBOARD_INVALID_ROLE,
      message: `Invalid role: ${role}`,
    });
  }
}
