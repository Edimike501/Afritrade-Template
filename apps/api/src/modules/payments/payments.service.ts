import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PaymentProviderType as PrismaPaymentProviderType, Prisma } from "@prisma/client";
import {
  ErrorCode,
  LedgerEntryType,
  minorToDecimalString,
  NOTIFICATION_TYPES,
  OrderStatus,
  PaymentInitResult,
  PaymentProviderType,
  PaymentPurpose,
  PaymentStatus,
  Role,
  SubscriptionStatus,
} from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { MockPaymentProvider } from "./providers/mock.provider";
import { PaymentProvider } from "./providers/payment-provider.interface";

const MS_PER_DAY = 86_400_000;

type SubscriptionForPayment = Prisma.SubscriptionGetPayload<{
  include: { plan: true; currency: true; payment: true; user: true };
}>;

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mockProvider: MockPaymentProvider,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Provider selection happens in exactly one place (RULES §2).
   * In MVP (mode: simulated), MockPaymentProvider handles every currency without external dependencies.
   */
  providerFor(_currencyCode?: string): PaymentProvider {
    const mode = this.configService.get<string>("PAYMENTS_MODE", "simulated");
    if (mode === "simulated") {
      return this.mockProvider;
    }
    // Live providers are selected per currency row once live mode is active (RULES §2)
    return this.mockProvider;
  }

  async pay(orderId: string, buyerId: string): Promise<PaymentInitResult> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true, currency: true, shipment: true },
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
        message: "You can only pay for your own orders",
      });
    }

    if (
      order.status === OrderStatus.PAYMENT_CONFIRMED ||
      order.payment?.status === PaymentStatus.SUCCESS
    ) {
      throw new BadRequestException({
        code: ErrorCode.ORDER_ALREADY_PAID,
        message: "Order has already been paid",
      });
    }

    const provider = this.providerFor(order.currency.code);
    const reference = `MOCK-${Date.now()}-${order.id.slice(0, 8)}`;
    const initResult = await provider.initiate({
      orderId: order.id,
      amount: order.totalAmount.toString(),
      currencyCode: order.currency.code,
      buyerEmail: "buyer@afritrade.test",
      reference,
    });

    if (initResult.status === PaymentStatus.SUCCESS) {
      await this.applyProviderResult(order, initResult);
    }

    return initResult;
  }

  async paySubscription(subscriptionId: string, userId: string): Promise<PaymentInitResult> {
    const subscription = await this.prisma.subscription.findUnique({
      where: { id: subscriptionId },
      include: { plan: true, currency: true, payment: true, user: true },
    });

    if (!subscription) {
      throw new NotFoundException({
        code: ErrorCode.SUBSCRIPTION_NOT_FOUND,
        message: "Subscription not found",
      });
    }

    if (subscription.userId !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "You can only pay for your own subscriptions",
      });
    }

    if (
      subscription.status === SubscriptionStatus.ACTIVE ||
      subscription.payment?.status === PaymentStatus.SUCCESS ||
      subscription.priceMinorSnapshot === 0n
    ) {
      throw new BadRequestException({
        code: ErrorCode.SUBSCRIPTION_ALREADY_ACTIVE,
        message: "Subscription is already active or does not require payment",
      });
    }

    if (subscription.status !== SubscriptionStatus.PENDING_PAYMENT) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Subscription cannot be paid in status ${subscription.status}`,
      });
    }

    const provider = this.providerFor(subscription.currency.code);
    const amount = minorToDecimalString(
      subscription.priceMinorSnapshot,
      subscription.currency.minorUnitExponent,
    );
    const reference = `MOCK-SUB-${Date.now()}-${subscription.id.slice(0, 8)}`;

    const initResult = await provider.initiate({
      orderId: subscription.id,
      amount,
      currencyCode: subscription.currency.code,
      buyerEmail: subscription.user.email,
      reference,
    });

    if (initResult.status === PaymentStatus.SUCCESS) {
      await this.applySubscriptionProviderResult(subscription, initResult);
    }

    return {
      ...initResult,
      purpose: PaymentPurpose.SUBSCRIPTION,
    };
  }

  /**
   * Centralized funnel for all order payment provider results (RULES §2).
   * Writes immutable ledger entry, updates payment record, advances order status,
   * and synchronizes shipment milestones in an atomic transaction.
   */
  async applyProviderResult(order: any, result: PaymentInitResult) {
    const provider = this.toPrismaProvider(result.provider);

    return this.prisma.$transaction(async (tx) => {
      // 1. Upsert payment record
      const payment = await tx.payment.upsert({
        where: { orderId: order.id },
        create: {
          purpose: PaymentPurpose.ORDER,
          orderId: order.id,
          reference: result.reference,
          provider,
          status: result.status,
          amount: order.totalAmount,
          currencyId: order.currencyId,
        },
        update: {
          purpose: PaymentPurpose.ORDER,
          reference: result.reference,
          status: result.status,
        },
      });

      // 2. Append immutable ledger entry (RULES §2)
      await tx.paymentLedgerEntry.create({
        data: {
          paymentId: payment.id,
          type: LedgerEntryType.CHARGE_SUCCEEDED,
          amount: order.totalAmount,
          currencyId: order.currencyId,
          reference: result.reference,
          reason: "Wholesale order payment confirmation",
        },
      });

      // 3. Advance order status
      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PAYMENT_CONFIRMED },
      });

      // 4. Update shipment status and milestone event in sync
      if (order.shipment) {
        await tx.shipment.update({
          where: { orderId: order.id },
          data: {
            status: OrderStatus.PAYMENT_CONFIRMED,
            lastUpdatedBy: order.buyerId,
          },
        });

        await tx.shipmentEvent.create({
          data: {
            shipmentId: order.shipment.id,
            status: OrderStatus.PAYMENT_CONFIRMED,
            note: "Payment confirmed via simulated settlement",
            actorId: order.buyerId,
            actorRole: Role.BUYER,
          },
        });
      }
    });
  }

  /**
   * Centralized funnel for all subscription payment provider results (RULES §2).
   * Atomically claims PENDING_PAYMENT -> ACTIVE, expires prior active subscriptions,
   * writes Payment + immutable PaymentLedgerEntry, and notifies the subscriber.
   */
  async applySubscriptionProviderResult(
    subscription: SubscriptionForPayment,
    result: PaymentInitResult,
  ) {
    if (result.status !== PaymentStatus.SUCCESS) {
      return null;
    }

    const amount = minorToDecimalString(
      subscription.priceMinorSnapshot,
      subscription.currency.minorUnitExponent,
    );
    const provider = this.toPrismaProvider(result.provider);
    const now = new Date();
    const startsAt = now;
    const endsAt =
      subscription.durationDaysSnapshot !== null &&
      subscription.durationDaysSnapshot !== undefined
        ? new Date(now.getTime() + subscription.durationDaysSnapshot * MS_PER_DAY)
        : null;

    return this.prisma.$transaction(async (tx) => {
      // 1. Atomically transition PENDING_PAYMENT -> ACTIVE (prevents concurrent double-charge race)
      let activatedSubscription;
      try {
        activatedSubscription = await tx.subscription.update({
          where: {
            id: subscription.id,
            status: SubscriptionStatus.PENDING_PAYMENT,
          },
          data: {
            status: SubscriptionStatus.ACTIVE,
            startsAt,
            endsAt,
          },
        });
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          (error as { code?: string }).code === "P2025"
        ) {
          throw new BadRequestException({
            code: ErrorCode.SUBSCRIPTION_ALREADY_ACTIVE,
            message: "Subscription is already active or no longer pending payment",
          });
        }
        throw error;
      }

      // 2. Expire/supersede any previous ACTIVE subscriptions for this user
      await tx.subscription.updateMany({
        where: {
          userId: subscription.userId,
          status: SubscriptionStatus.ACTIVE,
          id: { not: subscription.id },
        },
        data: { status: SubscriptionStatus.EXPIRED },
      });

      // 3. Upsert payment record for this subscription (never set orderId)
      const payment = await tx.payment.upsert({
        where: { subscriptionId: subscription.id },
        create: {
          purpose: PaymentPurpose.SUBSCRIPTION,
          subscriptionId: subscription.id,
          orderId: null,
          reference: result.reference,
          provider,
          status: result.status,
          amount,
          currencyId: subscription.currencyId,
        },
        update: {
          purpose: PaymentPurpose.SUBSCRIPTION,
          reference: result.reference,
          provider,
          status: result.status,
        },
      });

      // 4. Append immutable ledger entry (RULES §2)
      await tx.paymentLedgerEntry.create({
        data: {
          paymentId: payment.id,
          type: LedgerEntryType.CHARGE_SUCCEEDED,
          amount,
          currencyId: subscription.currencyId,
          reference: result.reference,
          reason: `Subscription plan purchase: ${subscription.plan.code}`,
        },
      });

      // 5. Create in-app notification
      await tx.notification.create({
        data: {
          userId: subscription.userId,
          type: NOTIFICATION_TYPES.SUBSCRIPTION_ACTIVATED,
          title: `${subscription.plan.name} subscription activated`,
          body: endsAt
            ? `Your ${subscription.plan.name} plan is active until ${endsAt.toISOString()}.`
            : `Your ${subscription.plan.name} plan is now active.`,
          payload: {
            subscriptionId: subscription.id,
            planId: subscription.planId,
            planCode: subscription.plan.code,
            reference: result.reference,
          },
        },
      });

      return { payment, subscription: activatedSubscription };
    });
  }

  async verify(reference: string, userId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { reference },
      include: { order: true, subscription: true },
    });

    if (!payment) {
      throw new NotFoundException({
        code: ErrorCode.PAYMENT_NOT_FOUND,
        message: "Payment reference not found",
      });
    }

    const isOrderOwner = payment.order?.buyerId === userId;
    const isSubscriptionOwner = payment.subscription?.userId === userId;

    if (!isOrderOwner && !isSubscriptionOwner) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "Unauthorized to verify this payment",
      });
    }

    return { reference: payment.reference, status: payment.status };
  }

  private toPrismaProvider(provider: PaymentProviderType): PrismaPaymentProviderType {
    if (provider === PaymentProviderType.MOCK) {
      return PrismaPaymentProviderType.MOCK;
    }
    if (provider === PaymentProviderType.PAYSTACK) {
      return PrismaPaymentProviderType.PAYSTACK;
    }
    throw new BadRequestException({
      code: ErrorCode.PAYMENT_PROVIDER_UNAVAILABLE,
      message: `Unsupported payment provider: ${provider}`,
    });
  }
}
