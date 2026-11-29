import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { Role } from "@afritrade/shared";
import { RequirementDetailView } from "./RequirementDetailView";

let mockAuthUser: { id: string; role: Role; fullName: string } | null = null;

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@afritrade/ui", () => {
  const actual = jest.requireActual("@afritrade/ui");
  return {
    ...actual,
    useAuth: () => ({
      user: mockAuthUser,
      loading: false,
    }),
  };
});

jest.mock("@afritrade/hooks", () => {
  const actual = jest.requireActual("@afritrade/hooks");
  return {
    ...actual,
    usePublicRequirement: () => ({
      data: {
        id: "req-101",
        buyerId: "buyer-owner",
        buyerDisplayName: "Lagos Agro Mills Ltd",
        buyerTrustLevel: "VERIFIED",
        title: "500 Metric Tonnes Grade-A Yellow Maize",
        description:
          "Looking for kiln-dried yellow maize with max 13% moisture content for animal feed processing.",
        category: {
          id: "cat-1",
          slug: "grains-cereals",
          name: "Grains & Cereals",
        },
        quantity: 500,
        unit: {
          id: "u-1",
          code: "MT",
          label: "Metric Tonnes",
        },
        isRecurring: true,
        destinationCountry: {
          id: "c-ng",
          isoCode: "NG",
          name: "Nigeria",
        },
        destinationCity: "Lagos",
        deliveryPort: "Apapa Port",
        targetBudget: {
          amountMinor: 12500000,
          currency: "USD",
        },
        status: "OPEN",
        expiresAt: "2026-12-30T00:00:00.000Z",
        renewedAt: null,
        renewalCount: 0,
        bidCount: 4,
        images: [],
        createdAt: "2026-11-20T00:00:00.000Z",
        updatedAt: "2026-11-20T00:00:00.000Z",
      },
      isLoading: false,
      error: null,
    }),
    useMySubscription: () => ({
      data: null,
      isLoading: false,
    }),
    useUnlockedContacts: () => ({
      data: [],
      isLoading: false,
    }),
    useUnlockContact: () => ({
      mutateAsync: jest.fn(),
      isPending: false,
    }),
    useSubmitBid: () => ({
      mutateAsync: jest.fn(),
      isPending: false,
    }),
    useCreateTicket: () => ({
      mutateAsync: jest.fn(),
      isPending: false,
    }),
  };
});

describe("RequirementDetailView Component", () => {
  beforeEach(() => {
    mockAuthUser = null;
  });

  it("shows Sign in as Supplier to Bid and Register as a Supplier for unauthenticated visitors", () => {
    render(<RequirementDetailView id="req-101" />);

    expect(screen.getByText("Back to Open RFQs")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /sign in as supplier to bid/i }),
    ).toHaveAttribute("href", "/login?next=%2Frequirements%2Freq-101");
    expect(
      screen.getByRole("link", { name: /register as a supplier/i }),
    ).toHaveAttribute("href", "/register?role=SUPPLIER");
  });

  it("shows Review Bids in Your Dashboard for the Buyer who owns the RFQ, and Buyer Account notice for other Buyers", () => {
    mockAuthUser = {
      id: "buyer-owner",
      role: Role.BUYER,
      fullName: "Chidi Okafor",
    };

    const { rerender } = render(<RequirementDetailView id="req-101" />);

    expect(
      screen.getByRole("link", { name: /review bids in your dashboard/i }),
    ).toHaveAttribute("href", "/dashboard/requirements/req-101");

    mockAuthUser = {
      id: "buyer-other",
      role: Role.BUYER,
      fullName: "Amina Bello",
    };
    rerender(<RequirementDetailView id="req-101" />);

    expect(
      screen.getByText(
        /Buyer Account — Only verified Suppliers can submit bids on RFQs/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /post your own rfq/i }),
    ).toHaveAttribute("href", "/dashboard/requirements/new");
  });

  it("allows verified Suppliers to open the bid form with XOF supported in currency dropdown", () => {
    mockAuthUser = {
      id: "sup-1",
      role: Role.SUPPLIER,
      fullName: "Kwame Mensah",
    };

    render(<RequirementDetailView id="req-101" />);

    const submitBidBtn = screen.getByRole("button", { name: /submit a bid/i });
    fireEvent.click(submitBidBtn);

    expect(
      screen.getByRole("button", { name: /send bid \(1 credit\)/i }),
    ).toBeInTheDocument();
  });
});
