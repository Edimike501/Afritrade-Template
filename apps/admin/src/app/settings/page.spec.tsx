import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { PlatformSettingDto } from "@afritrade/shared";
import AdminSettingsPage from "./page";

const mockUpdateSettingMutateAsync = jest.fn();
const mockRefetchSettings = jest.fn();

const mockAdminSettings: PlatformSettingDto[] = [
  {
    id: "setting-11111111-1111-4111-8111-111111111111",
    key: "bids.validity_days",
    valueJson: 5,
    description:
      "Number of days a submitted supplier bid remains valid before expiring.",
    updatedById: "admin-11111111-1111-4111-8111-111111111111",
    updatedAt: "2026-11-22T10:00:00.000Z",
  },
  {
    id: "setting-22222222-2222-4222-8222-222222222222",
    key: "logistics.assignment_window_hours",
    valueJson: 48,
    description:
      "Hours allowed for a seller to assign a logistics provider before admin intervention.",
    updatedById: "admin-11111111-1111-4111-8111-111111111111",
    updatedAt: "2026-11-22T11:00:00.000Z",
  },
  {
    id: "setting-33333333-3333-4333-8333-333333333333",
    key: "media.max_images_per_post",
    valueJson: 5,
    description:
      "Maximum number of images permitted per product listing, requirement, or bid.",
    updatedById: null,
    updatedAt: "2026-11-22T12:00:00.000Z",
  },
];

jest.mock("@afritrade/ui", () => {
  const actual = jest.requireActual("@afritrade/ui");
  return {
    ...actual,
    RequireAdmin: ({ children }: { children: React.ReactNode }) => (
      <>{children}</>
    ),
  };
});

jest.mock("@afritrade/hooks", () => ({
  useAdminSettings: jest.fn(() => ({
    data: mockAdminSettings,
    isLoading: false,
    error: null,
    refetch: mockRefetchSettings,
  })),
  useUpdateAdminSetting: jest.fn(() => ({
    mutateAsync: mockUpdateSettingMutateAsync,
    isPending: false,
  })),
  ApiError: class ApiError extends Error {},
}));

describe("AdminSettingsPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdateSettingMutateAsync.mockImplementation(async (input) => ({
      ...mockAdminSettings[0],
      key: input.key,
      valueJson: input.valueJson,
      updatedAt: "2026-11-23T00:00:00.000Z",
    }));
  });

  it("renders all platform settings with their keys, descriptions, and current values", () => {
    render(<AdminSettingsPage />);

    expect(screen.getByText("Platform Settings")).toBeInTheDocument();
    expect(screen.getByText("bids.validity_days")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Number of days a submitted supplier bid remains valid before expiring/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("logistics.assignment_window_hours"),
    ).toBeInTheDocument();
    expect(screen.getByText("media.max_images_per_post")).toBeInTheDocument();

    const bidValidityInput = screen.getByLabelText(
      /Value for bids\.validity_days/i,
    ) as HTMLInputElement;
    expect(bidValidityInput.value).toBe("5");
  });

  it("validates and submits an updated platform setting via useUpdateAdminSetting", async () => {
    render(<AdminSettingsPage />);

    const bidValidityInput = screen.getByLabelText(
      /Value for bids\.validity_days/i,
    );
    fireEvent.change(bidValidityInput, { target: { value: "7" } });

    const saveBtn = screen.getByRole("button", {
      name: /Save Setting bids\.validity_days/i,
    });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockUpdateSettingMutateAsync).toHaveBeenCalledWith({
        key: "bids.validity_days",
        valueJson: 7,
      });
    });
  });

  it("blocks invalid out-of-range values with UpdatePlatformSettingSchema validation feedback", async () => {
    render(<AdminSettingsPage />);

    const bidValidityInput = screen.getByLabelText(
      /Value for bids\.validity_days/i,
    );
    fireEvent.change(bidValidityInput, { target: { value: "0" } });

    const saveBtn = screen.getByRole("button", {
      name: /Save Setting bids\.validity_days/i,
    });
    fireEvent.click(saveBtn);

    expect(mockUpdateSettingMutateAsync).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
