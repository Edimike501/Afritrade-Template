import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { RequirementStatus, TrustLevel, type RequirementDto } from "@afritrade/shared";
import type { ProductDto } from "@afritrade/hooks";
import AdminCatalogAndRequirementsPage from "./page";

const mockUseAdminProducts = jest.fn();
const mockUseAdminRequirements = jest.fn();
const mockRefetchProducts = jest.fn();
const mockRefetchRequirements = jest.fn();

const mockProducts: ProductDto[] = [
  {
    id: "prod-11111111-1111-4111-8111-111111111111",
    name: "Premium Raw Cocoa Beans",
    description: "Export-grade fermented Nigerian cocoa beans in 64kg jute sacks.",
    categoryId: "cat-11111111-1111-4111-8111-111111111111",
    category: {
      id: "cat-11111111-1111-4111-8111-111111111111",
      slug: "agriculture",
      name: "Agricultural Commodities",
    },
    price: "2450.00",
    currencyCode: "USD",
    imageUrl: null,
    images: [],
    isActive: true,
    createdAt: "2026-11-20T10:00:00.000Z",
    supplier: {
      id: "bp-1",
      businessName: "AfriCocoa Exports Ltd",
      countryCode: "NG",
      countryName: "Nigeria",
    },
  },
  {
    id: "prod-22222222-2222-4222-8222-222222222222",
    name: "Unrefined Shea Butter Drum",
    description: "Cold-pressed Grade-A shea butter.",
    categoryId: "cat-11111111-1111-4111-8111-111111111111",
    category: {
      id: "cat-11111111-1111-4111-8111-111111111111",
      slug: "agriculture",
      name: "Agricultural Commodities",
    },
    price: "1200.00",
    currencyCode: "GHS",
    imageUrl: null,
    images: [],
    isActive: false,
    createdAt: "2026-11-19T08:00:00.000Z",
    supplier: {
      id: "bp-2",
      businessName: "Tamale Shea Co-op",
      countryCode: "GH",
      countryName: "Ghana",
    },
  },
];

const mockRequirements: RequirementDto[] = [
  {
    id: "req-11111111-1111-4111-8111-111111111111",
    buyerId: "buyer-1",
    buyerDisplayName: "Lagos Agro Imports Ltd",
    buyerTrustLevel: TrustLevel.VERIFIED,
    title: "500 Metric Tonnes Grade-A Raw Cashew Nuts",
    description: "Sun-dried raw cashew nuts for Apapa port delivery.",
    category: {
      id: "cat-11111111-1111-4111-8111-111111111111",
      slug: "agriculture",
      name: "Agricultural Commodities",
    },
    quantity: 500,
    unit: {
      id: "unit-1",
      code: "TONNE",
      label: "Metric Tonne",
    },
    isRecurring: true,
    destinationCountry: {
      id: "country-ng",
      isoCode: "NG",
      name: "Nigeria",
    },
    destinationCity: "Lagos",
    deliveryPort: "Apapa Port",
    targetBudget: {
      amountMinor: 75000000,
      currency: "USD",
    },
    status: RequirementStatus.OPEN,
    rejectReason: null,
    expiresAt: "2026-12-25T00:00:00.000Z",
    renewedAt: null,
    renewalCount: 0,
    bidCount: 4,
    images: [],
    createdAt: "2026-11-22T10:00:00.000Z",
    updatedAt: "2026-11-22T10:00:00.000Z",
  },
  {
    id: "req-22222222-2222-4222-8222-222222222222",
    buyerId: "buyer-2",
    buyerDisplayName: "Johannesburg Steel Works",
    buyerTrustLevel: TrustLevel.NEW,
    title: "200 Tonnes Hot-Rolled Steel Coils",
    description: "Industrial steel coils for Durban port.",
    category: {
      id: "cat-22222222-2222-4222-8222-222222222222",
      slug: "manufacturing",
      name: "Manufacturing",
    },
    quantity: 200,
    unit: {
      id: "unit-1",
      code: "TONNE",
      label: "Metric Tonne",
    },
    isRecurring: false,
    destinationCountry: {
      id: "country-za",
      isoCode: "ZA",
      name: "South Africa",
    },
    destinationCity: "Durban",
    deliveryPort: "Durban Port",
    targetBudget: null,
    status: RequirementStatus.PENDING_REVIEW,
    rejectReason: null,
    expiresAt: "2026-12-30T00:00:00.000Z",
    renewedAt: null,
    renewalCount: 0,
    bidCount: 0,
    images: [],
    createdAt: "2026-11-21T10:00:00.000Z",
    updatedAt: "2026-11-21T10:00:00.000Z",
  },
];

jest.mock("@afritrade/ui", () => {
  const actual = jest.requireActual("@afritrade/ui");
  return {
    ...actual,
    RequireAdmin: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="require-admin-wrapper">{children}</div>
    ),
  };
});

jest.mock("@afritrade/hooks", () => ({
  useAdminProducts: (params: unknown) => mockUseAdminProducts(params),
  useAdminRequirements: (params: unknown) => mockUseAdminRequirements(params),
  useCountries: () => ({
    data: [
      { id: "country-ng", isoCode: "NG", name: "Nigeria" },
      { id: "country-za", isoCode: "ZA", name: "South Africa" },
      { id: "country-gh", isoCode: "GH", name: "Ghana" },
    ],
  }),
  useCategories: () => ({
    data: [
      {
        id: "cat-11111111-1111-4111-8111-111111111111",
        slug: "agriculture",
        name: "Agricultural Commodities",
      },
      {
        id: "cat-22222222-2222-4222-8222-222222222222",
        slug: "manufacturing",
        name: "Manufacturing",
      },
    ],
  }),
}));

describe("AdminCatalogAndRequirementsPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAdminProducts.mockReturnValue({
      data: {
        items: mockProducts,
        total: 2,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
      isLoading: false,
      refetch: mockRefetchProducts,
    });
    mockUseAdminRequirements.mockReturnValue({
      data: {
        items: mockRequirements,
        total: 2,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
      isLoading: false,
      refetch: mockRefetchRequirements,
    });
  });

  it("renders the page header, tab switcher, and products catalog by default", () => {
    render(<AdminCatalogAndRequirementsPage />);

    expect(
      screen.getByRole("heading", { name: /Catalog & Requirements/i }),
    ).toBeInTheDocument();

    const productsTab = screen.getByRole("tab", { name: /Products/i });
    const requirementsTab = screen.getByRole("tab", { name: /Requirements/i });

    expect(productsTab).toHaveAttribute("aria-selected", "true");
    expect(requirementsTab).toHaveAttribute("aria-selected", "false");

    expect(screen.getByText("Premium Raw Cocoa Beans")).toBeInTheDocument();
    expect(screen.getByText("AfriCocoa Exports Ltd")).toBeInTheDocument();
    expect(screen.getByText("Unrefined Shea Butter Drum")).toBeInTheDocument();
    expect(screen.getByText("ACTIVE")).toBeInTheDocument();
    expect(screen.getByText("INACTIVE")).toBeInTheDocument();
  });

  it("switches to the Requirements tab and renders buyer trade requirements", () => {
    render(<AdminCatalogAndRequirementsPage />);

    const requirementsTab = screen.getByRole("tab", { name: /Requirements/i });
    fireEvent.click(requirementsTab);

    expect(requirementsTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText("500 Metric Tonnes Grade-A Raw Cashew Nuts"),
    ).toBeInTheDocument();
    expect(screen.getByText("Lagos Agro Imports Ltd")).toBeInTheDocument();
    expect(
      screen.getByText("200 Tonnes Hot-Rolled Steel Coils"),
    ).toBeInTheDocument();
    expect(screen.getByText("Johannesburg Steel Works")).toBeInTheDocument();
    expect(screen.getAllByText("OPEN").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("PENDING REVIEW").length).toBeGreaterThanOrEqual(2);
  });

  it("passes status and search filters to useAdminProducts and useAdminRequirements", () => {
    render(<AdminCatalogAndRequirementsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Inactive" }));
    expect(mockUseAdminProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({ isActive: false, page: 1 }),
    );

    fireEvent.click(screen.getByRole("tab", { name: /Requirements/i }));
    fireEvent.click(screen.getByRole("button", { name: "OPEN" }));
    expect(mockUseAdminRequirements).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: RequirementStatus.OPEN, page: 1 }),
    );
  });
});
