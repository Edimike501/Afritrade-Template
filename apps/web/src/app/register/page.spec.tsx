import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import RegisterPage from "./page";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => ({
    get: jest.fn().mockReturnValue(null),
  }),
}));

jest.mock("@afritrade/ui", () => {
  const actual = jest.requireActual("@afritrade/ui");
  return {
    ...actual,
    useAuth: () => ({
      signIn: jest.fn(),
    }),
  };
});

jest.mock("@afritrade/hooks", () => {
  const actual = jest.requireActual("@afritrade/hooks");
  return {
    ...actual,
    useCountries: () => ({
      data: [
        { id: "c1", isoCode: "NG", name: "Nigeria" },
        { id: "c2", isoCode: "ZA", name: "South Africa" },
        { id: "c3", isoCode: "GH", name: "Ghana" },
        { id: "c4", isoCode: "BJ", name: "Benin" },
        { id: "c5", isoCode: "TG", name: "Togo" },
      ],
      isLoading: false,
    }),
    useRegister: () => ({
      mutateAsync: jest.fn(),
      isPending: false,
    }),
  };
});

describe("RegisterPage Component", () => {
  it("renders the 3-role segmented selector (BUYER, SUPPLIER, LOGISTICS) and all 3 demo quick-fill buttons", () => {
    render(<RegisterPage />);

    expect(screen.getByText("Commercial Buyer")).toBeInTheDocument();
    expect(screen.getByText("Verified Supplier")).toBeInTheDocument();
    expect(screen.getByText("Logistics Provider")).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: /fill demo buyer/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /fill demo supplier/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /fill demo logistics partner/i }),
    ).toBeInTheDocument();
  });

  it("displays logistics KYB & fleet verification reminder when Logistics Provider is selected", () => {
    render(<RegisterPage />);

    const logisticsBtn = screen.getByRole("button", {
      name: /logistics provider/i,
    });
    fireEvent.click(logisticsBtn);

    expect(
      screen.getByText(/Statutory KYB & Fleet Review Required/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/fleet & corridor verification/i).length,
    ).toBeGreaterThan(0);
  });

  it("defaults currency to XOF when Benin (BJ) demo supplier is filled", () => {
    render(<RegisterPage />);

    const fillSupplierBtn = screen.getByRole("button", {
      name: /fill demo supplier/i,
    });
    fireEvent.click(fillSupplierBtn);

    expect(screen.getByText(/Benin \(BJ\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/West African CFA Franc \(XOF CFA\)/i),
    ).toBeInTheDocument();
  });
});
