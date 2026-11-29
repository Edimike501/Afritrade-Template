import { NOTIFICATION_TYPES, type NotificationDto } from "@afritrade/shared";
import { resolveAdminNotificationRoute } from "./notification-routes";

function makeNotification(
  type: string,
  payload?: Record<string, unknown>,
): NotificationDto {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    userId: "22222222-2222-4222-8222-222222222222",
    type: type as NotificationDto["type"],
    title: "Test",
    body: "Test body",
    payload: payload ?? null,
    readAt: null,
    createdAt: "2026-11-24T10:00:00.000Z",
  };
}

describe("resolveAdminNotificationRoute", () => {
  it("routes order and logistics notifications to /orders/:id", () => {
    expect(
      resolveAdminNotificationRoute(
        makeNotification(NOTIFICATION_TYPES.LOGISTICS_ASSIGNMENT_RESPONSE, {
          orderId: "ord-1",
        }),
      ),
    ).toBe("/orders/ord-1");
  });

  it("routes ticket notifications to /tickets/:id", () => {
    expect(
      resolveAdminNotificationRoute(
        makeNotification(NOTIFICATION_TYPES.TICKET_CREATED, {
          ticketId: "tkt-1",
        }),
      ),
    ).toBe("/tickets/tkt-1");
  });

  it("routes fair-use alerts to /moderation", () => {
    expect(
      resolveAdminNotificationRoute(
        makeNotification(NOTIFICATION_TYPES.FAIR_USE_ADMIN_ALERT),
      ),
    ).toBe("/moderation");
  });
});
