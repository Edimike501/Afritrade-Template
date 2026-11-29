import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { Header } from "./Header";
import { Role } from "@afritrade/shared";
import { ThemeProvider } from "@afritrade/ui";

let mockUser: {
  id: string;
  fullName: string;
  email: string;
  role: Role;
} | null = null;

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => "/",
}));

jest.mock("./ProfileModal", () => ({
  ProfileModal: () => null,
}));

jest.mock("@afritrade/ui", () => {
  const actual = jest.requireActual("@afritrade/ui");
  return {
    ...actual,
    useAuth: () => ({
      user: mockUser,
      signOut: jest.fn(),
      loading: false,
    }),
  };
});

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider defaultTheme="light">{ui}</ThemeProvider>);
}

describe("Header Component", () => {
  beforeEach(() => {
    mockUser = null;
  });

  it("renders the 4 public links, Log in, Get Started, and 3 role registration links in mobile drawer when signed out", () => {
    renderWithTheme(<Header />);

    expect(screen.getAllByText("Products").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("RFQs").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Plans").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Verification").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Log in").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Get Started").length).toBeGreaterThanOrEqual(1);

    // Open mobile navigation drawer to verify role registration shortcuts
    const menuBtn = screen.getByRole("button", {
      name: /open mobile navigation/i,
    });
    fireEvent.click(menuBtn);

    expect(
      screen.getByRole("link", { name: /register as buyer/i }),
    ).toHaveAttribute("href", "/register?role=BUYER");
    expect(
      screen.getByRole("link", { name: /register as supplier/i }),
    ).toHaveAttribute("href", "/register?role=SUPPLIER");
    expect(
      screen.getByRole("link", { name: /register as logistics/i }),
    ).toHaveAttribute("href", "/register?role=LOGISTICS");
  });

  it("keeps the 4 public links and renders Supplier badge and Go to Dashboard when signed in as SUPPLIER", () => {
    mockUser = {
      id: "sup-1",
      fullName: "Kofi Mensah",
      email: "kofi@example.com",
      role: Role.SUPPLIER,
    };

    renderWithTheme(<Header />);

    // Must keep the 4 public links and NEVER dump 7 dashboard links into top nav
    expect(screen.getAllByText("Products").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("RFQs").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Plans").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Verification").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("My Products")).not.toBeInTheDocument();
    expect(screen.queryByText("Company & KYB")).not.toBeInTheDocument();

    // Must show Role Badge and Go to Dashboard CTA
    expect(screen.getAllByText("Supplier").length).toBeGreaterThanOrEqual(1);
    const dashLinks = screen.getAllByRole("link", {
      name: /go to dashboard/i,
    });
    expect(dashLinks.length).toBeGreaterThanOrEqual(1);
    expect(dashLinks[0]).toHaveAttribute("href", "/dashboard");
    expect(screen.getAllByText("Kofi Mensah").length).toBeGreaterThanOrEqual(1);
  });

  it("renders Buyer badge and Go to Dashboard when signed in as BUYER", () => {
    mockUser = {
      id: "buy-1",
      fullName: "Amara Okafor",
      email: "amara@example.com",
      role: Role.BUYER,
    };

    renderWithTheme(<Header />);

    expect(screen.getAllByText("Buyer").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByRole("link", { name: /go to dashboard/i }).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("My Orders")).not.toBeInTheDocument();
  });
});
