import React from "react";
import { render, screen } from "@testing-library/react";
import { PublicPlansSection } from "./PublicPlansSection";
import { Role, type SubscriptionPlanDto } from "@afritrade/shared";

let mockUser: { id: string; fullName: string; role: Role } | null = null;
let mockPlans: SubscriptionPlanDto[] = [];

jest.mock("@afritrade/ui", () => {
  const actual = jest.requireActual("@afritrade/ui");
  return {
    ...actual,
    useAuth: () => ({
      user: mockUser,
      loading: false,
    }),
  };
});

jest.mock("@afritrade/hooks", () => ({
  useActivePlans: () => ({
    data: mockPlans,
    isLoading: false,
  }),
}));

const SAMPLE_PLANS: SubscriptionPlanDto[] = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    code: "FREE_STARTER",
    name: "Free Starter",
    description: "Free basic access with initial contact credits.",
    role: null,
    price: { amountMinor: 0, currency: "USD" },
    durationDays: 30,
    contactQuota: 3,
    dailyUnlockWarnAt: 2,
    dailyUnlockMonitorAt: 3,
    dailyUnlockBlockAt: 5,
    searchBoost: 0,
    isActive: true,
    sortOrder: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "22222222-2222-2222-2222-222222222222",
    code: "PRO_TRADER",
    name: "Pro Trader",
    description: "Expanded contact unlocks and search boost for active trading.",
    role: null,
    price: { amountMinor: 4900, currency: "USD" },
    durationDays: 30,
    contactQuota: 25,
    dailyUnlockWarnAt: 10,
    dailyUnlockMonitorAt: 15,
    dailyUnlockBlockAt: 20,
    searchBoost: 10,
    isActive: true,
    sortOrder: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

describe("PublicPlansSection Component", () => {
  beforeEach(() => {
    mockUser = null;
    mockPlans = SAMPLE_PLANS;
  });

  it("renders plans from useActivePlans, formats prices with formatMinorMoney, explains contact unlocks for all 3 roles, and shows Get Started CTA for guests", () => {
    render(<PublicPlansSection />);

    expect(screen.getByText("Free Starter")).toBeInTheDocument();
    expect(screen.getByText("Pro Trader")).toBeInTheDocument();
    expect(screen.getByText("$0.00")).toBeInTheDocument();
    expect(screen.getByText("$49.00")).toBeInTheDocument();

    // Contact unlock explanation for Buyers, Suppliers, and Logistics Partners
    expect(
      screen.getByText(/Browsing products and posting Buyer RFQs is free/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/unlock a verified Supplier's direct phone, email, and address/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/repeat bids to the same Buyer cost 0 extra credits/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no contact unlock subscription needed to receive shipment assignments/i),
    ).toBeInTheDocument();

    // Guest CTAs route to /register
    const getStartedLinks = screen.getAllByRole("link", {
      name: /get started/i,
    });
    expect(getStartedLinks.length).toBeGreaterThanOrEqual(2);
    expect(getStartedLinks[0]).toHaveAttribute("href", "/register");
  });

  it("routes plan CTAs to /subscriptions (Manage Your Plan) when user is signed in", () => {
    mockUser = {
      id: "usr-1",
      fullName: "Amara Okafor",
      role: Role.BUYER,
    };

    render(<PublicPlansSection />);

    const manageLinks = screen.getAllByRole("link", {
      name: /manage your plan/i,
    });
    expect(manageLinks.length).toBeGreaterThanOrEqual(2);
    expect(manageLinks[0]).toHaveAttribute("href", "/subscriptions");
  });
});
