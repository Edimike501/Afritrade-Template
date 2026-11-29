import { HttpException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test, TestingModule } from "@nestjs/testing";
import {
  AccountStatus,
  AssignmentStatus,
  BidStatus,
  ErrorCode,
  KybStatus,
  LedgerEntryType,
  MediaModerationStatus,
  NOTIFICATION_TYPES,
  OrderSource,
  OrderStatus,
  PaymentProviderType,
  PaymentPurpose,
  PaymentStatus,
  RequirementStatus,
  Role,
  SubscriptionStatus,
  TICKET_REASONS,
  TicketStatus,
  TrustLevel,
  UnlockSource,
} from "@afritrade/shared";
import { PrismaService } from "../prisma/prisma.service";
import { BidsService } from "./bids/bids.service";
import { GeoService } from "./geo/geo.service";
import { LogisticsService } from "./logistics/logistics.service";
import { MediaService } from "./media/media.service";
import { NotificationsService } from "./notifications/notifications.service";
import { OrdersService } from "./orders/orders.service";
import { PaymentsService } from "./payments/payments.service";
import { MockPaymentProvider } from "./payments/providers/mock.provider";
import { RequirementsService } from "./requirements/requirements.service";
import { SettingsService } from "./settings/settings.service";
import { ContactUnlockService } from "./subscriptions/contact-unlock.service";
import { SubscriptionsService } from "./subscriptions/subscriptions.service";
import { TicketsService } from "./tickets/tickets.service";

const ONE_PIXEL_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

interface InMemoryState {
  countries: Map<string, any>;
  currencies: Map<string, any>;
  categories: Map<string, any>;
  measureUnits: Map<string, any>;
  vehicleTypes: Map<string, any>;
  platformSettings: Map<string, any>;
  users: Map<string, any>;
  businessProfiles: Map<string, any>;
  logisticsProviders: Map<string, any>;
  logisticsCorridors: Map<string, any>;
  fleetEntries: Map<string, any>;
  mediaAssets: Map<string, any>;
  subscriptionPlans: Map<string, any>;
  subscriptions: Map<string, any>;
  contactUnlocks: Map<string, any>;
  requirements: Map<string, any>;
  bids: Map<string, any>;
  products: Map<string, any>;
  orders: Map<string, any>;
  orderItems: Map<string, any>;
  shipments: Map<string, any>;
  shipmentAssignments: Map<string, any>;
  shipmentEvents: Map<string, any>;
  payments: Map<string, any>;
  paymentLedgerEntries: Map<string, any>;
  supportTickets: Map<string, any>;
  ticketMessages: Map<string, any>;
  notifications: Map<string, any>;
  adminAuditLogs: Map<string, any>;
}

function createStatefulPrismaMock() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}-${idSeq++}`;

  const state: InMemoryState = {
    countries: new Map(),
    currencies: new Map(),
    categories: new Map(),
    measureUnits: new Map(),
    vehicleTypes: new Map(),
    platformSettings: new Map(),
    users: new Map(),
    businessProfiles: new Map(),
    logisticsProviders: new Map(),
    logisticsCorridors: new Map(),
    fleetEntries: new Map(),
    mediaAssets: new Map(),
    subscriptionPlans: new Map(),
    subscriptions: new Map(),
    contactUnlocks: new Map(),
    requirements: new Map(),
    bids: new Map(),
    products: new Map(),
    orders: new Map(),
    orderItems: new Map(),
    shipments: new Map(),
    shipmentAssignments: new Map(),
    shipmentEvents: new Map(),
    payments: new Map(),
    paymentLedgerEntries: new Map(),
    supportTickets: new Map(),
    ticketMessages: new Map(),
    notifications: new Map(),
    adminAuditLogs: new Map(),
  };

  // Seed canonical reference data (Countries, Currencies, Categories, MeasureUnits, VehicleTypes)
  const countriesSeed = [
    { id: "country-ng", isoCode: "NG", name: "Nigeria" },
    { id: "country-gh", isoCode: "GH", name: "Ghana" },
    { id: "country-za", isoCode: "ZA", name: "South Africa" },
  ];
  for (const c of countriesSeed) state.countries.set(c.id, c);

  const currenciesSeed = [
    { id: "curr-usd", code: "USD", name: "US Dollar", symbol: "$", minorUnitExponent: 2 },
    { id: "curr-ngn", code: "NGN", name: "Nigerian Naira", symbol: "₦", minorUnitExponent: 2 },
    { id: "curr-zar", code: "ZAR", name: "South African Rand", symbol: "R", minorUnitExponent: 2 },
    { id: "curr-ghs", code: "GHS", name: "Ghanaian Cedi", symbol: "GH₵", minorUnitExponent: 2 },
  ];
  for (const cur of currenciesSeed) state.currencies.set(cur.id, cur);

  const categoryCocoa = {
    id: "cat-agri",
    slug: "agriculture-grains",
    name: "Agriculture & Grains",
    isActive: true,
    sortOrder: 1,
  };
  state.categories.set(categoryCocoa.id, categoryCocoa);

  const unitTonne = {
    id: "unit-tonne",
    code: "TONNE",
    label: "Metric Tonnes",
    isActive: true,
    sortOrder: 1,
  };
  state.measureUnits.set(unitTonne.id, unitTonne);

  const vehicleFlatbed = {
    id: "vt-flatbed",
    code: "FLATBED_40FT",
    label: "40ft Flatbed Trailer",
    isActive: true,
    sortOrder: 1,
  };
  state.vehicleTypes.set(vehicleFlatbed.id, vehicleFlatbed);

  // Hydration helpers
  const hydrateRequirement = (req: any) => {
    if (!req) return null;
    const buyer = state.users.get(req.buyerId) ?? null;
    const category = state.categories.get(req.categoryId) ?? null;
    const unit = state.measureUnits.get(req.unitId) ?? null;
    const destinationCountry = state.countries.get(req.destinationCountryId) ?? null;
    const budgetCurrency = req.budgetCurrencyId
      ? (state.currencies.get(req.budgetCurrencyId) ?? null)
      : null;
    const images = Array.from(state.mediaAssets.values())
      .filter((a) => a.requirementId === req.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const bidsCount = Array.from(state.bids.values()).filter(
      (b) => b.requirementId === req.id,
    ).length;

    return {
      ...req,
      buyer,
      category,
      unit,
      destinationCountry,
      budgetCurrency,
      images,
      _count: { bids: bidsCount },
    };
  };

  const hydrateBid = (bid: any) => {
    if (!bid) return null;
    const businessProfile = state.businessProfiles.get(bid.businessProfileId) ?? null;
    const currency = state.currencies.get(bid.currencyId) ?? null;
    const requirement = state.requirements.get(bid.requirementId) ?? null;
    const images = Array.from(state.mediaAssets.values())
      .filter((a) => a.bidId === bid.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return {
      ...bid,
      businessProfile,
      currency,
      requirement,
      images,
    };
  };

  const hydrateShipment = (shipment: any) => {
    if (!shipment) return null;
    const rawProvider = shipment.providerId
      ? (state.logisticsProviders.get(shipment.providerId) ?? null)
      : null;
    const provider = rawProvider
      ? {
          ...rawProvider,
          businessProfile: rawProvider.businessProfileId
            ? (state.businessProfiles.get(rawProvider.businessProfileId) ?? null)
            : null,
        }
      : null;
    const events = Array.from(state.shipmentEvents.values())
      .filter((e) => e.shipmentId === shipment.id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const assignments = Array.from(state.shipmentAssignments.values())
      .filter((a) => a.shipmentId === shipment.id)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    return {
      ...shipment,
      provider,
      events,
      assignments,
    };
  };

  const hydrateOrder = (order: any) => {
    if (!order) return null;
    const currency = state.currencies.get(order.currencyId) ?? null;
    const buyer = state.users.get(order.buyerId) ?? null;
    const seller = order.sellerId ? (state.businessProfiles.get(order.sellerId) ?? null) : null;
    const requirement = order.requirementId
      ? hydrateRequirement(state.requirements.get(order.requirementId))
      : null;
    const bid = order.bidId ? hydrateBid(state.bids.get(order.bidId)) : null;
    const items = Array.from(state.orderItems.values())
      .filter((i) => i.orderId === order.id)
      .map((item) => {
        const product = state.products.get(item.productId) ?? null;
        return {
          ...item,
          product: product
            ? {
                ...product,
                businessProfile: product.businessProfileId
                  ? (state.businessProfiles.get(product.businessProfileId) ?? null)
                  : null,
              }
            : null,
        };
      });
    const rawShipment =
      Array.from(state.shipments.values()).find((s) => s.orderId === order.id) ?? null;
    const shipment = hydrateShipment(rawShipment);
    const payment =
      Array.from(state.payments.values()).find((p) => p.orderId === order.id) ?? null;

    return {
      ...order,
      currency,
      buyer,
      seller,
      requirement,
      bid,
      items,
      shipment,
      payment,
    };
  };

  const hydrateLogisticsProvider = (provider: any) => {
    if (!provider) return null;
    const businessProfile = provider.businessProfileId
      ? (state.businessProfiles.get(provider.businessProfileId) ?? null)
      : null;
    const corridors = Array.from(state.logisticsCorridors.values())
      .filter((c) => c.providerId === provider.id)
      .map((c) => ({
        ...c,
        origin: state.countries.get(c.originCountryId) ?? null,
        destination: state.countries.get(c.destinationCountryId) ?? null,
      }));
    const fleet = Array.from(state.fleetEntries.values())
      .filter((f) => f.providerId === provider.id)
      .map((f) => ({
        ...f,
        vehicleType: state.vehicleTypes.get(f.vehicleTypeId) ?? null,
      }));

    return {
      ...provider,
      businessProfile,
      corridors,
      fleet,
    };
  };

  const hydrateSubscription = (sub: any) => {
    if (!sub) return null;
    const plan = state.subscriptionPlans.get(sub.planId) ?? null;
    const currency = state.currencies.get(sub.currencyId) ?? null;
    const user = state.users.get(sub.userId) ?? null;
    const payment =
      Array.from(state.payments.values()).find((p) => p.subscriptionId === sub.id) ?? null;

    return {
      ...sub,
      plan,
      currency,
      user,
      payment,
    };
  };

  const hydrateTicket = (ticket: any) => {
    if (!ticket) return null;
    const reporter = state.users.get(ticket.reporterId) ?? null;
    const messages = Array.from(state.ticketMessages.values())
      .filter((m) => m.ticketId === ticket.id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((m) => ({
        ...m,
        mediaAsset: m.mediaAssetId ? (state.mediaAssets.get(m.mediaAssetId) ?? null) : null,
      }));
    const requirement = ticket.requirementId
      ? (state.requirements.get(ticket.requirementId) ?? null)
      : null;
    const bid = ticket.bidId ? hydrateBid(state.bids.get(ticket.bidId)) : null;
    const order = ticket.orderId ? hydrateOrder(state.orders.get(ticket.orderId)) : null;
    const shipment = ticket.shipmentId
      ? hydrateShipment(state.shipments.get(ticket.shipmentId))
      : null;
    const product = ticket.productId ? (state.products.get(ticket.productId) ?? null) : null;

    return {
      ...ticket,
      reporter,
      messages,
      requirement,
      bid,
      order,
      shipment,
      product: product
        ? {
            ...product,
            businessProfile: product.businessProfileId
              ? (state.businessProfiles.get(product.businessProfileId) ?? null)
              : null,
          }
        : null,
    };
  };

  const matchesRequirementFilter = (req: any, where: any): boolean => {
    if (!where) return true;
    if (where.id !== undefined && req.id !== where.id) return false;
    if (where.buyerId !== undefined && req.buyerId !== where.buyerId) return false;
    if (where.status !== undefined) {
      if (typeof where.status === "string" && req.status !== where.status) return false;
      if (where.status?.in && !where.status.in.includes(req.status)) return false;
    }
    if (where.expiresAt !== undefined) {
      if (where.expiresAt.gt && !(req.expiresAt > where.expiresAt.gt)) return false;
      if (where.expiresAt.lte && !(req.expiresAt <= where.expiresAt.lte)) return false;
    }
    if (Array.isArray(where.OR)) {
      const orMatch = where.OR.some((clause: any) => {
        if ("lastExpiryWarningDay" in clause) {
          if (clause.lastExpiryWarningDay === null) {
            return req.lastExpiryWarningDay === null;
          }
          if (clause.lastExpiryWarningDay?.gt !== undefined) {
            return (
              req.lastExpiryWarningDay !== null &&
              req.lastExpiryWarningDay > clause.lastExpiryWarningDay.gt
            );
          }
        }
        return false;
      });
      if (!orMatch) return false;
    }
    return true;
  };

  const matchesTicketFilter = (rawTicket: any, where: any): boolean => {
    if (!where) return true;
    const t = hydrateTicket(rawTicket);
    if (where.status !== undefined && t.status !== where.status) return false;
    if (where.reporterId !== undefined && t.reporterId !== where.reporterId) return false;
    if (where.reportedUserId !== undefined) {
      if (typeof where.reportedUserId === "string" && t.reportedUserId !== where.reportedUserId) {
        return false;
      }
      if (where.reportedUserId?.in && !where.reportedUserId.in.includes(t.reportedUserId)) {
        return false;
      }
    }
    if (Array.isArray(where.OR)) {
      const anyClauseMatches = where.OR.some((clause: any) => {
        if (clause.reportedUserId !== undefined) {
          if (typeof clause.reportedUserId === "string") {
            return t.reportedUserId === clause.reportedUserId;
          }
          if (clause.reportedUserId?.in) {
            return clause.reportedUserId.includes(t.reportedUserId);
          }
        }
        if (clause.requirement?.buyerId) {
          return t.requirement?.buyerId === clause.requirement.buyerId;
        }
        if (clause.product?.businessProfile?.userId) {
          return t.product?.businessProfile?.userId === clause.product.businessProfile.userId;
        }
        if (clause.bid?.businessProfile?.userId) {
          return t.bid?.businessProfile?.userId === clause.bid.businessProfile.userId;
        }
        if (clause.shipment?.provider?.businessProfile?.userId) {
          return (
            t.shipment?.provider?.businessProfile?.userId ===
            clause.shipment.provider.businessProfile.userId
          );
        }
        if (clause.shipment?.providerId?.in) {
          return clause.shipment.providerId.includes(t.shipment?.providerId);
        }
        return false;
      });
      if (!anyClauseMatches) return false;
    }
    return true;
  };

  const prisma: any = {
    $state: state,
    $transaction: jest.fn(async (cbOrArray: any) => {
      if (typeof cbOrArray === "function") {
        return cbOrArray(prisma);
      }
      return Promise.all(cbOrArray);
    }),
    $queryRaw: jest.fn(async () => [{ id: "locked" }]),
    $executeRawUnsafe: jest.fn(async () => 0),

    platformSetting: {
      findUnique: jest.fn(async ({ where }: any) => {
        return state.platformSettings.get(where.key) ?? null;
      }),
      findMany: jest.fn(async () => Array.from(state.platformSettings.values())),
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = state.platformSettings.get(where.key);
        const now = new Date();
        const saved = existing
          ? { ...existing, ...update, updatedAt: now }
          : { id: nextId("setting"), ...create, updatedAt: now };
        state.platformSettings.set(where.key, saved);
        return saved;
      }),
    },

    country: {
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.id) return state.countries.get(where.id) ?? null;
        if (where.isoCode) {
          return (
            Array.from(state.countries.values()).find(
              (c) => c.isoCode.toUpperCase() === where.isoCode.toUpperCase(),
            ) ?? null
          );
        }
        return null;
      }),
      findMany: jest.fn(async () => Array.from(state.countries.values())),
    },

    currency: {
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.id) return state.currencies.get(where.id) ?? null;
        if (where.code) {
          return (
            Array.from(state.currencies.values()).find(
              (c) => c.code.toUpperCase() === where.code.toUpperCase(),
            ) ?? null
          );
        }
        return null;
      }),
      findMany: jest.fn(async () => Array.from(state.currencies.values())),
    },

    category: {
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.id) return state.categories.get(where.id) ?? null;
        if (where.slug) {
          return (
            Array.from(state.categories.values()).find((c) => c.slug === where.slug) ?? null
          );
        }
        return null;
      }),
      findMany: jest.fn(async () => Array.from(state.categories.values())),
    },

    measureUnit: {
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.id) return state.measureUnits.get(where.id) ?? null;
        if (where.code) {
          return (
            Array.from(state.measureUnits.values()).find((u) => u.code === where.code) ?? null
          );
        }
        return null;
      }),
      findMany: jest.fn(async () => Array.from(state.measureUnits.values())),
    },

    vehicleType: {
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.id) return state.vehicleTypes.get(where.id) ?? null;
        if (where.code) {
          return (
            Array.from(state.vehicleTypes.values()).find((v) => v.code === where.code) ?? null
          );
        }
        return null;
      }),
      findMany: jest.fn(async () => Array.from(state.vehicleTypes.values())),
    },

    exchangeRate: {
      findMany: jest.fn(async () => []),
    },

    user: {
      findUnique: jest.fn(async ({ where }: any) => {
        const user = state.users.get(where.id) ?? null;
        if (!user) return null;
        const businessProfile =
          Array.from(state.businessProfiles.values()).find((bp) => bp.userId === user.id) ??
          null;
        return { ...user, businessProfile };
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.users.values()).filter((u) => {
          if (where?.id?.in && !where.id.in.includes(u.id)) return false;
          if (where?.role && u.role !== where.role) return false;
          if (where?.status && u.status !== where.status) return false;
          return true;
        });
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const existing = state.users.get(where.id);
        if (!existing) throw Object.assign(new Error("Not found"), { code: "P2025" });
        const updated = { ...existing, ...data, updatedAt: new Date() };
        state.users.set(where.id, updated);
        return updated;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, user] of state.users.entries()) {
          if (where.id && user.id !== where.id) continue;
          if (where.trustLevel && user.trustLevel !== where.trustLevel) continue;
          state.users.set(id, { ...user, ...data, updatedAt: new Date() });
          count++;
        }
        return { count };
      }),
    },

    businessProfile: {
      findUnique: jest.fn(async ({ where }: any) => {
        let profile = null;
        if (where.id) profile = state.businessProfiles.get(where.id) ?? null;
        if (where.userId) {
          profile =
            Array.from(state.businessProfiles.values()).find(
              (bp) => bp.userId === where.userId,
            ) ?? null;
        }
        if (!profile) return null;
        const user = state.users.get(profile.userId) ?? null;
        return { ...profile, user };
      }),
    },

    mediaAsset: {
      create: jest.fn(async ({ data }: any) => {
        const asset = {
          id: nextId("media"),
          productId: null,
          requirementId: null,
          bidId: null,
          reviewedById: null,
          reviewedAt: null,
          rejectReason: null,
          createdAt: new Date(),
          ...data,
        };
        state.mediaAssets.set(asset.id, asset);
        return asset;
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return state.mediaAssets.get(where.id) ?? null;
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.mediaAssets.values()).filter((a) => {
          if (where?.id?.in && !where.id.in.includes(a.id)) return false;
          if (where?.requirementId && a.requirementId !== where.requirementId) return false;
          return true;
        });
      }),
      count: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.mediaAssets.values()).filter((a) => {
          if (where?.requirementId !== undefined && a.requirementId !== where.requirementId)
            return false;
          if (where?.productId !== undefined && a.productId !== where.productId) return false;
          if (where?.bidId !== undefined && a.bidId !== where.bidId) return false;
          return true;
        }).length;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const existing = state.mediaAssets.get(where.id);
        if (!existing) throw Object.assign(new Error("Not found"), { code: "P2025" });
        const updated = { ...existing, ...data };
        state.mediaAssets.set(where.id, updated);
        return updated;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, asset] of state.mediaAssets.entries()) {
          if (where.requirementId !== undefined && asset.requirementId !== where.requirementId)
            continue;
          if (where.bidId !== undefined && asset.bidId !== where.bidId) continue;
          if (
            where.moderationStatus !== undefined &&
            asset.moderationStatus !== where.moderationStatus
          )
            continue;
          state.mediaAssets.set(id, { ...asset, ...data });
          count++;
        }
        return { count };
      }),
      delete: jest.fn(async ({ where }: any) => {
        const existing = state.mediaAssets.get(where.id);
        state.mediaAssets.delete(where.id);
        return existing;
      }),
    },

    subscriptionPlan: {
      findUnique: jest.fn(async ({ where }: any) => {
        let plan = null;
        if (where.id) plan = state.subscriptionPlans.get(where.id) ?? null;
        if (where.code) {
          plan =
            Array.from(state.subscriptionPlans.values()).find((p) => p.code === where.code) ??
            null;
        }
        if (!plan) return null;
        return {
          ...plan,
          currency: state.currencies.get(plan.currencyId) ?? null,
        };
      }),
      findMany: jest.fn(async () =>
        Array.from(state.subscriptionPlans.values()).map((plan) => ({
          ...plan,
          currency: state.currencies.get(plan.currencyId) ?? null,
        })),
      ),
      create: jest.fn(async ({ data }: any) => {
        const now = new Date();
        const plan = {
          id: nextId("plan"),
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        state.subscriptionPlans.set(plan.id, plan);
        return {
          ...plan,
          currency: state.currencies.get(plan.currencyId) ?? null,
        };
      }),
    },

    subscription: {
      create: jest.fn(async ({ data }: any) => {
        const sub = {
          id: nextId("sub"),
          createdAt: new Date(),
          ...data,
        };
        state.subscriptions.set(sub.id, sub);
        return hydrateSubscription(sub);
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        const sub = state.subscriptions.get(where.id) ?? null;
        return hydrateSubscription(sub);
      }),
      findFirst: jest.fn(async ({ where }: any) => {
        const matches = Array.from(state.subscriptions.values()).filter((s) => {
          if (where.userId && s.userId !== where.userId) return false;
          if (where.status && s.status !== where.status) return false;
          if (Array.isArray(where.OR)) {
            const validEnd = where.OR.some((clause: any) => {
              if (clause.endsAt === null) return s.endsAt === null;
              if (clause.endsAt?.gt) return s.endsAt !== null && s.endsAt > clause.endsAt.gt;
              return false;
            });
            if (!validEnd) return false;
          }
          return true;
        });
        if (matches.length === 0) return null;
        return hydrateSubscription(matches[matches.length - 1]);
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const existing = state.subscriptions.get(where.id);
        if (!existing || (where.status && existing.status !== where.status)) {
          throw Object.assign(new Error("Record not found"), { code: "P2025" });
        }
        const updated = { ...existing, ...data };
        state.subscriptions.set(where.id, updated);
        return hydrateSubscription(updated);
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, sub] of state.subscriptions.entries()) {
          if (where.userId && sub.userId !== where.userId) continue;
          if (where.status && sub.status !== where.status) continue;
          if (where.id?.not && sub.id === where.id.not) continue;
          state.subscriptions.set(id, { ...sub, ...data });
          count++;
        }
        return { count };
      }),
    },

    contactUnlock: {
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.unlockerId_targetUserId) {
          const { unlockerId, targetUserId } = where.unlockerId_targetUserId;
          return (
            Array.from(state.contactUnlocks.values()).find(
              (u) => u.unlockerId === unlockerId && u.targetUserId === targetUserId,
            ) ?? null
          );
        }
        return state.contactUnlocks.get(where.id) ?? null;
      }),
      count: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.contactUnlocks.values()).filter((u) => {
          if (where.subscriptionId && u.subscriptionId !== where.subscriptionId) return false;
          if (where.unlockerId && u.unlockerId !== where.unlockerId) return false;
          if (where.createdAt?.gte && !(u.createdAt >= where.createdAt.gte)) return false;
          return true;
        }).length;
      }),
      create: jest.fn(async ({ data }: any) => {
        const dup = Array.from(state.contactUnlocks.values()).find(
          (u) => u.unlockerId === data.unlockerId && u.targetUserId === data.targetUserId,
        );
        if (dup) {
          throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        }
        const created = {
          id: nextId("unlock"),
          createdAt: new Date(),
          ...data,
        };
        state.contactUnlocks.set(created.id, created);
        return created;
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.contactUnlocks.values())
          .filter((u) => !where.unlockerId || u.unlockerId === where.unlockerId)
          .map((u) => {
            const target = state.users.get(u.targetUserId);
            const businessProfile =
              Array.from(state.businessProfiles.values()).find(
                (bp) => bp.userId === u.targetUserId,
              ) ?? null;
            return {
              ...u,
              target: target ? { ...target, businessProfile } : null,
            };
          });
      }),
    },

    requirement: {
      create: jest.fn(async ({ data }: any) => {
        const now = new Date();
        const req = {
          id: nextId("req"),
          rejectReason: null,
          reviewedById: null,
          reviewedAt: null,
          renewedAt: null,
          renewalCount: 0,
          lastExpiryWarningDay: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        state.requirements.set(req.id, req);
        return hydrateRequirement(req);
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        const req = state.requirements.get(where.id) ?? null;
        return hydrateRequirement(req);
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.requirements.values())
          .filter((r) => matchesRequirementFilter(r, where))
          .map((r) => hydrateRequirement(r));
      }),
      count: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.requirements.values()).filter((r) =>
          matchesRequirementFilter(r, where),
        ).length;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const existing = state.requirements.get(where.id);
        if (!existing) throw Object.assign(new Error("Not found"), { code: "P2025" });
        const nextRenewalCount =
          typeof data.renewalCount === "object" && data.renewalCount?.increment
            ? (existing.renewalCount ?? 0) + data.renewalCount.increment
            : (data.renewalCount ?? existing.renewalCount);
        const updated = {
          ...existing,
          ...data,
          renewalCount: nextRenewalCount,
          updatedAt: new Date(),
        };
        state.requirements.set(where.id, updated);
        return hydrateRequirement(updated);
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, req] of state.requirements.entries()) {
          if (!matchesRequirementFilter(req, where)) continue;
          state.requirements.set(id, { ...req, ...data, updatedAt: new Date() });
          count++;
        }
        return { count };
      }),
    },

    bid: {
      findUnique: jest.fn(async ({ where }: any) => {
        let bid = null;
        if (where.id) {
          bid = state.bids.get(where.id) ?? null;
        } else if (where.requirementId_businessProfileId) {
          const { requirementId, businessProfileId } = where.requirementId_businessProfileId;
          bid =
            Array.from(state.bids.values()).find(
              (b) =>
                b.requirementId === requirementId &&
                b.businessProfileId === businessProfileId,
            ) ?? null;
        }
        return hydrateBid(bid);
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.bids.values())
          .filter((b) => {
            if (where.requirementId && b.requirementId !== where.requirementId) return false;
            if (where.businessProfileId && b.businessProfileId !== where.businessProfileId)
              return false;
            if (where.id?.not && b.id === where.id.not) return false;
            if (where.status && b.status !== where.status) return false;
            return true;
          })
          .map((b) => hydrateBid(b));
      }),
      create: jest.fn(async ({ data }: any) => {
        const now = new Date();
        const bid = {
          id: nextId("bid"),
          acceptedAt: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        state.bids.set(bid.id, bid);
        return hydrateBid(bid);
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const existing = state.bids.get(where.id);
        if (!existing) throw Object.assign(new Error("Not found"), { code: "P2025" });
        const updated = { ...existing, ...data, updatedAt: new Date() };
        state.bids.set(where.id, updated);
        return hydrateBid(updated);
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, bid] of state.bids.entries()) {
          if (where.id && typeof where.id === "string" && bid.id !== where.id) continue;
          if (where.id?.not && bid.id === where.id.not) continue;
          if (where.requirementId && bid.requirementId !== where.requirementId) continue;
          if (where.status && bid.status !== where.status) continue;
          state.bids.set(id, { ...bid, ...data, updatedAt: new Date() });
          count++;
        }
        return { count };
      }),
    },

    order: {
      create: jest.fn(async ({ data }: any) => {
        const now = new Date();
        const order = {
          id: nextId("order"),
          source: data.source ?? OrderSource.DIRECT,
          buyerId: data.buyerId,
          sellerId: data.sellerId ?? null,
          requirementId: data.requirementId ?? null,
          bidId: data.bidId ?? null,
          status: data.status,
          currencyId: data.currencyId,
          totalAmount: data.totalAmount,
          cancelReason: null,
          cancelledByRole: null,
          createdAt: now,
          updatedAt: now,
        };
        state.orders.set(order.id, order);
        return hydrateOrder(order);
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        const order = state.orders.get(where.id) ?? null;
        return hydrateOrder(order);
      }),
      findMany: jest.fn(async () =>
        Array.from(state.orders.values()).map((o) => hydrateOrder(o)),
      ),
      update: jest.fn(async ({ where, data }: any) => {
        const existing = state.orders.get(where.id);
        if (!existing || (where.status && existing.status !== where.status)) {
          throw Object.assign(new Error("Not found"), { code: "P2025" });
        }
        const updated = { ...existing, ...data, updatedAt: new Date() };
        state.orders.set(where.id, updated);
        return hydrateOrder(updated);
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, order] of state.orders.entries()) {
          if (where.id && order.id !== where.id) continue;
          if (where.status && order.status !== where.status) continue;
          state.orders.set(id, { ...order, ...data, updatedAt: new Date() });
          count++;
        }
        return { count };
      }),
    },

    shipment: {
      create: jest.fn(async ({ data }: any) => {
        const now = new Date();
        const shipment = {
          id: nextId("ship"),
          orderId: data.orderId,
          providerId: data.providerId ?? null,
          status: data.status,
          assignmentDueAt: data.assignmentDueAt ?? null,
          lastUpdatedBy: data.lastUpdatedBy ?? null,
          createdAt: now,
          updatedAt: now,
        };
        state.shipments.set(shipment.id, shipment);
        return hydrateShipment(shipment);
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        let shipment = null;
        if (where.id) shipment = state.shipments.get(where.id) ?? null;
        if (where.orderId) {
          shipment =
            Array.from(state.shipments.values()).find((s) => s.orderId === where.orderId) ??
            null;
        }
        if (!shipment) return null;
        const hydrated = hydrateShipment(shipment);
        const order = hydrateOrder(state.orders.get(shipment.orderId));
        return { ...hydrated, order };
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.shipments.values())
          .filter((s) => {
            if (where.providerId?.in && !where.providerId.in.includes(s.providerId))
              return false;
            if (typeof where.providerId === "string" && s.providerId !== where.providerId)
              return false;
            if (where.status?.in && !where.status.in.includes(s.status)) return false;
            return true;
          })
          .map((s) => ({
            ...hydrateShipment(s),
            order: hydrateOrder(state.orders.get(s.orderId)),
          }));
      }),
      update: jest.fn(async ({ where, data }: any) => {
        let existing = null;
        if (where.id) existing = state.shipments.get(where.id) ?? null;
        if (where.orderId) {
          existing =
            Array.from(state.shipments.values()).find((s) => s.orderId === where.orderId) ??
            null;
        }
        if (!existing) throw Object.assign(new Error("Not found"), { code: "P2025" });
        const updated = { ...existing, ...data, updatedAt: new Date() };
        state.shipments.set(existing.id, updated);
        return hydrateShipment(updated);
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, shipment] of state.shipments.entries()) {
          if (where.id && shipment.id !== where.id) continue;
          if (where.status && shipment.status !== where.status) continue;
          if (where.providerId !== undefined && shipment.providerId !== where.providerId)
            continue;
          state.shipments.set(id, { ...shipment, ...data, updatedAt: new Date() });
          count++;
        }
        return { count };
      }),
    },

    shipmentAssignment: {
      create: jest.fn(async ({ data }: any) => {
        const assignment = {
          id: nextId("assign"),
          respondedAt: null,
          createdAt: new Date(),
          ...data,
        };
        state.shipmentAssignments.set(assignment.id, assignment);
        return assignment;
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return state.shipmentAssignments.get(where.id) ?? null;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, a] of state.shipmentAssignments.entries()) {
          if (where.id && a.id !== where.id) continue;
          if (where.shipmentId && a.shipmentId !== where.shipmentId) continue;
          if (where.providerId && a.providerId !== where.providerId) continue;
          if (where.status && a.status !== where.status) continue;
          state.shipmentAssignments.set(id, { ...a, ...data });
          count++;
        }
        return { count };
      }),
    },

    shipmentEvent: {
      create: jest.fn(async ({ data }: any) => {
        const ev = {
          id: nextId("shev"),
          createdAt: new Date(),
          ...data,
        };
        state.shipmentEvents.set(ev.id, ev);
        return ev;
      }),
    },

    logisticsProviderProfile: {
      findFirst: jest.fn(async ({ where }: any) => {
        const list = Array.from(state.logisticsProviders.values()).map((p) =>
          hydrateLogisticsProvider(p),
        );
        return (
          list.find((p) => {
            if (
              where?.businessProfile?.userId &&
              p.businessProfile?.userId !== where.businessProfile.userId
            ) {
              return false;
            }
            return true;
          }) ?? null
        );
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        let provider = null;
        if (where.id) provider = state.logisticsProviders.get(where.id) ?? null;
        if (where.businessProfileId) {
          provider =
            Array.from(state.logisticsProviders.values()).find(
              (p) => p.businessProfileId === where.businessProfileId,
            ) ?? null;
        }
        return hydrateLogisticsProvider(provider);
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.logisticsProviders.values())
          .filter((p) => {
            if (where.isActive !== undefined && p.isActive !== where.isActive) return false;
            if (
              where.isAdminCurated !== undefined &&
              p.isAdminCurated !== where.isAdminCurated
            )
              return false;
            return true;
          })
          .map((p) => hydrateLogisticsProvider(p));
      }),
      upsert: jest.fn(async ({ where, create, update }: any) => {
        const existing = Array.from(state.logisticsProviders.values()).find(
          (p) => p.businessProfileId === where.businessProfileId,
        );
        const now = new Date();
        if (existing) {
          const updated = { ...existing, ...update, updatedAt: now };
          state.logisticsProviders.set(existing.id, updated);
          return hydrateLogisticsProvider(updated);
        }
        const created = {
          id: nextId("logprov"),
          createdAt: now,
          updatedAt: now,
          ...create,
        };
        state.logisticsProviders.set(created.id, created);
        return hydrateLogisticsProvider(created);
      }),
    },

    logisticsCorridor: {
      deleteMany: jest.fn(async ({ where }: any) => {
        let count = 0;
        for (const [id, c] of state.logisticsCorridors.entries()) {
          if (where.providerId && c.providerId === where.providerId) {
            state.logisticsCorridors.delete(id);
            count++;
          }
        }
        return { count };
      }),
      createMany: jest.fn(async ({ data }: any) => {
        for (const item of data) {
          const c = { id: nextId("corr"), ...item };
          state.logisticsCorridors.set(c.id, c);
        }
        return { count: data.length };
      }),
    },

    fleetEntry: {
      deleteMany: jest.fn(async ({ where }: any) => {
        let count = 0;
        for (const [id, f] of state.fleetEntries.entries()) {
          if (where.providerId && f.providerId === where.providerId) {
            state.fleetEntries.delete(id);
            count++;
          }
        }
        return { count };
      }),
      createMany: jest.fn(async ({ data }: any) => {
        for (const item of data) {
          const f = { id: nextId("fleet"), ...item };
          state.fleetEntries.set(f.id, f);
        }
        return { count: data.length };
      }),
    },

    payment: {
      upsert: jest.fn(async ({ where, create, update }: any) => {
        let existing = null;
        if (where.orderId) {
          existing =
            Array.from(state.payments.values()).find((p) => p.orderId === where.orderId) ??
            null;
        } else if (where.subscriptionId) {
          existing =
            Array.from(state.payments.values()).find(
              (p) => p.subscriptionId === where.subscriptionId,
            ) ?? null;
        }
        const now = new Date();
        if (existing) {
          const updated = { ...existing, ...update, updatedAt: now };
          state.payments.set(existing.id, updated);
          return updated;
        }
        const created = {
          id: nextId("pay"),
          createdAt: now,
          updatedAt: now,
          ...create,
        };
        state.payments.set(created.id, created);
        return created;
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.reference) {
          return (
            Array.from(state.payments.values()).find((p) => p.reference === where.reference) ??
            null
          );
        }
        return state.payments.get(where.id) ?? null;
      }),
    },

    paymentLedgerEntry: {
      create: jest.fn(async ({ data }: any) => {
        const entry = {
          id: nextId("ledger"),
          createdAt: new Date(),
          ...data,
        };
        state.paymentLedgerEntries.set(entry.id, entry);
        return entry;
      }),
    },

    supportTicket: {
      create: jest.fn(async ({ data }: any) => {
        const now = new Date();
        const ticket = {
          id: nextId("ticket"),
          assignedAdminId: null,
          resolution: null,
          resolvedAt: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        state.supportTickets.set(ticket.id, ticket);
        return hydrateTicket(ticket);
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        const ticket = state.supportTickets.get(where.id) ?? null;
        return hydrateTicket(ticket);
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.supportTickets.values())
          .filter((t) => matchesTicketFilter(t, where))
          .map((t) => hydrateTicket(t));
      }),
      count: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.supportTickets.values()).filter((t) =>
          matchesTicketFilter(t, where),
        ).length;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const existing = state.supportTickets.get(where.id);
        if (!existing) throw Object.assign(new Error("Not found"), { code: "P2025" });
        const updated = { ...existing, ...data, updatedAt: new Date() };
        state.supportTickets.set(where.id, updated);
        return hydrateTicket(updated);
      }),
    },

    ticketMessage: {
      create: jest.fn(async ({ data }: any) => {
        const msg = {
          id: nextId("tmsg"),
          createdAt: new Date(),
          ...data,
        };
        state.ticketMessages.set(msg.id, msg);
        return {
          ...msg,
          mediaAsset: msg.mediaAssetId
            ? (state.mediaAssets.get(msg.mediaAssetId) ?? null)
            : null,
        };
      }),
    },

    notification: {
      create: jest.fn(async ({ data }: any) => {
        const notif = {
          id: nextId("notif"),
          readAt: null,
          createdAt: new Date(),
          ...data,
        };
        state.notifications.set(notif.id, notif);
        return notif;
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return state.notifications.get(where.id) ?? null;
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.notifications.values())
          .filter((n) => {
            if (where.userId && n.userId !== where.userId) return false;
            if (where.readAt === null && n.readAt !== null) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      }),
      count: jest.fn(async ({ where }: any = {}) => {
        return Array.from(state.notifications.values()).filter((n) => {
          if (where.userId && n.userId !== where.userId) return false;
          if (where.readAt === null && n.readAt !== null) return false;
          return true;
        }).length;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const existing = state.notifications.get(where.id);
        const updated = { ...existing, ...data };
        state.notifications.set(where.id, updated);
        return updated;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, n] of state.notifications.entries()) {
          if (where.userId && n.userId !== where.userId) continue;
          if (where.readAt === null && n.readAt !== null) continue;
          state.notifications.set(id, { ...n, ...data });
          count++;
        }
        return { count };
      }),
    },

    adminAuditLog: {
      create: jest.fn(async ({ data }: any) => {
        const log = {
          id: nextId("audit"),
          createdAt: new Date(),
          ...data,
        };
        state.adminAuditLogs.set(log.id, log);
        return log;
      }),
    },
  };

  return prisma;
}

describe("Full Cross-Role Trade Lifecycle E2E Suite", () => {
  let moduleRef: TestingModule;
  let prisma: ReturnType<typeof createStatefulPrismaMock>;
  let settingsService: SettingsService;
  let mediaService: MediaService;
  let subscriptionsService: SubscriptionsService;
  let paymentsService: PaymentsService;
  let contactUnlockService: ContactUnlockService;
  let requirementsService: RequirementsService;
  let bidsService: BidsService;
  let ordersService: OrdersService;
  let logisticsService: LogisticsService;
  let ticketsService: TicketsService;
  let notificationsService: NotificationsService;

  const adminId = "user-admin-1";
  const buyerId = "user-buyer-1";
  const supplier1Id = "user-supplier-1";
  const supplier2Id = "user-supplier-2";
  const logisticsUserId = "user-logistics-1";

  beforeEach(async () => {
    prisma = createStatefulPrismaMock();

    // Seed core actors across all 4 roles (ADMIN, BUYER, SUPPLIER, LOGISTICS)
    prisma.$state.users.set(adminId, {
      id: adminId,
      email: "admin@afritrade.test",
      fullName: "Platform Operations Admin",
      phone: "+2348000000001",
      role: Role.ADMIN,
      trustLevel: TrustLevel.TRUSTED,
      status: AccountStatus.ACTIVE,
      countryId: "country-ng",
    });

    prisma.$state.users.set(buyerId, {
      id: buyerId,
      email: "procurement@lagos-mills.test",
      fullName: "Lagos Flour & Grain Mills",
      phone: "+2348011112222",
      role: Role.BUYER,
      trustLevel: TrustLevel.VERIFIED,
      status: AccountStatus.ACTIVE,
      countryId: "country-ng",
    });

    prisma.$state.users.set(supplier1Id, {
      id: supplier1Id,
      email: "exports@accra-agro.test",
      fullName: "Accra Cocoa & Grain Exports",
      phone: "+233201112223",
      role: Role.SUPPLIER,
      trustLevel: TrustLevel.VERIFIED,
      status: AccountStatus.ACTIVE,
      countryId: "country-gh",
    });

    prisma.$state.businessProfiles.set("bp-supplier-1", {
      id: "bp-supplier-1",
      userId: supplier1Id,
      businessName: "Accra Cocoa & Grain Exports Ltd",
      businessEmail: "trade@accra-agro.test",
      contactPhone: "+233201112223",
      businessAddress: "Tema Harbour Industrial Area, Ghana",
      countryId: "country-gh",
      kybStatus: KybStatus.APPROVED,
    });

    prisma.$state.users.set(supplier2Id, {
      id: supplier2Id,
      email: "sales@kumasi-commodities.test",
      fullName: "Kumasi Commodities",
      phone: "+233209998887",
      role: Role.SUPPLIER,
      trustLevel: TrustLevel.VERIFIED,
      status: AccountStatus.ACTIVE,
      countryId: "country-gh",
    });

    prisma.$state.businessProfiles.set("bp-supplier-2", {
      id: "bp-supplier-2",
      userId: supplier2Id,
      businessName: "Kumasi Commodities Ltd",
      businessEmail: "sales@kumasi-commodities.test",
      contactPhone: "+233209998887",
      businessAddress: "Kumasi Central, Ghana",
      countryId: "country-gh",
      kybStatus: KybStatus.APPROVED,
    });

    prisma.$state.users.set(logisticsUserId, {
      id: logisticsUserId,
      email: "dispatch@ecowas-freight.test",
      fullName: "ECOWAS Corridor Freight",
      phone: "+2348099990000",
      role: Role.LOGISTICS,
      trustLevel: TrustLevel.VERIFIED,
      status: AccountStatus.ACTIVE,
      countryId: "country-gh",
    });

    prisma.$state.businessProfiles.set("bp-logistics-1", {
      id: "bp-logistics-1",
      userId: logisticsUserId,
      businessName: "ECOWAS Corridor Freight Ltd",
      businessEmail: "ops@ecowas-freight.test",
      contactPhone: "+2348099990000",
      businessAddress: "Tema - Apapa Border Corridor",
      countryId: "country-gh",
      kybStatus: KybStatus.APPROVED,
    });

    moduleRef = await Test.createTestingModule({
      providers: [
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultVal?: unknown) => {
              if (key === "PAYMENTS_MODE") return "simulated";
              if (key === "STORAGE_MODE") return "simulated";
              return defaultVal;
            }),
          },
        },
        SettingsService,
        GeoService,
        MediaService,
        SubscriptionsService,
        MockPaymentProvider,
        PaymentsService,
        ContactUnlockService,
        RequirementsService,
        BidsService,
        OrdersService,
        LogisticsService,
        TicketsService,
        NotificationsService,
      ],
    }).compile();

    settingsService = moduleRef.get(SettingsService);
    mediaService = moduleRef.get(MediaService);
    subscriptionsService = moduleRef.get(SubscriptionsService);
    paymentsService = moduleRef.get(PaymentsService);
    contactUnlockService = moduleRef.get(ContactUnlockService);
    requirementsService = moduleRef.get(RequirementsService);
    bidsService = moduleRef.get(BidsService);
    ordersService = moduleRef.get(OrdersService);
    logisticsService = moduleRef.get(LogisticsService);
    ticketsService = moduleRef.get(TicketsService);
    notificationsService = moduleRef.get(NotificationsService);
  });

  it("Journey 1: Buyer Requirements & Auto-Trust Promotion (VERIFIED -> TRUSTED at 5th approval, 6th auto-publishes to OPEN, 4-day expiry warning & 14-day renewal)", async () => {
    // 1. VERIFIED Buyer uploads MediaAsset photo and posts 5 requirements -> each enters PENDING_REVIEW
    const createdReqIds: string[] = [];

    for (let i = 1; i <= 5; i++) {
      const uploadedMedia = await mediaService.upload(buyerId, {
        fileName: `cashew-lot-${i}.png`,
        mimeType: "image/png",
        fileSizeBytes: 68,
        fileBase64: ONE_PIXEL_PNG_BASE64,
        width: 800,
        height: 600,
      });
      expect(uploadedMedia.moderationStatus).toBe(MediaModerationStatus.PENDING);

      const req = await requirementsService.create(buyerId, {
        title: `Bulk Raw Cashew & Cocoa Lot #${i}`,
        description: `Export-grade Sun-Dried Cashew Lot #${i} for Apapa port delivery.`,
        categoryId: "cat-agri",
        quantity: 25,
        unitId: "unit-tonne",
        isRecurring: false,
        destinationCountryCode: "NG",
        destinationCity: "Lagos",
        deliveryPort: "Apapa Port",
        targetBudget: { amountMinor: 4_500_000, currency: "USD" },
        mediaAssetIds: [uploadedMedia.id],
      });

      expect(req.status).toBe(RequirementStatus.PENDING_REVIEW);
      expect(req.images).toHaveLength(1);
      createdReqIds.push(req.id);
    }

    // 2. Admin approves Requirements #1..#4 -> buyer remains VERIFIED
    for (let i = 0; i < 4; i++) {
      const moderated = await requirementsService.moderate(adminId, createdReqIds[i], {
        decision: "APPROVED",
      });
      expect(moderated.status).toBe(RequirementStatus.OPEN);
      expect(moderated.buyerTrustLevel).toBe(TrustLevel.VERIFIED);
    }
    expect(prisma.$state.users.get(buyerId).trustLevel).toBe(TrustLevel.VERIFIED);

    // 3. Admin approves the 5th Requirement -> Requirement becomes OPEN AND buyer is automatically promoted to TRUSTED
    const fifthApproved = await requirementsService.moderate(adminId, createdReqIds[4], {
      decision: "APPROVED",
    });
    expect(fifthApproved.status).toBe(RequirementStatus.OPEN);
    expect(fifthApproved.buyerTrustLevel).toBe(TrustLevel.TRUSTED);
    expect(prisma.$state.users.get(buyerId).trustLevel).toBe(TrustLevel.TRUSTED);

    // 4. TRUSTED Buyer posts a 6th Requirement -> publishes directly to OPEN (bypassing PENDING_REVIEW)
    const trustedMedia = await mediaService.upload(buyerId, {
      fileName: "yellow-maize-lot-6.png",
      mimeType: "image/png",
      fileSizeBytes: 68,
      fileBase64: ONE_PIXEL_PNG_BASE64,
    });
    expect(trustedMedia.moderationStatus).toBe(MediaModerationStatus.APPROVED);

    const sixthReq = await requirementsService.create(buyerId, {
      title: "Bulk Grade-A Yellow Maize Lot #6",
      description: "Immediate shipment required for Lagos feed mill operations.",
      categoryId: "cat-agri",
      quantity: 40,
      unitId: "unit-tonne",
      isRecurring: false,
      destinationCountryCode: "NG",
      destinationCity: "Lagos",
      mediaAssetIds: [trustedMedia.id],
    });
    expect(sixthReq.status).toBe(RequirementStatus.OPEN);
    expect(sixthReq.buyerTrustLevel).toBe(TrustLevel.TRUSTED);

    // 5. Simulate requirement entering 4-day expiry warning window (3 days left)
    const threeDaysFromNow = new Date(Date.now() + 3 * 86_400_000);
    await prisma.requirement.update({
      where: { id: sixthReq.id },
      data: { expiresAt: threeDaysFromNow },
    });

    const expiryCheck = await requirementsService.processExpiriesAndWarnings(new Date());
    expect(expiryCheck.warningsSent).toBeGreaterThanOrEqual(1);

    const buyerNotifs = await notificationsService.listForUser(buyerId, { page: 1, limit: 20 });
    const warningNotif = buyerNotifs.data.find(
      (n: any) =>
        n.type === NOTIFICATION_TYPES.REQUIREMENT_EXPIRING_SOON &&
        n.payload?.requirementId === sixthReq.id,
    );
    expect(warningNotif).toBeDefined();
    expect(warningNotif?.payload?.daysRemaining).toBe(3);

    // 6. Buyer calls renew() -> extends expiresAt by default 14 days and increments renewalCount
    const defaultExpiryDays = await settingsService.get("requirements.default_expiry_days");
    expect(defaultExpiryDays).toBe(14);

    const beforeRenew = Date.now();
    const renewed = await requirementsService.renew(buyerId, sixthReq.id);
    const renewedExpiresMs = new Date(renewed.expiresAt).getTime();

    expect(renewed.status).toBe(RequirementStatus.OPEN);
    expect(renewed.renewalCount).toBe(1);
    expect(renewedExpiresMs).toBeGreaterThanOrEqual(beforeRenew + 13.9 * 86_400_000);
  });

  it("Journey 2: Subscription Upgrade -> Atomic Bid + Contact Unlock -> One-Way Bid Acceptance -> BID Order Payment -> Logistics Suggestion, Assignment & Delivery -> Buyer Receipt Confirmation", async () => {
    // 1. Admin creates BASIC subscription plan ($50 USD, quota 5, warn 1, monitor 2, daily block 3)
    const basicPlan = await subscriptionsService.createPlan(adminId, {
      code: "BASIC",
      name: "Basic Trade Plan",
      description: "5 contact unlocks per 30-day cycle",
      role: Role.SUPPLIER,
      price: { amountMinor: 5000, currency: "USD" },
      durationDays: 30,
      contactQuota: 5,
      dailyUnlockWarnAt: 1,
      dailyUnlockMonitorAt: 2,
      dailyUnlockBlockAt: 3,
      searchBoost: 5,
      isActive: true,
      sortOrder: 1,
    });

    // Verify MockPaymentProvider across USD / NGN / ZAR / GHS
    for (const currCode of ["USD", "NGN", "ZAR", "GHS"]) {
      const provider = paymentsService.providerFor(currCode);
      const res = await provider.initiate({
        orderId: `test-${currCode}`,
        amount: "50.00",
        currencyCode: currCode,
        buyerEmail: "supplier@afritrade.test",
        reference: `REF-${currCode}`,
      });
      expect(res.status).toBe(PaymentStatus.SUCCESS);
      expect(res.provider).toBe(PaymentProviderType.MOCK);
    }

    // Supplier 1 & Supplier 2 subscribe to BASIC and pay via PaymentsService.paySubscription
    const sub1Pending = await subscriptionsService.createSubscription(
      supplier1Id,
      basicPlan.id,
      Role.SUPPLIER,
    );
    expect(sub1Pending.status).toBe(SubscriptionStatus.PENDING_PAYMENT);

    const sub1PayResult = await paymentsService.paySubscription(sub1Pending.id, supplier1Id);
    expect(sub1PayResult.status).toBe(PaymentStatus.SUCCESS);
    expect(sub1PayResult.purpose).toBe(PaymentPurpose.SUBSCRIPTION);

    const sub1Active = await subscriptionsService.getMyActiveSubscription(supplier1Id);
    expect(sub1Active?.status).toBe(SubscriptionStatus.ACTIVE);
    expect(sub1Active?.contactQuotaSnapshot).toBe(5);
    expect(sub1Active?.dailyUnlockBlockAtSnapshot).toBe(3);
    expect(sub1Active?.remainingQuota).toBe(5);

    const sub2Pending = await subscriptionsService.createSubscription(
      supplier2Id,
      basicPlan.id,
      Role.SUPPLIER,
    );
    await paymentsService.paySubscription(sub2Pending.id, supplier2Id);

    // 2. Buyer posts an OPEN requirement (promote buyer to TRUSTED first so it publishes to OPEN directly)
    await prisma.user.update({
      where: { id: buyerId },
      data: { trustLevel: TrustLevel.TRUSTED },
    });

    const openRequirement = await requirementsService.create(buyerId, {
      title: "20 Metric Tonnes Fermented Ghana Cocoa Beans",
      description: "Grade-1 fermented cocoa beans packed in food-grade jute bags.",
      categoryId: "cat-agri",
      quantity: 20,
      unitId: "unit-tonne",
      isRecurring: false,
      destinationCountryCode: "NG",
      destinationCity: "Lagos",
      deliveryPort: "Apapa",
      targetBudget: { amountMinor: 6_000_000, currency: "USD" },
    });
    expect(openRequirement.status).toBe(RequirementStatus.OPEN);

    // 3. Supplier 1 & Supplier 2 submit Bids -> atomically unlocking Buyer contact (UnlockSource.BID)
    const bid1 = await bidsService.submitBid(supplier1Id, openRequirement.id, {
      unitPrice: { amountMinor: 280_000, currency: "USD" }, // $2,800.00 / tonne
      quantity: 20,
      leadTimeDays: 10,
      note: "Ready at Tema port warehouse with phytosanitary certificate.",
    });

    expect(bid1.status).toBe(BidStatus.SUBMITTED);
    expect(bid1.total).toEqual({ amountMinor: 5_600_000, currency: "USD" });
    expect(bid1.unlockedBuyerContact).toBeDefined();
    expect(bid1.unlockedBuyerContact?.email).toBe("procurement@lagos-mills.test");
    expect(bid1.unlockedBuyerContact?.dailyUnlocksUsed).toBe(1);
    expect(bid1.unlockedBuyerContact?.remainingQuota).toBe(4);

    const unlocksForSupplier1 = await contactUnlockService.listMyUnlocks(supplier1Id);
    expect(unlocksForSupplier1).toHaveLength(1);
    expect(unlocksForSupplier1[0].sourceType).toBe(UnlockSource.BID);
    expect(unlocksForSupplier1[0].sourceId).toBe(bid1.id);

    const sub1AfterBid = await subscriptionsService.getMyActiveSubscription(supplier1Id);
    expect(sub1AfterBid?.remainingQuota).toBe(4);
    expect(sub1AfterBid?.dailyUnlocksUsed).toBe(1);

    // Competing bid from Supplier 2
    const bid2 = await bidsService.submitBid(supplier2Id, openRequirement.id, {
      unitPrice: { amountMinor: 295_000, currency: "USD" },
      quantity: 20,
      leadTimeDays: 12,
    });
    expect(bid2.status).toBe(BidStatus.SUBMITTED);

    // 4. Buyer accepts Supplier 1's Bid (one-way approval) -> creates BID Order (0 OrderItem rows)
    const acceptance = await bidsService.acceptBid(buyerId, openRequirement.id, bid1.id);
    expect(acceptance.bid.status).toBe(BidStatus.ACCEPTED);
    expect(acceptance.order.source).toBe(OrderSource.BID);
    expect(acceptance.order.status).toBe(OrderStatus.PAYMENT_PENDING);
    expect(acceptance.order.items).toHaveLength(0);
    expect(acceptance.order.totalAmount).toBe("56000.00");

    // Competing bid is NOT_SELECTED and requirement is AWARDED
    const competingBidAfter = await prisma.bid.findUnique({ where: { id: bid2.id } });
    expect(competingBidAfter.status).toBe(BidStatus.NOT_SELECTED);
    const reqAfterAccept = await prisma.requirement.findUnique({
      where: { id: openRequirement.id },
    });
    expect(reqAfterAccept.status).toBe(RequirementStatus.AWARDED);

    // 5. Buyer pays the BID Order via PaymentsService.pay -> Order becomes PAYMENT_CONFIRMED & LedgerEntry written
    const orderId = acceptance.order.id;
    const orderPayment = await paymentsService.pay(orderId, buyerId);
    expect(orderPayment.status).toBe(PaymentStatus.SUCCESS);
    expect(orderPayment.provider).toBe(PaymentProviderType.MOCK);

    const paidOrder = await ordersService.getById(orderId, buyerId, Role.BUYER);
    expect(paidOrder.status).toBe(OrderStatus.PAYMENT_CONFIRMED);

    const ledgerEntries = Array.from(prisma.$state.paymentLedgerEntries.values()) as any[];
    const orderLedgerEntry = ledgerEntries.find((e) => e.reference === orderPayment.reference);
    expect(orderLedgerEntry).toBeDefined();
    expect(orderLedgerEntry.type).toBe(LedgerEntryType.CHARGE_SUCCEEDED);
    expect(orderLedgerEntry.amount).toBe("56000.00");

    // 6. Logistics provider onboards profile, GH -> NG corridor, and 25,000kg fleet capacity
    await logisticsService.upsertMyProfile(logisticsUserId, {
      name: "ECOWAS Corridor Freight Ltd",
      contactEmail: "ops@ecowas-freight.test",
      contactPhone: "+2348099990000",
    });
    await logisticsService.upsertMyCorridors(logisticsUserId, {
      corridors: [{ originCountryCode: "GH", destinationCountryCode: "NG" }],
    });
    await logisticsService.upsertMyFleet(logisticsUserId, {
      entries: [
        {
          vehicleTypeId: "vt-flatbed",
          quantity: 2,
          maxPayloadKg: 30_000,
        },
      ],
    });

    // 7. Supplier advances order PREPARING -> READY_FOR_PICKUP, fetches suggestions, and assigns provider within 48h
    const prepOrder = await ordersService.updateSupplierStatus(orderId, supplier1Id, {
      status: OrderStatus.PREPARING,
      note: "Bagging and palletizing 20T cocoa lot",
    });
    expect(prepOrder.status).toBe(OrderStatus.PREPARING);

    const readyOrder = await ordersService.updateSupplierStatus(orderId, supplier1Id, {
      status: OrderStatus.READY_FOR_PICKUP,
      note: "Staged at Tema loading bay",
    });
    expect(readyOrder.status).toBe(OrderStatus.READY_FOR_PICKUP);

    const suggestions = await logisticsService.getSuggestions(
      orderId,
      supplier1Id,
      Role.SUPPLIER,
    );
    expect(suggestions.suggested).toHaveLength(1);
    expect(suggestions.suggested[0].corridorMatched).toBe(true);
    expect(suggestions.suggested[0].matchDetails.vehicleFit).toBe(true);

    const assignedProviderId = suggestions.suggested[0].provider.id;
    const assignedShipment = await logisticsService.assignProvider(
      orderId,
      supplier1Id,
      Role.SUPPLIER,
      {
        providerId: assignedProviderId,
        wasSuggested: true,
      },
    );
    expect(assignedShipment.status).toBe(OrderStatus.LOGISTICS_ASSIGNED);

    // 8. Logistics provider accepts assignment and advances milestones PICKED_UP -> IN_TRANSIT -> CUSTOMS -> DELIVERED
    const shipmentId = assignedShipment.id;
    const acceptRes = await logisticsService.respondToAssignment(shipmentId, logisticsUserId, {
      decision: "ACCEPTED",
      note: "Trucks dispatched to Tema loading bay",
    });
    expect(acceptRes.assignment.status).toBe(AssignmentStatus.ACCEPTED);

    for (const nextMilestone of [
      OrderStatus.PICKED_UP,
      OrderStatus.IN_TRANSIT,
      OrderStatus.CUSTOMS,
      OrderStatus.DELIVERED,
    ] as const) {
      const updatedShipment = await logisticsService.updateProviderShipmentStatus(
        shipmentId,
        logisticsUserId,
        {
          status: nextMilestone,
          note: `Milestone reached: ${nextMilestone}`,
        },
      );
      expect(updatedShipment.status).toBe(nextMilestone);
    }

    const orderAtDelivery = await ordersService.getById(orderId, buyerId, Role.BUYER);
    expect(orderAtDelivery.status).toBe(OrderStatus.DELIVERED);
    expect(prisma.$state.shipmentEvents.size).toBeGreaterThanOrEqual(4);

    // 9. Buyer confirms receipt -> Order reaches terminal COMPLETED
    const completedOrder = await ordersService.confirmReceipt(orderId, buyerId);
    expect(completedOrder.status).toBe(OrderStatus.COMPLETED);
    expect(completedOrder.shipment?.status).toBe(OrderStatus.COMPLETED);
  });

  it("Journey 3: Premium 3-Stage Daily Fair-Use Ladder (Warn @ 10 -> Monitor Alert @ 15 -> Hard Block @ 20 + Idempotent Re-Unlock) & Support Ticket Trust Demotion (TRUSTED -> VERIFIED at 5 Confirmed Reports)", async () => {
    // 1. Admin creates PREMIUM plan (unlimited total quota = null, warn @ 10, monitor @ 15, block @ 20)
    const premiumPlan = await subscriptionsService.createPlan(adminId, {
      code: "PREMIUM",
      name: "Premium Unlimited Plan",
      description: "Unlimited monthly contact unlocks with 3-stage daily fair-use ladder",
      role: Role.SUPPLIER,
      price: { amountMinor: 15_000, currency: "USD" },
      durationDays: 30,
      contactQuota: null,
      dailyUnlockWarnAt: 10,
      dailyUnlockMonitorAt: 15,
      dailyUnlockBlockAt: 20,
      searchBoost: 20,
      isActive: true,
      sortOrder: 2,
    });

    const subPending = await subscriptionsService.createSubscription(
      supplier1Id,
      premiumPlan.id,
      Role.SUPPLIER,
    );
    await paymentsService.paySubscription(subPending.id, supplier1Id);

    const activePremium = await subscriptionsService.getMyActiveSubscription(supplier1Id);
    expect(activePremium?.status).toBe(SubscriptionStatus.ACTIVE);
    expect(activePremium?.contactQuotaSnapshot).toBeNull();
    expect(activePremium?.dailyUnlockWarnAtSnapshot).toBe(10);
    expect(activePremium?.dailyUnlockMonitorAtSnapshot).toBe(15);
    expect(activePremium?.dailyUnlockBlockAtSnapshot).toBe(20);

    // Seed 21 distinct target buyer accounts to test the 3-stage daily ladder
    for (let i = 1; i <= 21; i++) {
      prisma.$state.users.set(`target-buyer-${i}`, {
        id: `target-buyer-${i}`,
        email: `buyer-${i}@afritrade.test`,
        fullName: `Target Buyer #${i}`,
        phone: `+2348000000${String(i).padStart(3, "0")}`,
        role: Role.BUYER,
        trustLevel: TrustLevel.VERIFIED,
        status: AccountStatus.ACTIVE,
        countryId: "country-ng",
      });
    }

    // Unlocks #1..#9 succeed with fairUseWarning = null
    for (let i = 1; i <= 9; i++) {
      const res = await contactUnlockService.unlockContact({
        unlockerId: supplier1Id,
        targetUserId: `target-buyer-${i}`,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId: `req-${i}`,
      });
      expect(res.alreadyUnlocked).toBe(false);
      expect(res.dailyUnlocksUsed).toBe(i);
      expect(res.fairUseWarning).toBeNull();
    }

    // Unlock #10 triggers Stage 1 soft warning (10/20)
    const unlock10 = await contactUnlockService.unlockContact({
      unlockerId: supplier1Id,
      targetUserId: "target-buyer-10",
      sourceType: UnlockSource.REQUIREMENT,
      sourceId: "req-10",
    });
    expect(unlock10.dailyUnlocksUsed).toBe(10);
    expect(unlock10.fairUseWarning).toContain("10 of 20");

    // Unlocks #11..#14 also carry Stage 1 warning without admin alert
    for (let i = 11; i <= 14; i++) {
      const res = await contactUnlockService.unlockContact({
        unlockerId: supplier1Id,
        targetUserId: `target-buyer-${i}`,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId: `req-${i}`,
      });
      expect(res.dailyUnlocksUsed).toBe(i);
      expect(res.fairUseWarning).toContain(`${i} of 20`);
    }

    const adminAlertsBefore15 = (Array.from(prisma.$state.notifications.values()) as any[]).filter(
      (n) => n.userId === adminId && n.type === NOTIFICATION_TYPES.FAIR_USE_ADMIN_ALERT,
    );
    expect(adminAlertsBefore15).toHaveLength(0);

    // Unlock #15 triggers Stage 2 monitor warning AND dispatches FAIR_USE_ADMIN_ALERT to active admins
    const unlock15 = await contactUnlockService.unlockContact({
      unlockerId: supplier1Id,
      targetUserId: "target-buyer-15",
      sourceType: UnlockSource.REQUIREMENT,
      sourceId: "req-15",
    });
    expect(unlock15.dailyUnlocksUsed).toBe(15);
    expect(unlock15.fairUseWarning).toContain("15 of 20");
    expect(unlock15.fairUseWarning).toContain("flagged for monitoring");

    const adminAlertsAt15 = (Array.from(prisma.$state.notifications.values()) as any[]).filter(
      (n) => n.userId === adminId && n.type === NOTIFICATION_TYPES.FAIR_USE_ADMIN_ALERT,
    );
    expect(adminAlertsAt15).toHaveLength(1);
    expect(adminAlertsAt15[0].payload).toMatchObject({
      unlockerId: supplier1Id,
      dailyUnlocksAfter: 15,
      blockAt: 20,
    });

    // Unlocks #16..#20 succeed up to daily cap 20
    for (let i = 16; i <= 20; i++) {
      const res = await contactUnlockService.unlockContact({
        unlockerId: supplier1Id,
        targetUserId: `target-buyer-${i}`,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId: `req-${i}`,
      });
      expect(res.dailyUnlocksUsed).toBe(i);
    }

    // Next new unlock (#21 when dailyUnlocksBefore === 20) throws 429 UNLOCK_DAILY_FAIR_USE_BLOCKED automatically
    let blockedError: unknown;
    try {
      await contactUnlockService.unlockContact({
        unlockerId: supplier1Id,
        targetUserId: "target-buyer-21",
        sourceType: UnlockSource.REQUIREMENT,
        sourceId: "req-21",
      });
    } catch (err) {
      blockedError = err;
    }
    expect(blockedError).toBeInstanceOf(HttpException);
    expect((blockedError as HttpException).getStatus()).toBe(429);
    expect((blockedError as HttpException).getResponse()).toMatchObject({
      code: ErrorCode.UNLOCK_DAILY_FAIR_USE_BLOCKED,
    });

    // Re-unlocking an already-unlocked target user (#1) is idempotent (0 quota/daily increment) even at 20/20!
    const reUnlock = await contactUnlockService.unlockContact({
      unlockerId: supplier1Id,
      targetUserId: "target-buyer-1",
      sourceType: UnlockSource.REQUIREMENT,
      sourceId: "req-1",
    });
    expect(reUnlock.alreadyUnlocked).toBe(true);
    expect(reUnlock.dailyUnlocksUsed).toBe(20);
    expect(reUnlock.fairUseWarning).toBeNull();

    // 2. Support Ticket Trust Demotion (TRUSTED -> VERIFIED at 5 Confirmed Reports)
    const trustedUserId = "user-trusted-offender";
    prisma.$state.users.set(trustedUserId, {
      id: trustedUserId,
      email: "offender@afritrade.test",
      fullName: "Trusted Merchant Account",
      phone: "+2348055556666",
      role: Role.SUPPLIER,
      trustLevel: TrustLevel.TRUSTED,
      status: AccountStatus.ACTIVE,
      countryId: "country-ng",
    });

    for (let reportNum = 1; reportNum <= 5; reportNum++) {
      const ticket = await ticketsService.create(buyerId, {
        reportedUserId: trustedUserId,
        reason: TICKET_REASONS.FAKE_OR_MISLEADING,
        description: `Confirmed quality violation report #${reportNum} with inspection proof.`,
      });
      expect(ticket.status).toBe(TicketStatus.OPEN);

      const resolved = await ticketsService.updateAdmin(ticket.id, adminId, {
        status: TicketStatus.RESOLVED,
        confirmReport: true,
        resolution: `Violation #${reportNum} verified by Trade Operations.`,
      });
      expect(resolved.status).toBe(TicketStatus.RESOLVED);

      if (reportNum < 5) {
        expect(prisma.$state.users.get(trustedUserId).trustLevel).toBe(TrustLevel.TRUSTED);
      }
    }

    // On the 5th confirmed report, trustLevel is automatically demoted from TRUSTED to VERIFIED
    expect(prisma.$state.users.get(trustedUserId).trustLevel).toBe(TrustLevel.VERIFIED);

    const demotionAuditLog = (Array.from(prisma.$state.adminAuditLogs.values()) as any[]).find(
      (log) => log.action === "USER_TRUST_DEMOTED" && log.targetId === trustedUserId,
    );
    expect(demotionAuditLog).toBeDefined();
    expect(demotionAuditLog.metadata).toMatchObject({
      previousTrustLevel: TrustLevel.TRUSTED,
      newTrustLevel: TrustLevel.VERIFIED,
      confirmedReportsCount: 5,
      threshold: 5,
    });

    const reporterNotifs = await notificationsService.listForUser(buyerId, {
      page: 1,
      limit: 20,
    });
    const demotionNotif = reporterNotifs.data.find(
      (n: any) =>
        n.type === NOTIFICATION_TYPES.TICKET_RESOLVED &&
        n.payload?.reportedUserDemoted === true,
    );
    expect(demotionNotif).toBeDefined();
  });
});
