import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { PATH_METADATA } from "@nestjs/common/constants";
import { Test } from "@nestjs/testing";
import {
  AccountStatus,
  CreateTicketMessageSchema,
  CreateTicketSchema,
  ErrorCode,
  MediaModerationStatus,
  NOTIFICATION_TYPES,
  Role,
  TICKET_REASONS,
  TicketDtoSchema,
  TicketMessageDtoSchema,
  TicketQuerySchema,
  TicketStatus,
  TrustLevel,
  UpdateTicketAdminSchema,
} from "@afritrade/shared";
import type { JwtUser } from "../../common/decorators/current-user.decorator";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import { Paginated } from "../../common/paginated";
import { PrismaModule } from "../../prisma/prisma.module";
import { PrismaService } from "../../prisma/prisma.service";
import { MediaService } from "../media/media.service";
import { SettingsModule } from "../settings/settings.module";
import { SettingsService } from "../settings/settings.service";
import {
  CreateTicketDto,
  CreateTicketMessageDto,
  TicketQueryDto,
  UpdateTicketAdminDto,
} from "./dto/tickets.dto";
import { TicketsController } from "./tickets.controller";
import { TicketsModule } from "./tickets.module";
import { TicketsService } from "./tickets.service";

const SWAGGER_API_TAGS = "swagger/apiUseTags";
const SWAGGER_API_OPERATION = "swagger/apiOperation";
const MS_PER_HOUR = 3_600_000;

describe("Tickets Module (Support Tickets, SLA Deadlines, Messages & Trust Demotion)", () => {
  const reporterId = "11111111-1111-4111-8111-111111111111";
  const otherUserId = "22222222-2222-4222-8222-222222222222";
  const reportedUserId = "33333333-3333-4333-8333-333333333333";
  const adminId = "44444444-4444-4444-8444-444444444444";
  const adminId2 = "55555555-5555-4555-8555-555555555555";
  const ticketId = "66666666-6666-4666-8666-666666666666";
  const orderId = "77777777-7777-4777-8777-777777777777";
  const requirementId = "88888888-8888-4888-8888-888888888888";
  const bidId = "99999999-9999-4999-8999-999999999999";
  const productId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const shipmentId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const mediaAssetId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const messageId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

  let service: TicketsService;
  let controller: TicketsController;
  let settings: { get: jest.Mock };
  let prisma: {
    user: { findUnique: jest.Mock; findMany: jest.Mock; updateMany: jest.Mock };
    order: { findUnique: jest.Mock };
    requirement: { findUnique: jest.Mock };
    bid: { findUnique: jest.Mock };
    product: { findUnique: jest.Mock };
    shipment: { findUnique: jest.Mock };
    mediaAsset: { findUnique: jest.Mock };
    supportTicket: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
    };
    ticketMessage: { create: jest.Mock };
    notification: { create: jest.Mock };
    adminAuditLog: { create: jest.Mock };
    $transaction: jest.Mock;
  };

  const makeMediaAsset = (overrides: Partial<Record<string, unknown>> = {}) => ({
    id: mediaAssetId,
    ownerId: reporterId,
    objectKey: "media/reporter/evidence.jpg",
    mimeType: "image/jpeg",
    fileSizeBytes: 24500,
    width: 800,
    height: 600,
    sortOrder: 0,
    moderationStatus: MediaModerationStatus.PENDING,
    rejectReason: null,
    productId: null,
    requirementId: null,
    bidId: null,
    createdAt: new Date("2026-11-22T09:00:00.000Z"),
    ...overrides,
  });

  const makeTicketRecord = (overrides: Partial<Record<string, unknown>> = {}) => ({
    id: ticketId,
    reporterId,
    reporter: { id: reporterId, fullName: "Adaeze Buyer" },
    reason: TICKET_REASONS.ORDER_PROBLEM,
    description: "Order arrived short by 5 metric tonnes of cocoa beans",
    status: TicketStatus.OPEN,
    orderId,
    requirementId: null,
    bidId: null,
    productId: null,
    shipmentId: null,
    reportedUserId: null,
    assignedAdminId: null,
    resolution: null,
    firstResponseDueAt: new Date("2026-11-23T12:00:00.000Z"),
    resolutionDueAt: new Date("2026-11-25T12:00:00.000Z"),
    resolvedAt: null,
    messages: [],
    createdAt: new Date("2026-11-22T12:00:00.000Z"),
    updatedAt: new Date("2026-11-22T12:00:00.000Z"),
    ...overrides,
  });

  beforeEach(() => {
    settings = {
      get: jest.fn((key: string) => {
        if (key === "tickets.first_response_hours") return Promise.resolve(24);
        if (key === "tickets.resolution_hours") return Promise.resolve(72);
        if (key === "trust.demote_on_confirmed_reports") return Promise.resolve(5);
        return Promise.resolve(undefined);
      }),
    };

    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: reporterId,
          fullName: "Adaeze Buyer",
          role: Role.BUYER,
          status: AccountStatus.ACTIVE,
          trustLevel: TrustLevel.NEW,
        }),
        findMany: jest.fn().mockResolvedValue([{ id: adminId }, { id: adminId2 }]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      order: { findUnique: jest.fn().mockResolvedValue({ id: orderId }) },
      requirement: { findUnique: jest.fn().mockResolvedValue({ id: requirementId }) },
      bid: { findUnique: jest.fn().mockResolvedValue({ id: bidId }) },
      product: { findUnique: jest.fn().mockResolvedValue({ id: productId }) },
      shipment: { findUnique: jest.fn().mockResolvedValue({ id: shipmentId }) },
      mediaAsset: { findUnique: jest.fn().mockResolvedValue(makeMediaAsset()) },
      supportTicket: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(),
      },
      ticketMessage: {
        create: jest.fn(),
      },
      notification: {
        create: jest.fn().mockResolvedValue({ id: "notif-1" }),
      },
      adminAuditLog: {
        create: jest.fn().mockResolvedValue({ id: "audit-1" }),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
    };

    const mediaService = {
      toMediaAssetDto: jest.fn((img: any) => ({
        id: img.id,
        ownerId: img.ownerId,
        objectKey: img.objectKey,
        url: img.url ?? `https://mock-storage.local/${img.objectKey}`,
        mimeType: img.mimeType,
        fileSizeBytes: img.fileSizeBytes,
        width: img.width ?? null,
        height: img.height ?? null,
        sortOrder: img.sortOrder,
        moderationStatus: img.moderationStatus,
        rejectReason: img.rejectReason ?? null,
        productId: img.productId ?? null,
        requirementId: img.requirementId ?? null,
        bidId: img.bidId ?? null,
        createdAt:
          img.createdAt instanceof Date ? img.createdAt.toISOString() : String(img.createdAt),
      })),
    };

    service = new TicketsService(
      prisma as unknown as PrismaService,
      settings as unknown as SettingsService,
      mediaService as unknown as MediaService,
    );
    controller = new TicketsController(service);
  });

  describe("DTOs", () => {
    it("links Nest DTO classes directly to canonical @afritrade/shared schemas", () => {
      expect(CreateTicketDto.schema).toBe(CreateTicketSchema);
      expect(CreateTicketMessageDto.schema).toBe(CreateTicketMessageSchema);
      expect(UpdateTicketAdminDto.schema).toBe(UpdateTicketAdminSchema);
      expect(TicketQueryDto.schema).toBe(TicketQuerySchema);
    });
  });

  describe("create", () => {
    it("defensively rejects creation when all 6 target FKs are omitted (TICKET_TARGET_REQUIRED)", async () => {
      await expect(
        service.create(reporterId, {
          reason: TICKET_REASONS.SUSPECTED_FRAUD,
          description: "Suspicious request for off-platform wire transfer",
        }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.TICKET_TARGET_REQUIRED },
      });
    });

    it("defensively rejects unknown ticket reason (TICKET_INVALID_REASON)", async () => {
      await expect(
        service.create(reporterId, {
          reason: "NOT_A_REAL_REASON" as any,
          description: "Some issue description long enough",
          orderId,
        }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.TICKET_INVALID_REASON },
      });
    });

    it("rejects suspended/blacklisted reporters with AUTH_FORBIDDEN", async () => {
      prisma.user.findUnique.mockResolvedValueOnce({
        id: reporterId,
        status: AccountStatus.SUSPENDED,
      });

      await expect(
        service.create(reporterId, {
          reason: TICKET_REASONS.ORDER_PROBLEM,
          description: "Attempting to open ticket while suspended",
          orderId,
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it.each([
      ["orderId", { orderId }, "order", ErrorCode.ORDER_NOT_FOUND],
      ["requirementId", { requirementId }, "requirement", ErrorCode.REQUIREMENT_NOT_FOUND],
      ["bidId", { bidId }, "bid", ErrorCode.BID_NOT_FOUND],
      ["productId", { productId }, "product", ErrorCode.CATALOG_PRODUCT_NOT_FOUND],
      ["shipmentId", { shipmentId }, "shipment", ErrorCode.SHIPMENT_NOT_FOUND],
      ["reportedUserId", { reportedUserId }, "user", ErrorCode.USER_NOT_FOUND],
    ] as const)(
      "verifies target %s existence and rejects with %s when missing",
      async (_label, target, modelName, expectedCode) => {
        if (modelName === "user") {
          prisma.user.findUnique
            .mockResolvedValueOnce({
              id: reporterId,
              fullName: "Adaeze Buyer",
              status: AccountStatus.ACTIVE,
            })
            .mockResolvedValueOnce(null);
        } else {
          (prisma[modelName] as { findUnique: jest.Mock }).findUnique.mockResolvedValueOnce(null);
        }

        await expect(
          service.create(reporterId, {
            reason: TICKET_REASONS.OTHER,
            description: "Target entity does not exist in database",
            ...target,
          }),
        ).rejects.toMatchObject({
          response: { code: expectedCode },
        });
      },
    );

    it("computes dynamic 24h/72h SLA timestamps from SettingsService, creates initial TicketMessage with evidence, and notifies active admins", async () => {
      settings.get.mockImplementation((key: string) => {
        if (key === "tickets.first_response_hours") return Promise.resolve(12);
        if (key === "tickets.resolution_hours") return Promise.resolve(48);
        return Promise.resolve(5);
      });

      const createdTicket = makeTicketRecord({
        messages: [
          {
            id: messageId,
            ticketId,
            authorId: reporterId,
            body: "Damaged cargo evidence photo attached",
            mediaAssetId,
            mediaAsset: makeMediaAsset(),
            createdAt: new Date("2026-11-22T12:00:00.000Z"),
          },
        ],
      });

      prisma.supportTicket.create.mockResolvedValueOnce({ id: ticketId });
      prisma.ticketMessage.create.mockResolvedValueOnce({ id: messageId });
      prisma.supportTicket.findUnique.mockResolvedValueOnce(createdTicket);
      prisma.user.findMany
        .mockResolvedValueOnce([{ id: adminId }, { id: adminId2 }]) // active admins to notify
        .mockResolvedValueOnce([{ id: reporterId, fullName: "Adaeze Buyer", role: Role.BUYER }]); // message author hydration

      const beforeMs = Date.now();
      const dto = await service.create(reporterId, {
        reason: TICKET_REASONS.DAMAGED_OR_WRONG_GOODS,
        description: "Damaged cargo evidence photo attached",
        orderId,
        mediaAssetId,
      });
      const afterMs = Date.now();

      const createArgs = prisma.supportTicket.create.mock.calls[0][0].data;
      const firstRespMs = (createArgs.firstResponseDueAt as Date).getTime();
      const resolutionMs = (createArgs.resolutionDueAt as Date).getTime();
      expect(firstRespMs).toBeGreaterThanOrEqual(beforeMs + 12 * MS_PER_HOUR);
      expect(firstRespMs).toBeLessThanOrEqual(afterMs + 12 * MS_PER_HOUR);
      expect(resolutionMs).toBeGreaterThanOrEqual(beforeMs + 48 * MS_PER_HOUR);
      expect(resolutionMs).toBeLessThanOrEqual(afterMs + 48 * MS_PER_HOUR);

      expect(prisma.ticketMessage.create).toHaveBeenCalledWith({
        data: {
          ticketId,
          authorId: reporterId,
          body: "Damaged cargo evidence photo attached",
          mediaAssetId,
        },
      });

      expect(prisma.notification.create).toHaveBeenCalledTimes(2);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: adminId,
          type: NOTIFICATION_TYPES.TICKET_CREATED,
          payload: expect.objectContaining({
            ticketId,
            reason: TICKET_REASONS.DAMAGED_OR_WRONG_GOODS,
          }),
        }),
      });

      expect(TicketDtoSchema.parse(dto)).toEqual(dto);
      expect(dto.messages).toHaveLength(1);
      expect(dto.messages![0].mediaAsset?.id).toBe(mediaAssetId);
    });

    it("rejects attached mediaAssetId owned by another user or already attached to a post", async () => {
      prisma.mediaAsset.findUnique.mockResolvedValueOnce(
        makeMediaAsset({ ownerId: otherUserId }),
      );
      await expect(
        service.create(reporterId, {
          reason: TICKET_REASONS.ORDER_PROBLEM,
          description: "Using someone else's evidence photo",
          orderId,
          mediaAssetId,
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      prisma.mediaAsset.findUnique.mockResolvedValueOnce(
        makeMediaAsset({ productId }),
      );
      await expect(
        service.create(reporterId, {
          reason: TICKET_REASONS.ORDER_PROBLEM,
          description: "Reusing a product image as ticket evidence",
          orderId,
          mediaAssetId,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe("listMine & listAllAdmin", () => {
    it("scopes listMine strictly to reporterId and applies status/entity filters", async () => {
      prisma.supportTicket.count.mockResolvedValueOnce(1);
      prisma.supportTicket.findMany.mockResolvedValueOnce([makeTicketRecord()]);

      const res = await service.listMine(reporterId, {
        page: 1,
        limit: 10,
        status: TicketStatus.OPEN,
        orderId,
      });

      expect(res).toBeInstanceOf(Paginated);
      expect(res.data).toHaveLength(1);
      expect(res.meta).toEqual({ page: 1, limit: 10, total: 1 });
      expect(prisma.supportTicket.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            reporterId,
            status: TicketStatus.OPEN,
            orderId,
          },
          skip: 0,
          take: 10,
        }),
      );
    });

    it("allows listAllAdmin to query across all reporters with all supported filters", async () => {
      prisma.supportTicket.count.mockResolvedValueOnce(1);
      prisma.supportTicket.findMany.mockResolvedValueOnce([
        makeTicketRecord({ requirementId, orderId: null }),
      ]);

      const res = await service.listAllAdmin({
        page: 2,
        limit: 15,
        reason: TICKET_REASONS.FAKE_OR_MISLEADING,
        requirementId,
        productId,
        bidId,
        shipmentId,
      });

      expect(res.meta).toEqual({ page: 2, limit: 15, total: 1 });
      expect(prisma.supportTicket.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            reason: TICKET_REASONS.FAKE_OR_MISLEADING,
            requirementId,
            productId,
            bidId,
            shipmentId,
          },
          skip: 15,
          take: 15,
        }),
      );
    });
  });

  describe("getById", () => {
    it("throws TICKET_NOT_FOUND when missing and TICKET_FORBIDDEN for non-reporter non-admin", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(null);
      await expect(service.getById(ticketId, reporterId, Role.BUYER)).rejects.toMatchObject({
        response: { code: ErrorCode.TICKET_NOT_FOUND },
      });

      prisma.supportTicket.findUnique.mockResolvedValueOnce(makeTicketRecord());
      await expect(service.getById(ticketId, otherUserId, Role.SUPPLIER)).rejects.toMatchObject({
        response: { code: ErrorCode.TICKET_FORBIDDEN },
      });
    });

    it("returns full TicketDto with hydrated message authorName and authorRole for reporter or admin", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(
        makeTicketRecord({
          messages: [
            {
              id: messageId,
              ticketId,
              authorId: adminId,
              body: "We are investigating this shipment",
              mediaAssetId: null,
              mediaAsset: null,
              createdAt: new Date("2026-11-22T12:30:00.000Z"),
            },
          ],
        }),
      );
      prisma.user.findMany.mockResolvedValueOnce([
        { id: adminId, fullName: "Platform Moderator", role: Role.ADMIN },
      ]);

      const dto = await service.getById(ticketId, reporterId, Role.BUYER);
      expect(dto.id).toBe(ticketId);
      expect(dto.messages?.[0]).toMatchObject({
        id: messageId,
        authorId: adminId,
        authorName: "Platform Moderator",
        authorRole: Role.ADMIN,
      });

      prisma.supportTicket.findUnique.mockResolvedValueOnce(makeTicketRecord());
      const adminView = await service.getById(ticketId, adminId, Role.ADMIN);
      expect(adminView.id).toBe(ticketId);
    });
  });

  describe("addMessage", () => {
    it("rejects non-reporter non-admin with TICKET_FORBIDDEN", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(makeTicketRecord());

      await expect(
        service.addMessage(ticketId, otherUserId, Role.BUYER, { body: "Trying to chime in" }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.TICKET_FORBIDDEN },
      });
    });

    it.each([TicketStatus.RESOLVED, TicketStatus.DISMISSED])(
      "rejects adding messages when ticket is %s (TICKET_ALREADY_CLOSED)",
      async (closedStatus) => {
        prisma.supportTicket.findUnique.mockResolvedValueOnce(
          makeTicketRecord({ status: closedStatus }),
        );

        await expect(
          service.addMessage(ticketId, reporterId, Role.BUYER, { body: "Any update?" }),
        ).rejects.toMatchObject({
          response: { code: ErrorCode.TICKET_ALREADY_CLOSED },
        });
      },
    );

    it("transitions OPEN ticket to IN_REVIEW when admin replies and emits TICKET_UPDATED to reporter", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(
        makeTicketRecord({ status: TicketStatus.OPEN }),
      );
      prisma.ticketMessage.create.mockResolvedValueOnce({
        id: messageId,
        ticketId,
        authorId: adminId,
        body: "Looking into your order logs now",
        mediaAssetId: null,
        mediaAsset: null,
        createdAt: new Date("2026-11-22T13:00:00.000Z"),
      });
      prisma.user.findUnique.mockResolvedValueOnce({
        id: adminId,
        fullName: "Platform Admin",
        role: Role.ADMIN,
      });

      const msgDto = await service.addMessage(ticketId, adminId, Role.ADMIN, {
        body: "Looking into your order logs now",
      });

      expect(prisma.supportTicket.update).toHaveBeenCalledWith({
        where: { id: ticketId },
        data: { status: TicketStatus.IN_REVIEW },
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: reporterId,
          type: NOTIFICATION_TYPES.TICKET_UPDATED,
          payload: expect.objectContaining({
            ticketId,
            messageId,
            status: TicketStatus.IN_REVIEW,
          }),
        }),
      });
      expect(TicketMessageDtoSchema.parse(msgDto)).toEqual(msgDto);
      expect(msgDto.authorRole).toBe(Role.ADMIN);
    });

    it("notifies assigned admin (or active admins if unassigned) when reporter replies", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(
        makeTicketRecord({ status: TicketStatus.IN_REVIEW, assignedAdminId: adminId }),
      );
      prisma.ticketMessage.create.mockResolvedValueOnce({
        id: messageId,
        ticketId,
        authorId: reporterId,
        body: "Attached warehouse weighbridge slip",
        mediaAssetId,
        mediaAsset: makeMediaAsset(),
        createdAt: new Date("2026-11-22T13:15:00.000Z"),
      });
      prisma.user.findUnique.mockResolvedValueOnce({
        id: reporterId,
        fullName: "Adaeze Buyer",
        role: Role.BUYER,
      });

      await service.addMessage(ticketId, reporterId, Role.BUYER, {
        body: "Attached warehouse weighbridge slip",
        mediaAssetId,
      });

      expect(prisma.supportTicket.update).not.toHaveBeenCalled();
      expect(prisma.notification.create).toHaveBeenCalledTimes(1);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: adminId,
          type: NOTIFICATION_TYPES.TICKET_UPDATED,
        }),
      });
    });
  });

  describe("updateAdmin & Trust Demotion", () => {
    it("throws TICKET_NOT_FOUND when ticket does not exist", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.updateAdmin(ticketId, adminId, { status: TicketStatus.IN_REVIEW }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.TICKET_NOT_FOUND },
      });
    });

    it("rejects contradictory confirmReport: true with status: DISMISSED", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(makeTicketRecord());

      await expect(
        service.updateAdmin(ticketId, adminId, {
          status: TicketStatus.DISMISSED,
          confirmReport: true,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("rejects assigning ticket to non-existent or non-ADMIN account", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(makeTicketRecord());
      prisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.updateAdmin(ticketId, adminId, { assignedAdminId: adminId2 }),
      ).rejects.toBeInstanceOf(NotFoundException);

      prisma.supportTicket.findUnique.mockResolvedValueOnce(makeTicketRecord());
      prisma.user.findUnique.mockResolvedValueOnce({ id: otherUserId, role: Role.BUYER });
      await expect(
        service.updateAdmin(ticketId, adminId, { assignedAdminId: otherUserId }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("updates status, resolvedAt, writes AdminAuditLog, and emits TICKET_RESOLVED on RESOLVED/DISMISSED", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(makeTicketRecord());
      prisma.user.findUnique.mockResolvedValueOnce({ id: adminId, role: Role.ADMIN });
      const resolvedTicket = makeTicketRecord({
        status: TicketStatus.RESOLVED,
        assignedAdminId: adminId,
        resolution: "Supplier issued credit note for 5T shortfall",
        resolvedAt: new Date("2026-11-22T15:00:00.000Z"),
      });
      prisma.supportTicket.update.mockResolvedValueOnce(resolvedTicket);

      const dto = await service.updateAdmin(ticketId, adminId, {
        status: TicketStatus.RESOLVED,
        assignedAdminId: adminId,
        resolution: "Supplier issued credit note for 5T shortfall",
      });

      expect(prisma.supportTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: ticketId },
          data: expect.objectContaining({
            status: TicketStatus.RESOLVED,
            assignedAdminId: adminId,
            resolution: "Supplier issued credit note for 5T shortfall",
            resolvedAt: expect.any(Date),
          }),
        }),
      );
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "TICKET_RESOLVED",
          targetType: "SupportTicket",
          targetId: ticketId,
        }),
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: reporterId,
          type: NOTIFICATION_TYPES.TICKET_RESOLVED,
        }),
      });
      expect(dto.status).toBe(TicketStatus.RESOLVED);
      expect(dto.resolvedAt).toBe("2026-11-22T15:00:00.000Z");
    });

    it("automatically demotes TRUSTED user to VERIFIED when confirmed reports reach trust.demote_on_confirmed_reports (5) and audits demotion", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(
        makeTicketRecord({
          orderId: null,
          reportedUserId,
        }),
      );
      prisma.supportTicket.update.mockResolvedValueOnce(
        makeTicketRecord({
          orderId: null,
          reportedUserId,
          status: TicketStatus.RESOLVED,
          resolution: "Confirmed off-platform payment solicitation",
          resolvedAt: new Date("2026-11-22T16:00:00.000Z"),
        }),
      );
      prisma.supportTicket.count.mockResolvedValueOnce(5);
      prisma.user.findUnique.mockResolvedValueOnce({
        id: reportedUserId,
        trustLevel: TrustLevel.TRUSTED,
      });
      prisma.user.updateMany.mockResolvedValueOnce({ count: 1 });

      await service.updateAdmin(ticketId, adminId, {
        status: TicketStatus.RESOLVED,
        resolution: "Confirmed off-platform payment solicitation",
        confirmReport: true,
      });

      expect(settings.get).toHaveBeenCalledWith("trust.demote_on_confirmed_reports");
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: reportedUserId, trustLevel: TrustLevel.TRUSTED },
        data: { trustLevel: TrustLevel.VERIFIED },
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledTimes(2);
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "USER_TRUST_DEMOTED",
          targetType: "User",
          targetId: reportedUserId,
          metadata: expect.objectContaining({
            previousTrustLevel: TrustLevel.TRUSTED,
            newTrustLevel: TrustLevel.VERIFIED,
            confirmedReportsCount: 5,
            threshold: 5,
          }),
        }),
      });
    });

    it("resolves target user indirectly from requirement/product/bid/order/shipment when reportedUserId is null and backfills reportedUserId", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(
        makeTicketRecord({
          orderId: null,
          requirementId,
          reportedUserId: null,
          requirement: { buyerId: reportedUserId },
        }),
      );
      prisma.supportTicket.update.mockResolvedValueOnce(
        makeTicketRecord({
          orderId: null,
          requirementId,
          reportedUserId,
          status: TicketStatus.RESOLVED,
          resolvedAt: new Date("2026-11-22T16:00:00.000Z"),
        }),
      );
      prisma.supportTicket.count.mockResolvedValueOnce(5);
      prisma.user.findUnique.mockResolvedValueOnce({
        id: reportedUserId,
        trustLevel: TrustLevel.TRUSTED,
      });
      prisma.user.updateMany.mockResolvedValueOnce({ count: 1 });

      await service.updateAdmin(ticketId, adminId, {
        confirmReport: true,
        resolution: "Repeated fake RFQ postings confirmed",
      });

      expect(prisma.supportTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: TicketStatus.RESOLVED,
            reportedUserId,
            resolvedAt: expect.any(Date),
          }),
        }),
      );
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: reportedUserId, trustLevel: TrustLevel.TRUSTED },
        data: { trustLevel: TrustLevel.VERIFIED },
      });
    });

    it("does NOT demote when confirmed count is below threshold or user is not TRUSTED", async () => {
      prisma.supportTicket.findUnique.mockResolvedValueOnce(
        makeTicketRecord({ reportedUserId }),
      );
      prisma.supportTicket.update.mockResolvedValueOnce(
        makeTicketRecord({
          reportedUserId,
          status: TicketStatus.RESOLVED,
          resolvedAt: new Date("2026-11-22T16:00:00.000Z"),
        }),
      );
      prisma.supportTicket.count.mockResolvedValueOnce(4); // < 5

      await service.updateAdmin(ticketId, adminId, {
        status: TicketStatus.RESOLVED,
        confirmReport: true,
      });

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.adminAuditLog.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("TicketsController & Module metadata", () => {
    it("protects admin routes with @Roles(Role.ADMIN), keeps user routes authenticated, and declares static routes before :id", () => {
      expect(Reflect.getMetadata(SWAGGER_API_TAGS, TicketsController)).toEqual(["Tickets"]);

      const userHandlers = [
        TicketsController.prototype.create,
        TicketsController.prototype.listMine,
        TicketsController.prototype.getById,
        TicketsController.prototype.addMessage,
      ];
      for (const h of userHandlers) {
        expect(Reflect.getMetadata(IS_PUBLIC_KEY, h)).toBeUndefined();
        expect(Reflect.getMetadata(ROLES_KEY, h)).toBeUndefined();
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, h)).toBeDefined();
      }

      const adminHandlers = [
        TicketsController.prototype.listAllAdmin,
        TicketsController.prototype.updateAdmin,
      ];
      for (const h of adminHandlers) {
        expect(Reflect.getMetadata(IS_PUBLIC_KEY, h)).toBeUndefined();
        expect(Reflect.getMetadata(ROLES_KEY, h)).toEqual([Role.ADMIN]);
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, h)).toBeDefined();
      }

      expect(Reflect.getMetadata(PATH_METADATA, TicketsController.prototype.listMine)).toBe(
        "tickets",
      );
      expect(Reflect.getMetadata(PATH_METADATA, TicketsController.prototype.getById)).toBe(
        "tickets/:id",
      );
      expect(Reflect.getMetadata(PATH_METADATA, TicketsController.prototype.addMessage)).toBe(
        "tickets/:id/messages",
      );
      expect(Reflect.getMetadata(PATH_METADATA, TicketsController.prototype.listAllAdmin)).toBe(
        "admin/tickets",
      );
      expect(Reflect.getMetadata(PATH_METADATA, TicketsController.prototype.updateAdmin)).toBe(
        "admin/tickets/:id",
      );
    });

    it("delegates controller calls cleanly", async () => {
      const buyer: JwtUser = { sub: reporterId, role: Role.BUYER };
      const admin: JwtUser = { sub: adminId, role: Role.ADMIN };

      prisma.supportTicket.count.mockResolvedValueOnce(0);
      prisma.supportTicket.findMany.mockResolvedValueOnce([]);
      await controller.listMine(buyer, { page: 1, limit: 20 });

      prisma.supportTicket.count.mockResolvedValueOnce(0);
      prisma.supportTicket.findMany.mockResolvedValueOnce([]);
      await controller.listAllAdmin({ page: 1, limit: 20 });

      prisma.supportTicket.findUnique.mockResolvedValueOnce(makeTicketRecord());
      const fetched = await controller.getById(buyer, ticketId);
      expect(fetched.id).toBe(ticketId);

      prisma.supportTicket.findUnique.mockResolvedValueOnce(makeTicketRecord());
      prisma.supportTicket.update.mockResolvedValueOnce(
        makeTicketRecord({ status: TicketStatus.IN_REVIEW }),
      );
      const updated = await controller.updateAdmin(admin, ticketId, {
        status: TicketStatus.IN_REVIEW,
      });
      expect(updated.status).toBe(TicketStatus.IN_REVIEW);
    });

    it("compiles TicketsModule via Nest DI with global SettingsModule & PrismaModule", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [PrismaModule, SettingsModule, TicketsModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .overrideProvider(SettingsService)
        .useValue(settings)
        .compile();

      expect(moduleRef.get(TicketsService)).toBeInstanceOf(TicketsService);
      expect(moduleRef.get(TicketsController)).toBeInstanceOf(TicketsController);
    });
  });
});
