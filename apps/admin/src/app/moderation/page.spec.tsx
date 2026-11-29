import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  MediaModerationStatus,
  RequirementStatus,
  TrustLevel,
  type MediaAssetDto,
  type RequirementDto,
} from "@afritrade/shared";
import AdminModerationPage from "./page";

const mockModerateRequirementMutateAsync = jest.fn();
const mockModerateMediaMutateAsync = jest.fn();
const mockRefetchRequirements = jest.fn();

const mockPendingRequirements: RequirementDto[] = [
  {
    id: "req-11111111-1111-4111-8111-111111111111",
    buyerId: "buyer-22222222-2222-4222-8222-222222222222",
    buyerDisplayName: "Lagos Agro Imports Ltd",
    buyerTrustLevel: TrustLevel.NEW,
    title: "500 Metric Tonnes Grade-A Raw Cashew Nuts",
    description:
      "Seeking sun-dried raw cashew nuts (KOR 48+) packed in 80kg jute bags for immediate delivery to Apapa port.",
    category: {
      id: "cat-33333333-3333-4333-8333-333333333333",
      slug: "agriculture",
      name: "Agricultural Commodities",
    },
    quantity: 500,
    unit: {
      id: "unit-44444444-4444-4444-8444-444444444444",
      code: "TONNE",
      label: "Metric Tonne",
    },
    isRecurring: true,
    destinationCountry: {
      id: "country-55555555-5555-4555-8555-555555555555",
      isoCode: "NG",
      name: "Nigeria",
    },
    destinationCity: "Lagos",
    deliveryPort: "Apapa Port",
    targetBudget: {
      amountMinor: 75000000,
      currency: "USD",
    },
    status: RequirementStatus.PENDING_REVIEW,
    rejectReason: null,
    expiresAt: "2026-12-25T00:00:00.000Z",
    renewedAt: null,
    renewalCount: 0,
    bidCount: 0,
    images: [
      {
        id: "img-66666666-6666-4666-8666-666666666666",
        ownerId: "buyer-22222222-2222-4222-8222-222222222222",
        objectKey: "requirements/cashew-sample.jpg",
        url: "https://cdn.afritrade.example/cashew-sample.jpg",
        mimeType: "image/jpeg",
        fileSizeBytes: 245760,
        width: 1200,
        height: 800,
        sortOrder: 0,
        moderationStatus: MediaModerationStatus.PENDING,
        rejectReason: null,
        productId: null,
        requirementId: "req-11111111-1111-4111-8111-111111111111",
        bidId: null,
        createdAt: "2026-11-22T10:00:00.000Z",
      },
    ],
    createdAt: "2026-11-22T10:00:00.000Z",
    updatedAt: "2026-11-22T10:00:00.000Z",
  },
];

const mockLookupAsset: MediaAssetDto = {
  id: "asset-77777777-7777-4777-8777-777777777777",
  ownerId: "supplier-88888888-8888-4888-8888-888888888888",
  objectKey: "catalog/shea-butter-lot.webp",
  url: "https://cdn.afritrade.example/shea-butter-lot.webp",
  mimeType: "image/webp",
  fileSizeBytes: 512000,
  width: 1600,
  height: 1200,
  sortOrder: 0,
  moderationStatus: MediaModerationStatus.PENDING,
  rejectReason: null,
  productId: "prod-99999999-9999-4999-8999-999999999999",
  requirementId: null,
  bidId: null,
  createdAt: "2026-11-22T11:30:00.000Z",
};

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
  useAdminPendingRequirements: jest.fn(() => ({
    data: {
      items: mockPendingRequirements,
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    },
    isLoading: false,
    refetch: mockRefetchRequirements,
  })),
  useModerateRequirement: jest.fn(() => ({
    mutateAsync: mockModerateRequirementMutateAsync,
    isPending: false,
  })),
  useMediaAsset: jest.fn((id: string) => ({
    data: id ? mockLookupAsset : undefined,
    isLoading: false,
    error: null,
  })),
  useModerateMedia: jest.fn(() => ({
    mutateAsync: mockModerateMediaMutateAsync,
    isPending: false,
  })),
}));

describe("AdminModerationPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockModerateRequirementMutateAsync.mockResolvedValue({
      ...mockPendingRequirements[0],
      status: RequirementStatus.OPEN,
    });
    mockModerateMediaMutateAsync.mockResolvedValue({
      ...mockPendingRequirements[0]!.images[0],
      moderationStatus: MediaModerationStatus.APPROVED,
    });
  });

  it("renders pending trade requirements with buyer trust badge, category, budget, and attached media", () => {
    render(<AdminModerationPage />);

    expect(
      screen.getByText("500 Metric Tonnes Grade-A Raw Cashew Nuts"),
    ).toBeInTheDocument();
    expect(screen.getByText("Lagos Agro Imports Ltd")).toBeInTheDocument();
    expect(screen.getByText("NEW")).toBeInTheDocument();
    expect(screen.getByText("Agricultural Commodities")).toBeInTheDocument();
    expect(screen.getByText(/Lagos, Nigeria/i)).toBeInTheDocument();
  });

  it("approves a pending trade requirement via useModerateRequirement", async () => {
    render(<AdminModerationPage />);

    const approveBtn = screen.getByRole("button", {
      name: /Approve Requirement/i,
    });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(mockModerateRequirementMutateAsync).toHaveBeenCalledWith({
        id: "req-11111111-1111-4111-8111-111111111111",
        input: { decision: "APPROVED" },
      });
    });
  });

  it("validates rejectReason and rejects a pending trade requirement via useModerateRequirement", async () => {
    render(<AdminModerationPage />);

    const openRejectBtn = screen.getByRole("button", {
      name: /Reject Requirement/i,
    });
    fireEvent.click(openRejectBtn);

    const confirmRejectBtn = screen.getByRole("button", {
      name: /Confirm Rejection/i,
    });

    // Submitting with empty reason should show validation error and not call mutation
    fireEvent.click(confirmRejectBtn);
    expect(mockModerateRequirementMutateAsync).not.toHaveBeenCalled();

    const reasonInput = screen.getByPlaceholderText(
      /Specify why this requirement cannot be published/i,
    );
    fireEvent.change(reasonInput, {
      target: {
        value: "Missing quality grade specifications and port delivery schedule.",
      },
    });

    fireEvent.click(confirmRejectBtn);

    await waitFor(() => {
      expect(mockModerateRequirementMutateAsync).toHaveBeenCalledWith({
        id: "req-11111111-1111-4111-8111-111111111111",
        input: {
          decision: "REJECTED",
          rejectReason:
            "Missing quality grade specifications and port delivery schedule.",
        },
      });
    });
  });

  it("moderates attached media assets and supports direct media lookup moderation", async () => {
    render(<AdminModerationPage />);

    // Approve attached requirement image directly
    const approveMediaBtn = screen.getByRole("button", {
      name: /Approve Image/i,
    });
    fireEvent.click(approveMediaBtn);

    await waitFor(() => {
      expect(mockModerateMediaMutateAsync).toHaveBeenCalledWith({
        id: "img-66666666-6666-4666-8666-666666666666",
        input: { status: MediaModerationStatus.APPROVED },
      });
    });

    // Switch to Direct Media Asset Moderation tab
    const mediaTabBtn = screen.getByRole("button", {
      name: /Direct Media Asset Lookup/i,
    });
    fireEvent.click(mediaTabBtn);

    const assetIdInput = screen.getByPlaceholderText(
      /Enter MediaAsset UUID/i,
    );
    fireEvent.change(assetIdInput, {
      target: { value: "asset-77777777-7777-4777-8777-777777777777" },
    });

    const rejectReasonInput = screen.getByPlaceholderText(
      /Required if rejecting media asset/i,
    );
    fireEvent.change(rejectReasonInput, {
      target: { value: "Watermarked external stock photo is not permitted." },
    });

    const rejectAssetBtn = screen.getByRole("button", {
      name: /Reject Media Asset/i,
    });
    fireEvent.click(rejectAssetBtn);

    await waitFor(() => {
      expect(mockModerateMediaMutateAsync).toHaveBeenCalledWith({
        id: "asset-77777777-7777-4777-8777-777777777777",
        input: {
          status: MediaModerationStatus.REJECTED,
          rejectReason: "Watermarked external stock photo is not permitted.",
        },
      });
    });
  });
});
