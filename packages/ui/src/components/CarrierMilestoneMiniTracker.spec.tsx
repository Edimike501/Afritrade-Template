import React from "react";
import { render, screen } from "@testing-library/react";
import { OrderStatus } from "@afritrade/shared";
import { CarrierMilestoneMiniTracker } from "./CarrierMilestoneMiniTracker";

describe("CarrierMilestoneMiniTracker component", () => {
  it("renders 3 domestic milestones when isCrossBorder is false (omitting Customs)", () => {
    render(
      <CarrierMilestoneMiniTracker
        currentStatus={OrderStatus.IN_TRANSIT}
        isCrossBorder={false}
      />
    );

    expect(screen.getByText("Picked Up")).toBeInTheDocument();
    expect(screen.getByText("In Transit")).toBeInTheDocument();
    expect(screen.getByText("Delivered")).toBeInTheDocument();
    expect(screen.queryByText("Customs")).not.toBeInTheDocument();

    const currentStep = screen.getByRole("generic", { current: "step" });
    expect(currentStep).toHaveTextContent("In Transit");
  });

  it("renders 4 milestones including Customs when isCrossBorder is true", () => {
    render(
      <CarrierMilestoneMiniTracker
        currentStatus={OrderStatus.IN_TRANSIT}
        isCrossBorder={true}
      />
    );

    expect(screen.getByText("Picked Up")).toBeInTheDocument();
    expect(screen.getByText("In Transit")).toBeInTheDocument();
    expect(screen.getByText("Customs")).toBeInTheDocument();
    expect(screen.getByText("Delivered")).toBeInTheDocument();

    const currentStep = screen.getByRole("generic", { current: "step" });
    expect(currentStep).toHaveTextContent("In Transit");
  });

  it("retains Customs milestone defensively if currentStatus is CUSTOMS even if isCrossBorder is false", () => {
    render(
      <CarrierMilestoneMiniTracker
        currentStatus={OrderStatus.CUSTOMS}
        isCrossBorder={false}
      />
    );

    expect(screen.getByText("Customs")).toBeInTheDocument();
    const currentStep = screen.getByRole("generic", { current: "step" });
    expect(currentStep).toHaveTextContent("Customs");
  });

  it("marks all steps as completed when status is COMPLETED", () => {
    render(
      <CarrierMilestoneMiniTracker
        currentStatus={OrderStatus.COMPLETED}
        isCrossBorder={false}
      />
    );

    expect(screen.getByText("Picked Up")).toBeInTheDocument();
    expect(screen.getByText("In Transit")).toBeInTheDocument();
    expect(screen.getByText("Delivered")).toBeInTheDocument();
    expect(screen.queryByRole("generic", { current: "step" })).not.toBeInTheDocument();
  });

  it("renders compact cancelled badge when currentStatus is CANCELLED", () => {
    render(
      <CarrierMilestoneMiniTracker
        currentStatus={OrderStatus.CANCELLED}
      />
    );

    expect(screen.getByText("Shipment Cancelled")).toBeInTheDocument();
  });
});
