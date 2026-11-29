import { Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  ErrorCode,
  type NotificationDto,
  type NotificationQuery,
  type NotificationType,
} from "@afritrade/shared";
import { Paginated } from "../../common/paginated";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(
    userId: string,
    query: NotificationQuery,
  ): Promise<Paginated<NotificationDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(query.unreadOnly === true ? { readAt: null } : {}),
    };

    const [total, unreadCount, items] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
      this.prisma.notification.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const meta = { page, limit, total, unreadCount };
    return new Paginated(
      items.map((item) => this.toNotificationDto(item)),
      meta,
    );
  }

  async getUnreadCount(userId: string): Promise<{ unreadCount: number }> {
    const unreadCount = await this.prisma.notification.count({
      where: { userId, readAt: null },
    });
    return { unreadCount };
  }

  async markRead(userId: string, notificationId: string): Promise<NotificationDto> {
    const existing = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!existing || existing.userId !== userId) {
      throw new NotFoundException({
        code: ErrorCode.NOTIFICATION_NOT_FOUND,
        message: "Notification not found",
      });
    }

    if (existing.readAt) {
      return this.toNotificationDto(existing);
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });

    return this.toNotificationDto(updated);
  }

  async markAllRead(userId: string): Promise<{ updatedCount: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updatedCount: result.count };
  }

  private toNotificationDto(record: {
    id: string;
    userId: string;
    type: string;
    title: string;
    body: string | null;
    payload: Prisma.JsonValue | null;
    readAt: Date | string | null;
    createdAt: Date | string;
  }): NotificationDto {
    const payload =
      record.payload !== null &&
      typeof record.payload === "object" &&
      !Array.isArray(record.payload)
        ? (record.payload as Record<string, unknown>)
        : null;

    return {
      id: record.id,
      userId: record.userId,
      type: record.type as NotificationType,
      title: record.title,
      body: record.body ?? null,
      payload,
      readAt: record.readAt
        ? record.readAt instanceof Date
          ? record.readAt.toISOString()
          : String(record.readAt)
        : null,
      createdAt:
        record.createdAt instanceof Date
          ? record.createdAt.toISOString()
          : String(record.createdAt),
    };
  }
}
