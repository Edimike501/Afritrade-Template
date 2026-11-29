"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Package,
  Truck,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Flag,
  Gavel,
  Sparkles,
  Search,
} from "lucide-react";
import {
  Role,
  OrderStatus,
  OrderSource,
  formatMinorMoney,
  multiplyMoney,
  decimalStringToMinor,
  minorToDecimalString,
  type OrderDto,
  type Money,
} from "@afritrade/shared";
import {
  RequireRole,
  Button,
  Card,
  Badge,
  Input,
  OrderStatusBadge,
  OrderTracker,
  ShipmentEventHistory,
  SimulatedBadge,
  ReportTicketDrawer,
  type ReportTicketSubmitPayload,
} from "@afritrade/ui";
import {
  useOrder,
  useUpdateSupplierOrderStatus,
  useOrderLogisticsSuggestions,
  useAssignOrderLogistics,
  usePublicRequirement,
  useCreateTicket,
  useUploadMedia,
  ApiError,
  type RankedLogisticsSuggestionDto,
} from "@afritrade/hooks";
import { buildUploadMediaPayload } from "@/lib/file-to-base64";

type ExtendedOrderDto = OrderDto & {
  requirement?: {
    id: string;
    title?: string;
    quantity?: number;
    unit?: { code?: string; label?: string };
  } | null;
  bid?: {
    id: string;
    quantity?: number;
    unitPrice?: Money | string;
    leadTimeDays?: number;
  } | null;
};

function getTotalFleetPayloadKg(item: RankedLogisticsSuggestionDto): number {
  const fleet = item.provider.fleet ?? [];
  return fleet.reduce(
    (sum, entry) => sum + entry.quantity * entry.maxPayloadKg,
    0,
  );
}

export default function SupplierOrderDetailPage() {
  const params = useParams();
  const id = params?.id as string;

  const { data: rawOrder, isLoading, error } = useOrder(id, {
    refetchInterval: 5000,
  });
  const order = rawOrder as ExtendedOrderDto | undefined;
  const { data: linkedRequirement } = usePublicRequirement(
    order?.requirementId ?? "",
  );

  const canManageFulfilmentAndLogistics = Boolean(
    order &&
      (order.status === OrderStatus.PAYMENT_CONFIRMED ||
        order.status === OrderStatus.PREPARING ||
        order.status === OrderStatus.READY_FOR_PICKUP),
  );

  const { data: suggestions, isLoading: suggestionsLoading } =
    useOrderLogisticsSuggestions(
      canManageFulfilmentAndLogistics && order ? order.id : "",
    );

  const updateStatusMutation = useUpdateSupplierOrderStatus();
  const assignLogisticsMutation = useAssignOrderLogistics();
  const createTicketMutation = useCreateTicket();
  const uploadMediaMutation = useUploadMedia();

  const [carrierSearch, setCarrierSearch] = useState("");
  const [assigningProviderId, setAssigningProviderId] = useState<string | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [uploadedEvidenceId, setUploadedEvidenceId] = useState<
    string | undefined
  >(undefined);

  const filteredEligibleProviders = useMemo(() => {
    const list = suggestions?.others ?? [];
    if (!carrierSearch.trim()) return list;
    const q = carrierSearch.toLowerCase().trim();
    return list.filter(
      (item) =>
        item.provider.name.toLowerCase().includes(q) ||
        (item.provider.businessProfile?.businessName ?? "")
          .toLowerCase()
          .includes(q),
    );
  }, [suggestions?.others, carrierSearch]);

  async function handleUpdateOrderStatus(
    nextStatus: OrderStatus.PREPARING | OrderStatus.READY_FOR_PICKUP,
  ) {
    if (!order) return;
    setActionError(null);
    setActionSuccess(null);

    try {
      await updateStatusMutation.mutateAsync({
        orderId: order.id,
        input: { status: nextStatus },
      });
      setActionSuccess(`Order status updated to ${nextStatus}.`);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError("Unable to update order fulfilment status.");
      }
    }
  }

  async function handleAssignProvider(
    providerId: string,
    wasSuggested: boolean,
  ) {
    if (!order) return;
    setAssigningProviderId(providerId);
    setActionError(null);
    setActionSuccess(null);

    try {
      await assignLogisticsMutation.mutateAsync({
        orderId: order.id,
        input: {
          providerId,
          wasSuggested,
        },
      });
      setActionSuccess(
        "Logistics carrier assigned. The carrier has been notified to accept the shipment.",
      );
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError("Unable to assign logistics carrier.");
      }
    } finally {
      setAssigningProviderId(null);
    }
  }

  async function handleUploadEvidence(file: File): Promise<string | void> {
    try {
      const payload = await buildUploadMediaPayload(file);
      const asset = await uploadMediaMutation.mutateAsync(payload);
      setUploadedEvidenceId(asset.id);
      return asset.id;
    } catch (err: unknown) {
      if (err instanceof Error) {
        setReportError(err.message);
      }
    }
  }

  async function handleReportSubmit(payload: ReportTicketSubmitPayload) {
    if (!order) return;
    setReportError(null);
    try {
      await createTicketMutation.mutateAsync({
        orderId: order.id,
        reason: payload.reason,
        description: payload.description,
        ...(payload.mediaAssetId ? { mediaAssetId: payload.mediaAssetId } : {}),
      });
      setIsReportOpen(false);
      setUploadedEvidenceId(undefined);
      setActionSuccess("Order issue ticket submitted to Trade Operations.");
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setReportError(err.message);
      } else if (err instanceof Error) {
        setReportError(err.message);
      } else {
        setReportError("Unable to submit order report.");
      }
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="space-y-6 animate-pulse">
          <div className="h-8 w-48 bg-muted rounded"></div>
          <div className="h-44 bg-muted rounded-xl"></div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 h-96 bg-muted rounded-xl"></div>
            <div className="lg:col-span-5 h-96 bg-muted rounded-xl"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <Card className="p-8 text-center max-w-md mx-auto">
          <AlertTriangle size={40} className="mx-auto text-destructive mb-3" />
          <h2 className="font-display font-bold text-lg mb-2">
            Order Not Found
          </h2>
          <p className="text-xs text-muted-foreground mb-6">
            The requested incoming order could not be found or you do not have
            permission to view it.
          </p>
          <Link href="/orders">
            <Button variant="outline" size="sm">
              Back to Incoming Orders
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const items = order.items || [];
  const currency = order.currency || "USD";
  const isBidOrder =
    order.source === OrderSource.BID ||
    items.length === 0 ||
    Boolean(order.requirementId);

  const bidRequirementTitle =
    order.requirement?.title ||
    linkedRequirement?.title ||
    "Accepted Competitive Bid Requirement";
  const bidQuantity =
    order.bid?.quantity ??
    order.requirement?.quantity ??
    linkedRequirement?.quantity ??
    1;
  const bidUnitLabel =
    order.requirement?.unit?.label ?? linkedRequirement?.unit?.label ?? "units";
  const bidUnitPriceDisplay =
    order.bid?.unitPrice && typeof order.bid.unitPrice === "object"
      ? formatMinorMoney(
          order.bid.unitPrice.amountMinor,
          order.bid.unitPrice.currency,
        )
      : typeof order.bid?.unitPrice === "string"
        ? `${currency} ${order.bid.unitPrice}`
        : `${currency} ${minorToDecimalString(
            decimalStringToMinor(order.totalAmount) /
              BigInt(Math.max(1, bidQuantity)),
          )}`;

  const selectionDeadlineAt = suggestions?.assignmentDueAt ?? null;
  const deadlineMs = selectionDeadlineAt
    ? new Date(selectionDeadlineAt).getTime()
    : null;
  const isSelectionExpired =
    deadlineMs !== null && !Number.isNaN(deadlineMs) && deadlineMs <= Date.now();
  const remainingHours =
    deadlineMs !== null && !Number.isNaN(deadlineMs) && deadlineMs > Date.now()
      ? Math.ceil((deadlineMs - Date.now()) / (1000 * 60 * 60))
      : 0;

  return (
    <RequireRole roles={[Role.SUPPLIER, Role.ADMIN]}>
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Navigation Breadcrumb & Report Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline group"
          >
            <ArrowLeft
              size={16}
              className="group-hover:-translate-x-0.5 transition-transform"
            />
            <span>Back to Incoming Orders</span>
          </Link>

          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Flag size={14} />}
            onClick={() => {
              setReportError(null);
              setIsReportOpen(true);
            }}
          >
            Report Order Issue
          </Button>
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-xs font-medium text-destructive flex items-center gap-2.5"
          >
            <AlertTriangle size={16} className="shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div
            role="status"
            className="rounded-md border border-success/30 bg-success/10 p-4 text-xs font-medium text-foreground flex items-center gap-2.5"
          >
            <CheckCircle2 size={16} className="text-success shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {/* Order Header Card */}
        <Card className="p-6 bg-card border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
                Incoming Order #{order.id.slice(0, 8).toUpperCase()}
              </h1>
              <OrderStatusBadge status={order.status} />
              {isBidOrder && (
                <Badge variant="primary" size="sm" icon={<Gavel size={12} />}>
                  RFQ Bid Contract
                </Badge>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Purchased by Verified Buyer{" "}
              <span className="font-mono">{order.buyerId.slice(0, 8)}...</span>{" "}
              • Placed {new Date(order.createdAt).toLocaleDateString()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {order.status === OrderStatus.PAYMENT_CONFIRMED && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={updateStatusMutation.isPending}
                leftIcon={<Package size={15} />}
                onClick={() => handleUpdateOrderStatus(OrderStatus.PREPARING)}
              >
                Start Preparing Order (PREPARING)
              </Button>
            )}

            {order.status === OrderStatus.PREPARING && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={updateStatusMutation.isPending}
                leftIcon={<CheckCircle2 size={15} />}
                onClick={() =>
                  handleUpdateOrderStatus(OrderStatus.READY_FOR_PICKUP)
                }
              >
                Mark Ready for Pickup (READY_FOR_PICKUP)
              </Button>
            )}

            <SimulatedBadge />
          </div>
        </Card>

        {/* Horizontal Order Tracker Pipeline */}
        <section aria-label="Shipment Progress Stepper">
          <OrderTracker currentStatus={order.status} />
        </section>

        {/* Two-Column Grid: Items, Logistics Assignment & Settlement Info */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Line Items & Logistics Suggestion Picker */}
          <div className="lg:col-span-7 space-y-6">
            {/* Wholesale Items (DIRECT or BID) */}
            <Card className="p-6 bg-card border-border space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <h2 className="font-display font-bold text-base text-foreground">
                  {items.length > 0
                    ? "Wholesale Procurement Items"
                    : "Accepted Competitive Bid Specification"}
                </h2>
                <span className="text-xs text-muted-foreground font-semibold">
                  {items.length > 0
                    ? `${items.length} Line Item${items.length !== 1 ? "s" : ""}`
                    : "1 Bid Lot"}
                </span>
              </div>

              {items.length > 0 ? (
                <div className="space-y-4">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row gap-4 py-2 border-b border-border/50 last:border-0"
                    >
                      <div className="w-16 h-16 rounded-md bg-muted/60 flex items-center justify-center shrink-0 border border-border">
                        <Package size={30} className="text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-display font-bold text-sm text-foreground truncate">
                          {item.productName || "Commodity Item"}
                        </h3>
                        <div className="flex items-baseline justify-between text-xs mt-2">
                          <span className="text-muted-foreground">
                            Order Qty: <strong>{item.quantity} units</strong> @{" "}
                            {currency} {item.unitPrice}
                          </span>
                          <span className="font-bold font-display text-sm text-foreground tabular-nums">
                            {currency}{" "}
                            {multiplyMoney(item.unitPrice, item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-4 py-2">
                  <div className="w-16 h-16 rounded-md bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20">
                    <Gavel size={28} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <h3 className="font-display font-bold text-base text-foreground">
                      {bidRequirementTitle}
                    </h3>
                    <div className="flex flex-wrap items-baseline justify-between text-xs pt-1">
                      <span className="text-muted-foreground font-mono tabular-nums">
                        Contracted Volume:{" "}
                        <strong className="text-foreground">
                          {bidQuantity.toLocaleString()} {bidUnitLabel}
                        </strong>{" "}
                        @ {bidUnitPriceDisplay}
                      </span>
                      <span className="font-bold font-display text-sm text-foreground tabular-nums">
                        {currency} {order.totalAmount}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </Card>

            {/* Logistics Suggestion Picker & Assignment Card */}
            {canManageFulfilmentAndLogistics && (
              <Card className="p-6 bg-card border-border space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-border">
                  <div>
                    <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider mb-1">
                      <Truck size={16} />
                      <span>Corridor Logistics Selection</span>
                    </div>
                    <h3 className="font-display font-bold text-lg text-foreground">
                      Assign Verified Freight Carrier
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Within 48h window: Seller selects carrier. After 48h:
                      Admin fallback enabled.
                    </p>
                  </div>

                  <Badge
                    variant={isSelectionExpired ? "warning" : "primary"}
                    size="sm"
                    icon={<Clock size={12} />}
                  >
                    {selectionDeadlineAt
                      ? isSelectionExpired
                        ? "48h Window Elapsed (Admin Fallback Open)"
                        : `${remainingHours}h remaining in 48h window`
                      : "48h Seller Selection Window"}
                  </Badge>
                </div>

                {/* Top Platform-Suggested Providers */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display font-bold text-sm text-foreground flex items-center gap-1.5">
                      <Sparkles size={15} className="text-primary" />
                      <span>Top Platform-Suggested Providers</span>
                    </h4>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      Ranked by Corridor + Fleet Capacity + Track Record
                    </span>
                  </div>

                  {suggestionsLoading ? (
                    <div className="space-y-3">
                      {Array.from({ length: 2 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="h-24 rounded-md bg-muted/40 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : (suggestions?.suggested ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground p-3 rounded-md bg-muted/20 border border-border">
                      No top-ranked suggestions returned. Choose from the
                      corridor-eligible directory below.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {(suggestions?.suggested ?? []).map((item) => {
                        const totalCapacityKg = getTotalFleetPayloadKg(item);
                        const isAssigning =
                          assigningProviderId === item.provider.id;

                        return (
                          <div
                            key={item.provider.id}
                            className="p-4 rounded-md border border-primary/30 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display font-bold text-sm text-foreground">
                                  {item.provider.name}
                                </span>
                                <Badge variant="primary" size="sm">
                                  Score: {item.matchScore} pts
                                </Badge>
                                <Badge
                                  variant="success"
                                  size="sm"
                                  icon={<ShieldCheck size={11} />}
                                >
                                  KYB &amp; Fleet Verified
                                </Badge>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground font-mono tabular-nums">
                                <span>
                                  Completed Deliveries:{" "}
                                  <strong className="text-foreground">
                                    {
                                      item.matchDetails
                                        .completedShipmentsOnCorridor
                                    }
                                  </strong>
                                </span>
                                <span>•</span>
                                <span>
                                  Fleet Capacity:{" "}
                                  <strong className="text-foreground">
                                    {totalCapacityKg.toLocaleString()} kg
                                  </strong>
                                </span>
                              </div>
                            </div>

                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              isLoading={isAssigning}
                              onClick={() =>
                                handleAssignProvider(item.provider.id, true)
                              }
                              className="shrink-0"
                            >
                              Assign Carrier
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Corridor-Eligible Providers Search */}
                <div className="space-y-3 pt-3 border-t border-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="font-display font-bold text-sm text-foreground">
                      Corridor-Eligible Providers Directory
                    </h4>
                    <div className="w-full sm:w-64">
                      <Input
                        id="eligible-carrier-search"
                        placeholder="Search carriers by name…"
                        value={carrierSearch}
                        onChange={(e) => setCarrierSearch(e.target.value)}
                        leftIcon={<Search size={14} />}
                      />
                    </div>
                  </div>

                  {filteredEligibleProviders.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No additional corridor providers match your search.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredEligibleProviders.map((item) => {
                        const totalCapacityKg = getTotalFleetPayloadKg(item);
                        const isAssigning =
                          assigningProviderId === item.provider.id;

                        return (
                          <div
                            key={item.provider.id}
                            className="p-3.5 rounded-md border border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-xs text-foreground">
                                  {item.provider.name}
                                </span>
                                <Badge variant="outline" size="sm">
                                  Score: {item.matchScore} pts
                                </Badge>
                              </div>
                              <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                                Deliveries:{" "}
                                {item.matchDetails.completedShipmentsOnCorridor}{" "}
                                • Capacity: {totalCapacityKg.toLocaleString()} kg
                              </div>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              isLoading={isAssigning}
                              onClick={() =>
                                handleAssignProvider(item.provider.id, false)
                              }
                            >
                              Assign Carrier
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </Card>
            )}

            {/* Assigned Freight Summary */}
            <Card className="p-5 bg-card border-border space-y-3">
              <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
                <Truck size={16} />
                <span>Logistics &amp; Freight Handover</span>
              </div>
              <div className="text-xs space-y-2 text-muted-foreground">
                <p>
                  <strong>Assigned Partner:</strong>{" "}
                  <span className="text-foreground">
                    {order.shipment?.logisticsPartner?.name ||
                      "Awaiting Carrier Assignment"}
                  </span>
                </p>
                <p>
                  <strong>Shipment Reference:</strong>{" "}
                  <span className="font-mono text-primary">
                    {order.shipment?.id
                      ? `${order.shipment.id.slice(0, 8)}...`
                      : "Pending"}
                  </span>
                </p>
              </div>
            </Card>
          </div>

          {/* Right Column: Settlement & Revenue Info */}
          <div className="lg:col-span-5 space-y-6">
            <Card className="p-6 bg-card border-border shadow-md space-y-6">
              <div className="space-y-1.5 pb-4 border-b border-border">
                <h3 className="font-display font-bold text-base text-foreground">
                  Order Settlement
                </h3>
                <p className="text-xs text-muted-foreground">
                  Settled in supplier listing currency ({currency}).
                </p>
              </div>

              <div className="space-y-3 pb-4 border-b border-border text-xs">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Gross Order Value</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {currency} {order.totalAmount}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Platform Commission (MVP)</span>
                  <span className="text-success font-semibold">
                    0.00 (Demo Tier)
                  </span>
                </div>
              </div>

              <div className="flex items-baseline justify-between pt-1">
                <div>
                  <span className="font-display font-bold text-sm text-foreground block">
                    Total Supplier Proceeds
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Authoritative settlement
                  </span>
                </div>
                <span className="font-display font-extrabold text-xl text-foreground tabular-nums">
                  {currency} {order.totalAmount}
                </span>
              </div>

              <div className="p-4 rounded-lg bg-success/10 border border-success/30 text-success text-center space-y-1">
                <CheckCircle2 size={24} className="mx-auto" />
                <p className="text-xs font-bold">
                  {order.status === OrderStatus.CANCELLED
                    ? "Order Cancelled (Refunded in Ledger)"
                    : order.status === OrderStatus.ORDER_PLACED ||
                        order.status === OrderStatus.PAYMENT_PENDING
                      ? "Awaiting Buyer Settlement"
                      : "Payment Confirmed via Simulated Settlement"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  All transactions are verified against the immutable platform
                  ledger.
                </p>
              </div>
            </Card>

            <ShipmentEventHistory
              title="Order & Shipment Timeline"
              subtitle="Append-only chronological audit trail."
              events={order.shipment?.events ?? []}
            />
          </div>
        </div>

        <ReportTicketDrawer
          isOpen={isReportOpen}
          onClose={() => setIsReportOpen(false)}
          targetType="Order"
          targetId={order.id}
          targetLabel={`Order #${order.id.slice(0, 8).toUpperCase()}`}
          onSubmit={handleReportSubmit}
          onUploadEvidence={handleUploadEvidence}
          uploadedMediaAssetId={uploadedEvidenceId}
          isSubmitting={createTicketMutation.isPending}
          isUploadingEvidence={uploadMediaMutation.isPending}
          error={reportError}
        />
      </div>
    </RequireRole>
  );
}
