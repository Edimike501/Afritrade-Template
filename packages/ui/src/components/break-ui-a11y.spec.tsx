import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  BidStatus,
  KybStatus,
  MediaModerationStatus,
  NOTIFICATION_TYPES,
  Role,
  formatMinorMoney,
  type AdminDashboardDto,
  type BuyerDashboardDto,
  type LogisticsDashboardDto,
  type NotificationDto,
  type SupplierDashboardDto,
} from "@afritrade/shared";
import { BidComparisonCard } from "./BidComparisonCard";
import { CategoryBadge } from "./CategoryBadge";
import { ContactUnlockGate } from "./ContactUnlockGate";
import { DashboardView } from "./DashboardView";
import { FairUseBanner } from "./FairUseBanner";
import { ImageUploader } from "./ImageUploader";
import { NotificationBell } from "./NotificationBell";
import { ReportTicketDrawer } from "./ReportTicketDrawer";

jest.mock("@afritrade/hooks", () => ({
  useDashboardSummary: jest.fn(() => ({
    data: undefined,
    isLoading: false,
    error: null,
  })),
}));

describe("Phase 5 Step 5.3 — Pre-Ship break-ui Stress Test & WCAG 2.2 AA Audit", () => {
  const UNSPACED_180 = "A".repeat(180);
  const LONG_EMAIL =
    "super-long-exporter-email-address-without-spaces@afritrade-continental-logistics-corridor.africa";
  const DIACRITIC_NAME =
    "Ọláwálé Àkàndé — Ɓaɓa Ɗanƙo & Sọ́lá Agro-Commodities (ɛɔ) Ltd";
  const FUTURE_ISO = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const EXPIRED_ISO = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  describe("1. Pathological 180-char unspaced strings, special characters & large numbers (break-ui)", () => {
    it("ContactUnlockGate handles 180-char unspaced names, emails, addresses, and Pan-African diacritics without layout blowout", () => {
      const { rerender } = render(
        <ContactUnlockGate
          displayName={UNSPACED_180}
          subtitle={DIACRITIC_NAME}
          isSubscribed={true}
          canUnlock={true}
          remainingQuota={9999}
        />,
      );

      const lockedHeading = screen.getByText(UNSPACED_180);
      expect(lockedHeading).toHaveClass("truncate");
      expect(screen.getByText(DIACRITIC_NAME)).toBeInTheDocument();

      rerender(
        <ContactUnlockGate
          displayName={DIACRITIC_NAME}
          subtitle={UNSPACED_180}
          isUnlocked={true}
          unlockedContact={{
            targetUserId: "00000000-0000-0000-0000-000000000001",
            fullName: DIACRITIC_NAME,
            businessName: UNSPACED_180,
            email: LONG_EMAIL,
            businessEmail: `${UNSPACED_180}@corridor.africa`,
            phone: "+2348000000000",
            contactPhone: "+233240000000",
            businessAddress: UNSPACED_180,
            alreadyUnlocked: true,
            dailyUnlocksUsed: 15,
            dailyUnlockBlockAt: 20,
            remainingQuota: 85,
          }}
        />,
      );

      expect(screen.getByText(LONG_EMAIL)).toHaveClass("break-words");
      expect(screen.getAllByText(UNSPACED_180).length).toBeGreaterThanOrEqual(2);
    });

    it("BidComparisonCard handles 180-char supplier names/notes, large money (999,999,999.99), 0 vs 5 images, and expired validUntil", () => {
      const largeMoney = formatMinorMoney(99999999999, "USD"); // USD 999,999,999.99
      const fiveImages = Array.from({ length: 5 }, (_, idx) => ({
        id: `00000000-0000-0000-0000-00000000000${idx + 1}`,
        ownerId: "00000000-0000-0000-0000-000000000099",
        objectKey: `bids/${UNSPACED_180}-${idx}.jpg`,
        url: `https://media.afritrade.test/bid-${idx}.jpg`,
        mimeType: "image/jpeg" as const,
        fileSizeBytes: 250000,
        sortOrder: idx,
        moderationStatus: MediaModerationStatus.APPROVED,
        createdAt: new Date().toISOString(),
      }));

      const { rerender } = render(
        <BidComparisonCard
          id="bid-extreme"
          supplierName={UNSPACED_180}
          unitPrice={largeMoney}
          quantity={999999}
          measureUnitLabel="MT"
          total={largeMoney}
          leadTimeDays={120}
          validUntil={FUTURE_ISO}
          status={BidStatus.SUBMITTED}
          note={UNSPACED_180}
          images={fiveImages}
          onAccept={jest.fn()}
          onReject={jest.fn()}
        />,
      );

      const noteParagraph = screen.getByText(UNSPACED_180, { selector: "p" });
      expect(noteParagraph).toHaveClass("break-words");
      expect(screen.getAllByText(/999,999,999\.99/).length).toBe(2);
      expect(screen.getAllByRole("img")).toHaveLength(5);

      // Re-render with 0 images and expired validUntil timestamp
      rerender(
        <BidComparisonCard
          id="bid-expired"
          supplierName={DIACRITIC_NAME}
          unitPrice={largeMoney}
          quantity={1}
          total={largeMoney}
          leadTimeDays={7}
          validUntil={EXPIRED_ISO}
          status={BidStatus.SUBMITTED}
          images={[]}
          onAccept={jest.fn()}
          onReject={jest.fn()}
        />,
      );

      expect(screen.getByText(/Valid: Expired/i)).toBeInTheDocument();
      // Expired submitted bids must not render action buttons
      expect(
        screen.queryByRole("button", { name: /Accept Bid/i }),
      ).not.toBeInTheDocument();
    });

    it("CategoryBadge, FairUseBanner, and ImageUploader handle 180-char strings and boundary counts (0 vs 5 images, 20/20 daily cap)", () => {
      render(
        <div>
          <CategoryBadge
            category={{ id: "c1", slug: "cat", name: UNSPACED_180 }}
            measureUnit={{ code: "MT", name: "Metric Tonne", symbol: "MT" }}
          />
          <FairUseBanner
            dailyUnlocksUsed={20}
            dailyUnlockBlockAt={20}
            remainingQuota={0}
          />
          <ImageUploader
            images={Array.from({ length: 5 }, (_, idx) => ({
              id: `img-${idx}`,
              objectKey: `${UNSPACED_180}-${idx}.webp`,
              moderationStatus:
                idx === 4
                  ? MediaModerationStatus.REJECTED
                  : MediaModerationStatus.APPROVED,
              rejectReason: idx === 4 ? UNSPACED_180 : null,
            }))}
            maxImages={5}
            onUploadFile={jest.fn()}
          />
        </div>,
      );

      const categorySpan = screen.getByText(UNSPACED_180, { selector: "span" });
      expect(categorySpan).toHaveClass("truncate");
      expect(screen.getByText(/20 \/ 20 today/i)).toBeInTheDocument();
      expect(screen.getByText(/5 \/ 5 images/i)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Select Images/i }),
      ).toBeDisabled();
    });
  });

  describe("2. WCAG 2.2 AA Keyboard & ARIA Semantics", () => {
    it("NotificationBell toggles aria-expanded, declares aria-haspopup='dialog', includes unread count in aria-label, and closes on Escape key", () => {
      const notifications: NotificationDto[] = [
        {
          id: "00000000-0000-0000-0000-000000000201",
          userId: "00000000-0000-0000-0000-000000000001",
          type: NOTIFICATION_TYPES.BID_RECEIVED,
          title: UNSPACED_180,
          body: LONG_EMAIL,
          payload: null,
          readAt: null,
          createdAt: new Date().toISOString(),
        },
      ];

      render(
        <NotificationBell
          notifications={notifications}
          unreadCount={3}
          onMarkRead={jest.fn()}
          onMarkAllRead={jest.fn()}
        />,
      );

      const trigger = screen.getByRole("button", {
        name: "Notifications (3 unread)",
      });
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(trigger).toHaveAttribute("aria-haspopup", "dialog");

      // Open popover
      fireEvent.click(trigger);
      expect(trigger).toHaveAttribute("aria-expanded", "true");
      const dialog = screen.getByRole("dialog", {
        name: /Notifications panel/i,
      });
      expect(dialog).toBeInTheDocument();
      expect(screen.getByText(LONG_EMAIL)).toHaveClass("break-words");

      // Press Escape key -> popover closes and aria-expanded resets to false
      fireEvent.keyDown(document, { key: "Escape" });
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(
        screen.queryByRole("dialog", { name: /Notifications panel/i }),
      ).not.toBeInTheDocument();
    });

    it("FairUseBanner uses role='status' for warning and role='alert' for blocked", () => {
      const { rerender } = render(
        <FairUseBanner
          variant="warning"
          fairUseWarning="Approaching daily fair-use threshold."
          dailyUnlocksUsed={15}
          dailyUnlockBlockAt={20}
        />,
      );

      expect(screen.getByRole("status")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      rerender(
        <FairUseBanner
          variant="blocked"
          dailyUnlocksUsed={20}
          dailyUnlockBlockAt={20}
        />,
      );

      expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    it("ContactUnlockGate hides blurred dummy placeholders from assistive technology with aria-hidden='true'", () => {
      render(
        <ContactUnlockGate
          displayName="Accra Cocoa Exporters"
          isSubscribed={true}
          canUnlock={true}
        />,
      );

      const hiddenPreview = screen.getByTestId("masked-contact-preview");
      expect(hiddenPreview).toHaveAttribute("aria-hidden", "true");
      expect(hiddenPreview).toHaveTextContent("trade-desk@hidden.africa");
    });

    it("BidComparisonCard action buttons include supplierName in aria-label and enforce minimum 44px touch-target height", () => {
      render(
        <BidComparisonCard
          id="bid-a11y"
          supplierName="Kumasi Gold Coast Trade"
          unitPrice={{ amountMinor: 50000, currency: "GHS" }}
          quantity={10}
          total={{ amountMinor: 500000, currency: "GHS" }}
          leadTimeDays={5}
          validUntil={FUTURE_ISO}
          status={BidStatus.SUBMITTED}
          onAccept={jest.fn()}
          onReject={jest.fn()}
          onWithdraw={jest.fn()}
        />,
      );

      const acceptBtn = screen.getByRole("button", {
        name: /Accept Bid from Kumasi Gold Coast Trade/i,
      });
      const rejectBtn = screen.getByRole("button", {
        name: /Reject Bid from Kumasi Gold Coast Trade/i,
      });
      const withdrawBtn = screen.getByRole("button", {
        name: /Withdraw Bid from Kumasi Gold Coast Trade/i,
      });

      expect(acceptBtn).toHaveClass("min-h-11");
      expect(rejectBtn).toHaveClass("min-h-11");
      expect(withdrawBtn).toHaveClass("min-h-11");
    });

    it("ReportTicketDrawer associates labels, sets aria-invalid on description error, and announces validation errors via role='alert'", () => {
      render(
        <ReportTicketDrawer
          isOpen={true}
          onClose={jest.fn()}
          targetType="Requirement"
          targetLabel={UNSPACED_180}
          onSubmit={jest.fn()}
        />,
      );

      const reasonControl = screen.getByLabelText(/Report Reason/i);
      const descriptionControl = screen.getByLabelText(/Description of Issue/i);
      expect(reasonControl).toBeInTheDocument();
      expect(descriptionControl).toBeInTheDocument();
      expect(descriptionControl).toHaveAttribute("aria-invalid", "false");

      // Submit with short description (< 10 chars)
      fireEvent.change(descriptionControl, { target: { value: "short" } });
      fireEvent.click(screen.getByRole("button", { name: /Submit Report/i }));

      expect(descriptionControl).toHaveAttribute("aria-invalid", "true");
      const alertNode = screen.getByRole("alert");
      expect(alertNode).toHaveTextContent(/at least 10 characters/i);
    });
  });

  describe("3. DashboardView 4-Role Completeness (BUYER, SUPPLIER, LOGISTICS, ADMIN)", () => {
    it("renders BUYER, SUPPLIER, LOGISTICS, and ADMIN dashboard summaries cleanly without fallthrough", () => {
      const buyerSummary: BuyerDashboardDto = {
        role: "BUYER",
        totalOrders: 12,
        activeOrders: 3,
        deliveredOrders: 9,
        spendByCurrency: [{ currency: "NGN", total: "1450000.00" }],
      };

      const supplierSummary: SupplierDashboardDto = {
        role: "SUPPLIER",
        kybStatus: KybStatus.APPROVED,
        activeProducts: 8,
        incomingOrders: 4,
        revenueByCurrency: [{ currency: "GHS", total: "89000.00" }],
      };

      const logisticsSummary: LogisticsDashboardDto = {
        role: "LOGISTICS",
        kybStatus: KybStatus.APPROVED,
        activeCorridors: 6,
        totalFleetVehicles: 18,
        assignedShipments: 11,
        inTransitShipments: 7,
        deliveredShipments: 42,
      };

      const adminSummary: AdminDashboardDto = {
        role: "ADMIN",
        usersByRole: {
          [Role.BUYER]: 40,
          [Role.SUPPLIER]: 25,
          [Role.LOGISTICS]: 10,
        },
        pendingKyb: 3,
        activeProducts: 64,
        totalOrders: 110,
        ordersByStatus: { PAYMENT_CONFIRMED: 5, DELIVERED: 105 },
        tradeVolumeByCurrency: [{ currency: "USD", total: "520000.00" }],
      };

      const { rerender } = render(<DashboardView summary={buyerSummary} />);
      expect(screen.getByText("Settled Spend")).toBeInTheDocument();

      rerender(<DashboardView summary={supplierSummary} />);
      expect(screen.getByText("Active Product Lots")).toBeInTheDocument();

      rerender(<DashboardView summary={logisticsSummary} />);
      expect(screen.getByText("Active Corridors")).toBeInTheDocument();
      expect(screen.getByText("Total Fleet Vehicles")).toBeInTheDocument();
      expect(screen.getByText("Assigned Shipments")).toBeInTheDocument();
      expect(screen.getByText("In-Transit Shipments")).toBeInTheDocument();
      expect(screen.getByText("Delivered Shipments")).toBeInTheDocument();

      rerender(<DashboardView summary={adminSummary} />);
      expect(screen.getByText("Pending KYB Queue")).toBeInTheDocument();
    });
  });
});
