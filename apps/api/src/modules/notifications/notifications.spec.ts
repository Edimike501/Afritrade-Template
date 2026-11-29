import { NotFoundException } from "@nestjs/common";
import { PATH_METADATA } from "@nestjs/common/constants";
import { Test } from "@nestjs/testing";
import {
  ErrorCode,
  NOTIFICATION_TYPES,
  NotificationDtoSchema,
  NotificationQuerySchema,
  Role,
} from "@afritrade/shared";
import type { JwtUser } from "../../common/decorators/current-user.decorator";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import { Paginated } from "../../common/paginated";
import { PrismaModule } from "../../prisma/prisma.module";
import { PrismaService } from "../../prisma/prisma.service";
import { NotificationQueryDto } from "./dto/notifications.dto";
import { NotificationsController } from "./notifications.controller";
import { NotificationsModule } from "./notifications.module";
import { NotificationsService } from "./notifications.service";

const SWAGGER_API_TAGS = "swagger/apiUseTags";
const SWAGGER_API_OPERATION = "swagger/apiOperation";

describe("Notifications Module (Feed, Unread Count & Read State)", () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const otherUserId = "22222222-2222-4222-8222-222222222222";
  const notifId1 = "33333333-3333-4333-8333-333333333333";
  const notifId2 = "44444444-4444-4444-8444-444444444444";

  let service: NotificationsService;
  let controller: NotificationsController;
  let prisma: {
    notification: {
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
  };

  const makeNotificationRecord = (overrides: Partial<Record<string, unknown>> = {}) => ({
    id: notifId1,
    userId,
    type: NOTIFICATION_TYPES.BID_RECEIVED,
    title: "New bid received",
    body: "A supplier submitted a bid on your requirement.",
    payload: { requirementId: "55555555-5555-4555-8555-555555555555" },
    readAt: null,
    createdAt: new Date("2026-11-22T10:00:00.000Z"),
    ...overrides,
  });

  beforeEach(() => {
    prisma = {
      notification: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };

    service = new NotificationsService(prisma as unknown as PrismaService);
    controller = new NotificationsController(service);
  });

  describe("NotificationQueryDto", () => {
    it("parses pagination defaults and unreadOnly query booleans via NotificationQuerySchema", () => {
      expect(NotificationQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
      expect(NotificationQuerySchema.parse({ page: "2", limit: "10", unreadOnly: "true" })).toEqual({
        page: 2,
        limit: 10,
        unreadOnly: true,
      });
      expect(NotificationQuerySchema.parse({ unreadOnly: "false" })).toEqual({
        page: 1,
        limit: 20,
        unreadOnly: false,
      });
      expect(() => NotificationQuerySchema.parse({ limit: 101 })).toThrow();
      expect(NotificationQueryDto.schema).toBe(NotificationQuerySchema);
    });
  });

  describe("listForUser", () => {
    it("returns paginated notifications strictly scoped to userId with unreadCount in meta", async () => {
      const unreadRecord = makeNotificationRecord();
      const readRecord = makeNotificationRecord({
        id: notifId2,
        type: NOTIFICATION_TYPES.TICKET_UPDATED,
        title: "Ticket updated",
        body: null,
        payload: null,
        readAt: new Date("2026-11-22T11:00:00.000Z"),
      });

      prisma.notification.count
        .mockResolvedValueOnce(2) // total matching query
        .mockResolvedValueOnce(1); // unreadCount for user
      prisma.notification.findMany.mockResolvedValueOnce([unreadRecord, readRecord]);

      const result = await service.listForUser(userId, { page: 1, limit: 20 });

      expect(result).toBeInstanceOf(Paginated);
      expect(result.data).toHaveLength(2);
      expect(NotificationDtoSchema.parse(result.data[0])).toEqual({
        id: notifId1,
        userId,
        type: NOTIFICATION_TYPES.BID_RECEIVED,
        title: "New bid received",
        body: "A supplier submitted a bid on your requirement.",
        payload: { requirementId: "55555555-5555-4555-8555-555555555555" },
        readAt: null,
        createdAt: "2026-11-22T10:00:00.000Z",
      });
      expect(NotificationDtoSchema.parse(result.data[1])).toEqual({
        id: notifId2,
        userId,
        type: NOTIFICATION_TYPES.TICKET_UPDATED,
        title: "Ticket updated",
        body: null,
        payload: null,
        readAt: "2026-11-22T11:00:00.000Z",
        createdAt: "2026-11-22T10:00:00.000Z",
      });
      expect(result.meta).toEqual({
        page: 1,
        limit: 20,
        total: 2,
        unreadCount: 1,
      });

      expect(prisma.notification.findMany).toHaveBeenCalledWith({
        where: { userId },
        skip: 0,
        take: 20,
        orderBy: { createdAt: "desc" },
      });
    });

    it("filters to readAt: null when unreadOnly=true and computes pagination offset", async () => {
      prisma.notification.count.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
      prisma.notification.findMany.mockResolvedValueOnce([makeNotificationRecord()]);

      const result = await service.listForUser(userId, {
        page: 3,
        limit: 5,
        unreadOnly: true,
      });

      expect(result.meta).toEqual({ page: 3, limit: 5, total: 1, unreadCount: 1 });
      expect(prisma.notification.count).toHaveBeenNthCalledWith(1, {
        where: { userId, readAt: null },
      });
      expect(prisma.notification.count).toHaveBeenNthCalledWith(2, {
        where: { userId, readAt: null },
      });
      expect(prisma.notification.findMany).toHaveBeenCalledWith({
        where: { userId, readAt: null },
        skip: 10,
        take: 5,
        orderBy: { createdAt: "desc" },
      });
    });
  });

  describe("getUnreadCount", () => {
    it("counts unread notifications strictly for the caller", async () => {
      prisma.notification.count.mockResolvedValueOnce(7);

      const res = await service.getUnreadCount(userId);
      expect(res).toEqual({ unreadCount: 7 });
      expect(prisma.notification.count).toHaveBeenCalledWith({
        where: { userId, readAt: null },
      });
    });
  });

  describe("markRead", () => {
    it("throws NOTIFICATION_NOT_FOUND when notification does not exist", async () => {
      prisma.notification.findUnique.mockResolvedValueOnce(null);

      await expect(service.markRead(userId, notifId1)).rejects.toMatchObject({
        response: { code: ErrorCode.NOTIFICATION_NOT_FOUND },
      });
      await expect(service.markRead(userId, notifId1)).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.notification.update).not.toHaveBeenCalled();
    });

    it("throws NOTIFICATION_NOT_FOUND when notification belongs to another user (no cross-user access)", async () => {
      prisma.notification.findUnique.mockResolvedValueOnce(
        makeNotificationRecord({ userId: otherUserId }),
      );

      await expect(service.markRead(userId, notifId1)).rejects.toMatchObject({
        response: { code: ErrorCode.NOTIFICATION_NOT_FOUND },
      });
      expect(prisma.notification.update).not.toHaveBeenCalled();
    });

    it("sets readAt to now when unread and returns NotificationDto", async () => {
      const existing = makeNotificationRecord({ readAt: null });
      const readAt = new Date("2026-11-22T12:30:00.000Z");
      const updated = makeNotificationRecord({ readAt });

      prisma.notification.findUnique.mockResolvedValueOnce(existing);
      prisma.notification.update.mockResolvedValueOnce(updated);

      const dto = await service.markRead(userId, notifId1);

      expect(prisma.notification.update).toHaveBeenCalledWith({
        where: { id: notifId1 },
        data: { readAt: expect.any(Date) },
      });
      expect(dto.readAt).toBe("2026-11-22T12:30:00.000Z");
      expect(NotificationDtoSchema.parse(dto)).toEqual(dto);
    });

    it("is idempotent when notification is already read", async () => {
      const existing = makeNotificationRecord({
        readAt: new Date("2026-11-22T09:00:00.000Z"),
      });
      prisma.notification.findUnique.mockResolvedValueOnce(existing);

      const dto = await service.markRead(userId, notifId1);

      expect(prisma.notification.update).not.toHaveBeenCalled();
      expect(dto.readAt).toBe("2026-11-22T09:00:00.000Z");
    });
  });

  describe("markAllRead", () => {
    it("marks all unread notifications for the authenticated user as read", async () => {
      prisma.notification.updateMany.mockResolvedValueOnce({ count: 4 });

      const result = await service.markAllRead(userId);

      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { userId, readAt: null },
        data: { readAt: expect.any(Date) },
      });
      expect(result).toEqual({ updatedCount: 4 });
    });
  });

  describe("NotificationsController & Module metadata", () => {
    it("exposes authenticated routes without @Public or single-role lock and orders static routes first", () => {
      expect(Reflect.getMetadata(SWAGGER_API_TAGS, NotificationsController)).toEqual([
        "Notifications",
      ]);

      const handlers = [
        NotificationsController.prototype.list,
        NotificationsController.prototype.unreadCount,
        NotificationsController.prototype.markAllRead,
        NotificationsController.prototype.markRead,
      ];

      for (const handler of handlers) {
        expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
        expect(Reflect.getMetadata(ROLES_KEY, handler)).toBeUndefined();
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, handler)).toBeDefined();
      }

      expect(Reflect.getMetadata(PATH_METADATA, NotificationsController.prototype.list)).toBe(
        "notifications",
      );
      expect(
        Reflect.getMetadata(PATH_METADATA, NotificationsController.prototype.unreadCount),
      ).toBe("notifications/unread-count");
      expect(
        Reflect.getMetadata(PATH_METADATA, NotificationsController.prototype.markAllRead),
      ).toBe("notifications/read-all");
      expect(
        Reflect.getMetadata(PATH_METADATA, NotificationsController.prototype.markRead),
      ).toBe("notifications/:id/read");
    });

    it("delegates controller endpoints using caller user.sub", async () => {
      const caller: JwtUser = { sub: userId, role: Role.BUYER };
      prisma.notification.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
      prisma.notification.findMany.mockResolvedValueOnce([]);

      await controller.list(caller, { page: 1, limit: 20 });
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId } }),
      );

      prisma.notification.count.mockResolvedValueOnce(3);
      expect(await controller.unreadCount(caller)).toEqual({ unreadCount: 3 });

      prisma.notification.updateMany.mockResolvedValueOnce({ count: 2 });
      expect(await controller.markAllRead(caller)).toEqual({ updatedCount: 2 });

      prisma.notification.findUnique.mockResolvedValueOnce(makeNotificationRecord());
      prisma.notification.update.mockResolvedValueOnce(
        makeNotificationRecord({ readAt: new Date("2026-11-22T12:00:00.000Z") }),
      );
      const readRes = await controller.markRead(caller, notifId1);
      expect(readRes.id).toBe(notifId1);
    });

    it("compiles NotificationsModule via Nest DI", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [PrismaModule, NotificationsModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile();

      expect(moduleRef.get(NotificationsService)).toBeInstanceOf(NotificationsService);
      expect(moduleRef.get(NotificationsController)).toBeInstanceOf(NotificationsController);
    });
  });
});
