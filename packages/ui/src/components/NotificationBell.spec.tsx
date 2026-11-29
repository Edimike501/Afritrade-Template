import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NOTIFICATION_TYPES, type NotificationDto } from "@afritrade/shared";
import { NotificationBell } from "./NotificationBell";

describe("NotificationBell component", () => {
  const notifications: NotificationDto[] = [
    {
      id: "00000000-0000-0000-0000-000000000101",
      userId: "00000000-0000-0000-0000-000000000001",
      type: NOTIFICATION_TYPES.BID_RECEIVED,
      title: "New Bid Received",
      body: "Kano Grain Processing submitted a bid on Maize 100MT.",
      payload: { requirementId: "req-1" },
      readAt: null,
      createdAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    },
    {
      id: "00000000-0000-0000-0000-000000000102",
      userId: "00000000-0000-0000-0000-000000000001",
      type: NOTIFICATION_TYPES.ORDER_STATUS_UPDATED,
      title: "Shipment Picked Up",
      body: "Order #ORD-9912 has been picked up by TransAfrica Freight.",
      payload: { orderId: "ord-1" },
      readAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    },
  ];

  it("renders unread count badge and opens popover with notifications", () => {
    const handleMarkRead = jest.fn();
    const handleMarkAllRead = jest.fn();

    render(
      <NotificationBell
        notifications={notifications}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
      />,
    );

    const bellBtn = screen.getByRole("button", { name: /Notifications/i });
    expect(bellBtn).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();

    fireEvent.click(bellBtn);

    expect(screen.getByText("New Bid Received")).toBeInTheDocument();
    expect(
      screen.getByText("Kano Grain Processing submitted a bid on Maize 100MT."),
    ).toBeInTheDocument();
    expect(screen.getByText("Shipment Picked Up")).toBeInTheDocument();

    // Mark single unread notification as read
    const markReadBtn = screen.getByRole("button", {
      name: /Mark "New Bid Received" as read/i,
    });
    fireEvent.click(markReadBtn);
    expect(handleMarkRead).toHaveBeenCalledWith(
      "00000000-0000-0000-0000-000000000101",
    );

    // Mark all as read
    const markAllBtn = screen.getByRole("button", { name: /Mark all read/i });
    fireEvent.click(markAllBtn);
    expect(handleMarkAllRead).toHaveBeenCalledTimes(1);
  });

  it("renders empty state when there are no notifications", () => {
    render(
      <NotificationBell
        notifications={[]}
        onMarkRead={jest.fn()}
        onMarkAllRead={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Notifications/i }));
    expect(screen.getByText(/No notifications yet/i)).toBeInTheDocument();
  });
});
