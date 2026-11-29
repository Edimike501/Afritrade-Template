import { NOTIFICATION_TYPES, type NotificationDto } from "@afritrade/shared";

function getStringPayload(
  payload: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  if (!payload) return null;
  const val = payload[key];
  return typeof val === "string" && val.trim().length > 0 ? val : null;
}

export function resolveAdminNotificationRoute(
  notification: NotificationDto,
): string | null {
  const payload = notification.payload as Record<string, unknown> | null | undefined;
  const orderId = getStringPayload(payload, "orderId");
  const ticketId = getStringPayload(payload, "ticketId");

  switch (notification.type) {
    case NOTIFICATION_TYPES.ORDER_STATUS_UPDATED:
    case NOTIFICATION_TYPES.LOGISTICS_ASSIGNED:
    case NOTIFICATION_TYPES.LOGISTICS_ASSIGNMENT_RESPONSE:
    case NOTIFICATION_TYPES.BID_ACCEPTED:
      return orderId ? `/orders/${orderId}` : "/orders";

    case NOTIFICATION_TYPES.TICKET_CREATED:
    case NOTIFICATION_TYPES.TICKET_UPDATED:
    case NOTIFICATION_TYPES.TICKET_RESOLVED:
      return ticketId ? `/tickets/${ticketId}` : "/tickets";

    case NOTIFICATION_TYPES.REQUIREMENT_APPROVED:
    case NOTIFICATION_TYPES.REQUIREMENT_REJECTED:
    case NOTIFICATION_TYPES.REQUIREMENT_EXPIRING_SOON:
    case NOTIFICATION_TYPES.REQUIREMENT_EXPIRED:
    case NOTIFICATION_TYPES.BID_RECEIVED:
    case NOTIFICATION_TYPES.BID_NOT_SELECTED:
    case NOTIFICATION_TYPES.BID_WITHDRAWN:
    case NOTIFICATION_TYPES.BID_REJECTED:
    case NOTIFICATION_TYPES.FAIR_USE_ADMIN_ALERT:
      return "/moderation";

    case NOTIFICATION_TYPES.SUBSCRIPTION_ACTIVATED:
      return "/plans";

    default:
      if (orderId) return `/orders/${orderId}`;
      if (ticketId) return `/tickets/${ticketId}`;
      return "/";
  }
}
