import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { Role } from "@afritrade/shared";
import { RequirementsFeed } from "./RequirementsFeed";

let mockAuthUser: { id: string; role: Role; fullName: string } | null = null;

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
    useCountries: () => ({
      data: [
        { id: "c-ng", isoCode: "NG", name: "Nigeria" },
        { id: "c-gh", isoCode: "GH", name: "Ghana" },
      ],
      isLoading: false,
    }),
    useCategories: () => ({
      data: [
        {
          id: "cat-1",
          slug: "grains-cereals",
          name: "Grains & Cereals",
          isActive: true,
          sortOrder: 1,
        },
      ],
      isLoading: false,
    }),
    usePublicRequirements: () => ({
      data: {
        items: [
          {
            id: "req-101",
            buyerId: "buyer-1",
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
            status: "APPROVED",
            expiresAt: "2026-12-30T00:00:00.000Z",
            renewedAt: null,
            renewalCount: 0,
            bidCount: 4,
            images: [],
            createdAt: "2026-11-20T00:00:00.000Z",
            updatedAt: "2026-11-20T00:00:00.000Z",
          },
        ],
        meta: {
          page: 1,
          limit: 12,
          total: 1,
          totalPages: 1,
        },
      },
      isLoading: false,
      error: null,
    }),
  };
});

describe("RequirementsFeed Component", () => {
  beforeEach(() => {
    mockAuthUser = null;
  });

  it("renders Open Buyer RFQs with category badge, quantity, recurring badge, target budget, and guest Post an RFQ CTA", () => {
    render(<RequirementsFeed />);

    expect(screen.getByText("Open Buyer RFQs")).toBeInTheDocument();
    expect(
      screen.getByText("500 Metric Tonnes Grade-A Yellow Maize"),
    ).toBeInTheDocument();
    expect(screen.getByText("Grains & Cereals")).toBeInTheDocument();
    expect(screen.getAllByText(/500 Metric Tonnes/i).length).toBeGreaterThan(0);
    expect(screen.getByText("Recurring")).toBeInTheDocument();
    expect(screen.getAllByText(/Lagos/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/125,000\.00/)).toBeInTheDocument();
    expect(screen.getByText(/4 Bids/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /post an rfq/i })).toHaveAttribute(
      "href",
      "/register?role=BUYER",
    );
  });

  it("renders Post an RFQ linking to /dashboard/requirements/new for authenticated Buyers", () => {
    mockAuthUser = {
      id: "buyer-1",
      role: Role.BUYER,
      fullName: "Chidi Okafor",
    };

    render(<RequirementsFeed />);

    expect(screen.getByRole("link", { name: /post an rfq/i })).toHaveAttribute(
      "href",
      "/dashboard/requirements/new",
    );
  });

  it("renders View My Bids or Open in Supplier Portal for Suppliers instead of sending them to Buyer registration", () => {
    mockAuthUser = {
      id: "sup-1",
      role: Role.SUPPLIER,
      fullName: "Kwame Mensah",
    };
    const onViewMyBids = jest.fn();

    const { rerender } = render(<RequirementsFeed />);
    expect(
      screen.getByRole("link", { name: /open in supplier portal/i }),
    ).toHaveAttribute("href", "/dashboard/requirements");
    expect(
      screen.queryByRole("link", { name: /post an rfq/i }),
    ).not.toBeInTheDocument();

    rerender(<RequirementsFeed isDashboard={true} onViewMyBids={onViewMyBids} />);
    const viewMyBidsBtn = screen.getByRole("button", { name: /view my bids/i });
    fireEvent.click(viewMyBidsBtn);
    expect(onViewMyBids).toHaveBeenCalledTimes(1);
  });
});
