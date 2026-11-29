import { BadRequestException } from "@nestjs/common";
import {
  AdminDashboardDtoSchema,
  BuyerDashboardDtoSchema,
  DashboardSummaryDtoSchema,
  ErrorCode,
  KybStatus,
  LogisticsDashboardDtoSchema,
  OrderSource,
  OrderStatus,
  Role,
  SupplierDashboardDtoSchema,
} from "@afritrade/shared";
import { type JwtUser } from "../../common/decorators/current-user.decorator";
import { PrismaService } from "../../prisma/prisma.service";
import { DashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";

const SWAGGER_API_TAGS = "swagger/apiUseTags";
const SWAGGER_API_OPERATION = "swagger/apiOperation";

describe("DashboardService & DashboardController", () => {
  let service: DashboardService;
  let controller: DashboardController;
  let prisma: {
    order: {
      count: jest.Mock;
      findMany: jest.Mock;
      groupBy: jest.Mock;
    };
    product: {
      count: jest.Mock;
    };
    businessProfile: {
      findUnique: jest.Mock;
      count: jest.Mock;
    };
    logisticsProviderProfile: {
      findUnique: jest.Mock;
    };
    logisticsCorridor: {
      count: jest.Mock;
    };
    fleetEntry: {
      aggregate: jest.Mock;
    };
    shipment: {
      count: jest.Mock;
      findMany: jest.Mock;
    };
    user: {
      count: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      order: {
        count: jest.fn().mockResolvedValue(5),
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      product: {
        count: jest.fn().mockResolvedValue(10),
      },
      businessProfile: {
        findUnique: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(2),
      },
      logisticsProviderProfile: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      logisticsCorridor: {
        count: jest.fn().mockResolvedValue(0),
      },
      fleetEntry: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 0 } }),
      },
      shipment: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      user: {
        count: jest.fn().mockResolvedValue(10),
      },
    };
    service = new DashboardService(prisma as unknown as PrismaService);
    controller = new DashboardController(service);
  });

  describe("Buyer Dashboard", () => {
    it("returns accurate buyer metrics with spend grouped by currency", async () => {
      prisma.order.count
        .mockResolvedValueOnce(8) // totalOrders
        .mockResolvedValueOnce(3) // activeOrders
        .mockResolvedValueOnce(4); // deliveredOrders (DELIVERED + COMPLETED)

      prisma.order.findMany.mockResolvedValueOnce([
        { totalAmount: "1000.00", currency: { code: "NGN" } },
        { totalAmount: "2500.00", currency: { code: "NGN" } },
        { totalAmount: "150.00", currency: { code: "USD" } },
      ]);

      const summary = await service.summary("buyer-1", Role.BUYER);
      expect(BuyerDashboardDtoSchema.parse(summary)).toEqual(summary);
      expect(summary.role).toBe("BUYER");
      if (summary.role === "BUYER") {
        expect(summary.totalOrders).toBe(8);
        expect(summary.activeOrders).toBe(3);
        expect(summary.deliveredOrders).toBe(4);
        expect(summary.spendByCurrency).toEqual([
          { currency: "NGN", total: "3500.00" },
          { currency: "USD", total: "150.00" },
        ]);
      }
    });

    it("excludes COMPLETED from activeOrders, counts DELIVERED+COMPLETED in deliveredOrders, and totals BID orders", async () => {
      prisma.order.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(3);
      prisma.order.findMany.mockResolvedValueOnce([
        { source: OrderSource.BID, totalAmount: "7500.00", currency: { code: "GHS" } },
        { source: OrderSource.DIRECT, totalAmount: "2500.00", currency: { code: "GHS" } },
      ]);

      const summary = await service.getSummary("buyer-1", Role.BUYER);
      expect(prisma.order.count).toHaveBeenNthCalledWith(2, {
        where: {
          buyerId: "buyer-1",
          status: {
            notIn: [OrderStatus.DELIVERED, OrderStatus.COMPLETED, OrderStatus.CANCELLED],
          },
        },
      });
      expect(prisma.order.count).toHaveBeenNthCalledWith(3, {
        where: {
          buyerId: "buyer-1",
          status: { in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
        },
      });
      expect(summary).toMatchObject({
        role: "BUYER",
        totalOrders: 5,
        activeOrders: 2,
        deliveredOrders: 3,
        spendByCurrency: [{ currency: "GHS", total: "10000.00" }],
      });
    });
  });

  describe("Supplier Dashboard", () => {
    it("returns zero metrics when business profile is missing", async () => {
      prisma.businessProfile.findUnique.mockResolvedValueOnce(null);

      const summary = (await service.summary("supplier-no-profile", Role.SUPPLIER)) as any;
      expect(SupplierDashboardDtoSchema.parse(summary)).toEqual(summary);
      expect(summary.role).toBe("SUPPLIER");
      expect(summary.kybStatus).toBe(KybStatus.NOT_SUBMITTED);
      expect(summary.activeProducts).toBe(0);
      expect(summary.incomingOrders).toBe(0);
      expect(summary.revenueByCurrency).toEqual([]);
    });

    it("calculates line-item revenue per currency for DIRECT orders and totalAmount for BID orders", async () => {
      prisma.businessProfile.findUnique.mockResolvedValueOnce({
        id: "profile-1",
        kybStatus: KybStatus.APPROVED,
      });

      prisma.product.count.mockResolvedValueOnce(12); // active products
      prisma.order.count.mockResolvedValueOnce(5); // incoming orders count

      prisma.order.findMany.mockResolvedValueOnce([
        {
          id: "order-1",
          source: OrderSource.DIRECT,
          currency: { code: "ZAR" },
          items: [
            { unitPrice: "50.00", quantity: 2 },
            { unitPrice: "25.00", quantity: 4 },
          ],
        },
        {
          id: "order-2",
          source: OrderSource.DIRECT,
          currency: { code: "USD" },
          items: [{ unitPrice: "100.00", quantity: 3 }],
        },
        {
          id: "order-3",
          source: OrderSource.BID,
          totalAmount: "450.00",
          currency: { code: "USD" },
          items: [],
        },
      ]);

      const summary = (await service.summary("supplier-1", Role.SUPPLIER)) as any;
      expect(SupplierDashboardDtoSchema.parse(summary)).toEqual(summary);
      expect(summary.role).toBe("SUPPLIER");
      expect(summary.kybStatus).toBe(KybStatus.APPROVED);
      expect(summary.activeProducts).toBe(12);
      expect(summary.incomingOrders).toBe(5);
      expect(summary.revenueByCurrency).toEqual([
        { currency: "ZAR", total: "200.00" }, // (50*2) + (25*4) = 200
        { currency: "USD", total: "750.00" }, // (100*3) + 450 (BID) = 750
      ]);

      expect(prisma.order.count).toHaveBeenCalledWith({
        where: {
          OR: [
            { sellerId: "profile-1" },
            { items: { some: { product: { businessProfileId: "profile-1" } } } },
          ],
        },
      });
    });
  });

  describe("Logistics Dashboard", () => {
    it("returns NOT_SUBMITTED and zeroed shipment/fleet/corridor metrics when business or logistics profile is missing", async () => {
      prisma.businessProfile.findUnique.mockResolvedValueOnce(null);

      const noBiz = await service.summary("logistics-new", Role.LOGISTICS);
      expect(LogisticsDashboardDtoSchema.parse(noBiz)).toEqual(noBiz);
      expect(noBiz).toEqual({
        role: "LOGISTICS",
        kybStatus: KybStatus.NOT_SUBMITTED,
        activeCorridors: 0,
        totalFleetVehicles: 0,
        assignedShipments: 0,
        inTransitShipments: 0,
        deliveredShipments: 0,
        recentShipments: [],
      });

      prisma.businessProfile.findUnique.mockResolvedValueOnce({
        id: "bp-log-1",
        kybStatus: KybStatus.PENDING,
      });
      prisma.logisticsProviderProfile.findUnique.mockResolvedValueOnce(null);

      const noLogisticsProfile = await service.summary("logistics-pending", Role.LOGISTICS);
      expect(LogisticsDashboardDtoSchema.parse(noLogisticsProfile)).toEqual(noLogisticsProfile);
      expect(noLogisticsProfile).toEqual({
        role: "LOGISTICS",
        kybStatus: KybStatus.PENDING,
        activeCorridors: 0,
        totalFleetVehicles: 0,
        assignedShipments: 0,
        inTransitShipments: 0,
        deliveredShipments: 0,
        recentShipments: [],
      });
    });

    it("returns LogisticsDashboardDto with corridors, fleet vehicle sum, shipment status buckets, and recentShipments", async () => {
      prisma.businessProfile.findUnique.mockResolvedValueOnce({
        id: "bp-log-1",
        kybStatus: KybStatus.APPROVED,
      });
      prisma.logisticsProviderProfile.findUnique.mockResolvedValueOnce({
        id: "prov-1",
        businessProfileId: "bp-log-1",
      });
      prisma.logisticsCorridor.count.mockResolvedValueOnce(4);
      prisma.fleetEntry.aggregate.mockResolvedValueOnce({ _sum: { quantity: 14 } });
      prisma.shipment.count
        .mockResolvedValueOnce(3) // assignedShipments (LOGISTICS_ASSIGNED)
        .mockResolvedValueOnce(5) // inTransitShipments (PICKED_UP, IN_TRANSIT, CUSTOMS)
        .mockResolvedValueOnce(19); // deliveredShipments (DELIVERED, COMPLETED)
      prisma.shipment.findMany.mockResolvedValueOnce([
        {
          id: "ship-1",
          orderId: "ord-1",
          status: OrderStatus.IN_TRANSIT,
          assignmentDueAt: new Date("2026-11-24T10:00:00.000Z"),
          updatedAt: new Date("2026-11-22T15:00:00.000Z"),
          createdAt: new Date("2026-11-21T10:00:00.000Z"),
          order: {
            id: "ord-1",
            source: OrderSource.BID,
            status: OrderStatus.IN_TRANSIT,
            totalAmount: "12500.00",
            currency: { code: "USD" },
            buyer: {
              id: "buyer-1",
              fullName: "Kofi Importers",
              country: { isoCode: "GH", name: "Ghana" },
            },
            seller: {
              id: "seller-1",
              businessName: "Lagos Cocoa Co",
              country: { isoCode: "NG", name: "Nigeria" },
            },
            requirement: {
              id: "req-1",
              title: "Raw Cocoa Beans",
              destinationCity: "Tema",
              destinationCountry: { isoCode: "GH", name: "Ghana" },
            },
          },
        },
      ]);

      const summary = await service.summary("logistics-1", Role.LOGISTICS);
      expect(LogisticsDashboardDtoSchema.parse(summary)).toEqual(summary);
      expect(DashboardSummaryDtoSchema.parse(summary)).toEqual(summary);

      expect(summary).toEqual({
        role: "LOGISTICS",
        kybStatus: KybStatus.APPROVED,
        activeCorridors: 4,
        totalFleetVehicles: 14,
        assignedShipments: 3,
        inTransitShipments: 5,
        deliveredShipments: 19,
        recentShipments: [
          {
            id: "ship-1",
            orderId: "ord-1",
            status: OrderStatus.IN_TRANSIT,
            assignmentDueAt: "2026-11-24T10:00:00.000Z",
            updatedAt: "2026-11-22T15:00:00.000Z",
            createdAt: "2026-11-21T10:00:00.000Z",
            order: {
              id: "ord-1",
              source: OrderSource.BID,
              status: OrderStatus.IN_TRANSIT,
              totalAmount: "12500.00",
              currency: "USD",
              buyerName: "Kofi Importers",
              originCountry: { isoCode: "NG", name: "Nigeria" },
              destinationCountry: { isoCode: "GH", name: "Ghana" },
              destinationCity: "Tema",
              sellerName: "Lagos Cocoa Co",
            },
          },
        ],
      });

      expect(prisma.shipment.count).toHaveBeenNthCalledWith(1, {
        where: { providerId: "prov-1", status: OrderStatus.LOGISTICS_ASSIGNED },
      });
      expect(prisma.shipment.count).toHaveBeenNthCalledWith(2, {
        where: {
          providerId: "prov-1",
          status: { in: [OrderStatus.PICKED_UP, OrderStatus.IN_TRANSIT, OrderStatus.CUSTOMS] },
        },
      });
      expect(prisma.shipment.count).toHaveBeenNthCalledWith(3, {
        where: {
          providerId: "prov-1",
          status: { in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
        },
      });
    });
  });

  describe("Admin Dashboard", () => {
    it("returns platform overview including LOGISTICS user counts, status distribution, and trade volume", async () => {
      prisma.user.count
        .mockResolvedValueOnce(50) // buyers
        .mockResolvedValueOnce(20) // suppliers
        .mockResolvedValueOnce(8); // logistics

      prisma.businessProfile.count.mockResolvedValueOnce(3); // pendingKyb
      prisma.product.count.mockResolvedValueOnce(150); // active products
      prisma.order.count.mockResolvedValueOnce(80); // total orders

      prisma.order.findMany.mockResolvedValueOnce([
        { totalAmount: "100000.00", currency: { code: "NGN" } },
        { totalAmount: "45000.00", currency: { code: "NGN" } },
        { totalAmount: "1200.00", currency: { code: "GHS" } },
      ]);

      prisma.order.groupBy.mockResolvedValueOnce([
        { status: OrderStatus.ORDER_PLACED, _count: { status: 10 } },
        { status: OrderStatus.DELIVERED, _count: { status: 70 } },
      ]);

      const summary = (await service.summary("admin-1", Role.ADMIN)) as any;
      expect(AdminDashboardDtoSchema.parse(summary)).toEqual(summary);
      expect(DashboardSummaryDtoSchema.parse(summary)).toEqual(summary);
      expect(summary.role).toBe("ADMIN");
      expect(summary.usersByRole).toEqual({
        BUYER: 50,
        SUPPLIER: 20,
        LOGISTICS: 8,
      });
      expect(summary.pendingKyb).toBe(3);
      expect(summary.activeProducts).toBe(150);
      expect(summary.totalOrders).toBe(80);
      expect(summary.ordersByStatus).toEqual({
        ORDER_PLACED: 10,
        DELIVERED: 70,
      });
      expect(summary.tradeVolumeByCurrency).toEqual([
        { currency: "NGN", total: "145000.00" },
        { currency: "GHS", total: "1200.00" },
      ]);
    });
  });

  describe("DashboardController & Error Handling", () => {
    it("throws BadRequestException with DASHBOARD_INVALID_ROLE for invalid role", async () => {
      await expect(service.summary("unknown-1", "GUEST" as any)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.summary("unknown-1", "GUEST" as any)).rejects.toMatchObject({
        response: { code: ErrorCode.DASHBOARD_INVALID_ROLE },
      });
    });

    it("annotates DashboardController with Swagger tags and delegates summary() for all 4 roles", async () => {
      expect(Reflect.getMetadata(SWAGGER_API_TAGS, DashboardController)).toEqual(["dashboard"]);
      expect(
        Reflect.getMetadata(SWAGGER_API_OPERATION, DashboardController.prototype.summary),
      ).toBeDefined();

      const logisticsUser: JwtUser = { sub: "log-1", role: Role.LOGISTICS };
      const res = await controller.summary(logisticsUser);
      expect(res.role).toBe("LOGISTICS");
    });
  });
});
