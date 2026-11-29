import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from "@nestjs/common";
import { PATH_METADATA } from "@nestjs/common/constants";
import { Test } from "@nestjs/testing";
import {
  AccountStatus,
  BidDtoSchema,
  BidStatus,
  ErrorCode,
  KybStatus,
  MediaModerationStatus,
  NOTIFICATION_TYPES,
  OrderDtoSchema,
  OrderSource,
  OrderStatus,
  RequirementStatus,
  Role,
  SubscriptionStatus,
  UnlockSource,
} from "@afritrade/shared";
import type { JwtUser } from "../../common/decorators/current-user.decorator";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import { PrismaModule } from "../../prisma/prisma.module";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import { MediaService } from "../media/media.service";
import { SettingsModule } from "../settings/settings.module";
import { SettingsService } from "../settings/settings.service";
import { ContactUnlockService } from "../subscriptions/contact-unlock.service";
import { BidsController } from "./bids.controller";
import { BidsModule } from "./bids.module";
import { BidsService } from "./bids.service";
import { CreateBidDto, RejectBidDto } from "./dto/bids.dto";

const SWAGGER_API_TAGS = "swagger/apiUseTags";
const SWAGGER_API_OPERATION = "swagger/apiOperation";
const MS_PER_DAY = 86_400_000;

interface StoreUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: Role;
  status: AccountStatus;
}

interface StoreBusinessProfile {
  id: string;
  userId: string;
  businessName: string;
  businessEmail: string | null;
  contactPhone: string | null;
  businessAddress: string | null;
  kybStatus: KybStatus;
  country: { id: string; isoCode: string; name: string };
}

interface StoreCurrency {
  id: string;
  code: string;
  minorUnitExponent: number;
}

interface StoreRequirement {
  id: string;
  buyerId: string;
  title: string;
  status: RequirementStatus;
  expiresAt: Date;
}

interface StoreSubscription {
  id: string;
  userId: string;
  planId: string;
  status: SubscriptionStatus;
  startsAt: Date | null;
  endsAt: Date | null;
  contactQuotaSnapshot: number | null;
  dailyUnlockWarnAtSnapshot: number | null;
  dailyUnlockMonitorAtSnapshot: number | null;
  dailyUnlockBlockAtSnapshot: number | null;
  createdAt: Date;
}

interface StoreContactUnlock {
  id: string;
  unlockerId: string;
  targetUserId: string;
  sourceType: UnlockSource;
  sourceId: string;
  subscriptionId: string;
  createdAt: Date;
}

interface StoreMediaAsset {
  id: string;
  ownerId: string;
  objectKey: string;
  mimeType: string;
  fileSizeBytes: number;
  width: number | null;
  height: number | null;
  sortOrder: number;
  moderationStatus: MediaModerationStatus;
  rejectReason: string | null;
  productId: string | null;
  requirementId: string | null;
  bidId: string | null;
  createdAt: Date;
}

interface StoreBid {
  id: string;
  requirementId: string;
  businessProfileId: string;
  unitPriceMinor: bigint;
  quantity: number;
  totalMinor: bigint;
  currencyId: string;
  leadTimeDays: number;
  note: string | null;
  validUntil: Date;
  status: BidStatus;
  acceptedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoreOrder {
  id: string;
  source: OrderSource;
  buyerId: string;
  sellerId: string;
  requirementId: string;
  bidId: string;
  status: OrderStatus;
  currencyId: string;
  totalAmount: string;
  createdAt: Date;
  updatedAt: Date;
}

interface StoreOrderItem {
  id: string;
  orderId: string;
}

interface StoreShipment {
  id: string;
  orderId: string;
  providerId: string | null;
  status: OrderStatus;
  createdAt: Date;
}

interface StoreShipmentEvent {
  id: string;
  shipmentId: string;
  status: OrderStatus;
  note: string | null;
  actorId: string | null;
  actorRole: Role | null;
  createdAt: Date;
}

interface StoreNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  payload: Record<string, unknown> | null;
  readAt: Date | null;
  createdAt: Date;
}

interface DbState {
  users: StoreUser[];
  businessProfiles: StoreBusinessProfile[];
  currencies: StoreCurrency[];
  requirements: StoreRequirement[];
  subscriptions: StoreSubscription[];
  contactUnlocks: StoreContactUnlock[];
  mediaAssets: StoreMediaAsset[];
  bids: StoreBid[];
  orders: StoreOrder[];
  orderItems: StoreOrderItem[];
  shipments: StoreShipment[];
  shipmentEvents: StoreShipmentEvent[];
  notifications: StoreNotification[];
}

function cloneDbState(state: DbState): DbState {
  return {
    users: state.users.map((u) => ({ ...u })),
    businessProfiles: state.businessProfiles.map((b) => ({ ...b, country: { ...b.country } })),
    currencies: state.currencies.map((c) => ({ ...c })),
    requirements: state.requirements.map((r) => ({ ...r, expiresAt: new Date(r.expiresAt) })),
    subscriptions: state.subscriptions.map((s) => ({
      ...s,
      startsAt: s.startsAt ? new Date(s.startsAt) : null,
      endsAt: s.endsAt ? new Date(s.endsAt) : null,
      createdAt: new Date(s.createdAt),
    })),
    contactUnlocks: state.contactUnlocks.map((u) => ({ ...u, createdAt: new Date(u.createdAt) })),
    mediaAssets: state.mediaAssets.map((m) => ({ ...m, createdAt: new Date(m.createdAt) })),
    bids: state.bids.map((b) => ({
      ...b,
      validUntil: new Date(b.validUntil),
      acceptedAt: b.acceptedAt ? new Date(b.acceptedAt) : null,
      createdAt: new Date(b.createdAt),
      updatedAt: new Date(b.updatedAt),
    })),
    orders: state.orders.map((o) => ({
      ...o,
      createdAt: new Date(o.createdAt),
      updatedAt: new Date(o.updatedAt),
    })),
    orderItems: state.orderItems.map((i) => ({ ...i })),
    shipments: state.shipments.map((s) => ({ ...s, createdAt: new Date(s.createdAt) })),
    shipmentEvents: state.shipmentEvents.map((e) => ({ ...e, createdAt: new Date(e.createdAt) })),
    notifications: state.notifications.map((n) => ({
      ...n,
      payload: n.payload ? { ...n.payload } : null,
      readAt: n.readAt ? new Date(n.readAt) : null,
      createdAt: new Date(n.createdAt),
    })),
  };
}

function makeUuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

describe("Bids Module (Auto-Unlock on Bid + Transactional One-Way Order Creation)", () => {
  const buyerId = "11111111-1111-4111-8111-111111111111";
  const otherBuyerId = "11111111-1111-4111-8111-111111111112";
  const adminId = "22222222-2222-4222-8222-222222222222";
  const supplier1UserId = "33333333-3333-4333-8333-333333333331";
  const supplier2UserId = "33333333-3333-4333-8333-333333333332";
  const supplier3UserId = "33333333-3333-4333-8333-333333333333";
  const supplier1ProfileId = "44444444-4444-4444-8444-444444444441";
  const supplier2ProfileId = "44444444-4444-4444-8444-444444444442";
  const supplier3ProfileId = "44444444-4444-4444-8444-444444444443";
  const req1Id = "55555555-5555-4555-8555-555555555551";
  const req2Id = "55555555-5555-4555-8555-555555555552";
  const currencyUsdId = "66666666-6666-4666-8666-666666666661";
  const currencyNgnId = "66666666-6666-4666-8666-666666666662";
  const sub1Id = "77777777-7777-4777-8777-777777777771";
  const sub2Id = "77777777-7777-4777-8777-777777777772";
  const planBasicId = "88888888-8888-4888-8888-888888888881";

  const assetIds = [
    "99999999-9999-4999-8999-999999999991",
    "99999999-9999-4999-8999-999999999992",
    "99999999-9999-4999-8999-999999999993",
    "99999999-9999-4999-8999-999999999994",
    "99999999-9999-4999-8999-999999999995",
  ];

  const baseNow = new Date("2026-11-22T12:00:00.000Z");

  let state: DbState;
  let seq: number;
  let service: BidsService;
  let controller: BidsController;
  let contactUnlockService: ContactUnlockService;
  let settings: { get: jest.Mock };
  let geo: { requireCurrency: jest.Mock };
  let mediaService: MediaService;
  let prisma: any;

  function createPrismaClientProxy(getActiveState: () => DbState) {
    const hydrateBid = (bid: StoreBid, s: DbState, include?: any) => {
      const profile = s.businessProfiles.find((p) => p.id === bid.businessProfileId)!;
      const currency = s.currencies.find((c) => c.id === bid.currencyId)!;
      const req = s.requirements.find((r) => r.id === bid.requirementId)!;
      const images = s.mediaAssets
        .filter((m) => m.bidId === bid.id)
        .sort((a, b) => a.sortOrder - b.sortOrder);

      return {
        ...bid,
        businessProfile: {
          ...profile,
          user: s.users.find((u) => u.id === profile.userId),
        },
        currency,
        ...(include?.requirement ? { requirement: req } : {}),
        images,
      };
    };

    const client: any = {
      user: {
        findUnique: jest.fn(async ({ where, include }: any) => {
          const s = getActiveState();
          const user = s.users.find((u) => u.id === where.id) ?? null;
          if (!user) return null;
          if (include?.businessProfile) {
            return {
              ...user,
              businessProfile: s.businessProfiles.find((p) => p.userId === user.id) ?? null,
            };
          }
          return { ...user };
        }),
        findMany: jest.fn(async ({ where }: any) => {
          const s = getActiveState();
          return s.users.filter((u) => {
            if (where?.role && u.role !== where.role) return false;
            if (where?.status && u.status !== where.status) return false;
            return true;
          });
        }),
      },
      businessProfile: {
        findUnique: jest.fn(async ({ where, include }: any) => {
          const s = getActiveState();
          const profile =
            s.businessProfiles.find((p) =>
              where.userId ? p.userId === where.userId : p.id === where.id,
            ) ?? null;
          if (!profile) return null;
          return {
            ...profile,
            ...(include?.user ? { user: s.users.find((u) => u.id === profile.userId) } : {}),
          };
        }),
      },
      requirement: {
        findUnique: jest.fn(async ({ where }: any) => {
          const s = getActiveState();
          const req = s.requirements.find((r) => r.id === where.id) ?? null;
          return req ? { ...req } : null;
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          const s = getActiveState();
          let count = 0;
          for (const req of s.requirements) {
            if (req.id === where.id && (!where.status || req.status === where.status)) {
              Object.assign(req, data);
              count++;
            }
          }
          return { count };
        }),
      },
      subscription: {
        findFirst: jest.fn(async ({ where }: any) => {
          const s = getActiveState();
          const matching = s.subscriptions
            .filter((sub) => {
              if (where?.userId && sub.userId !== where.userId) return false;
              if (where?.status && sub.status !== where.status) return false;
              return true;
            })
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          return matching[0] ? { ...matching[0] } : null;
        }),
      },
      contactUnlock: {
        findUnique: jest.fn(async ({ where }: any) => {
          const s = getActiveState();
          const key = where.unlockerId_targetUserId;
          const found = s.contactUnlocks.find(
            (u) => u.unlockerId === key.unlockerId && u.targetUserId === key.targetUserId,
          );
          return found ? { ...found } : null;
        }),
        count: jest.fn(async ({ where }: any) => {
          const s = getActiveState();
          return s.contactUnlocks.filter((u) => {
            if (where?.subscriptionId && u.subscriptionId !== where.subscriptionId) return false;
            if (where?.unlockerId && u.unlockerId !== where.unlockerId) return false;
            if (where?.createdAt?.gte && u.createdAt < where.createdAt.gte) return false;
            return true;
          }).length;
        }),
        create: jest.fn(async ({ data }: any) => {
          const s = getActiveState();
          const dup = s.contactUnlocks.find(
            (u) => u.unlockerId === data.unlockerId && u.targetUserId === data.targetUserId,
          );
          if (dup) {
            const err: any = new Error("Unique constraint failed");
            err.code = "P2002";
            throw err;
          }
          const created: StoreContactUnlock = {
            id: makeUuid(++seq),
            unlockerId: data.unlockerId,
            targetUserId: data.targetUserId,
            sourceType: data.sourceType,
            sourceId: data.sourceId,
            subscriptionId: data.subscriptionId,
            createdAt: new Date(),
          };
          s.contactUnlocks.push(created);
          return { ...created };
        }),
      },
      mediaAsset: {
        count: jest.fn(async ({ where }: any) => {
          const s = getActiveState();
          return s.mediaAssets.filter((m) => {
            if (where?.bidId && m.bidId !== where.bidId) return false;
            if (where?.requirementId && m.requirementId !== where.requirementId) return false;
            if (where?.productId && m.productId !== where.productId) return false;
            return true;
          }).length;
        }),
        findMany: jest.fn(async ({ where }: any) => {
          const s = getActiveState();
          const ids: string[] = where?.id?.in ?? [];
          return s.mediaAssets.filter((m) => ids.includes(m.id)).map((m) => ({ ...m }));
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const s = getActiveState();
          const asset = s.mediaAssets.find((m) => m.id === where.id);
          if (!asset) throw new Error("MediaAsset not found");
          Object.assign(asset, data);
          return { ...asset };
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          const s = getActiveState();
          let count = 0;
          for (const asset of s.mediaAssets) {
            if (where?.bidId && asset.bidId !== where.bidId) continue;
            Object.assign(asset, data);
            count++;
          }
          return { count };
        }),
      },
      bid: {
        findUnique: jest.fn(async ({ where, include }: any) => {
          const s = getActiveState();
          let found: StoreBid | undefined;
          if (where.id) {
            found = s.bids.find((b) => b.id === where.id);
          } else if (where.requirementId_businessProfileId) {
            const k = where.requirementId_businessProfileId;
            found = s.bids.find(
              (b) => b.requirementId === k.requirementId && b.businessProfileId === k.businessProfileId,
            );
          }
          return found ? hydrateBid(found, s, include) : null;
        }),
        findMany: jest.fn(async ({ where, include }: any) => {
          const s = getActiveState();
          const matched = s.bids.filter((b) => {
            if (where?.requirementId && b.requirementId !== where.requirementId) return false;
            if (where?.businessProfileId && b.businessProfileId !== where.businessProfileId) return false;
            if (where?.id?.not && b.id === where.id.not) return false;
            if (where?.status && b.status !== where.status) return false;
            return true;
          });
          matched.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          return matched.map((b) => hydrateBid(b, s, include));
        }),
        create: jest.fn(async ({ data, include }: any) => {
          const s = getActiveState();
          const dup = s.bids.find(
            (b) =>
              b.requirementId === data.requirementId &&
              b.businessProfileId === data.businessProfileId,
          );
          if (dup) {
            const err: any = new Error("Unique constraint failed on Bid");
            err.code = "P2002";
            throw err;
          }
          const created: StoreBid = {
            id: makeUuid(++seq),
            requirementId: data.requirementId,
            businessProfileId: data.businessProfileId,
            unitPriceMinor: data.unitPriceMinor,
            quantity: data.quantity,
            totalMinor: data.totalMinor,
            currencyId: data.currencyId,
            leadTimeDays: data.leadTimeDays,
            note: data.note ?? null,
            validUntil: new Date(data.validUntil),
            status: data.status ?? BidStatus.SUBMITTED,
            acceptedAt: data.acceptedAt ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          s.bids.push(created);
          return hydrateBid(created, s, include);
        }),
        update: jest.fn(async ({ where, data, include }: any) => {
          const s = getActiveState();
          const bid = s.bids.find((b) => b.id === where.id);
          if (!bid) throw new Error("Bid not found");
          Object.assign(bid, data, { updatedAt: new Date() });
          return hydrateBid(bid, s, include);
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          const s = getActiveState();
          let count = 0;
          for (const bid of s.bids) {
            if (where?.id && typeof where.id === "string" && bid.id !== where.id) continue;
            if (where?.id?.not && bid.id === where.id.not) continue;
            if (where?.requirementId && bid.requirementId !== where.requirementId) continue;
            if (where?.status && bid.status !== where.status) continue;
            Object.assign(bid, data, { updatedAt: new Date() });
            count++;
          }
          return { count };
        }),
      },
      order: {
        create: jest.fn(async ({ data, include }: any) => {
          const s = getActiveState();
          if (data.bidId && s.orders.some((o) => o.bidId === data.bidId)) {
            const err: any = new Error("Unique constraint failed on Order.bidId");
            err.code = "P2002";
            throw err;
          }
          const created: StoreOrder = {
            id: makeUuid(++seq),
            source: data.source,
            buyerId: data.buyerId,
            sellerId: data.sellerId,
            requirementId: data.requirementId,
            bidId: data.bidId,
            status: data.status,
            currencyId: data.currencyId,
            totalAmount: String(data.totalAmount),
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          s.orders.push(created);
          return {
            ...created,
            ...(include?.currency
              ? { currency: s.currencies.find((c) => c.id === created.currencyId) }
              : {}),
          };
        }),
      },
      shipment: {
        create: jest.fn(async ({ data }: any) => {
          const s = getActiveState();
          const created: StoreShipment = {
            id: makeUuid(++seq),
            orderId: data.orderId,
            providerId: data.providerId ?? null,
            status: data.status,
            createdAt: new Date(),
          };
          s.shipments.push(created);
          return { ...created };
        }),
      },
      shipmentEvent: {
        create: jest.fn(async ({ data }: any) => {
          const s = getActiveState();
          const created: StoreShipmentEvent = {
            id: makeUuid(++seq),
            shipmentId: data.shipmentId,
            status: data.status,
            note: data.note ?? null,
            actorId: data.actorId ?? null,
            actorRole: data.actorRole ?? null,
            createdAt: new Date(),
          };
          s.shipmentEvents.push(created);
          return { ...created };
        }),
      },
      notification: {
        create: jest.fn(async ({ data }: any) => {
          const s = getActiveState();
          const created: StoreNotification = {
            id: makeUuid(++seq),
            userId: data.userId,
            type: data.type,
            title: data.title,
            body: data.body ?? null,
            payload: data.payload ?? null,
            readAt: null,
            createdAt: new Date(),
          };
          s.notifications.push(created);
          return { ...created };
        }),
      },
    };

    return client;
  }

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(baseNow);
    seq = 100;

    state = {
      users: [
        {
          id: buyerId,
          email: "buyer@ghanaimport.gh",
          fullName: "Amara Diallo",
          phone: "+233240000001",
          role: Role.BUYER,
          status: AccountStatus.ACTIVE,
        },
        {
          id: otherBuyerId,
          email: "other@buyer.ng",
          fullName: "Kofi Mensah",
          phone: "+233240000002",
          role: Role.BUYER,
          status: AccountStatus.ACTIVE,
        },
        {
          id: supplier1UserId,
          email: "sales@ogunagro.ng",
          fullName: "Tunde Bakare",
          phone: "+2348011111111",
          role: Role.SUPPLIER,
          status: AccountStatus.ACTIVE,
        },
        {
          id: supplier2UserId,
          email: "desk@lagosfoods.ng",
          fullName: "Chidi Eze",
          phone: "+2348022222222",
          role: Role.SUPPLIER,
          status: AccountStatus.ACTIVE,
        },
        {
          id: supplier3UserId,
          email: "free@tier.ng",
          fullName: "Sadiq Bello",
          phone: "+2348033333333",
          role: Role.SUPPLIER,
          status: AccountStatus.ACTIVE,
        },
      ],
      businessProfiles: [
        {
          id: supplier1ProfileId,
          userId: supplier1UserId,
          businessName: "Ogun Agro Exports",
          businessEmail: "private-ogun@ogunagro.ng",
          contactPhone: "+2348099990001",
          businessAddress: "Plot 12 Abeokuta Industrial Estate",
          kybStatus: KybStatus.APPROVED,
          country: { id: "c-ng", isoCode: "NG", name: "Nigeria" },
        },
        {
          id: supplier2ProfileId,
          userId: supplier2UserId,
          businessName: "Lagos Foods Trading",
          businessEmail: "private-lagos@lagosfoods.ng",
          contactPhone: "+2348099990002",
          businessAddress: "44 Apapa Wharf Road, Lagos",
          kybStatus: KybStatus.APPROVED,
          country: { id: "c-ng", isoCode: "NG", name: "Nigeria" },
        },
        {
          id: supplier3ProfileId,
          userId: supplier3UserId,
          businessName: "Free Tier Commodities",
          businessEmail: "private-free@tier.ng",
          contactPhone: "+2348099990003",
          businessAddress: "7 Kano Market Rd",
          kybStatus: KybStatus.APPROVED,
          country: { id: "c-ng", isoCode: "NG", name: "Nigeria" },
        },
      ],
      currencies: [
        { id: currencyUsdId, code: "USD", minorUnitExponent: 2 },
        { id: currencyNgnId, code: "NGN", minorUnitExponent: 2 },
      ],
      requirements: [
        {
          id: req1Id,
          buyerId,
          title: "Need 50 MT Raw Cashew Nuts",
          status: RequirementStatus.OPEN,
          expiresAt: new Date(baseNow.getTime() + 14 * MS_PER_DAY),
        },
        {
          id: req2Id,
          buyerId,
          title: "Need 100 MT Sesame Seeds",
          status: RequirementStatus.OPEN,
          expiresAt: new Date(baseNow.getTime() + 14 * MS_PER_DAY),
        },
      ],
      subscriptions: [
        {
          id: sub1Id,
          userId: supplier1UserId,
          planId: planBasicId,
          status: SubscriptionStatus.ACTIVE,
          startsAt: new Date(baseNow.getTime() - 2 * MS_PER_DAY),
          endsAt: new Date(baseNow.getTime() + 28 * MS_PER_DAY),
          contactQuotaSnapshot: 3,
          dailyUnlockWarnAtSnapshot: null,
          dailyUnlockMonitorAtSnapshot: null,
          dailyUnlockBlockAtSnapshot: 3,
          createdAt: new Date(baseNow.getTime() - 2 * MS_PER_DAY),
        },
        {
          id: sub2Id,
          userId: supplier2UserId,
          planId: planBasicId,
          status: SubscriptionStatus.ACTIVE,
          startsAt: new Date(baseNow.getTime() - 2 * MS_PER_DAY),
          endsAt: new Date(baseNow.getTime() + 28 * MS_PER_DAY),
          contactQuotaSnapshot: 3,
          dailyUnlockWarnAtSnapshot: null,
          dailyUnlockMonitorAtSnapshot: null,
          dailyUnlockBlockAtSnapshot: 3,
          createdAt: new Date(baseNow.getTime() - 2 * MS_PER_DAY),
        },
      ],
      contactUnlocks: [],
      mediaAssets: assetIds.map((id, idx) => ({
        id,
        ownerId: supplier1UserId,
        objectKey: `media/${supplier1UserId}/${id}.jpg`,
        mimeType: "image/jpeg",
        fileSizeBytes: 1024,
        width: 800,
        height: 600,
        sortOrder: 0,
        moderationStatus: idx < 3 ? MediaModerationStatus.APPROVED : MediaModerationStatus.PENDING,
        rejectReason: null,
        productId: null,
        requirementId: null,
        bidId: null,
        createdAt: baseNow,
      })),
      bids: [],
      orders: [],
      orderItems: [],
      shipments: [],
      shipmentEvents: [],
      notifications: [],
    };

    const rootProxy = createPrismaClientProxy(() => state);
    rootProxy.$transaction = jest.fn(async (cb: (tx: any) => Promise<unknown>) => {
      const txState = cloneDbState(state);
      const txProxy = createPrismaClientProxy(() => txState);
      const result = await cb(txProxy);
      // Commit only if callback did not throw
      state = txState;
      return result;
    });
    prisma = rootProxy;

    settings = {
      get: jest.fn(async (key: string) => {
        if (key === "bids.validity_days") return 5;
        if (key === "media.max_images_per_post") return 5;
        return 5;
      }),
    };

    geo = {
      requireCurrency: jest.fn(async (code: string) => {
        const found = state.currencies.find((c) => c.code === code.toUpperCase());
        if (!found) {
          throw new NotFoundException({
            code: ErrorCode.GEO_CURRENCY_NOT_SUPPORTED,
            message: `Currency ${code} not supported`,
          });
        }
        return found;
      }),
    };

    contactUnlockService = new ContactUnlockService(prisma as unknown as PrismaService);
    mediaService = new MediaService(prisma as unknown as PrismaService, settings as unknown as SettingsService);
    service = new BidsService(
      prisma as unknown as PrismaService,
      settings as unknown as SettingsService,
      geo as unknown as GeoService,
      mediaService,
      contactUnlockService,
    );
    controller = new BidsController(service);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("submitBid() — KYB, Guards, BigInt Math, Photos & Atomic Contact Unlock", () => {
    it("blocks Free-tier supplier with SUBSCRIPTION_REQUIRED and rolls back the entire transaction (no bid, media, or notification persisted)", async () => {
      await expect(
        service.submitBid(supplier3UserId, req1Id, {
          unitPrice: { amountMinor: 90000, currency: "USD" },
          quantity: 50,
          leadTimeDays: 14,
          note: "FOB Lagos",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SUBSCRIPTION_REQUIRED }),
      });

      // Full rollback proof
      expect(state.bids).toHaveLength(0);
      expect(state.contactUnlocks).toHaveLength(0);
      expect(state.notifications).toHaveLength(0);
    });

    it("rolls back bid and media attachment when supplier quota is exhausted or daily fair-use block triggers", async () => {
      // Exhaust supplier1 quota (3 of 3 used with other targets)
      state.contactUnlocks.push(
        {
          id: makeUuid(1),
          unlockerId: supplier1UserId,
          targetUserId: otherBuyerId,
          sourceType: UnlockSource.REQUIREMENT,
          sourceId: makeUuid(2),
          subscriptionId: sub1Id,
          createdAt: baseNow,
        },
        {
          id: makeUuid(3),
          unlockerId: supplier1UserId,
          targetUserId: makeUuid(4),
          sourceType: UnlockSource.REQUIREMENT,
          sourceId: makeUuid(5),
          subscriptionId: sub1Id,
          createdAt: baseNow,
        },
        {
          id: makeUuid(6),
          unlockerId: supplier1UserId,
          targetUserId: makeUuid(7),
          sourceType: UnlockSource.REQUIREMENT,
          sourceId: makeUuid(8),
          subscriptionId: sub1Id,
          createdAt: baseNow,
        },
      );

      await expect(
        service.submitBid(supplier1UserId, req1Id, {
          unitPrice: { amountMinor: 90000, currency: "USD" },
          quantity: 50,
          leadTimeDays: 14,
          mediaAssetIds: [assetIds[0]],
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.UNLOCK_QUOTA_EXHAUSTED }),
      });

      expect(state.bids).toHaveLength(0);
      expect(state.mediaAssets[0].bidId).toBeNull();
      expect(state.notifications).toHaveLength(0);

      // Now test daily block with unlimited quota (contactQuotaSnapshot = null, blockAt = 1)
      state.subscriptions[0].contactQuotaSnapshot = null;
      state.subscriptions[0].dailyUnlockBlockAtSnapshot = 1;

      try {
        await service.submitBid(supplier1UserId, req1Id, {
          unitPrice: { amountMinor: 90000, currency: "USD" },
          quantity: 50,
          leadTimeDays: 14,
        });
        throw new Error("Expected daily fair-use block");
      } catch (err) {
        expect(err).toBeInstanceOf(HttpException);
        expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
        expect((err as HttpException).getResponse()).toMatchObject({
          code: ErrorCode.UNLOCK_DAILY_FAIR_USE_BLOCKED,
        });
      }
      expect(state.bids).toHaveLength(0);
    });

    it("Basic supplier submits bid → computes exact BigInt totalMinor, attaches up to 5 photos, atomically unlocks buyer contact (sourceType=BID), and notifies buyer", async () => {
      const result = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 1234567, currency: "NGN" }, // NGN 12,345.67
        quantity: 300,
        leadTimeDays: 10,
        note: "Delivered Tema port",
        mediaAssetIds: assetIds, // 5 photos
      });

      expect(() => BidDtoSchema.parse(result)).not.toThrow();
      expect(result.status).toBe(BidStatus.SUBMITTED);
      expect(result.unitPrice).toEqual({ amountMinor: 1234567, currency: "NGN" });
      expect(result.quantity).toBe(300);
      expect(result.total).toEqual({ amountMinor: 370370100, currency: "NGN" });
      expect(result.validUntil).toBe(new Date(baseNow.getTime() + 5 * MS_PER_DAY).toISOString());
      expect(result.images).toHaveLength(5);
      expect(result.images.map((img) => img.id)).toEqual(assetIds);

      // Atomic unlock returned ONLY to bidding supplier
      expect(result.unlockedBuyerContact).toEqual(
        expect.objectContaining({
          targetUserId: buyerId,
          fullName: "Amara Diallo",
          email: "buyer@ghanaimport.gh",
          phone: "+233240000001",
          alreadyUnlocked: false,
          remainingQuota: 2,
          dailyUnlocksUsed: 1,
          dailyUnlockBlockAt: 3,
        }),
      );

      // Persisted DB state checks
      expect(state.bids).toHaveLength(1);
      expect(state.bids[0].unitPriceMinor).toBe(1234567n);
      expect(state.bids[0].totalMinor).toBe(370370100n);
      expect(state.contactUnlocks).toHaveLength(1);
      expect(state.contactUnlocks[0]).toEqual(
        expect.objectContaining({
          unlockerId: supplier1UserId,
          targetUserId: buyerId,
          sourceType: UnlockSource.BID,
          sourceId: result.id,
        }),
      );
      expect(state.notifications).toHaveLength(1);
      expect(state.notifications[0]).toEqual(
        expect.objectContaining({
          userId: buyerId,
          type: NOTIFICATION_TYPES.BID_RECEIVED,
          payload: { requirementId: req1Id, bidId: result.id },
        }),
      );
    });

    it("supplier who already unlocked buyer submits a second bid on another requirement → succeeds with alreadyUnlocked: true and spends 0 extra credits", async () => {
      const first = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
      });
      expect(first.unlockedBuyerContact?.alreadyUnlocked).toBe(false);
      expect(first.unlockedBuyerContact?.remainingQuota).toBe(2);

      const second = await service.submitBid(supplier1UserId, req2Id, {
        unitPrice: { amountMinor: 85000, currency: "USD" },
        quantity: 100,
        leadTimeDays: 21,
      });
      expect(second.unlockedBuyerContact?.alreadyUnlocked).toBe(true);
      expect(second.unlockedBuyerContact?.remainingQuota).toBe(2); // 0 extra credits used!
      expect(state.contactUnlocks).toHaveLength(1);
      expect(state.bids).toHaveLength(2);
    });

    it("rejects unapproved KYB, suspended accounts, self-bidding, non-OPEN/expired requirements, duplicate active bids, and BigInt safe-int overflow", async () => {
      // Unapproved KYB
      state.businessProfiles[0].kybStatus = KybStatus.PENDING;
      await expect(
        service.submitBid(supplier1UserId, req1Id, {
          unitPrice: { amountMinor: 1000, currency: "USD" },
          quantity: 10,
          leadTimeDays: 5,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.KYB_SUPPLIER_NOT_APPROVED }),
      });
      state.businessProfiles[0].kybStatus = KybStatus.APPROVED;

      // Suspended supplier
      state.users[2].status = AccountStatus.SUSPENDED;
      await expect(
        service.submitBid(supplier1UserId, req1Id, {
          unitPrice: { amountMinor: 1000, currency: "USD" },
          quantity: 10,
          leadTimeDays: 5,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });
      state.users[2].status = AccountStatus.ACTIVE;

      // Self-bidding (buyer also has approved business profile)
      state.businessProfiles.push({
        id: "44444444-4444-4444-8444-444444444499",
        userId: buyerId,
        businessName: "Buyer Own Biz",
        businessEmail: "b@b.gh",
        contactPhone: "+233000000000",
        businessAddress: "Accra",
        kybStatus: KybStatus.APPROVED,
        country: { id: "c-gh", isoCode: "GH", name: "Ghana" },
      });
      await expect(
        service.submitBid(buyerId, req1Id, {
          unitPrice: { amountMinor: 1000, currency: "USD" },
          quantity: 10,
          leadTimeDays: 5,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_FORBIDDEN }),
      });

      // Missing requirement
      await expect(
        service.submitBid(supplier1UserId, makeUuid(999), {
          unitPrice: { amountMinor: 1000, currency: "USD" },
          quantity: 10,
          leadTimeDays: 5,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_NOT_FOUND }),
      });

      // Expired OPEN requirement
      state.requirements[0].expiresAt = new Date(baseNow.getTime() - 1000);
      await expect(
        service.submitBid(supplier1UserId, req1Id, {
          unitPrice: { amountMinor: 1000, currency: "USD" },
          quantity: 10,
          leadTimeDays: 5,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_NOT_OPEN }),
      });
      state.requirements[0].expiresAt = new Date(baseNow.getTime() + 14 * MS_PER_DAY);

      // Safe-int overflow on unitPrice * quantity
      await expect(
        service.submitBid(supplier1UserId, req1Id, {
          unitPrice: { amountMinor: Number.MAX_SAFE_INTEGER, currency: "USD" },
          quantity: 2,
          leadTimeDays: 5,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }),
      });

      // Duplicate active bid
      await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 10,
      });
      await expect(
        service.submitBid(supplier1UserId, req1Id, {
          unitPrice: { amountMinor: 88000, currency: "USD" },
          quantity: 50,
          leadTimeDays: 9,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it("honors admin-configured bids.validity_days, allows re-bidding after WITHDRAWN without extra credits, and maps concurrent P2002 to BID_ALREADY_EXISTS", async () => {
      settings.get.mockImplementation(async (key: string) => {
        if (key === "bids.validity_days") return 7;
        return 5;
      });

      const first = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
        mediaAssetIds: [assetIds[0], assetIds[1]],
      });
      expect(first.validUntil).toBe(new Date(baseNow.getTime() + 7 * MS_PER_DAY).toISOString());
      expect(first.unlockedBuyerContact?.remainingQuota).toBe(2);

      await service.withdrawBid(supplier1UserId, first.id);

      // Re-bid after withdrawal on the same requirement (re-using image 0 + adding image 2)
      const resubmitted = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 87000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 12,
        mediaAssetIds: [assetIds[0], assetIds[2]],
      });
      expect(resubmitted.id).toBe(first.id);
      expect(resubmitted.status).toBe(BidStatus.SUBMITTED);
      expect(resubmitted.unitPrice.amountMinor).toBe(87000);
      expect(resubmitted.images.map((i) => i.id)).toEqual([assetIds[0], assetIds[2]]);
      expect(state.mediaAssets.find((m) => m.id === assetIds[1])?.bidId).toBeNull();
      expect(resubmitted.unlockedBuyerContact?.alreadyUnlocked).toBe(true);
      expect(resubmitted.unlockedBuyerContact?.remainingQuota).toBe(2);

      // Concurrent P2002 on bid.create maps to ConflictException(BID_ALREADY_EXISTS)
      prisma.$transaction.mockImplementationOnce(async (cb: (tx: any) => Promise<unknown>) => {
        const txState = cloneDbState(state);
        const txProxy = createPrismaClientProxy(() => txState);
        txProxy.bid.findUnique.mockResolvedValueOnce(null);
        txProxy.bid.create.mockRejectedValueOnce(Object.assign(new Error("P2002"), { code: "P2002" }));
        return cb(txProxy);
      });
      await expect(
        service.submitBid(supplier2UserId, req1Id, {
          unitPrice: { amountMinor: 89000, currency: "USD" },
          quantity: 50,
          leadTimeDays: 10,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_ALREADY_EXISTS }),
      });
    });
  });

  describe("listForRequirement() & listMyBids()", () => {
    it("allows requirement owner and ADMIN to list bids without exposing un-unlocked supplier contacts, and forbids other buyers", async () => {
      const submitted = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
        mediaAssetIds: [assetIds[0], assetIds[3]], // 0 = APPROVED, 3 = PENDING
      });

      // Other buyer forbidden
      await expect(
        service.listForRequirement(otherBuyerId, req1Id, Role.BUYER),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_FORBIDDEN }),
      });

      // Missing requirement
      await expect(
        service.listForRequirement(buyerId, makeUuid(999), Role.BUYER),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_NOT_FOUND }),
      });

      // Buyer sees bid with APPROVED images only and zero contact PII
      const buyerBids = await service.listForRequirement(buyerId, req1Id, Role.BUYER);
      expect(buyerBids).toHaveLength(1);
      expect(() => BidDtoSchema.parse(buyerBids[0])).not.toThrow();
      expect(buyerBids[0].id).toBe(submitted.id);
      expect(buyerBids[0].unlockedBuyerContact).toBeUndefined();
      expect(buyerBids[0].images.map((i) => i.id)).toEqual([assetIds[0]]);

      const serialized = JSON.stringify(buyerBids);
      expect(serialized).not.toContain("private-ogun@ogunagro.ng");
      expect(serialized).not.toContain("+2348099990001");
      expect(serialized).not.toContain("Plot 12 Abeokuta");
      expect(serialized).not.toContain("sales@ogunagro.ng");
      expect(serialized).not.toContain("+2348011111111");

      // Admin sees all images
      const adminBids = await service.listForRequirement(adminId, req1Id, Role.ADMIN);
      expect(adminBids).toHaveLength(1);
      expect(adminBids[0].images.map((i) => i.id)).toEqual([assetIds[0], assetIds[3]]);
    });

    it("listMyBids returns empty array when supplier has no BusinessProfile, or lists supplier bids", async () => {
      expect(await service.listMyBids(otherBuyerId)).toEqual([]);

      await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
      });

      const myBids = await service.listMyBids(supplier1UserId);
      expect(myBids).toHaveLength(1);
      expect(myBids[0].businessProfileId).toBe(supplier1ProfileId);
    });
  });

  describe("withdrawBid() & rejectBid() ownership and state guards", () => {
    it("allows owning supplier to withdraw SUBMITTED bid, notifies buyer, and rejects non-owner or non-SUBMITTED states", async () => {
      const bid = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
      });

      await expect(service.withdrawBid(supplier2UserId, bid.id)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_FORBIDDEN }),
      });

      await expect(service.withdrawBid(supplier1UserId, makeUuid(999))).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_NOT_FOUND }),
      });

      const withdrawn = await service.withdrawBid(supplier1UserId, bid.id);
      expect(withdrawn.status).toBe(BidStatus.WITHDRAWN);
      expect(
        state.notifications.some(
          (n) => n.userId === buyerId && n.type === NOTIFICATION_TYPES.BID_WITHDRAWN,
        ),
      ).toBe(true);

      // Cannot withdraw again once WITHDRAWN
      await expect(service.withdrawBid(supplier1UserId, bid.id)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_NOT_SUBMITTED }),
      });
    });

    it("allows requirement buyer to reject SUBMITTED bid, notifies supplier, and enforces ownership/state", async () => {
      const bid = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
      });

      await expect(
        service.rejectBid(otherBuyerId, bid.id, { reason: "Too expensive" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_FORBIDDEN }),
      });

      await expect(service.rejectBid(buyerId, makeUuid(999))).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_NOT_FOUND }),
      });

      const rejected = await service.rejectBid(buyerId, bid.id, { reason: "Lead time too long" });
      expect(rejected.status).toBe(BidStatus.REJECTED);
      expect(
        state.notifications.some(
          (n) =>
            n.userId === supplier1UserId &&
            n.type === NOTIFICATION_TYPES.BID_REJECTED &&
            n.payload?.bidId === bid.id,
        ),
      ).toBe(true);

      // Cannot reject again once REJECTED
      await expect(service.rejectBid(buyerId, bid.id)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_NOT_SUBMITTED }),
      });
    });
  });

  describe("acceptBid() — Expiry Check, One-Way Order Creation & Concurrent Double-Accept Guard", () => {
    it("rejects expired bid (validUntil <= now), marks bid EXPIRED persistently, and throws BID_EXPIRED", async () => {
      const bid = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
      });

      // Advance past 5-day validity window
      jest.setSystemTime(new Date(baseNow.getTime() + 5 * MS_PER_DAY + 1000));

      await expect(service.acceptBid(buyerId, req1Id, bid.id)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_EXPIRED }),
      });

      // Persisted as EXPIRED despite exception from acceptBid
      expect(state.bids[0].status).toBe(BidStatus.EXPIRED);
      expect(state.requirements[0].status).toBe(RequirementStatus.OPEN);
      expect(state.orders).toHaveLength(0);
    });

    it("transitions requirement → AWARDED, winning bid → ACCEPTED, competing SUBMITTED bids → NOT_SELECTED, creates BID Order (0 OrderItems, exact decimal) + Shipment + notifications", async () => {
      const bid1 = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90050, currency: "USD" }, // $900.50
        quantity: 50,
        leadTimeDays: 14,
      });
      const bid2 = await service.submitBid(supplier2UserId, req1Id, {
        unitPrice: { amountMinor: 95000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 10,
      });
      // Add a 3rd supplier bid that was already WITHDRAWN (should stay WITHDRAWN)
      state.bids.push({
        id: makeUuid(888),
        requirementId: req1Id,
        businessProfileId: supplier3ProfileId,
        unitPriceMinor: 80000n,
        quantity: 50,
        totalMinor: 4000000n,
        currencyId: currencyUsdId,
        leadTimeDays: 7,
        note: null,
        validUntil: new Date(baseNow.getTime() + 5 * MS_PER_DAY),
        status: BidStatus.WITHDRAWN,
        acceptedAt: null,
        createdAt: baseNow,
        updatedAt: baseNow,
      });

      const result = await service.acceptBid(buyerId, req1Id, bid1.id);

      expect(() => BidDtoSchema.parse(result.bid)).not.toThrow();
      expect(() => OrderDtoSchema.parse(result.order)).not.toThrow();

      expect(result.bid.status).toBe(BidStatus.ACCEPTED);
      expect(result.bid.acceptedAt).toBe(baseNow.toISOString());

      expect(result.order).toEqual(
        expect.objectContaining({
          source: OrderSource.BID,
          buyerId,
          sellerId: supplier1ProfileId,
          requirementId: req1Id,
          bidId: bid1.id,
          status: OrderStatus.PAYMENT_PENDING,
          currency: "USD",
          totalAmount: "45025.00", // 90050 * 50 = 4,502,500 minor = $45,025.00
          items: [],
          shipment: {
            id: expect.any(String),
            status: OrderStatus.PAYMENT_PENDING,
            logisticsPartner: null,
          },
        }),
      );

      expect(state.requirements[0].status).toBe(RequirementStatus.AWARDED);
      expect(state.bids.find((b) => b.id === bid1.id)?.status).toBe(BidStatus.ACCEPTED);
      expect(state.bids.find((b) => b.id === bid2.id)?.status).toBe(BidStatus.NOT_SELECTED);
      expect(state.bids.find((b) => b.id === makeUuid(888))?.status).toBe(BidStatus.WITHDRAWN);

      // 0 OrderItems
      expect(state.orders).toHaveLength(1);
      expect(state.orderItems).toHaveLength(0);

      // Linked Shipment + initial ShipmentEvent
      expect(state.shipments).toHaveLength(1);
      expect(state.shipments[0]).toEqual(
        expect.objectContaining({
          orderId: result.order.id,
          status: OrderStatus.PAYMENT_PENDING,
        }),
      );
      expect(state.shipmentEvents).toHaveLength(1);
      expect(state.shipmentEvents[0]).toEqual(
        expect.objectContaining({
          shipmentId: state.shipments[0].id,
          status: OrderStatus.PAYMENT_PENDING,
          note: "Order created from accepted bid",
        }),
      );

      // Notifications: BID_ACCEPTED to winner, BID_NOT_SELECTED to competing SUBMITTED supplier only
      expect(
        state.notifications.some(
          (n) =>
            n.userId === supplier1UserId &&
            n.type === NOTIFICATION_TYPES.BID_ACCEPTED &&
            n.payload?.orderId === result.order.id,
        ),
      ).toBe(true);
      expect(
        state.notifications.some(
          (n) =>
            n.userId === supplier2UserId &&
            n.type === NOTIFICATION_TYPES.BID_NOT_SELECTED &&
            n.payload?.bidId === bid2.id,
        ),
      ).toBe(true);
      expect(
        state.notifications.some((n) => n.userId === supplier3UserId),
      ).toBe(false);
    });

    it("rejects concurrent double-accept race with ConflictException(BID_ALREADY_ACCEPTED) and maps P2002 on Order.bidId", async () => {
      const bid1 = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
      });
      const bid2 = await service.submitBid(supplier2UserId, req1Id, {
        unitPrice: { amountMinor: 91000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
      });

      // Simulate two concurrent transactions that both read Requirement as OPEN;
      // Tx2 waits on the Requirement row lock until Tx1 commits AWARDED.
      let releaseFirstCommit!: () => void;
      const firstCommittedPromise = new Promise<void>((resolve) => {
        releaseFirstCommit = resolve;
      });
      prisma.$transaction.mockImplementationOnce(async (cb: (tx: any) => Promise<unknown>) => {
        const txState = cloneDbState(state);
        const txProxy = createPrismaClientProxy(() => txState);
        const res = await cb(txProxy);
        state = txState;
        releaseFirstCommit();
        return res;
      });
      prisma.$transaction.mockImplementationOnce(async (cb: (tx: any) => Promise<unknown>) => {
        const txState = cloneDbState(state);
        const txProxy = createPrismaClientProxy(() => txState);
        txProxy.requirement.updateMany.mockImplementationOnce(async ({ where, data }: any) => {
          await firstCommittedPromise;
          // Evaluate conditional WHERE against committed state (simulating Postgres READ COMMITTED row lock wait)
          let count = 0;
          for (const req of state.requirements) {
            if (req.id === where.id && req.status === where.status) {
              Object.assign(req, data);
              count++;
            }
          }
          return { count };
        });
        return cb(txProxy);
      });

      const [r1, r2] = await Promise.allSettled([
        service.acceptBid(buyerId, req1Id, bid1.id),
        service.acceptBid(buyerId, req1Id, bid2.id),
      ]);

      expect(r1.status).toBe("fulfilled");
      expect(r2.status).toBe("rejected");
      if (r2.status === "rejected") {
        expect(r2.reason).toBeInstanceOf(ConflictException);
        expect(r2.reason.response).toMatchObject({ code: ErrorCode.BID_ALREADY_ACCEPTED });
      }
      expect(state.orders).toHaveLength(1);

      // Also verify direct P2002 on Order.bidId maps to BID_ALREADY_ACCEPTED
      state.requirements[0].status = RequirementStatus.OPEN;
      state.bids.find((b) => b.id === bid1.id)!.status = BidStatus.SUBMITTED;
      await expect(service.acceptBid(buyerId, req1Id, bid1.id)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_ALREADY_ACCEPTED }),
      });
    });

    it("formats Order.totalAmount dynamically using currency.minorUnitExponent (non-2 exponent)", async () => {
      state.currencies.push({ id: "curr-0", code: "XOF", minorUnitExponent: 0 });
      const bid = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 2500, currency: "XOF" },
        quantity: 4,
        leadTimeDays: 7,
      });

      const accepted = await service.acceptBid(buyerId, req1Id, bid.id);
      expect(accepted.order.currency).toBe("XOF");
      expect(accepted.order.totalAmount).toBe("10000");
    });

    it("enforces ownership, bid-belongs-to-requirement, OPEN requirement, and SUBMITTED bid checks on acceptBid", async () => {
      const bid = await service.submitBid(supplier1UserId, req1Id, {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
      });

      await expect(service.acceptBid(otherBuyerId, req1Id, bid.id)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_FORBIDDEN }),
      });

      // Bid belonging to req1Id cannot be accepted under req2Id
      await expect(service.acceptBid(buyerId, req2Id, bid.id)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_NOT_FOUND }),
      });

      // Non-SUBMITTED bid
      state.bids[0].status = BidStatus.WITHDRAWN;
      await expect(service.acceptBid(buyerId, req1Id, bid.id)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.BID_NOT_SUBMITTED }),
      });
      state.bids[0].status = BidStatus.SUBMITTED;

      // Non-OPEN requirement
      state.requirements[0].status = RequirementStatus.AWARDED;
      await expect(service.acceptBid(buyerId, req1Id, bid.id)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.REQUIREMENT_NOT_OPEN }),
      });
    });
  });

  describe("BidsController, DTOs & BidsModule DI", () => {
    it("delegates all 6 endpoints to BidsService", async () => {
      const supplierJwt: JwtUser = { sub: supplier1UserId, role: Role.SUPPLIER };
      const buyerJwt: JwtUser = { sub: buyerId, role: Role.BUYER };
      const adminJwt: JwtUser = { sub: adminId, role: Role.ADMIN };

      const bidId = makeUuid(123);
      const submitSpy = jest.spyOn(service, "submitBid").mockResolvedValueOnce({ id: bidId } as any);
      const myBidsSpy = jest.spyOn(service, "listMyBids").mockResolvedValueOnce([]);
      const withdrawSpy = jest
        .spyOn(service, "withdrawBid")
        .mockResolvedValueOnce({ id: bidId } as any);
      const listReqSpy = jest.spyOn(service, "listForRequirement").mockResolvedValueOnce([]);
      const rejectSpy = jest.spyOn(service, "rejectBid").mockResolvedValueOnce({ id: bidId } as any);
      const acceptSpy = jest
        .spyOn(service, "acceptBid")
        .mockResolvedValueOnce({ bid: { id: bidId }, order: { id: makeUuid(124) } } as any);

      const bidInput = {
        unitPrice: { amountMinor: 90000, currency: "USD" },
        quantity: 50,
        leadTimeDays: 14,
      };
      await controller.submitBid(supplierJwt, req1Id, bidInput as CreateBidDto);
      expect(submitSpy).toHaveBeenCalledWith(supplier1UserId, req1Id, bidInput);

      await controller.listMyBids(supplierJwt);
      expect(myBidsSpy).toHaveBeenCalledWith(supplier1UserId);

      await controller.withdrawBid(supplierJwt, bidId);
      expect(withdrawSpy).toHaveBeenCalledWith(supplier1UserId, bidId);

      await controller.listForRequirement(buyerJwt, req1Id);
      expect(listReqSpy).toHaveBeenCalledWith(buyerId, req1Id, Role.BUYER);

      await controller.listForRequirement(adminJwt, req1Id);
      expect(listReqSpy).toHaveBeenCalledWith(adminId, req1Id, Role.ADMIN);

      await controller.rejectBid(buyerJwt, bidId, { reason: "Too pricey" } as RejectBidDto);
      expect(rejectSpy).toHaveBeenCalledWith(buyerId, bidId, { reason: "Too pricey" });

      await controller.acceptBid(buyerJwt, req1Id, bidId);
      expect(acceptSpy).toHaveBeenCalledWith(buyerId, req1Id, bidId);
    });

    it("enforces @Roles metadata, Swagger tags, Zod DTOs, and static-before-dynamic route ordering", () => {
      expect(Reflect.getMetadata(SWAGGER_API_TAGS, BidsController)).toEqual(["Bids"]);

      const proto = BidsController.prototype as unknown as Record<string, object>;
      expect(Reflect.getMetadata(ROLES_KEY, proto.submitBid)).toEqual([Role.SUPPLIER]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.listMyBids)).toEqual([Role.SUPPLIER]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.withdrawBid)).toEqual([Role.SUPPLIER]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.listForRequirement)).toEqual([
        Role.BUYER,
        Role.ADMIN,
      ]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.rejectBid)).toEqual([Role.BUYER]);
      expect(Reflect.getMetadata(ROLES_KEY, proto.acceptBid)).toEqual([Role.BUYER]);

      expect(Reflect.getMetadata(PATH_METADATA, proto.listMyBids)).toBe("supplier/bids");
      expect(Reflect.getMetadata(PATH_METADATA, proto.submitBid)).toBe("requirements/:id/bids");
      expect(Reflect.getMetadata(PATH_METADATA, proto.listForRequirement)).toBe(
        "requirements/:id/bids",
      );
      expect(Reflect.getMetadata(PATH_METADATA, proto.withdrawBid)).toBe("bids/:id/withdraw");
      expect(Reflect.getMetadata(PATH_METADATA, proto.rejectBid)).toBe("bids/:id/reject");
      expect(Reflect.getMetadata(PATH_METADATA, proto.acceptBid)).toBe(
        "requirements/:id/bids/:bidId/accept",
      );

      for (const methodName of [
        "listMyBids",
        "listForRequirement",
        "submitBid",
        "withdrawBid",
        "rejectBid",
        "acceptBid",
      ]) {
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, proto[methodName]!)).toBeDefined();
      }

      const methods = Object.getOwnPropertyNames(BidsController.prototype);
      expect(methods.indexOf("listMyBids")).toBeLessThan(methods.indexOf("listForRequirement"));

      expect(
        CreateBidDto.schema.safeParse({
          unitPrice: { amountMinor: 90000, currency: "USD" },
          quantity: 50,
          leadTimeDays: 14,
        }).success,
      ).toBe(true);
      expect(
        CreateBidDto.schema.safeParse({
          unitPrice: { amountMinor: -1, currency: "USD" },
          quantity: 0,
          leadTimeDays: 14,
        }).success,
      ).toBe(false);
      expect(RejectBidDto.schema.safeParse({ reason: "no" }).success).toBe(false);
      expect(RejectBidDto.schema.safeParse({}).success).toBe(true);
    });

    it("compiles BidsModule cleanly with GeoModule, MediaModule, SubscriptionsModule, SettingsModule, and exports BidsService", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [PrismaModule, SettingsModule, BidsModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile();

      const resolvedService = moduleRef.get(BidsService);
      const resolvedController = moduleRef.get(BidsController);
      expect(resolvedService).toBeInstanceOf(BidsService);
      expect(resolvedController).toBeInstanceOf(BidsController);
      await moduleRef.close();
    });
  });
});
