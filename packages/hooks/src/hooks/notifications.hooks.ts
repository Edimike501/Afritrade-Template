import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationQueryParams,
} from "../api/notifications.api";

export interface NotificationQueryOptions {
  refetchInterval?: number | false;
  enabled?: boolean;
}

export const notificationKeys = {
  all: ["notifications"] as const,
  list: (params?: NotificationQueryParams) =>
    [...notificationKeys.all, "list", params ?? {}] as const,
  unreadCount: () => [...notificationKeys.all, "unread-count"] as const,
};

export function useNotifications(
  params?: NotificationQueryParams,
  options?: NotificationQueryOptions,
) {
  return useQuery({
    queryKey: notificationKeys.list(params),
    queryFn: () => getNotifications(params),
    refetchInterval: options?.refetchInterval,
    enabled: options?.enabled,
  });
}

export function useUnreadNotificationCount(options?: NotificationQueryOptions) {
  return useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: () => getUnreadNotificationCount(),
    refetchInterval: options?.refetchInterval,
    enabled: options?.enabled,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}
