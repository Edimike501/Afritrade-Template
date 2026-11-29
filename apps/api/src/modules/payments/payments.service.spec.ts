import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ErrorCode,
  LedgerEntryType,
  NOTIFICATION_TYPES,
  OrderStatus,
  PaymentProviderType,
  PaymentPurpose,
  PaymentStatus,
  Role,
  SubscriptionStatus,
} from "@afritrade/shared";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import type { JwtUser } from "../../common/decorators/current-user.decorator";
import { PrismaService } from "../../prisma/prisma.service";
import { PaymentInitDto } from "./dto/payments.dto";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { MockPaymentProvider } from "./providers/mock.provider";

describe("PaymentsService & PaymentsController", () => {
  let service: PaymentsService;
  let controller: PaymentsController;
  let prisma: any;
  let mockProvider: MockPaymentProvider;
  let configService: ConfigService;

  const buyerId = "11111111-1111-4111-8111-111111111111";
  const supplierId = "22222222-2222-4222-8222-222222222222";
  const subId = "33333333-3333-4333-8333-333333333333";
  const planId = "44444444-4444-4444-8444-444444444444";

  beforeEach(() => {
    prisma = {
      order: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      subscription: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      payment: {
        upsert: jest.fn(),
        findUnique: jest.fn(),
      },
      paymentLedgerEntry: {
        create: jest.fn(),
      },
      shipment: {
        update: jest.fn(),
      },
      shipmentEvent: {
        create: jest.fn(),
      },
      notification: {
        create: jest.fn().mockResolvedValue({ id: "notif-1" }),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
    };
    mockProvider = new MockPaymentProvider();
    configService = {
      get: jest.fn().mockReturnValue("simulated"),
    } as unknown as ConfigService;
    service = new PaymentsService(prisma as unknown as PrismaService, mockProvider, configService);
    controller = new PaymentsController(service);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("pay (orders)", () => {
    it("throws NotFoundException if order does not exist", async () => {
      prisma.order.findUnique.mockResolvedValue(null);
      await expect(service.pay("ord-none", "buyer-1")).rejects.toThrow(NotFoundException);
      await expect(service.pay("ord-none", "buyer-1")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_NOT_FOUND }),
      });
    });

    it("throws ForbiddenException if buyer does not own the order", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: "ord-1",
        buyerId: "other-buyer",
        status: OrderStatus.ORDER_PLACED,
        currency: { code: "NGN" },
      });

      await expect(service.pay("ord-1", "buyer-1")).rejects.toThrow(ForbiddenException);
      await expect(service.pay("ord-1", "buyer-1")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });
    });

    it("rejects payment with BadRequestException if order status is already PAYMENT_CONFIRMED", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: "ord-1",
        buyerId: "buyer-1",
        status: OrderStatus.PAYMENT_CONFIRMED,
        totalAmount: 5000,
        currency: { code: "NGN" },
        payment: null,
      });

      await expect(service.pay("ord-1", "buyer-1")).rejects.toThrow(BadRequestException);
      await expect(service.pay("ord-1", "buyer-1")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_ALREADY_PAID }),
      });
    });

    it("rejects payment with BadRequestException if order payment status is already SUCCESS", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: "ord-1",
        buyerId: "buyer-1",
        status: OrderStatus.ORDER_PLACED,
        totalAmount: 5000,
        currency: { code: "NGN" },
        payment: { status: PaymentStatus.SUCCESS },
      });

      await expect(service.pay("ord-1", "buyer-1")).rejects.toThrow(BadRequestException);
      await expect(service.pay("ord-1", "buyer-1")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_ALREADY_PAID }),
      });
    });

    it.each(["NGN", "ZAR", "GHS", "USD"])(
      "processes simulated order payment across launch currency %s with purpose=ORDER and records immutable ledger entry",
      async (currencyCode) => {
        const orderId = `ord-${currencyCode.toLowerCase()}`;
        const currencyId = `curr-${currencyCode.toLowerCase()}`;
        const shipmentId = `ship-${currencyCode.toLowerCase()}`;
        const totalAmount = "150000.00";

        prisma.order.findUnique.mockResolvedValue({
          id: orderId,
          buyerId: "buyer-1",
          status: OrderStatus.ORDER_PLACED,
          totalAmount,
          currencyId,
          currency: { code: currencyCode },
          payment: null,
          shipment: { id: shipmentId },
        });

        prisma.payment.upsert.mockResolvedValue({
          id: "pmt-1",
          orderId,
          amount: totalAmount,
          currencyId,
        });

        const result = await service.pay(orderId, "buyer-1");

        expect(result.provider).toBe(PaymentProviderType.MOCK);
        expect(result.status).toBe(PaymentStatus.SUCCESS);
        expect(result.reference).toMatch(/^MOCK-\d+-ord-/);

        expect(prisma.payment.upsert).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { orderId },
            create: expect.objectContaining({
              purpose: PaymentPurpose.ORDER,
              orderId,
              provider: PaymentProviderType.MOCK,
              status: PaymentStatus.SUCCESS,
              amount: totalAmount,
              currencyId,
            }),
            update: expect.objectContaining({
              purpose: PaymentPurpose.ORDER,
              reference: result.reference,
              status: PaymentStatus.SUCCESS,
            }),
          }),
        );

        expect(prisma.paymentLedgerEntry.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              paymentId: "pmt-1",
              type: LedgerEntryType.CHARGE_SUCCEEDED,
              amount: totalAmount,
              currencyId,
              reference: result.reference,
              reason: "Wholesale order payment confirmation",
            }),
          }),
        );

        expect(prisma.order.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: orderId },
            data: { status: OrderStatus.PAYMENT_CONFIRMED },
          }),
        );

        expect(prisma.shipment.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { orderId },
            data: expect.objectContaining({
              status: OrderStatus.PAYMENT_CONFIRMED,
              lastUpdatedBy: "buyer-1",
            }),
          }),
        );
        expect(prisma.shipmentEvent.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              shipmentId,
              status: OrderStatus.PAYMENT_CONFIRMED,
              note: "Payment confirmed via simulated settlement",
              actorId: "buyer-1",
              actorRole: "BUYER",
            }),
          }),
        );
      },
    );

    it("rejects a second payment on an already-paid order with zero extra ledger entries", async () => {
      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: "ord-idemp",
          buyerId: "buyer-1",
          status: OrderStatus.ORDER_PLACED,
          totalAmount: "2500.00",
          currencyId: "curr-usd",
          currency: { code: "USD" },
          payment: null,
          shipment: null,
        })
        .mockResolvedValueOnce({
          id: "ord-idemp",
          buyerId: "buyer-1",
          status: OrderStatus.PAYMENT_CONFIRMED,
          totalAmount: "2500.00",
          currencyId: "curr-usd",
          currency: { code: "USD" },
          payment: { status: PaymentStatus.SUCCESS },
          shipment: null,
        });
      prisma.payment.upsert.mockResolvedValue({ id: "pmt-1" });

      await service.pay("ord-idemp", "buyer-1");
      await expect(service.pay("ord-idemp", "buyer-1")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_ALREADY_PAID }),
      });
      expect(prisma.paymentLedgerEntry.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("paySubscription (plan purchases)", () => {
    const makeSubscription = (overrides: Partial<Record<string, unknown>> = {}) => ({
      id: subId,
      userId: supplierId,
      planId,
      status: SubscriptionStatus.PENDING_PAYMENT,
      startsAt: null,
      endsAt: null,
      priceMinorSnapshot: 10000n,
      currencyId: "curr-usd",
      durationDaysSnapshot: 365,
      contactQuotaSnapshot: null,
      dailyUnlockWarnAtSnapshot: 10,
      dailyUnlockMonitorAtSnapshot: 15,
      dailyUnlockBlockAtSnapshot: 20,
      plan: { id: planId, code: "PREMIUM", name: "Premium" },
      currency: { id: "curr-usd", code: "USD", minorUnitExponent: 2 },
      payment: null,
      user: { id: supplierId, email: "seller@afritrade.test" },
      ...overrides,
    });

    it("throws NotFoundException (SUBSCRIPTION_NOT_FOUND) when subscription does not exist", async () => {
      prisma.subscription.findUnique.mockResolvedValue(null);

      await expect(service.paySubscription(subId, supplierId)).rejects.toThrow(NotFoundException);
      await expect(service.paySubscription(subId, supplierId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_NOT_FOUND }),
      });
    });

    it("throws ForbiddenException (AUTH_FORBIDDEN) when user does not own subscription", async () => {
      prisma.subscription.findUnique.mockResolvedValue(makeSubscription());

      await expect(service.paySubscription(subId, buyerId)).rejects.toThrow(ForbiddenException);
      await expect(service.paySubscription(subId, buyerId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });
    });

    it("throws BadRequestException (SUBSCRIPTION_ALREADY_ACTIVE) when subscription is already ACTIVE or payment is SUCCESS or price is 0n", async () => {
      prisma.subscription.findUnique.mockResolvedValueOnce(
        makeSubscription({ status: SubscriptionStatus.ACTIVE }),
      );
      await expect(service.paySubscription(subId, supplierId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_ALREADY_ACTIVE }),
      });

      prisma.subscription.findUnique.mockResolvedValueOnce(
        makeSubscription({ payment: { status: PaymentStatus.SUCCESS } }),
      );
      await expect(service.paySubscription(subId, supplierId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_ALREADY_ACTIVE }),
      });

      prisma.subscription.findUnique.mockResolvedValueOnce(
        makeSubscription({ priceMinorSnapshot: 0n }),
      );
      await expect(service.paySubscription(subId, supplierId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_ALREADY_ACTIVE }),
      });
    });

    it("throws BadRequestException (VALIDATION_FAILED) when subscription is CANCELLED or EXPIRED", async () => {
      prisma.subscription.findUnique.mockResolvedValue(
        makeSubscription({ status: SubscriptionStatus.CANCELLED }),
      );

      await expect(service.paySubscription(subId, supplierId)).rejects.toThrow(BadRequestException);
      await expect(service.paySubscription(subId, supplierId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }),
      });
    });

    it.each([
      { currencyCode: "NGN", priceMinor: 7500000n, exponent: 2, expectedDecimal: "75000.00" },
      { currencyCode: "ZAR", priceMinor: 95000n, exponent: 2, expectedDecimal: "950.00" },
      { currencyCode: "GHS", priceMinor: 80000n, exponent: 2, expectedDecimal: "800.00" },
      { currencyCode: "USD", priceMinor: 10000n, exponent: 2, expectedDecimal: "100.00" },
    ])(
      "processes simulated subscription payment for $currencyCode via minorToDecimalString, activates subscription, expires prior active sub, writes Payment + Ledger + Notification",
      async ({ currencyCode, priceMinor, exponent, expectedDecimal }) => {
        const currencyId = `curr-${currencyCode.toLowerCase()}`;
        const sub = makeSubscription({
          priceMinorSnapshot: priceMinor,
          currencyId,
          currency: { id: currencyId, code: currencyCode, minorUnitExponent: exponent },
        });
        prisma.subscription.findUnique.mockResolvedValue(sub);
        prisma.subscription.update.mockImplementation(async ({ data }: any) => ({
          ...sub,
          ...data,
        }));
        prisma.payment.upsert.mockResolvedValue({
          id: "pmt-sub-1",
          subscriptionId: subId,
          purpose: PaymentPurpose.SUBSCRIPTION,
          orderId: null,
          amount: expectedDecimal,
          currencyId,
        });

        const initiateSpy = jest.spyOn(mockProvider, "initiate");
        const beforeMs = Date.now();
        const result = await service.paySubscription(subId, supplierId);
        const afterMs = Date.now();

        expect(result.provider).toBe(PaymentProviderType.MOCK);
        expect(result.status).toBe(PaymentStatus.SUCCESS);
        expect(result.purpose).toBe(PaymentPurpose.SUBSCRIPTION);
        expect(result.reference).toMatch(/^MOCK-SUB-\d+-33333333$/);

        expect(initiateSpy).toHaveBeenCalledWith({
          orderId: subId,
          amount: expectedDecimal,
          currencyCode,
          buyerEmail: "seller@afritrade.test",
          reference: result.reference,
        });

        // 1. Activate subscription with startsAt & endsAt = startsAt + durationDays * 86_400_000
        const updateCall = prisma.subscription.update.mock.calls[0][0];
        expect(updateCall.where).toEqual({
          id: subId,
          status: SubscriptionStatus.PENDING_PAYMENT,
        });
        expect(updateCall.data.status).toBe(SubscriptionStatus.ACTIVE);
        expect(updateCall.data.startsAt).toBeInstanceOf(Date);
        const startsMs = updateCall.data.startsAt.getTime();
        expect(startsMs).toBeGreaterThanOrEqual(beforeMs);
        expect(startsMs).toBeLessThanOrEqual(afterMs);
        expect(updateCall.data.endsAt.getTime()).toBe(startsMs + 365 * 86_400_000);

        // 2. Expire prior active subscriptions for user
        expect(prisma.subscription.updateMany).toHaveBeenCalledWith({
          where: {
            userId: supplierId,
            status: SubscriptionStatus.ACTIVE,
            id: { not: subId },
          },
          data: { status: SubscriptionStatus.EXPIRED },
        });

        // 3. Upsert Payment with purpose = SUBSCRIPTION and orderId = null
        expect(prisma.payment.upsert).toHaveBeenCalledWith({
          where: { subscriptionId: subId },
          create: {
            purpose: PaymentPurpose.SUBSCRIPTION,
            subscriptionId: subId,
            orderId: null,
            reference: result.reference,
            provider: PaymentProviderType.MOCK,
            status: PaymentStatus.SUCCESS,
            amount: expectedDecimal,
            currencyId,
          },
          update: {
            purpose: PaymentPurpose.SUBSCRIPTION,
            reference: result.reference,
            provider: PaymentProviderType.MOCK,
            status: PaymentStatus.SUCCESS,
          },
        });

        // 4. Append immutable PaymentLedgerEntry
        expect(prisma.paymentLedgerEntry.create).toHaveBeenCalledWith({
          data: {
            paymentId: "pmt-sub-1",
            type: LedgerEntryType.CHARGE_SUCCEEDED,
            amount: expectedDecimal,
            currencyId,
            reference: result.reference,
            reason: "Subscription plan purchase: PREMIUM",
          },
        });

        // 5. Create in-app SUBSCRIPTION_ACTIVATED notification
        expect(prisma.notification.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            userId: supplierId,
            type: NOTIFICATION_TYPES.SUBSCRIPTION_ACTIVATED,
            title: expect.stringContaining("Premium"),
            body: expect.any(String),
          }),
        });
      },
    );

    it("supports durationDaysSnapshot=null (no expiry) and reads currency minorUnitExponent dynamically", async () => {
      const sub = makeSubscription({
        priceMinorSnapshot: 5000n,
        durationDaysSnapshot: null,
        currency: { id: "curr-custom", code: "XOF", minorUnitExponent: 0 },
      });
      prisma.subscription.findUnique.mockResolvedValue(sub);
      prisma.subscription.update.mockResolvedValue({ ...sub, status: SubscriptionStatus.ACTIVE });
      prisma.payment.upsert.mockResolvedValue({ id: "pmt-xof" });

      const initiateSpy = jest.spyOn(mockProvider, "initiate");
      await service.paySubscription(subId, supplierId);

      expect(initiateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ amount: "5000", currencyCode: "XOF" }),
      );
      expect(prisma.subscription.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: SubscriptionStatus.ACTIVE,
            endsAt: null,
          }),
        }),
      );
    });

    it("handles concurrent double-pay race cleanly when conditional subscription update throws P2025", async () => {
      prisma.subscription.findUnique.mockResolvedValue(makeSubscription());
      prisma.subscription.update.mockRejectedValue(Object.assign(new Error("Not found"), { code: "P2025" }));

      await expect(service.paySubscription(subId, supplierId)).rejects.toThrow(BadRequestException);
      await expect(service.paySubscription(subId, supplierId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_ALREADY_ACTIVE }),
      });
      expect(prisma.payment.upsert).not.toHaveBeenCalled();
      expect(prisma.paymentLedgerEntry.create).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it("does not activate or write ledger entry if provider returns PENDING or FAILED", async () => {
      prisma.subscription.findUnique.mockResolvedValue(makeSubscription());
      jest.spyOn(mockProvider, "initiate").mockResolvedValue({
        provider: PaymentProviderType.MOCK,
        reference: "MOCK-SUB-PENDING",
        status: PaymentStatus.PENDING,
        authorizationUrl: null,
      });

      const res = await service.paySubscription(subId, supplierId);

      expect(res.status).toBe(PaymentStatus.PENDING);
      expect(prisma.subscription.update).not.toHaveBeenCalled();
      expect(prisma.payment.upsert).not.toHaveBeenCalled();
      expect(prisma.paymentLedgerEntry.create).not.toHaveBeenCalled();
    });

    it("returns null from applySubscriptionProviderResult when status is not SUCCESS and rethrows non-P2025 errors", async () => {
      const sub = makeSubscription();
      const skipped = await service.applySubscriptionProviderResult(sub as any, {
        provider: PaymentProviderType.MOCK,
        reference: "MOCK-SUB-FAIL",
        status: PaymentStatus.FAILED,
        authorizationUrl: null,
      });
      expect(skipped).toBeNull();

      prisma.subscription.update.mockRejectedValue(new Error("DB connection lost"));
      await expect(
        service.applySubscriptionProviderResult(sub as any, {
          provider: PaymentProviderType.MOCK,
          reference: "MOCK-SUB-ERR",
          status: PaymentStatus.SUCCESS,
          authorizationUrl: null,
        }),
      ).rejects.toThrow("DB connection lost");
    });

    it("maps PAYSTACK provider cleanly and rejects unsupported provider types", async () => {
      const sub = makeSubscription();
      prisma.subscription.update.mockResolvedValue({ ...sub, status: SubscriptionStatus.ACTIVE });
      prisma.payment.upsert.mockResolvedValue({ id: "pmt-ps" });

      await service.applySubscriptionProviderResult(sub as any, {
        provider: PaymentProviderType.PAYSTACK,
        reference: "PS-SUB-1",
        status: PaymentStatus.SUCCESS,
        authorizationUrl: null,
      });

      expect(prisma.payment.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ provider: PaymentProviderType.PAYSTACK }),
        }),
      );

      await expect(
        service.applySubscriptionProviderResult(sub as any, {
          provider: PaymentProviderType.FLUTTERWAVE,
          reference: "FLW-SUB-1",
          status: PaymentStatus.SUCCESS,
          authorizationUrl: null,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.PAYMENT_PROVIDER_UNAVAILABLE }),
      });
    });
  });

  describe("verify", () => {
    it("returns payment reference and status for order payments when buyer matches", async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: "pmt-1",
        reference: "MOCK-123",
        status: PaymentStatus.SUCCESS,
        order: { buyerId: "buyer-1" },
        subscription: null,
      });

      const res = await service.verify("MOCK-123", "buyer-1");
      expect(prisma.payment.findUnique).toHaveBeenCalledWith({
        where: { reference: "MOCK-123" },
        include: { order: true, subscription: true },
      });
      expect(res).toEqual({
        reference: "MOCK-123",
        status: PaymentStatus.SUCCESS,
      });
    });

    it("returns payment reference and status for subscription payments when subscriber matches", async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: "pmt-sub-1",
        reference: "MOCK-SUB-123",
        status: PaymentStatus.SUCCESS,
        order: null,
        subscription: { userId: supplierId },
      });

      const res = await service.verify("MOCK-SUB-123", supplierId);
      expect(res).toEqual({
        reference: "MOCK-SUB-123",
        status: PaymentStatus.SUCCESS,
      });
    });

    it("throws NotFoundException if payment reference does not exist", async () => {
      prisma.payment.findUnique.mockResolvedValue(null);

      await expect(service.verify("NON-EXISTENT", "buyer-1")).rejects.toThrow(NotFoundException);
      await expect(service.verify("NON-EXISTENT", "buyer-1")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.PAYMENT_NOT_FOUND }),
      });
    });

    it("throws ForbiddenException when caller owns neither order nor subscription", async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: "pmt-1",
        reference: "MOCK-123",
        status: PaymentStatus.SUCCESS,
        order: { buyerId: "different-buyer" },
        subscription: null,
      });

      await expect(service.verify("MOCK-123", "buyer-1")).rejects.toThrow(ForbiddenException);
      await expect(service.verify("MOCK-123", "buyer-1")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });

      prisma.payment.findUnique.mockResolvedValue({
        id: "pmt-sub-1",
        reference: "MOCK-SUB-123",
        status: PaymentStatus.SUCCESS,
        order: null,
        subscription: { userId: supplierId },
      });
      await expect(service.verify("MOCK-SUB-123", buyerId)).rejects.toThrow(ForbiddenException);
    });
  });

  describe("PaymentsController", () => {
    it("restricts order payments to BUYER while allowing any authenticated user to pay subscriptions or verify payments", () => {
      expect(Reflect.getMetadata(ROLES_KEY, PaymentsController)).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, PaymentsController.prototype.pay)).toEqual([
        Role.BUYER,
      ]);
      expect(Reflect.getMetadata(ROLES_KEY, PaymentsController.prototype.initiate)).toEqual([
        Role.BUYER,
      ]);
      expect(
        Reflect.getMetadata(ROLES_KEY, PaymentsController.prototype.paySubscription),
      ).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, PaymentsController.prototype.verify)).toBeUndefined();
    });

    it("delegates order pay, initiate, paySubscription, and verify to PaymentsService", async () => {
      const buyerUser: JwtUser = { sub: buyerId, role: Role.BUYER };
      const supplierUser: JwtUser = { sub: supplierId, role: Role.SUPPLIER };

      const paySpy = jest.spyOn(service, "pay").mockResolvedValue({
        provider: PaymentProviderType.MOCK,
        reference: "MOCK-1",
        status: PaymentStatus.SUCCESS,
        authorizationUrl: null,
      });
      const paySubSpy = jest.spyOn(service, "paySubscription").mockResolvedValue({
        provider: PaymentProviderType.MOCK,
        reference: "MOCK-SUB-1",
        status: PaymentStatus.SUCCESS,
        purpose: PaymentPurpose.SUBSCRIPTION,
        authorizationUrl: null,
      });
      const verifySpy = jest.spyOn(service, "verify").mockResolvedValue({
        reference: "MOCK-SUB-1",
        status: PaymentStatus.SUCCESS,
      });

      await controller.pay(buyerUser, "ord-1");
      expect(paySpy).toHaveBeenCalledWith("ord-1", buyerId);

      await controller.initiate(buyerUser, { orderId: "ord-2" } as PaymentInitDto);
      expect(paySpy).toHaveBeenCalledWith("ord-2", buyerId);

      await controller.paySubscription(supplierUser, subId);
      expect(paySubSpy).toHaveBeenCalledWith(subId, supplierId);

      await controller.verify(supplierUser, "MOCK-SUB-1");
      expect(verifySpy).toHaveBeenCalledWith("MOCK-SUB-1", supplierId);
    });
  });
});
