import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SubscriptionsConsole } from "./SubscriptionsConsole";

const mockCreateSubscriptionMutateAsync = jest.fn();
const mockPaySubscriptionMutateAsync = jest.fn();

jest.mock("@afritrade/ui", () => {
  const actual = jest.requireActual("@afritrade/ui");
  return {
    ...actual,
    useAuth: () => ({
      user: {
        id: "user-1",
        email: "buyer@lagosmills.ng",
        fullName: "Chidi Okafor",
        role: "BUYER",
      },
      loading: false,
    }),
  };
});

jest.mock("@afritrade/hooks", () => {
  const actual = jest.requireActual("@afritrade/hooks");
  return {
    ...actual,
    useActivePlans: () => ({
      data: [
        {
          id: "plan-free",
          code: "FREE",
          name: "Free Explorer",
          description: "Browse marketplace listings and public requirements.",
          role: null,
          price: { amountMinor: 0, currency: "USD" },
          durationDays: null,
          contactQuota: 0,
          dailyUnlockWarnAt: null,
          dailyUnlockMonitorAt: null,
          dailyUnlockBlockAt: 0,
          searchBoost: 0,
          isActive: true,
          sortOrder: 0,
          createdAt: "2026-11-01T00:00:00.000Z",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
        {
          id: "plan-basic",
          code: "BASIC",
          name: "Basic Trade Tier",
          description: "25 annual contact unlocks and bidding capabilities.",
          role: null,
          price: { amountMinor: 5000, currency: "USD" },
          durationDays: 365,
          contactQuota: 25,
          dailyUnlockWarnAt: 10,
          dailyUnlockMonitorAt: 12,
          dailyUnlockBlockAt: 15,
          searchBoost: 10,
          isActive: true,
          sortOrder: 1,
          createdAt: "2026-11-01T00:00:00.000Z",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
        {
          id: "plan-premium",
          code: "PREMIUM",
          name: "Premium Enterprise",
          description: "Unlimited annual contact unlocks with priority search boost.",
          role: null,
          price: { amountMinor: 10000, currency: "USD" },
          durationDays: 365,
          contactQuota: null,
          dailyUnlockWarnAt: 10,
          dailyUnlockMonitorAt: 12,
          dailyUnlockBlockAt: 15,
          searchBoost: 25,
          isActive: true,
          sortOrder: 2,
          createdAt: "2026-11-01T00:00:00.000Z",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
      ],
      isLoading: false,
      error: null,
    }),
    useMySubscription: () => ({
      data: {
        id: "sub-active-1",
        userId: "user-1",
        planId: "plan-basic",
        plan: {
          id: "plan-basic",
          code: "BASIC",
          name: "Basic Trade Tier",
          searchBoost: 10,
        },
        status: "ACTIVE",
        startsAt: "2026-11-01T00:00:00.000Z",
        endsAt: "2027-11-01T00:00:00.000Z",
        priceSnapshot: { amountMinor: 5000, currency: "USD" },
        durationDaysSnapshot: 365,
        contactQuotaSnapshot: 25,
        dailyUnlockWarnAtSnapshot: 10,
        dailyUnlockMonitorAtSnapshot: 12,
        dailyUnlockBlockAtSnapshot: 15,
        remainingQuota: 18,
        dailyUnlocksUsed: 11,
        createdAt: "2026-11-01T00:00:00.000Z",
      },
      isLoading: false,
      error: null,
    }),
    useUnlockedContacts: () => ({
      data: [
        {
          id: "unlock-1",
          targetUserId: "sup-1",
          sourceType: "PRODUCT",
          sourceId: "prod-1",
          subscriptionId: "sub-active-1",
          unlockedAt: "2026-11-20T12:00:00.000Z",
          fullName: "Kwame Mensah",
          email: "kwame@accracocoa.gh",
          phone: "+233244000111",
          businessName: "Accra Cocoa Exports Ltd",
          businessEmail: "trade@accracocoa.gh",
          contactPhone: "+233244000111",
          businessAddress: "Plot 14 Tema Industrial Area, Ghana",
        },
      ],
      isLoading: false,
      error: null,
    }),
    useCreateSubscription: () => ({
      mutateAsync: mockCreateSubscriptionMutateAsync,
      isPending: false,
    }),
    usePaySubscription: () => ({
      mutateAsync: mockPaySubscriptionMutateAsync,
      isPending: false,
    }),
  };
});

describe("SubscriptionsConsole Component", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders current subscription tier, contact unlock quota meter, 3-stage daily fair-use meter, available plans, and unlocked contacts directory", () => {
    render(<SubscriptionsConsole />);

    expect(screen.getAllByText(/Basic Trade Tier/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/7 \/ 25/i)).toBeInTheDocument();
    expect(screen.getAllByText(/11 \/ 15/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Warn: 10/i)).toBeInTheDocument();
    expect(screen.getByText(/Monitor: 12/i)).toBeInTheDocument();
    expect(screen.getByText(/Block: 15/i)).toBeInTheDocument();
    expect(screen.getByText("Premium Enterprise")).toBeInTheDocument();
    expect(screen.getByText("Accra Cocoa Exports Ltd")).toBeInTheDocument();
    expect(screen.getByText("trade@accracocoa.gh")).toBeInTheDocument();
  });

  it("triggers simulated checkout by creating subscription and immediately paying when status is PENDING_PAYMENT", async () => {
    mockCreateSubscriptionMutateAsync.mockResolvedValueOnce({
      id: "sub-new-99",
      planId: "plan-premium",
      status: "PENDING_PAYMENT",
    });
    mockPaySubscriptionMutateAsync.mockResolvedValueOnce({
      reference: "SIM-SUB-99",
      status: "SUCCESS",
    });

    render(<SubscriptionsConsole />);

    const upgradeBtn = screen.getByRole("button", {
      name: /upgrade to premium enterprise/i,
    });
    fireEvent.click(upgradeBtn);

    await waitFor(() => {
      expect(mockCreateSubscriptionMutateAsync).toHaveBeenCalledWith({
        planId: "plan-premium",
      });
      expect(mockPaySubscriptionMutateAsync).toHaveBeenCalledWith("sub-new-99");
    });
  });
});
