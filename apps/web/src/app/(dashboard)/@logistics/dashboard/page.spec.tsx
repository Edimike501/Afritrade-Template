import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import LogisticsDashboardPage from "./page";

const mockRespondMutateAsync = jest.fn();

jest.mock("@/components/ProfileModal", () => ({
  ProfileModal: () => null,
}));

jest.mock("@afritrade/ui", () => {
  const actual = jest.requireActual("@afritrade/ui");
  return {
    ...actual,
    RequireRole: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useAuth: () => ({
      user: {
        id: "user-log-1",
        email: "dispatch@sahelfleets.ng",
        fullName: "Ibrahim Musa",
        role: "LOGISTICS",
        countryCode: "NG",
      },
      loading: false,
    }),
  };
});

jest.mock("@afritrade/hooks", () => {
  const actual = jest.requireActual("@afritrade/hooks");
  return {
    ...actual,
    useDashboardSummary: () => ({
      data: {
        role: "LOGISTICS",
        kybStatus: "APPROVED",
        activeCorridors: 2,
        totalFleetVehicles: 12,
        assignedShipments: 3,
        inTransitShipments: 2,
        deliveredShipments: 18,
        recentShipments: [],
      },
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    }),
    useMyLogisticsProfile: () => ({
      data: {
        id: "prov-1",
        businessProfileId: "bp-log-1",
        name: "Sahel Trans-Corridor Logistics Ltd",
        contactEmail: "dispatch@sahelfleets.ng",
        contactPhone: "+2348091112222",
        notes: "ECOWAS bonded heavy-haulage carrier",
        isAdminCurated: false,
        isActive: true,
        businessProfile: {
          id: "bp-log-1",
          userId: "user-log-1",
          businessName: "Sahel Trans-Corridor Logistics Ltd",
          kybStatus: "APPROVED",
        },
        corridors: [
          {
            id: "corr-1",
            providerId: "prov-1",
            originCountryId: "c-ng",
            destinationCountryId: "c-gh",
            isActive: true,
            origin: { id: "c-ng", isoCode: "NG", name: "Nigeria" },
            destination: { id: "c-gh", isoCode: "GH", name: "Ghana" },
          },
          {
            id: "corr-2",
            providerId: "prov-1",
            originCountryId: "c-gh",
            destinationCountryId: "c-ng",
            isActive: true,
            origin: { id: "c-gh", isoCode: "GH", name: "Ghana" },
            destination: { id: "c-ng", isoCode: "NG", name: "Nigeria" },
          },
        ],
        fleet: [
          {
            id: "fleet-1",
            providerId: "prov-1",
            vehicleTypeId: "vt-flatbed",
            quantity: 8,
            maxPayloadKg: 30000,
            vehicleType: {
              id: "vt-flatbed",
              code: "FLATBED_40FT",
              label: "40ft Flatbed Trailer",
              isActive: true,
              sortOrder: 1,
            },
          },
          {
            id: "fleet-2",
            providerId: "prov-1",
            vehicleTypeId: "vt-reefer",
            quantity: 4,
            maxPayloadKg: 20000,
            vehicleType: {
              id: "vt-reefer",
              code: "REEFER_20FT",
              label: "20ft Refrigerated Truck",
              isActive: true,
              sortOrder: 2,
            },
          },
        ],
      },
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    }),
    useMyBusinessProfile: () => ({
      data: {
        id: "bp-log-1",
        userId: "user-log-1",
        businessName: "Sahel Trans-Corridor Logistics Ltd",
        countryId: "c-ng",
        countryCode: "NG",
        contactPhone: "+2348091112222",
        kybStatus: "APPROVED",
        kybRejectReason: null,
      },
      isLoading: false,
      error: null,
    }),
    useMyLogisticsShipments: () => ({
      data: [
        {
          id: "ship-pending-1",
          orderId: "ord-1001",
          providerId: "prov-1",
          status: "LOGISTICS_ASSIGNED",
          assignmentDueAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-11-22T10:00:00.000Z",
          assignments: [
            {
              id: "assign-1",
              shipmentId: "ship-pending-1",
              providerId: "prov-1",
              assignedById: "sup-1",
              assignedByRole: "SUPPLIER",
              wasSuggested: true,
              corridorMatched: true,
              matchScore: 95,
              status: "ACTIVE",
              createdAt: "2026-11-22T10:00:00.000Z",
            },
          ],
          order: {
            id: "ord-1001",
            buyerId: "buyer-1",
            sellerId: "seller-1",
            status: "LOGISTICS_ASSIGNED",
            totalAmount: "45000.00",
            buyer: {
              id: "buyer-1",
              fullName: "Tema Harbor Imports",
              country: { id: "c-gh", isoCode: "GH", name: "Ghana" },
            },
            seller: {
              id: "seller-1",
              userId: "sup-1",
              businessName: "Kano Agro Processing Ltd",
              country: { id: "c-ng", isoCode: "NG", name: "Nigeria" },
            },
            items: [
              {
                id: "item-1",
                productId: "prod-1",
                quantity: 120,
                unitPrice: "375.00",
                product: { id: "prod-1", name: "Raw Cashew Nuts (KOR 48+)" },
              },
            ],
          },
        },
        {
          id: "ship-transit-2",
          orderId: "ord-1002",
          providerId: "prov-1",
          status: "IN_TRANSIT",
          updatedAt: "2026-11-21T14:00:00.000Z",
          assignments: [
            {
              id: "assign-2",
              shipmentId: "ship-transit-2",
              providerId: "prov-1",
              assignedById: "sup-1",
              assignedByRole: "SUPPLIER",
              wasSuggested: true,
              corridorMatched: true,
              matchScore: 90,
              status: "ACCEPTED",
              createdAt: "2026-11-20T09:00:00.000Z",
            },
          ],
          order: {
            id: "ord-1002",
            buyerId: "buyer-2",
            sellerId: "seller-1",
            status: "IN_TRANSIT",
            totalAmount: "18000.00",
            requirement: {
              id: "req-1",
              title: "Bulk Sesame Seeds Export Lot",
              quantity: 40,
              destinationCity: "Accra",
              destinationCountry: { id: "c-gh", isoCode: "GH", name: "Ghana" },
              unit: {
                id: "u-mt",
                code: "MT",
                label: "Metric Tonnes",
                isActive: true,
                sortOrder: 1,
              },
            },
            seller: {
              id: "seller-1",
              userId: "sup-1",
              businessName: "Kano Agro Processing Ltd",
              country: { id: "c-ng", isoCode: "NG", name: "Nigeria" },
            },
          },
        },
      ],
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    }),
    useRespondLogisticsAssignment: () => ({
      mutateAsync: mockRespondMutateAsync,
      isPending: false,
    }),
  };
});

describe("LogisticsDashboardPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders 4 KPI cards, pending assignment action queue, and active corridors & fleet snapshot", async () => {
    render(<LogisticsDashboardPage />);

    // Header and Carrier Name
    expect(
      screen.getByText(/Sahel Trans-Corridor Logistics Ltd/i),
    ).toBeInTheDocument();

    // 4 KPI Cards
    expect(screen.getByText(/Assigned Shipments/i)).toBeInTheDocument();
    expect(screen.getByText(/Active Transit & Customs/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Active Corridors & Fleet Capacity/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/KYB & Carrier Verification/i),
    ).toBeInTheDocument();

    // Aggregate payload capacity: (8 * 30,000) + (4 * 20,000) = 320,000 kg
    expect(screen.getAllByText(/320,000 kg/i).length).toBeGreaterThan(0);

    // Pending Assignment Action Queue
    expect(
      screen.getByText(/Pending Assignment Action Queue/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Raw Cashew Nuts \(KOR 48\+\)/i),
    ).toBeInTheDocument();

    const acceptBtn = screen.getByRole("button", {
      name: /Accept Assignment/i,
    });
    expect(acceptBtn).toBeInTheDocument();

    mockRespondMutateAsync.mockResolvedValueOnce({
      shipmentId: "ship-pending-1",
      providerId: "prov-1",
    });

    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(mockRespondMutateAsync).toHaveBeenCalledWith({
        shipmentId: "ship-pending-1",
        input: { decision: "ACCEPTED" },
      });
    });

    // Active Corridors & Fleet Snapshot
    expect(screen.getByText(/40ft Flatbed Trailer/i)).toBeInTheDocument();
    expect(screen.getByText(/20ft Refrigerated Truck/i)).toBeInTheDocument();
  });
});
