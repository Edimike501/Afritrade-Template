import React from "react";
import { render, screen } from "@testing-library/react";
import { DashboardSidebar } from "./SidebarNav";
import { Role } from "@afritrade/shared";
import { ThemeProvider } from "@afritrade/ui";

let mockPathname = "/dashboard";

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("./ProfileModal", () => ({
  ProfileModal: () => null,
}));

jest.mock("@afritrade/ui", () => {
  const actual = jest.requireActual("@afritrade/ui");
  return {
    ...actual,
    useAuth: () => ({
      user: {
        id: "usr-1",
        fullName: "Amara Okafor",
        email: "amara@example.com",
        role: "BUYER",
      },
      signOut: jest.fn(),
      loading: false,
    }),
  };
});

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider defaultTheme="light">{ui}</ThemeProvider>);
}

describe("DashboardSidebar Component", () => {
  beforeEach(() => {
    mockPathname = "/dashboard";
  });

  it("renders buyer navigation links and Display Currency when role is BUYER", () => {
    renderWithTheme(<DashboardSidebar role={Role.BUYER} />);

    expect(screen.getByText("Buyer")).toBeInTheDocument();
    expect(screen.getByText("Display Currency")).toBeInTheDocument();
    expect(screen.getByText("Local price estimates")).toBeInTheDocument();
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByText("Browse Products")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /browse products/i }),
    ).toHaveAttribute("href", "/dashboard/marketplace");
    expect(screen.getByText("My RFQs")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /my rfqs/i })).toHaveAttribute(
      "href",
      "/dashboard/requirements",
    );
    expect(screen.getByText("My Orders")).toBeInTheDocument();
    expect(screen.getByText("Plans & Credits")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /plans & credits/i }),
    ).toHaveAttribute("href", "/subscriptions");
    expect(screen.getByText("Support")).toBeInTheDocument();
    expect(screen.getByText("Amara Okafor")).toBeInTheDocument();
  });

  it("renders supplier navigation links without duplicate Business Profile when role is SUPPLIER", () => {
    renderWithTheme(<DashboardSidebar role={Role.SUPPLIER} />);

    expect(screen.getByText("Supplier")).toBeInTheDocument();
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByText("My Products")).toBeInTheDocument();
    expect(screen.getByText("Open RFQs & Bids")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /open rfqs & bids/i }),
    ).toHaveAttribute("href", "/dashboard/requirements");
    expect(screen.getByText("Orders")).toBeInTheDocument();
    expect(screen.getByText("Plans & Credits")).toBeInTheDocument();
    expect(screen.getByText("Company & KYB")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /company & kyb/i }),
    ).toHaveAttribute("href", "/kyb");
    expect(screen.queryByText("Business Profile")).not.toBeInTheDocument();
    expect(screen.getByText("Support")).toBeInTheDocument();
  });

  it("renders logistics navigation links without duplicate Business Profile when role is LOGISTICS", () => {
    renderWithTheme(<DashboardSidebar role={Role.LOGISTICS} />);

    expect(screen.getByText("Logistics")).toBeInTheDocument();
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByText("Shipments")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /shipments/i })).toHaveAttribute(
      "href",
      "/shipments",
    );
    expect(screen.getByText("Fleet & Corridors")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /fleet & corridors/i }),
    ).toHaveAttribute("href", "/fleet");
    expect(screen.getByText("Company & KYB")).toBeInTheDocument();
    expect(screen.queryByText("Business Profile")).not.toBeInTheDocument();
    expect(screen.getByText("Support")).toBeInTheDocument();
  });

  it("highlights Company & KYB when pathname is /business-profile", () => {
    mockPathname = "/business-profile";
    renderWithTheme(<DashboardSidebar role={Role.SUPPLIER} />);

    const kybLink = screen.getByRole("link", { name: /company & kyb/i });
    expect(kybLink.className).toContain("bg-primary");
  });
});
