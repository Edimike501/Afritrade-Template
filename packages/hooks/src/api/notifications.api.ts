import type { NotificationDto, NotificationQuery } from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";
import { buildQueryString, createPaginatedResult, type PaginatedResult } from "../utils/pagination";

export type NotificationQueryParams = Partial<NotificationQuery>;

export interface PaginatedNotifications extends PaginatedResult<NotificationDto> {
  unreadCount: number;
}

export type { NotificationDto, NotificationQuery };

export async function getNotifications(
  params?: NotificationQueryParams,
  client: ApiClient = defaultApiClient,
): Promise<PaginatedNotifications> {
  const qs = buildQueryString({
    unreadOnly: params?.unreadOnly,
    page: params?.page,
    limit: params?.limit,
  });
  const res = await client.get<NotificationDto[]>(`/notifications${qs}`);
  const items = Array.isArray(res.data) ? res.data : [];
  const paginated = createPaginatedResult(items, {
    page: res.meta?.page ?? (params?.page ?? 1),
    limit: res.meta?.limit ?? (params?.limit ?? 20),
    total: res.meta?.total ?? items.length,
  }) as PaginatedNotifications;
  paginated.unreadCount =
    res.meta?.unreadCount ?? items.filter((item) => item.readAt === null).length;
  return paginated;
}

export async function getUnreadNotificationCount(
  client: ApiClient = defaultApiClient,
): Promise<{ unreadCount: number }> {
  const res = await client.get<{ unreadCount: number }>("/notifications/unread-count");
  return res.data;
}

export async function markNotificationRead(
  id: string,
  client: ApiClient = defaultApiClient,
): Promise<NotificationDto> {
  const res = await client.patch<NotificationDto>(`/notifications/${id}/read`);
  return res.data;
}

export async function markAllNotificationsRead(
  client: ApiClient = defaultApiClient,
): Promise<{ updatedCount: number }> {
  const res = await client.post<{ updatedCount: number }>("/notifications/read-all");
  return res.data;
}
