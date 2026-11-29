import {
  NOTIFICATION_TYPES,
  Role,
  type NotificationDto,
} from "@afritrade/shared";

function getStringPayload(
  payload: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  if (!payload) return null;
  const val = payload[key];
  return typeof val === "string" && val.trim().length > 0 ? val : null;
}

export function resolveWebNotificationRoute(
  notification: NotificationDto,
  role: Role,
): string | null {
  const payload = notification.payload as Record<string, unknown> | null | undefined;
  const orderId = getStringPayload(payload, "orderId");
  const shipmentId = getStringPayload(payload, "shipmentId");
  const requirementId = getStringPayload(payload, "requirementId");
  const ticketId = getStringPayload(payload, "ticketId");

  switch (notification.type) {
    case NOTIFICATION_TYPES.SUBSCRIPTION_ACTIVATED:
      return "/subscriptions";

    case NOTIFICATION_TYPES.BID_ACCEPTED:
      if (orderId) return `/orders/${orderId}`;
      if (requirementId) return `/requirements/${requirementId}`;
      return "/orders";

    case NOTIFICATION_TYPES.BID_RECEIVED:
    case NOTIFICATION_TYPES.BID_NOT_SELECTED:
    case NOTIFICATION_TYPES.BID_WITHDRAWN:
    case NOTIFICATION_TYPES.BID_REJECTED:
    case NOTIFICATION_TYPES.REQUIREMENT_APPROVED:
    case NOTIFICATION_TYPES.REQUIREMENT_REJECTED:
    case NOTIFICATION_TYPES.REQUIREMENT_EXPIRING_SOON:
    case NOTIFICATION_TYPES.REQUIREMENT_EXPIRED:
      if (requirementId) return `/requirements/${requirementId}`;
      return role === Role.LOGISTICS ? "/dashboard" : "/dashboard/requirements";

    case NOTIFICATION_TYPES.LOGISTICS_ASSIGNED:
    case NOTIFICATION_TYPES.LOGISTICS_ASSIGNMENT_RESPONSE:
    case NOTIFICATION_TYPES.ORDER_STATUS_UPDATED:
      if (role === Role.LOGISTICS) {
        return shipmentId ? `/shipments/${shipmentId}` : "/shipments";
      }
      return orderId ? `/orders/${orderId}` : "/orders";

    case NOTIFICATION_TYPES.TICKET_CREATED:
    case NOTIFICATION_TYPES.TICKET_UPDATED:
    case NOTIFICATION_TYPES.TICKET_RESOLVED:
      return ticketId ? `/tickets/${ticketId}` : "/tickets";

    case NOTIFICATION_TYPES.FAIR_USE_ADMIN_ALERT:
      return "/dashboard";

    default:
      if (role === Role.LOGISTICS && shipmentId) {
        return `/shipments/${shipmentId}`;
      }
      if (orderId) return `/orders/${orderId}`;
      if (requirementId) return `/requirements/${requirementId}`;
      if (ticketId) return `/tickets/${ticketId}`;
      return "/dashboard";
  }
}
