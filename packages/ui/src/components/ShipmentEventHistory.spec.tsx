import React from "react";
import { render, screen } from "@testing-library/react";
import { OrderStatus } from "@afritrade/shared";
import { ShipmentEventHistory } from "./ShipmentEventHistory";

describe("ShipmentEventHistory component", () => {
  const events = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      shipmentId: "22222222-2222-4222-8222-222222222222",
      status: OrderStatus.PAYMENT_CONFIRMED,
      note: "Payment confirmed via simulated settlement",
      actorId: "33333333-3333-4333-8333-333333333333",
      actorRole: "BUYER",
      createdAt: "2026-11-23T17:02:00.000Z",
    },
    {
      id: "44444444-4444-4444-8444-444444444444",
      shipmentId: "22222222-2222-4222-8222-222222222222",
      status: OrderStatus.PAYMENT_PENDING,
      note: "Order created from accepted bid",
      actorId: "33333333-3333-4333-8333-333333333333",
      actorRole: "BUYER",
      createdAt: "2026-11-23T17:01:00.000Z",
    },
  ];

  it("renders events in chronological order with event count badge", () => {
    render(<ShipmentEventHistory events={events} />);

    expect(screen.getByText("Shipment Event History")).toBeInTheDocument();
    expect(screen.getByText("2 Events")).toBeInTheDocument();

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Order created from accepted bid");
    expect(items[1]).toHaveTextContent("Payment confirmed via simulated settlement");
    expect(screen.queryByText(/Actor ID:/)).not.toBeInTheDocument();
  });

  it("renders empty state when there are no events", () => {
    render(<ShipmentEventHistory events={[]} />);

    expect(screen.getByText("0 Events")).toBeInTheDocument();
    expect(screen.getByText("No shipment events logged yet.")).toBeInTheDocument();
  });

  it("renders extended admin audit details and carrier assignments when isAdmin=true", () => {
    render(
      <ShipmentEventHistory
        events={events}
        isAdmin={true}
        assignments={[
          {
            id: "55555555-5555-4555-8555-555555555555",
            providerId: "66666666-6666-4666-8666-666666666666",
            providerName: "AfriHaul Cross-Border Freight Ltd",
            assignedById: "77777777-7777-4777-8777-777777777777",
            assignedByRole: "SUPPLIER",
            wasSuggested: true,
            corridorMatched: true,
            matchScore: 92,
            status: "ACTIVE",
            respondedAt: null,
            createdAt: "2026-11-23T17:03:00.000Z",
          },
        ]}
      />,
    );

    expect(screen.getAllByText(/Actor ID:/).length).toBe(2);
    expect(screen.getByText("Carrier Assignment History")).toBeInTheDocument();
    expect(screen.getByText("AfriHaul Cross-Border Freight Ltd")).toBeInTheDocument();
    expect(screen.getByText("Score: 92")).toBeInTheDocument();
  });
});
