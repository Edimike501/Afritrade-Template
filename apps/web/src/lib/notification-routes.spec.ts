import { NOTIFICATION_TYPES, Role, type NotificationDto } from "@afritrade/shared";
import { resolveWebNotificationRoute } from "./notification-routes";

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

describe("resolveWebNotificationRoute", () => {
  it("routes SUBSCRIPTION_ACTIVATED to /subscriptions", () => {
    expect(
      resolveWebNotificationRoute(
        makeNotification(NOTIFICATION_TYPES.SUBSCRIPTION_ACTIVATED, {
          subscriptionId: "sub-1",
        }),
        Role.SUPPLIER,
      ),
    ).toBe("/subscriptions");
  });

  it("routes BID_ACCEPTED to the created order or requirement", () => {
    expect(
      resolveWebNotificationRoute(
        makeNotification(NOTIFICATION_TYPES.BID_ACCEPTED, {
          bidId: "bid-1",
          requirementId: "req-1",
          orderId: "ord-1",
        }),
        Role.SUPPLIER,
      ),
    ).toBe("/orders/ord-1");

    expect(
      resolveWebNotificationRoute(
        makeNotification(NOTIFICATION_TYPES.BID_ACCEPTED, {
          bidId: "bid-1",
          requirementId: "req-1",
        }),
        Role.SUPPLIER,
      ),
    ).toBe("/requirements/req-1");
  });

  it("routes LOGISTICS_ASSIGNED to /shipments/:id for logistics and /orders/:id for buyer/supplier", () => {
    const notif = makeNotification(NOTIFICATION_TYPES.LOGISTICS_ASSIGNED, {
      orderId: "ord-1",
      shipmentId: "ship-1",
    });

    expect(resolveWebNotificationRoute(notif, Role.LOGISTICS)).toBe(
      "/shipments/ship-1",
    );
    expect(resolveWebNotificationRoute(notif, Role.BUYER)).toBe("/orders/ord-1");
    expect(resolveWebNotificationRoute(notif, Role.SUPPLIER)).toBe(
      "/orders/ord-1",
    );
  });

  it("routes ticket and requirement notifications to their detail pages", () => {
    expect(
      resolveWebNotificationRoute(
        makeNotification(NOTIFICATION_TYPES.TICKET_UPDATED, {
          ticketId: "tkt-1",
        }),
        Role.BUYER,
      ),
    ).toBe("/tickets/tkt-1");

    expect(
      resolveWebNotificationRoute(
        makeNotification(NOTIFICATION_TYPES.BID_RECEIVED, {
          requirementId: "req-9",
        }),
        Role.BUYER,
      ),
    ).toBe("/requirements/req-9");
  });
});
