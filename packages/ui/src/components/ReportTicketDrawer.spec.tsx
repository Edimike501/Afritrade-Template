import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { TICKET_REASONS } from "@afritrade/shared";
import { ReportTicketDrawer } from "./ReportTicketDrawer";

describe("ReportTicketDrawer component", () => {
  it("validates minimum 10 character description and submits ticket reason, description, and optional mediaAssetId", () => {
    const handleSubmit = jest.fn();
    const handleClose = jest.fn();

    render(
      <ReportTicketDrawer
        isOpen={true}
        onClose={handleClose}
        targetType="Product"
        targetLabel="Raw Cashew Nuts 50MT Lot"
        uploadedMediaAssetId="00000000-0000-0000-0000-000000000099"
        onSubmit={handleSubmit}
      />,
    );

    expect(
      screen.getByText(/Report Product/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Raw Cashew Nuts 50MT Lot/i),
    ).toBeInTheDocument();

    // Attempt to submit with < 10 chars description
    const descriptionInput = screen.getByLabelText(/Description/i);
    fireEvent.change(descriptionInput, { target: { value: "Too short" } });

    const submitBtn = screen.getByRole("button", { name: /Submit Report/i });
    fireEvent.click(submitBtn);

    expect(handleSubmit).not.toHaveBeenCalled();
    expect(
      screen.getByText(/at least 10 characters/i),
    ).toBeInTheDocument();

    // Select a reason from the dropdown
    const reasonTrigger = screen.getByRole("combobox");
    fireEvent.click(reasonTrigger);
    fireEvent.click(screen.getByText(/Suspected Fraud/i));

    // Provide valid description >= 10 chars
    fireEvent.change(descriptionInput, {
      target: {
        value: "Seller requested off-platform wire transfer to an unverified account.",
      },
    });

    fireEvent.click(submitBtn);
    expect(handleSubmit).toHaveBeenCalledTimes(1);
    expect(handleSubmit).toHaveBeenCalledWith({
      reason: TICKET_REASONS.SUSPECTED_FRAUD,
      description:
        "Seller requested off-platform wire transfer to an unverified account.",
      mediaAssetId: "00000000-0000-0000-0000-000000000099",
    });
  });

  it("invokes onUploadEvidence callback when an evidence file is selected", () => {
    const handleUploadEvidence = jest.fn();
    const { baseElement } = render(
      <ReportTicketDrawer
        isOpen={true}
        onClose={jest.fn()}
        targetType="Order"
        onSubmit={jest.fn()}
        onUploadEvidence={handleUploadEvidence}
      />,
    );

    const fileInput = baseElement.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    expect(fileInput).toBeInTheDocument();

    const evidenceFile = new File(["png-data"], "screenshot.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [evidenceFile] } });
    expect(handleUploadEvidence).toHaveBeenCalledWith(evidenceFile);
  });
});
