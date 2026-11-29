import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { PATH_METADATA } from "@nestjs/common/constants";
import { Test } from "@nestjs/testing";
import {
  ErrorCode,
  LedgerEntryType,
  NOTIFICATION_TYPES,
  OrderSource,
  OrderStatus,
  PaymentStatus,
  Role,
  SupplierOrderStatusUpdateSchema,
} from "@afritrade/shared";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import { PrismaModule } from "../../prisma/prisma.module";
import { PrismaService } from "../../prisma/prisma.service";
import { SupplierOrderStatusUpdateDto } from "./dto/orders.dto";
import { OrdersController } from "./orders.controller";
import { OrdersModule } from "./orders.module";
import { orderInclude, OrdersService, toOrderDto } from "./orders.service";

describe("OrdersService", () => {
  let service: OrdersService;
  let prisma: any;

  const orderId = "11111111-1111-4111-8111-111111111111";
  const buyerId = "22222222-2222-4222-8222-222222222222";
  const sellerProfileId = "33333333-3333-4333-8333-333333333333";
  const sellerUserId = "44444444-4444-4444-8444-444444444444";
  const logisticsUserId = "55555555-5555-4555-8555-555555555555";
  const providerId = "66666666-6666-4666-8666-666666666666";
  const requirementId = "77777777-7777-4777-8777-777777777777";
  const bidId = "88888888-8888-4888-8888-888888888888";

  beforeEach(() => {
    prisma = {
      product: {
        findMany: jest.fn(),
      },
      order: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      shipment: {
        update: jest.fn(),
      },
      shipmentEvent: {
        create: jest.fn(),
      },
      paymentLedgerEntry: {
        create: jest.fn(),
      },
      businessProfile: {
        findUnique: jest.fn(),
      },
      notification: {
        create: jest.fn(),
      },
      $transaction: jest.fn((cb: (tx: any) => any) => cb(prisma)),
    };
    service = new OrdersService(prisma as unknown as PrismaService);
  });

  describe("orderInclude & toOrderDto", () => {
    it("maps DIRECT and BID orders, provider -> logisticsPartner, assignmentDueAt, and empty items gracefully", () => {
      const due = new Date("2026-12-01T10:00:00.000Z");
      const created = new Date("2026-11-22T10:00:00.000Z");

      const bidOrder = {
        id: orderId,
        source: OrderSource.BID,
        buyerId,
        sellerId: sellerProfileId,
        requirementId,
        bidId,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        currency: { code: "USD", minorUnitExponent: 2 },
        totalAmount: "4500.00",
        items: [],
        bid: { id: bidId, currency: { code: "USD" } },
        requirement: {
          id: requirementId,
          title: "50t Shea Butter",
          quantity: 50,
          destinationCity: "Accra",
          destinationCountry: { isoCode: "GH", name: "Ghana" },
        },
        shipment: {
          id: "ship-1",
          status: OrderStatus.LOGISTICS_ASSIGNED,
          assignmentDueAt: due,
          provider: {
            id: providerId,
            name: "PanAfrica Haulage",
            businessProfile: { userId: logisticsUserId },
          },
          events: [
            {
              id: "evt-1",
              shipmentId: "ship-1",
              status: OrderStatus.PAYMENT_PENDING,
              note: "Order created from accepted bid",
              actorId: buyerId,
              actorRole: Role.BUYER,
              createdAt: created,
            },
          ],
        },
        payment: null,
        createdAt: created,
      };

      const dto = toOrderDto(bidOrder) as any;

      expect(dto.source).toBe(OrderSource.BID);
      expect(dto.sellerId).toBe(sellerProfileId);
      expect(dto.requirementId).toBe(requirementId);
      expect(dto.bidId).toBe(bidId);
      expect(dto.items).toEqual([]);
      expect(dto.shipment).toMatchObject({
        id: "ship-1",
        status: OrderStatus.LOGISTICS_ASSIGNED,
        logisticsPartner: { id: providerId, name: "PanAfrica Haulage" },
        assignmentDueAt: due.toISOString(),
      });
      expect(orderInclude.shipment.include.provider).toBeDefined();
      expect(orderInclude.shipment.include.events).toEqual({ orderBy: { createdAt: "asc" } });
      expect(orderInclude.bid).toEqual({ include: { currency: true } });
      expect(orderInclude.requirement).toEqual({
        select: {
          id: true,
          title: true,
          quantity: true,
          destinationCity: true,
          destinationCountry: true,
        },
      });
    });
  });

  describe("create (DIRECT orders)", () => {
    it("throws BadRequestException when order has no items", async () => {
      await expect(service.create(buyerId, { items: [] })).rejects.toThrow(BadRequestException);
    });

    it("rejects with CATALOG_PRODUCT_NOT_FOUND if one or more products are missing or inactive", async () => {
      prisma.product.findMany.mockResolvedValue([
        {
          id: "p1",
          businessProfileId: sellerProfileId,
          currencyId: "curr-ngn",
          currency: { code: "NGN", minorUnitExponent: 2 },
          price: "100.00",
        },
      ]);

      await expect(
        service.create(buyerId, {
          items: [
            { productId: "p1", quantity: 1 },
            { productId: "p2-missing", quantity: 1 },
          ],
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.CATALOG_PRODUCT_NOT_FOUND }),
      });
    });

    it("rejects cross-currency carts with ORDER_CROSS_CURRENCY_REJECTED", async () => {
      prisma.product.findMany.mockResolvedValue([
        {
          id: "p1",
          businessProfileId: sellerProfileId,
          currencyId: "curr-ngn",
          currency: { code: "NGN", minorUnitExponent: 2 },
          price: "100.00",
        },
        {
          id: "p2",
          businessProfileId: sellerProfileId,
          currencyId: "curr-usd",
          currency: { code: "USD", minorUnitExponent: 2 },
          price: "50.00",
        },
      ]);

      await expect(
        service.create(buyerId, {
          items: [
            { productId: "p1", quantity: 1 },
            { productId: "p2", quantity: 1 },
          ],
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_CROSS_CURRENCY_REJECTED }),
      });
    });

    it("rejects carts spanning multiple suppliers cleanly", async () => {
      prisma.product.findMany.mockResolvedValue([
        {
          id: "p1",
          businessProfileId: sellerProfileId,
          currencyId: "curr-usd",
          currency: { code: "USD", minorUnitExponent: 2 },
          price: "10.00",
        },
        {
          id: "p2",
          businessProfileId: "other-bp",
          currencyId: "curr-usd",
          currency: { code: "USD", minorUnitExponent: 2 },
          price: "20.00",
        },
      ]);

      await expect(
        service.create(buyerId, {
          items: [
            { productId: "p1", quantity: 1 },
            { productId: "p2", quantity: 1 },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it("creates DIRECT order with sellerId and exact integer minor-unit math (zero float drift)", async () => {
      prisma.product.findMany.mockResolvedValue([
        {
          id: "p1",
          businessProfileId: sellerProfileId,
          currencyId: "curr-usd",
          currency: { code: "USD", minorUnitExponent: 2 },
          price: "19.99",
        },
        {
          id: "p2",
          businessProfileId: sellerProfileId,
          currencyId: "curr-usd",
          currency: { code: "USD", minorUnitExponent: 2 },
          price: "0.10",
        },
      ]);
      prisma.order.create.mockImplementation(async ({ data }: any) => ({
        id: orderId,
        source: data.source,
        buyerId: data.buyerId,
        sellerId: data.sellerId,
        requirementId: null,
        bidId: null,
        status: data.status,
        currency: { code: "USD", minorUnitExponent: 2 },
        totalAmount: data.totalAmount,
        items: [
          {
            id: "i1",
            productId: "p1",
            quantity: 3,
            unitPrice: "19.99",
            product: { name: "Ginger" },
          },
          {
            id: "i2",
            productId: "p2",
            quantity: 3,
            unitPrice: "0.10",
            product: { name: "Sample" },
          },
        ],
        shipment: { id: "ship-1", status: OrderStatus.ORDER_PLACED, provider: null, events: [] },
        payment: null,
        createdAt: new Date(),
      }));

      // 19.99 * 3 + 0.10 * 3 = 59.97 + 0.30 = 60.27 (JS float would produce 60.27000000000001)
      const order = await service.create(buyerId, {
        items: [
          { productId: "p1", quantity: 3 },
          { productId: "p2", quantity: 3 },
        ],
      });

      expect(prisma.order.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            source: OrderSource.DIRECT,
            buyerId,
            sellerId: sellerProfileId,
            totalAmount: "60.27",
            status: OrderStatus.ORDER_PLACED,
          }),
        }),
      );
      expect(order.source).toBe(OrderSource.DIRECT);
      expect(order.sellerId).toBe(sellerProfileId);
      expect(order.totalAmount).toBe("60.27");
      expect(order.shipment?.status).toBe(OrderStatus.ORDER_PLACED);
    });

    it("respects currency.minorUnitExponent from DB when computing totals", async () => {
      prisma.product.findMany.mockResolvedValue([
        {
          id: "p-jod",
          businessProfileId: sellerProfileId,
          currencyId: "curr-bhd",
          currency: { code: "BHD", minorUnitExponent: 3 },
          price: "1.250",
        },
      ]);
      prisma.order.create.mockImplementation(async ({ data }: any) => ({
        id: orderId,
        source: data.source,
        buyerId: data.buyerId,
        sellerId: data.sellerId,
        status: data.status,
        currency: { code: "BHD", minorUnitExponent: 3 },
        totalAmount: data.totalAmount,
        items: [],
        shipment: { id: "ship-1", status: OrderStatus.ORDER_PLACED, provider: null, events: [] },
        payment: null,
        createdAt: new Date(),
      }));

      const order = await service.create(buyerId, {
        items: [{ productId: "p-jod", quantity: 3 }],
      });

      expect(order.totalAmount).toBe("3.750");
    });
  });

  describe("listForSupplier & getById", () => {
    it("listForSupplier queries both order.sellerId and items.product.businessProfileId for DIRECT and BID orders", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({ id: sellerProfileId, userId: sellerUserId });
      prisma.order.findMany.mockResolvedValue([
        {
          id: orderId,
          source: OrderSource.BID,
          buyerId,
          sellerId: sellerProfileId,
          requirementId,
          bidId,
          status: OrderStatus.PAYMENT_CONFIRMED,
          currency: { code: "NGN" },
          totalAmount: "50000.00",
          items: [],
          shipment: { id: "ship-1", status: OrderStatus.PAYMENT_CONFIRMED, provider: null, events: [] },
          payment: null,
          createdAt: new Date(),
        },
      ]);

      const orders = await service.listForSupplier(sellerUserId, 1, 20);

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { sellerId: sellerProfileId },
              {
                items: {
                  some: {
                    product: { businessProfileId: sellerProfileId },
                  },
                },
              },
            ],
          },
        }),
      );
      expect(orders).toHaveLength(1);
      expect(orders[0].source).toBe(OrderSource.BID);
      expect(orders[0].items).toEqual([]);
    });

    it("getById allows SUPPLIER on BID order via order.sellerId and denies unrelated supplier", async () => {
      const bidOrder = {
        id: orderId,
        source: OrderSource.BID,
        buyerId,
        sellerId: sellerProfileId,
        requirementId,
        bidId,
        status: OrderStatus.PAYMENT_CONFIRMED,
        currency: { code: "NGN" },
        totalAmount: "50000.00",
        items: [],
        shipment: { id: "ship-1", status: OrderStatus.PAYMENT_CONFIRMED, provider: null, events: [] },
        payment: null,
        createdAt: new Date(),
      };
      prisma.order.findUnique.mockResolvedValue(bidOrder);
      prisma.businessProfile.findUnique.mockResolvedValueOnce({ id: sellerProfileId });

      const found = await service.getById(orderId, sellerUserId, Role.SUPPLIER);
      expect(found.id).toBe(orderId);

      prisma.businessProfile.findUnique.mockResolvedValueOnce({ id: "other-bp" });
      await expect(service.getById(orderId, "other-seller", Role.SUPPLIER)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });
    });

    it("getById allows LOGISTICS role ONLY when order.shipment.provider.businessProfile.userId === userId", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId,
        source: OrderSource.DIRECT,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        currency: { code: "USD" },
        totalAmount: "1000.00",
        items: [],
        shipment: {
          id: "ship-1",
          status: OrderStatus.LOGISTICS_ASSIGNED,
          provider: {
            id: providerId,
            name: "FastFreight",
            businessProfile: { userId: logisticsUserId },
          },
          events: [],
        },
        payment: null,
        createdAt: new Date(),
      });

      const allowed = await service.getById(orderId, logisticsUserId, Role.LOGISTICS);
      expect(allowed.id).toBe(orderId);

      await expect(
        service.getById(orderId, "other-logistics-user", Role.LOGISTICS),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });

      prisma.order.findUnique.mockResolvedValue({
        id: orderId,
        source: OrderSource.DIRECT,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.PAYMENT_CONFIRMED,
        currency: { code: "USD" },
        totalAmount: "1000.00",
        items: [],
        shipment: { id: "ship-1", status: OrderStatus.PAYMENT_CONFIRMED, provider: null, events: [] },
        payment: null,
        createdAt: new Date(),
      });

      await expect(
        service.getById(orderId, logisticsUserId, Role.LOGISTICS),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });
    });
  });

  describe("updateSupplierStatus", () => {
    it("rejects with AUTH_FORBIDDEN if supplier does not own the order", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId,
        buyerId,
        sellerId: "other-seller-bp",
        status: OrderStatus.PAYMENT_CONFIRMED,
        items: [],
      });
      prisma.businessProfile.findUnique.mockResolvedValue({ id: sellerProfileId, userId: sellerUserId });

      await expect(
        service.updateSupplierStatus(orderId, sellerUserId, { status: OrderStatus.PREPARING }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("transitions PAYMENT_CONFIRMED -> PREPARING, updates shipment, appends ShipmentEvent, and notifies buyer in one $transaction", async () => {
      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: orderId,
          source: OrderSource.BID,
          buyerId,
          sellerId: sellerProfileId,
          status: OrderStatus.PAYMENT_CONFIRMED,
          currency: { code: "NGN" },
          totalAmount: "50000.00",
          items: [],
          shipment: { id: "ship-1", status: OrderStatus.PAYMENT_CONFIRMED, provider: null },
          payment: null,
          createdAt: new Date(),
        })
        .mockResolvedValueOnce({
          id: orderId,
          source: OrderSource.BID,
          buyerId,
          sellerId: sellerProfileId,
          requirementId,
          bidId,
          status: OrderStatus.PREPARING,
          currency: { code: "NGN" },
          totalAmount: "50000.00",
          items: [],
          shipment: {
            id: "ship-1",
            status: OrderStatus.PREPARING,
            provider: null,
            events: [],
          },
          payment: null,
          createdAt: new Date(),
        });
      prisma.businessProfile.findUnique.mockResolvedValue({ id: sellerProfileId, userId: sellerUserId });
      prisma.order.update.mockResolvedValue({ id: orderId, status: OrderStatus.PREPARING });

      const updated = await service.updateSupplierStatus(orderId, sellerUserId, {
        status: OrderStatus.PREPARING,
        note: "Packing cargo in crates",
      });

      expect(updated.status).toBe(OrderStatus.PREPARING);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: orderId, status: OrderStatus.PAYMENT_CONFIRMED },
        data: { status: OrderStatus.PREPARING },
      });
      expect(prisma.shipment.update).toHaveBeenCalledWith({
        where: { id: "ship-1" },
        data: { status: OrderStatus.PREPARING, lastUpdatedBy: sellerUserId },
      });
      expect(prisma.shipmentEvent.create).toHaveBeenCalledWith({
        data: {
          shipmentId: "ship-1",
          status: OrderStatus.PREPARING,
          note: "Packing cargo in crates",
          actorId: sellerUserId,
          actorRole: Role.SUPPLIER,
        },
      });
      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: buyerId,
            type: NOTIFICATION_TYPES.ORDER_STATUS_UPDATED,
            payload: expect.objectContaining({
              orderId,
              status: OrderStatus.PREPARING,
            }),
          }),
        }),
      );
    });

    it("transitions PREPARING -> READY_FOR_PICKUP cleanly", async () => {
      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: orderId,
          source: OrderSource.DIRECT,
          buyerId,
          sellerId: sellerProfileId,
          status: OrderStatus.PREPARING,
          currency: { code: "NGN" },
          totalAmount: "1000.00",
          items: [],
          shipment: { id: "ship-1", status: OrderStatus.PREPARING, provider: null },
          payment: null,
          createdAt: new Date(),
        })
        .mockResolvedValueOnce({
          id: orderId,
          source: OrderSource.DIRECT,
          buyerId,
          sellerId: sellerProfileId,
          status: OrderStatus.READY_FOR_PICKUP,
          currency: { code: "NGN" },
          totalAmount: "1000.00",
          items: [],
          shipment: { id: "ship-1", status: OrderStatus.READY_FOR_PICKUP, provider: null, events: [] },
          payment: null,
          createdAt: new Date(),
        });
      prisma.businessProfile.findUnique.mockResolvedValue({ id: sellerProfileId, userId: sellerUserId });
      prisma.order.update.mockResolvedValue({ id: orderId, status: OrderStatus.READY_FOR_PICKUP });

      const updated = await service.updateSupplierStatus(orderId, sellerUserId, {
        status: OrderStatus.READY_FOR_PICKUP,
      });

      expect(updated.status).toBe(OrderStatus.READY_FOR_PICKUP);
    });

    it("maps concurrent P2025 status race during updateSupplierStatus to ORDER_INVALID_TRANSITION", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.PAYMENT_CONFIRMED,
        items: [],
        shipment: { id: "ship-1", status: OrderStatus.PAYMENT_CONFIRMED },
      });
      prisma.businessProfile.findUnique.mockResolvedValue({ id: sellerProfileId, userId: sellerUserId });
      prisma.order.update.mockRejectedValue(Object.assign(new Error("Record not found"), { code: "P2025" }));

      await expect(
        service.updateSupplierStatus(orderId, sellerUserId, { status: OrderStatus.PREPARING }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_INVALID_TRANSITION }),
      });
      expect(prisma.shipment.update).not.toHaveBeenCalled();
    });

    it("rejects invalid transitions (e.g. ORDER_PLACED -> PREPARING or PAYMENT_CONFIRMED -> READY_FOR_PICKUP) with ORDER_INVALID_TRANSITION", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({ id: sellerProfileId, userId: sellerUserId });

      prisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.ORDER_PLACED,
        items: [],
      });
      await expect(
        service.updateSupplierStatus(orderId, sellerUserId, { status: OrderStatus.PREPARING }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_INVALID_TRANSITION }),
      });

      prisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.PAYMENT_CONFIRMED,
        items: [],
      });
      await expect(
        service.updateSupplierStatus(orderId, sellerUserId, { status: OrderStatus.READY_FOR_PICKUP }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_INVALID_TRANSITION }),
      });
    });

    it("rejects forbidden actor transitions (SUPPLIER cannot mark DELIVERED or PAYMENT_CONFIRMED) with ORDER_ACTOR_FORBIDDEN", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({ id: sellerProfileId, userId: sellerUserId });

      prisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.IN_TRANSIT,
        items: [],
      });
      await expect(
        service.updateSupplierStatus(orderId, sellerUserId, {
          status: OrderStatus.DELIVERED as any,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_ACTOR_FORBIDDEN }),
      });

      prisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.PAYMENT_PENDING,
        items: [],
      });
      await expect(
        service.updateSupplierStatus(orderId, sellerUserId, {
          status: OrderStatus.PAYMENT_CONFIRMED as any,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_ACTOR_FORBIDDEN }),
      });
    });
  });

  describe("confirmReceipt", () => {
    it("throws AUTH_FORBIDDEN if another buyer attempts to confirm receipt", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId,
        buyerId: "other-buyer",
        sellerId: sellerProfileId,
        status: OrderStatus.DELIVERED,
        items: [],
      });

      await expect(service.confirmReceipt(orderId, buyerId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });
    });

    it("throws ORDER_INVALID_TRANSITION if order is not DELIVERED", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.IN_TRANSIT,
        items: [],
      });

      await expect(service.confirmReceipt(orderId, buyerId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_INVALID_TRANSITION }),
      });
    });

    it("transitions DELIVERED -> COMPLETED, updates shipment, appends BUYER ShipmentEvent, and notifies seller in one $transaction", async () => {
      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: orderId,
          source: OrderSource.BID,
          buyerId,
          sellerId: sellerProfileId,
          seller: { id: sellerProfileId, userId: sellerUserId, businessName: "AfriCocoa" },
          status: OrderStatus.DELIVERED,
          currency: { code: "USD" },
          totalAmount: "4500.00",
          items: [],
          shipment: { id: "ship-1", status: OrderStatus.DELIVERED, provider: null },
          payment: null,
          createdAt: new Date(),
        })
        .mockResolvedValueOnce({
          id: orderId,
          source: OrderSource.BID,
          buyerId,
          sellerId: sellerProfileId,
          requirementId,
          bidId,
          status: OrderStatus.COMPLETED,
          currency: { code: "USD" },
          totalAmount: "4500.00",
          items: [],
          shipment: { id: "ship-1", status: OrderStatus.COMPLETED, provider: null, events: [] },
          payment: null,
          createdAt: new Date(),
        });
      prisma.order.update.mockResolvedValue({ id: orderId, status: OrderStatus.COMPLETED });

      const completed = await service.confirmReceipt(orderId, buyerId);

      expect(completed.status).toBe(OrderStatus.COMPLETED);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: orderId, status: OrderStatus.DELIVERED },
        data: { status: OrderStatus.COMPLETED },
      });
      expect(prisma.shipment.update).toHaveBeenCalledWith({
        where: { id: "ship-1" },
        data: { status: OrderStatus.COMPLETED, lastUpdatedBy: buyerId },
      });
      expect(prisma.shipmentEvent.create).toHaveBeenCalledWith({
        data: {
          shipmentId: "ship-1",
          status: OrderStatus.COMPLETED,
          note: "Buyer confirmed delivery receipt",
          actorId: buyerId,
          actorRole: Role.BUYER,
        },
      });
      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: sellerUserId,
            type: NOTIFICATION_TYPES.ORDER_STATUS_UPDATED,
            payload: expect.objectContaining({
              orderId,
              status: OrderStatus.COMPLETED,
            }),
          }),
        }),
      );
    });

    it("maps concurrent P2025 confirmation race to ORDER_INVALID_TRANSITION without double-notifying", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId,
        buyerId,
        sellerId: sellerProfileId,
        seller: { id: sellerProfileId, userId: sellerUserId },
        status: OrderStatus.DELIVERED,
        items: [],
        shipment: { id: "ship-1", status: OrderStatus.DELIVERED },
      });
      prisma.order.update.mockRejectedValue(Object.assign(new Error("Record not found"), { code: "P2025" }));

      await expect(service.confirmReceipt(orderId, buyerId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_INVALID_TRANSITION }),
      });
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe("cancel", () => {
    it("throws NotFoundException if order does not exist", async () => {
      prisma.order.findUnique.mockResolvedValue(null);

      await expect(service.cancel("non-existent", buyerId, Role.BUYER, "Mistake")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_NOT_FOUND }),
      });
    });

    it("throws ForbiddenException if buyer tries to cancel someone else's order", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId,
        buyerId: "other-buyer",
        status: OrderStatus.ORDER_PLACED,
      });

      await expect(service.cancel(orderId, buyerId, Role.BUYER, "Mistake")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });
    });

    it("rejects buyer cancelling PAYMENT_CONFIRMED or supplier cancelling with ORDER_ACTOR_FORBIDDEN", async () => {
      prisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        buyerId,
        status: OrderStatus.PAYMENT_CONFIRMED,
      });
      await expect(service.cancel(orderId, buyerId, Role.BUYER, "Changed mind")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_ACTOR_FORBIDDEN }),
      });

      prisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.ORDER_PLACED,
      });
      await expect(service.cancel(orderId, sellerUserId, Role.SUPPLIER, "Cannot fulfill")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_ACTOR_FORBIDDEN }),
      });
    });

    it.each([
      OrderStatus.PREPARING,
      OrderStatus.READY_FOR_PICKUP,
      OrderStatus.PICKED_UP,
      OrderStatus.IN_TRANSIT,
      OrderStatus.CUSTOMS,
      OrderStatus.DELIVERED,
      OrderStatus.COMPLETED,
      OrderStatus.CANCELLED,
    ])("throws ORDER_CANNOT_BE_CANCELLED when order is in non-cancellable state: %s", async (status) => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId,
        buyerId,
        status,
      });

      await expect(service.cancel(orderId, buyerId, Role.BUYER, "Cancel request")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_CANNOT_BE_CANCELLED }),
      });
    });

    it("cancels unpaid order by BUYER, persisting cancelReason and cancelledByRole without refund ledger write", async () => {
      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: orderId,
          buyerId,
          status: OrderStatus.ORDER_PLACED,
          shipment: { id: "ship-1" },
          payment: null,
        })
        .mockResolvedValueOnce({
          id: orderId,
          source: OrderSource.DIRECT,
          buyerId,
          sellerId: sellerProfileId,
          status: OrderStatus.CANCELLED,
          currency: { code: "NGN" },
          totalAmount: "1000.00",
          items: [],
          shipment: { id: "ship-1", status: OrderStatus.CANCELLED, provider: null, events: [] },
          payment: null,
          createdAt: new Date(),
        });

      const res = await service.cancel(orderId, buyerId, Role.BUYER, "Changed my mind");

      expect(res.status).toBe(OrderStatus.CANCELLED);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: orderId, status: OrderStatus.ORDER_PLACED },
        data: {
          status: OrderStatus.CANCELLED,
          cancelReason: "Changed my mind",
          cancelledByRole: Role.BUYER,
        },
      });
      expect(prisma.shipment.update).toHaveBeenCalledWith({
        where: { id: "ship-1" },
        data: { status: OrderStatus.CANCELLED, lastUpdatedBy: buyerId },
      });
      expect(prisma.shipmentEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          shipmentId: "ship-1",
          status: OrderStatus.CANCELLED,
          note: expect.stringContaining("Changed my mind"),
          actorId: buyerId,
          actorRole: Role.BUYER,
        }),
      });
      expect(prisma.paymentLedgerEntry.create).not.toHaveBeenCalled();
    });

    it("cancels paid PAYMENT_CONFIRMED order by ADMIN, persisting cancelReason, cancelledByRole, and writing reversing REFUND ledger entry", async () => {
      const paymentId = "pmt-1";
      const currencyId = "curr-ngn";
      const totalAmount = "75000.00";

      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: orderId,
          buyerId,
          status: OrderStatus.PAYMENT_CONFIRMED,
          totalAmount,
          currencyId,
          currency: { code: "NGN" },
          shipment: { id: "ship-1" },
          payment: {
            id: paymentId,
            status: PaymentStatus.SUCCESS,
            reference: "MOCK-12345",
          },
        })
        .mockResolvedValueOnce({
          id: orderId,
          source: OrderSource.BID,
          buyerId,
          sellerId: sellerProfileId,
          requirementId,
          bidId,
          status: OrderStatus.CANCELLED,
          currency: { code: "NGN" },
          totalAmount,
          items: [],
          shipment: { id: "ship-1", status: OrderStatus.CANCELLED, provider: null, events: [] },
          payment: {
            id: paymentId,
            status: PaymentStatus.SUCCESS,
            reference: "MOCK-12345",
            provider: "MOCK",
          },
          createdAt: new Date(),
        });

      const res = await service.cancel(orderId, "admin-1", Role.ADMIN, "Supplier out of stock");

      expect(res.status).toBe(OrderStatus.CANCELLED);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: orderId, status: OrderStatus.PAYMENT_CONFIRMED },
        data: {
          status: OrderStatus.CANCELLED,
          cancelReason: "Supplier out of stock",
          cancelledByRole: Role.ADMIN,
        },
      });
      expect(prisma.paymentLedgerEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            paymentId,
            type: LedgerEntryType.REFUND,
            amount: totalAmount,
            currencyId,
            reference: expect.stringMatching(/^REFUND-\d+-/),
            reason: expect.stringContaining("Supplier out of stock"),
          }),
        }),
      );
    });
  });

  describe("OrdersController & DTOs", () => {
    it("declares @Roles(Role.SUPPLIER) PATCH supplier/orders/:id/status and @Roles(Role.BUYER) POST orders/:id/confirm-receipt", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [PrismaModule, OrdersModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile();

      const controller = moduleRef.get(OrdersController);
      const wiredService = moduleRef.get(OrdersService);
      expect(controller).toBeInstanceOf(OrdersController);
      expect(wiredService).toBeInstanceOf(OrdersService);

      const proto = OrdersController.prototype as any;
      expect(Reflect.getMetadata(ROLES_KEY, proto.updateSupplierStatus)).toEqual([Role.SUPPLIER]);
      expect(Reflect.getMetadata(PATH_METADATA, proto.updateSupplierStatus)).toBe(
        "supplier/orders/:id/status",
      );
      expect(Reflect.getMetadata(ROLES_KEY, proto.confirmReceipt)).toEqual([Role.BUYER]);
      expect(Reflect.getMetadata(PATH_METADATA, proto.confirmReceipt)).toBe(
        "orders/:id/confirm-receipt",
      );

      expect(() =>
        SupplierOrderStatusUpdateSchema.parse({ status: OrderStatus.DELIVERED }),
      ).toThrow();
      expect(
        SupplierOrderStatusUpdateDto.schema.parse({ status: OrderStatus.PREPARING }),
      ).toEqual({ status: OrderStatus.PREPARING });

      const statusSpy = jest
        .spyOn(wiredService, "updateSupplierStatus")
        .mockResolvedValue({ id: orderId } as any);
      const receiptSpy = jest
        .spyOn(wiredService, "confirmReceipt")
        .mockResolvedValue({ id: orderId } as any);

      await controller.updateSupplierStatus(
        { sub: sellerUserId, role: Role.SUPPLIER },
        orderId,
        { status: OrderStatus.PREPARING } as SupplierOrderStatusUpdateDto,
      );
      expect(statusSpy).toHaveBeenCalledWith(orderId, sellerUserId, {
        status: OrderStatus.PREPARING,
      });

      await controller.confirmReceipt(
        { sub: buyerId, role: Role.BUYER },
        orderId,
      );
      expect(receiptSpy).toHaveBeenCalledWith(orderId, buyerId);

      await moduleRef.close();
    });
  });

  describe("getById role-scoped visibility (buyer/supplier vs admin)", () => {
    it("returns identical shipment event timeline for buyer and supplier without admin-only fields, while admin receives extended oversight", async () => {
      const adminId = "99999999-9999-4999-8999-999999999999";
      const now = new Date("2026-11-23T17:01:00.000Z");
      const fullOrder = {
        id: orderId,
        source: OrderSource.DIRECT,
        buyerId,
        sellerId: sellerProfileId,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        currency: { code: "USD" },
        totalAmount: "2500.00",
        buyer: { id: buyerId, fullName: "Adaeze Buyer", email: "buyer@example.com" },
        seller: { id: sellerProfileId, userId: sellerUserId, businessName: "Sahel Agro" },
        items: [],
        shipment: {
          id: "ship-1",
          status: OrderStatus.LOGISTICS_ASSIGNED,
          lastUpdatedBy: sellerUserId,
          provider: {
            id: providerId,
            name: "AfriHaul",
            businessProfile: { userId: logisticsUserId },
          },
          events: [
            {
              id: "ev-1",
              shipmentId: "ship-1",
              status: OrderStatus.LOGISTICS_ASSIGNED,
              note: "Assigned logistics provider: AfriHaul",
              actorId: sellerUserId,
              actorRole: Role.SUPPLIER,
              createdAt: now,
            },
          ],
          assignments: [
            {
              id: "asgn-1",
              providerId,
              provider: { id: providerId, name: "AfriHaul" },
              assignedById: sellerUserId,
              assignedByRole: Role.SUPPLIER,
              wasSuggested: true,
              corridorMatched: true,
              matchScore: 95,
              status: "ACTIVE",
              respondedAt: null,
              createdAt: now,
            },
          ],
        },
        payment: {
          id: "pay-1",
          reference: "MOCK-REF-1",
          status: PaymentStatus.SUCCESS,
          provider: "MOCK",
          amount: "2500.00",
          createdAt: now,
          ledgerEntries: [
            {
              id: "le-1",
              type: LedgerEntryType.CHARGE_SUCCEEDED,
              amount: "2500.00",
              reference: "MOCK-REF-1",
              reason: "Order payment",
              createdAt: now,
            },
          ],
        },
        createdAt: now,
      };

      prisma.order.findUnique.mockResolvedValue(fullOrder);
      prisma.businessProfile.findUnique.mockResolvedValue({ id: sellerProfileId });
      prisma.adminAuditLog = {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "audit-1",
            adminId,
            action: "ASSIGN_LOGISTICS_PROVIDER",
            targetType: "Shipment",
            targetId: "ship-1",
            reason: "Admin oversight",
            createdAt: now,
          },
        ]),
      };
      prisma.user = {
        findMany: jest.fn().mockResolvedValue([
          { id: sellerUserId, fullName: "Sahel Manager", email: "seller@example.com" },
          { id: adminId, fullName: "Ops Admin", email: "admin@example.com" },
        ]),
      };

      const buyerView = await service.getById(orderId, buyerId, Role.BUYER);
      const supplierView = await service.getById(orderId, sellerUserId, Role.SUPPLIER);
      const adminView = await service.getById(orderId, adminId, Role.ADMIN);

      expect(buyerView).toEqual(supplierView);
      expect(buyerView.shipment?.events).toHaveLength(1);
      expect(buyerView.buyer).toBeUndefined();
      expect(buyerView.shipment?.assignments).toBeUndefined();
      expect(buyerView.payment?.ledgerEntries).toBeUndefined();
      expect(buyerView.adminAuditLogs).toBeUndefined();

      expect(prisma.adminAuditLog.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { targetType: "Order", targetId: orderId },
            { targetType: "Shipment", targetId: "ship-1" },
          ],
        },
        orderBy: { createdAt: "desc" },
      });
      expect(prisma.adminAuditLog.findMany.mock.calls[0][0]).not.toHaveProperty("include");
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { id: { in: expect.arrayContaining([sellerUserId, adminId]) } },
        select: { id: true, fullName: true, email: true },
      });

      expect(adminView.buyer).toEqual({
        id: buyerId,
        fullName: "Adaeze Buyer",
        email: "buyer@example.com",
      });
      expect(adminView.shipment?.events?.[0]?.actorName).toBe("Sahel Manager");
      expect(adminView.shipment?.assignments).toHaveLength(1);
      expect(adminView.shipment?.assignments?.[0]?.assignedByName).toBe("Sahel Manager");
      expect(adminView.payment?.ledgerEntries).toHaveLength(1);
      expect(adminView.adminAuditLogs).toHaveLength(1);
      expect(adminView.adminAuditLogs?.[0]?.adminName).toBe("Ops Admin");
    });
  });
});
