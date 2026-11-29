import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { BidStatus, formatMinorMoney, MediaModerationStatus } from "@afritrade/shared";
import { BidComparisonCard } from "./BidComparisonCard";
import { CategoryBadge } from "./CategoryBadge";

describe("BidComparisonCard & CategoryBadge components", () => {
  const futureDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();

  it("renders bid figures formatted via formatMinorMoney and triggers buyer onAccept / onReject actions", () => {
    const handleAccept = jest.fn();
    const handleReject = jest.fn();

    const formattedUnit = formatMinorMoney(12500000, "NGN");
    const formattedTotal = formatMinorMoney(125000000, "NGN");

    render(
      <BidComparisonCard
        id="bid-101"
        supplierName="Kano Grain Processing Co."
        unitPrice={formattedUnit}
        quantity={10}
        measureUnitLabel="MT"
        total={formattedTotal}
        leadTimeDays={14}
        validUntil={futureDate}
        status={BidStatus.SUBMITTED}
        note="Includes SGS inspection certificate at Apapa port."
        images={[
          {
            id: "00000000-0000-0000-0000-000000000010",
            ownerId: "00000000-0000-0000-0000-000000000020",
            objectKey: "bids/sample-1.jpg",
            url: "https://media.afritrade.test/sample-1.jpg",
            mimeType: "image/jpeg",
            fileSizeBytes: 95000,
            sortOrder: 0,
            moderationStatus: MediaModerationStatus.APPROVED,
            createdAt: new Date().toISOString(),
          },
        ]}
        onAccept={handleAccept}
        onReject={handleReject}
      />,
    );

    expect(screen.getByText("Kano Grain Processing Co.")).toBeInTheDocument();
    expect(
      screen.getByText(formattedUnit, { normalizer: (str) => str }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(formattedTotal, { normalizer: (str) => str }),
    ).toBeInTheDocument();
    expect(screen.getByText(/10 MT/)).toBeInTheDocument();
    expect(screen.getByText(/14 days/i)).toBeInTheDocument();
    expect(
      screen.getByText("Includes SGS inspection certificate at Apapa port."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Accept Bid/i }));
    expect(handleAccept).toHaveBeenCalledWith("bid-101");

    fireEvent.click(screen.getByRole("button", { name: /Reject Bid/i }));
    expect(handleReject).toHaveBeenCalledWith("bid-101");
  });

  it("renders seller onWithdraw action when provided on a submitted bid", () => {
    const handleWithdraw = jest.fn();

    render(
      <BidComparisonCard
        id="bid-202"
        supplierName="Cape Town Citrus Exporters"
        unitPrice={{ amountMinor: 450000, currency: "ZAR" }}
        quantity={20}
        total={{ amountMinor: 9000000, currency: "ZAR" }}
        leadTimeDays={7}
        validUntil={futureDate}
        status={BidStatus.SUBMITTED}
        onWithdraw={handleWithdraw}
      />,
    );

    const withdrawBtn = screen.getByRole("button", { name: /Withdraw Bid/i });
    fireEvent.click(withdrawBtn);
    expect(handleWithdraw).toHaveBeenCalledWith("bid-202");
  });

  it("renders CategoryBadge with category.name and optional MeasureUnit label", () => {
    render(
      <CategoryBadge
        category={{ id: "cat-1", slug: "agriculture", name: "Agriculture & Grains" }}
        measureUnit={{ code: "TONNE", name: "Metric Tonne", symbol: "MT" }}
      />,
    );

    expect(screen.getByText("Agriculture & Grains")).toBeInTheDocument();
    expect(screen.getByText("MT")).toBeInTheDocument();
  });
});
