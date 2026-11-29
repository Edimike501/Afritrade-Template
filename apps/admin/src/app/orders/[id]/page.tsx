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
  Send,
  Gavel,
  Sparkles,
  Search,
  Users,
  CreditCard,
  FileCheck2,
} from "lucide-react";
import {
  OrderStatus,
  OrderSource,
  ADMIN_SHIPMENT_TRANSITIONS,
  ORDER_STATUS_LABELS,
  formatMinorMoney,
  multiplyMoney,
  decimalStringToMinor,
  minorToDecimalString,
  type OrderDto,
  type Money,
} from "@afritrade/shared";
import {
  RequireAdmin,
  Card,
  Button,
  Badge,
  Input,
  OrderStatusBadge,
  OrderTracker,
  ShipmentEventHistory,
  SimulatedBadge,
  Dropdown,
} from "@afritrade/ui";
import {
  useOrder,
  useUpdateOrderShipment,
  useLogisticsPartners,
  useOrderLogisticsSuggestions,
  useAdminAssignOrderLogistics,
  usePublicRequirement,
  ApiError,
  type RankedLogisticsSuggestionDto,
} from "@afritrade/hooks";

type ExtendedOrderDto = OrderDto & {
  requirement?: {
    id: string;
    title?: string;
    quantity?: number;
    destinationCity?: string;
    destinationCountry?: { name?: string; isoCode?: string };
    unit?: { code?: string; label?: string };
  } | null;
  bid?: {
    id: string;
    quantity?: number;
    unitPrice?: Money | string;
    leadTimeDays?: number;
  } | null;
  shipment?:
    | (NonNullable<OrderDto["shipment"]> & {
        assignmentDueAt?: string | null;
      })
    | null;
};

function getTotalFleetPayloadKg(item: RankedLogisticsSuggestionDto): number {
  const fleet = item.provider.fleet ?? [];
  return fleet.reduce(
    (sum, entry) => sum + entry.quantity * entry.maxPayloadKg,
    0,
  );
}

export default function AdminOrderDetailPage() {
  const params = useParams();
  const orderId = params?.id as string;

  const { data: rawOrder, isLoading, refetch } = useOrder(orderId, {
    refetchInterval: 5000,
  });
  const order = rawOrder as ExtendedOrderDto | undefined;
  const { data: linkedRequirement } = usePublicRequirement(
    order?.requirementId ?? "",
  );
  const { data: partners } = useLogisticsPartners();

  const shouldFetchLogisticsSuggestions = Boolean(
    order &&
      (order.status === OrderStatus.PAYMENT_CONFIRMED ||
        order.status === OrderStatus.PREPARING ||
        order.status === OrderStatus.READY_FOR_PICKUP ||
        order.status === OrderStatus.LOGISTICS_ASSIGNED),
  );

  const { data: suggestions, isLoading: suggestionsLoading } =
    useOrderLogisticsSuggestions(
      shouldFetchLogisticsSuggestions && order ? order.id : "",
    );

  const updateShipmentMutation = useUpdateOrderShipment();
  const adminAssignLogisticsMutation = useAdminAssignOrderLogistics();

  // Audited Milestone Override State
  const [selectedStatus, setSelectedStatus] = useState<string>("");
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateSuccess, setUpdateSuccess] = useState<string | null>(null);

  // Admin Logistics Fallback Assignment State
  const [carrierSearch, setCarrierSearch] = useState<string>("");
  const [fallbackNotes, setFallbackNotes] = useState<string>("");
  const [assigningProviderId, setAssigningProviderId] = useState<string | null>(
    null,
  );
  const [fallbackError, setFallbackError] = useState<string | null>(null);
  const [fallbackSuccess, setFallbackSuccess] = useState<string | null>(null);

  const filteredOtherProviders = useMemo(() => {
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

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-48 bg-muted rounded"></div>
        <div className="h-44 bg-muted rounded-xl"></div>
      </div>
    );
  }

  if (!order) {
    return (
      <Card className="p-8 text-center max-w-md mx-auto">
        <AlertTriangle size={40} className="mx-auto text-destructive mb-3" />
        <h2 className="font-display font-bold text-lg mb-2">Order Not Found</h2>
        <Link href="/orders">
          <Button variant="outline" size="sm">
            Back to Orders Oversight
          </Button>
        </Link>
      </Card>
    );
  }

  const items = order.items || [];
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
        ? `${order.currency} ${order.bid.unitPrice}`
        : `${order.currency} ${minorToDecimalString(
            decimalStringToMinor(order.totalAmount) /
              BigInt(Math.max(1, bidQuantity)),
          )}`;

  const selectionDeadlineAt =
    suggestions?.assignmentDueAt ?? order.shipment?.assignmentDueAt ?? null;
  const deadlineMs = selectionDeadlineAt
    ? new Date(selectionDeadlineAt).getTime()
    : null;
  const sellerSelectionWindowExpired =
    deadlineMs !== null && !Number.isNaN(deadlineMs) && deadlineMs <= Date.now();
  const remainingHours =
    deadlineMs !== null && !Number.isNaN(deadlineMs) && deadlineMs > Date.now()
      ? Math.ceil((deadlineMs - Date.now()) / (1000 * 60 * 60))
      : 0;

  const currentShipmentStatus = order.shipment?.status || order.status;
  const allowedTransitions =
    ADMIN_SHIPMENT_TRANSITIONS[currentShipmentStatus] || [];

  const partnerOptions = (partners || []).map((p) => ({
    value: p.id,
    label: `${p.name} (${p.countryCoverage.join(", ")})`,
  }));

  const transitionOptions = [
    { value: "", label: "Select Next Shipment Status" },
    ...allowedTransitions.map((status) => ({
      value: status,
      label: ORDER_STATUS_LABELS[status] || status.replace(/_/g, " "),
    })),
  ];

  async function handleAdminFallbackAssign(
    providerId: string,
    wasSuggested: boolean,
  ) {
    if (!order) return;
    setAssigningProviderId(providerId);
    setFallbackError(null);
    setFallbackSuccess(null);

    try {
      const assignInput: {
        providerId: string;
        wasSuggested?: boolean;
        notes?: string;
      } = {
        providerId,
        wasSuggested,
        ...(fallbackNotes.trim() ? { notes: fallbackNotes.trim() } : {}),
      };

      await adminAssignLogisticsMutation.mutateAsync({
        orderId: order.id,
        input: assignInput,
      });
      setFallbackSuccess(
        "Admin fallback carrier assigned and logged to AdminAuditLog.",
      );
      refetch();
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setFallbackError(err.message);
      } else {
        setFallbackError("Failed to assign fallback logistics carrier.");
      }
    } finally {
      setAssigningProviderId(null);
    }
  }

  async function handleAdvanceShipment(e: React.FormEvent) {
    e.preventDefault();
    setUpdateError(null);
    setUpdateSuccess(null);

    if (!selectedStatus) {
      setUpdateError("Please select a target shipment milestone.");
      return;
    }

    if (
      selectedStatus === OrderStatus.LOGISTICS_ASSIGNED &&
      !selectedPartnerId &&
      !order?.shipment?.logisticsPartner?.id
    ) {
      setUpdateError(
        "A curated freight partner must be selected when assigning logistics.",
      );
      return;
    }

    if (!order) return;
    try {
      await updateShipmentMutation.mutateAsync({
        orderId: order.id,
        input: {
          status: selectedStatus as OrderStatus,
          logisticsPartnerId:
            selectedPartnerId ||
            order.shipment?.logisticsPartner?.id ||
            undefined,
          notes: notes.trim() || undefined,
        },
      });

      setUpdateSuccess(
        `Shipment milestone updated to ${ORDER_STATUS_LABELS[selectedStatus as OrderStatus] || selectedStatus}.`,
      );
      setSelectedStatus("");
      setNotes("");
      refetch();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setUpdateError(
          err.message || "Failed to advance shipment milestone.",
        );
      } else if (err instanceof Error) {
        setUpdateError(err.message);
      } else {
        setUpdateError("An unexpected error occurred.");
      }
    }
  }

  return (
    <RequireAdmin>
      <div className="space-y-8">
        <div>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline group"
          >
            <ArrowLeft
              size={16}
              className="group-hover:-translate-x-0.5 transition-transform"
            />
            <span>Back to All Orders</span>
          </Link>
        </div>

        {/* Order Header */}
        <Card className="p-6 bg-card border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
                Order #{order.id.slice(0, 8).toUpperCase()}
              </h1>
              <OrderStatusBadge status={order.status} />
              {isBidOrder && (
                <Badge variant="primary" size="sm" icon={<Gavel size={12} />}>
                  RFQ Bid Contract
                </Badge>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Buyer ID: <span className="font-mono">{order.buyerId}</span> •
              Created {new Date(order.createdAt).toLocaleDateString()} • Total:{" "}
              <strong className="text-foreground font-mono tabular-nums">
                {order.currency} {order.totalAmount}
              </strong>
            </p>
          </div>
          <SimulatedBadge />
        </Card>

        {/* Order Progress Stepper */}
        <section aria-label="Shipment Stepper">
          <OrderTracker currentStatus={order.status} />
        </section>

        {/* Inspection & Logistics Transition Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            {/* Items Card (DIRECT items or BID requirement/bid fallback) */}
            <Card className="p-6 bg-card border-border space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <h3 className="font-display font-bold text-base text-foreground">
                  {items.length > 0
                    ? "Wholesale Order Commodities"
                    : "Accepted Competitive Bid Specification"}
                </h3>
                <Badge variant="outline" size="sm">
                  {items.length > 0 ? "DIRECT Order" : "BID Order"}
                </Badge>
              </div>

              {items.length > 0 ? (
                <div className="space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-2 border-b border-border/50 last:border-0 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded bg-muted/60 border border-border flex items-center justify-center shrink-0">
                          <Package size={18} className="text-primary" />
                        </div>
                        <div>
                          <span className="font-bold text-foreground text-sm block">
                            {item.productName || "Commodity Item"}
                          </span>
                          <span className="text-muted-foreground">
                            Quantity: {item.quantity} units @ {order.currency}{" "}
                            {item.unitPrice}
                          </span>
                        </div>
                      </div>
                      <span className="font-display font-bold text-sm text-foreground tabular-nums">
                        {order.currency}{" "}
                        {multiplyMoney(item.unitPrice, item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-4 py-2">
                  <div className="w-12 h-12 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <Gavel size={22} className="text-primary" />
                  </div>
                  <div className="flex-1 space-y-1.5 text-xs">
                    <h4 className="font-display font-bold text-sm text-foreground">
                      {bidRequirementTitle}
                    </h4>
                    <p className="text-muted-foreground font-mono tabular-nums">
                      Contracted Volume:{" "}
                      <strong className="text-foreground">
                        {bidQuantity.toLocaleString()} {bidUnitLabel}
                      </strong>{" "}
                      @ {bidUnitPriceDisplay}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground font-mono">
                      {order.requirementId && (
                        <span>
                          Requirement ID: #{order.requirementId.slice(0, 8)}
                        </span>
                      )}
                      {order.bidId && (
                        <span>• Bid ID: #{order.bidId.slice(0, 8)}</span>
                      )}
                    </div>
                  </div>
                  <div className="font-display font-bold text-sm text-foreground tabular-nums">
                    {order.currency} {order.totalAmount}
                  </div>
                </div>
              )}
            </Card>

            {/* Post-48h Admin Logistics Fallback Assignment Panel */}
            {shouldFetchLogisticsSuggestions && (
              <Card className="p-6 bg-card border-border space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-border">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-primary font-bold text-xs uppercase tracking-wider">
                      <Truck size={15} />
                      <span>Post-48h Admin Logistics Fallback Picker</span>
                    </div>
                    <h3 className="font-display font-bold text-base text-foreground">
                      48-Hour Seller Selection Window &amp; Fallback Assignment
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Sellers have 48 hours after payment confirmation to select
                      a carrier. Admin fallback assignment becomes active once
                      the 48-hour window expires (or when reassigning an
                      unaccepted shipment).
                    </p>
                  </div>

                  <Badge
                    variant={
                      sellerSelectionWindowExpired ? "warning" : "primary"
                    }
                    size="sm"
                    icon={<Clock size={12} />}
                  >
                    {selectionDeadlineAt
                      ? sellerSelectionWindowExpired
                        ? "48h Seller Window Expired (Admin Active)"
                        : `Seller Window Active (${remainingHours}h left)`
                      : "48h Seller Selection Window"}
                  </Badge>
                </div>

                {/* Window Metadata Box */}
                <div className="p-3.5 rounded-md border border-border bg-muted/30 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground block">
                      Seller Selection Deadline:
                    </span>
                    <strong className="font-mono text-foreground tabular-nums">
                      {selectionDeadlineAt
                        ? new Date(selectionDeadlineAt).toLocaleString("en-GB")
                        : "Calculated on payment confirmation (+48h)"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      Window Status:
                    </span>
                    <strong
                      className={
                        sellerSelectionWindowExpired
                          ? "text-warning"
                          : "text-primary"
                      }
                    >
                      {sellerSelectionWindowExpired
                        ? "Expired — Admin Fallback Enabled"
                        : "Active — Seller Primary Selection Window"}
                    </strong>
                  </div>
                </div>

                <Input
                  id="admin-fallback-notes"
                  label="Fallback Assignment Audit Note (Optional)"
                  placeholder="e.g. Seller 48h selection window expired; assigning top corridor carrier"
                  value={fallbackNotes}
                  onChange={(e) => setFallbackNotes(e.target.value)}
                />

                {fallbackError && (
                  <div
                    role="alert"
                    className="p-3 rounded border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-2"
                  >
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{fallbackError}</span>
                  </div>
                )}

                {fallbackSuccess && (
                  <div
                    role="status"
                    className="p-3 rounded border border-success/30 bg-success/10 text-success text-xs flex items-center gap-2"
                  >
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>{fallbackSuccess}</span>
                  </div>
                )}

                {/* Ranked Suggested Providers */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display font-bold text-sm text-foreground flex items-center gap-1.5">
                      <Sparkles size={15} className="text-primary" />
                      <span>Ranked Platform-Suggested Providers</span>
                    </h4>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      Corridor + Payload + Delivery Score
                    </span>
                  </div>

                  {suggestionsLoading ? (
                    <div className="space-y-2.5 animate-pulse">
                      <div className="h-20 rounded-md bg-muted" />
                      <div className="h-20 rounded-md bg-muted" />
                    </div>
                  ) : (suggestions?.suggested ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground p-3 rounded border border-border bg-muted/20">
                      No direct corridor-matched suggestions found. Use the
                      corridor-eligible directory below.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {(suggestions?.suggested ?? []).map((item) => {
                        const totalCap = getTotalFleetPayloadKg(item);
                        const isAssigning =
                          assigningProviderId === item.provider.id &&
                          adminAssignLogisticsMutation.isPending;

                        return (
                          <div
                            key={item.provider.id}
                            className="p-4 rounded-md border border-primary/30 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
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
                                  Corridor Match
                                </Badge>
                              </div>
                              <div className="text-xs text-muted-foreground font-mono tabular-nums">
                                Deliveries:{" "}
                                {item.matchDetails.completedShipmentsOnCorridor}{" "}
                                • Fleet Capacity: {totalCap.toLocaleString()} kg
                              </div>
                            </div>

                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              isLoading={isAssigning}
                              onClick={() =>
                                handleAdminFallbackAssign(
                                  item.provider.id,
                                  true,
                                )
                              }
                            >
                              Admin Fallback Assign Carrier
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Other Eligible Providers */}
                <div className="space-y-3 pt-3 border-t border-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="font-display font-bold text-sm text-foreground">
                      Corridor-Eligible &amp; Regional Providers
                    </h4>
                    <div className="w-full sm:w-60">
                      <Input
                        id="admin-fallback-carrier-search"
                        placeholder="Filter carriers by name..."
                        value={carrierSearch}
                        onChange={(e) => setCarrierSearch(e.target.value)}
                        leftIcon={<Search size={14} />}
                      />
                    </div>
                  </div>

                  {filteredOtherProviders.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No additional active carriers found.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {filteredOtherProviders.map((item) => {
                        const totalCap = getTotalFleetPayloadKg(item);
                        const isAssigning =
                          assigningProviderId === item.provider.id &&
                          adminAssignLogisticsMutation.isPending;

                        return (
                          <div
                            key={item.provider.id}
                            className="p-3.5 rounded-md border border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-xs text-foreground">
                                  {item.provider.name}
                                </span>
                                <Badge variant="outline" size="sm">
                                  Score: {item.matchScore} pts
                                </Badge>
                              </div>
                              <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                                Deliveries:{" "}
                                {item.matchDetails.completedShipmentsOnCorridor}{" "}
                                • Capacity: {totalCap.toLocaleString()} kg
                              </div>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              isLoading={isAssigning}
                              onClick={() =>
                                handleAdminFallbackAssign(
                                  item.provider.id,
                                  false,
                                )
                              }
                            >
                              Admin Fallback Assign Carrier
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </Card>
            )}

            {/* Shipment Reference Info */}
            <Card className="p-5 bg-card border-border space-y-2 text-xs">
              <h4 className="font-bold text-sm text-foreground mb-1">
                Shipment Identification
              </h4>
              <p className="text-muted-foreground">
                Shipment Record ID:{" "}
                <span className="font-mono text-foreground font-semibold">
                  {order.shipment?.id || "None"}
                </span>
              </p>
              <p className="text-muted-foreground">
                Current Freight Partner:{" "}
                <span className="text-foreground font-semibold">
                  {order.shipment?.logisticsPartner?.name || "Unassigned"}
                </span>
              </p>
              {order.shipment?.lastUpdatedBy && (
                <p className="text-muted-foreground">
                  Last Updated By:{" "}
                  <span className="font-mono text-foreground">
                    {order.shipment.lastUpdatedBy}
                  </span>
                </p>
              )}
            </Card>

            {/* Admin Oversight: Counterparties & Payment Ledger */}
            <Card className="p-5 bg-card border-border space-y-4 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <Users size={15} className="text-primary" />
                  <span>Counterparties &amp; Payment Ledger</span>
                </h4>
                <Badge variant="outline" size="sm">
                  Admin Oversight
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-muted/30 border border-border/70 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Buyer
                  </span>
                  <p className="font-bold text-foreground">
                    {order.buyer?.fullName || "Registered Buyer"}
                  </p>
                  {order.buyer?.email && (
                    <p className="text-muted-foreground break-all">
                      {order.buyer.email}
                    </p>
                  )}
                  <p className="font-mono text-[10px] text-muted-foreground">
                    ID: {order.buyerId}
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-muted/30 border border-border/70 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Supplier
                  </span>
                  <p className="font-bold text-foreground">
                    {order.seller?.businessName || "Registered Supplier"}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    Profile ID: {order.sellerId || "N/A"}
                  </p>
                  {order.seller?.userId && (
                    <p className="font-mono text-[10px] text-muted-foreground">
                      User ID: {order.seller.userId}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <CreditCard size={14} className="text-primary" />
                    <span>Payment &amp; Append-Only Ledger</span>
                  </span>
                  {order.payment ? (
                    <Badge
                      variant={
                        order.payment.status === "SUCCESS"
                          ? "success"
                          : "warning"
                      }
                      size="sm"
                    >
                      {order.payment.status} ({order.payment.provider})
                    </Badge>
                  ) : (
                    <Badge variant="outline" size="sm">
                      No Payment Record
                    </Badge>
                  )}
                </div>

                {order.payment && (
                  <div className="p-3 rounded-lg bg-muted/20 border border-border/70 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-muted-foreground">
                        Ref:{" "}
                        <strong className="font-mono text-foreground">
                          {order.payment.reference}
                        </strong>
                      </span>
                      <span className="font-mono font-semibold text-foreground tabular-nums">
                        {order.currency}{" "}
                        {order.payment.amount || order.totalAmount}
                      </span>
                    </div>

                    {order.payment.ledgerEntries &&
                    order.payment.ledgerEntries.length > 0 ? (
                      <div className="space-y-1.5 pt-1 border-t border-border/50">
                        {order.payment.ledgerEntries.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex items-center gap-2">
                              <Badge
                                variant={
                                  entry.type === "REFUND"
                                    ? "destructive"
                                    : "success"
                                }
                                size="sm"
                              >
                                {entry.type}
                              </Badge>
                              <span className="font-mono text-muted-foreground">
                                {entry.reference}
                              </span>
                            </div>
                            <span className="font-mono font-semibold text-foreground tabular-nums">
                              {order.currency} {entry.amount}
                            </span>
                            {entry.reason && (
                              <p className="w-full text-[10px] text-muted-foreground">
                                {entry.reason}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        No ledger entries recorded yet.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </Card>

            {/* Admin Audit Trail */}
            <Card className="p-5 bg-card border-border space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <FileCheck2 size={15} className="text-primary" />
                  <span>Admin Audit Trail</span>
                </h4>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {order.adminAuditLogs?.length ?? 0} Actions
                </Badge>
              </div>
              {order.adminAuditLogs && order.adminAuditLogs.length > 0 ? (
                <div className="space-y-2.5">
                  {order.adminAuditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-lg bg-muted/20 border border-border/70 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="primary" size="sm">
                          {log.action}
                        </Badge>
                        <time className="text-[10px] font-mono text-muted-foreground tabular-nums">
                          {new Date(log.createdAt).toLocaleString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                      {log.reason && (
                        <p className="text-foreground/90">{log.reason}</p>
                      )}
                      <p className="text-[10px] font-mono text-muted-foreground">
                        Admin: {log.adminName || log.adminId} • Target:{" "}
                        {log.targetType} ({log.targetId.slice(0, 8)}...)
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-3">
                  No admin audit actions recorded for this order yet.
                </p>
              )}
            </Card>
          </div>

          {/* Right Column: Admin Shipment Transition Controls & Timeline */}
          <div className="lg:col-span-5 space-y-6">
            <Card className="p-6 bg-card border-border space-y-5">
              <div className="pb-3 border-b border-border">
                <h3 className="font-display font-bold text-base text-foreground">
                  Fulfillment Controls (Audited Admin Override)
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Advance shipment strictly along canonical
                  ADMIN_SHIPMENT_TRANSITIONS.
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-muted/40 border border-border text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Current Status:</span>
                  <strong className="text-primary">
                    {ORDER_STATUS_LABELS[currentShipmentStatus] ||
                      currentShipmentStatus}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Assigned Partner:
                  </span>
                  <span>
                    {order.shipment?.logisticsPartner?.name || "Not assigned"}
                  </span>
                </div>
              </div>

              {allowedTransitions.length > 0 ? (
                <form onSubmit={handleAdvanceShipment} className="space-y-4">
                  {/* Quick Select Buttons */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      Quick Advance Next Milestone
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {allowedTransitions.map((status) => (
                        <Button
                          key={status}
                          type="button"
                          size="sm"
                          variant={
                            selectedStatus === status
                              ? "default"
                              : status === OrderStatus.CANCELLED
                                ? "destructive"
                                : "outline"
                          }
                          onClick={() => setSelectedStatus(status)}
                          className="text-xs font-semibold"
                        >
                          {ORDER_STATUS_LABELS[status] ||
                            status.replace(/_/g, " ")}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Target Milestone
                    </label>
                    <Dropdown
                      value={selectedStatus}
                      onChange={setSelectedStatus}
                      options={transitionOptions}
                      fullWidth={true}
                    />
                  </div>

                  {selectedStatus === OrderStatus.LOGISTICS_ASSIGNED && (
                    <div className="space-y-1.5 p-3 rounded-lg bg-primary/5 border border-primary/20">
                      <label className="text-xs font-semibold text-foreground">
                        Select Curated Freight Carrier *
                      </label>
                      <Dropdown
                        value={selectedPartnerId}
                        onChange={setSelectedPartnerId}
                        options={[
                          { value: "", label: "Select active carrier..." },
                          ...partnerOptions,
                        ]}
                        fullWidth={true}
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Milestone Notes (Optional Audit Log Reason)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Cleared customs at Apapa port, Lagos"
                      className="w-full rounded-md border border-input bg-background p-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>

                  {updateError && (
                    <div className="p-3 rounded bg-destructive/10 border border-destructive/30 text-destructive text-xs">
                      {updateError}
                    </div>
                  )}

                  {updateSuccess && (
                    <div className="p-3 rounded bg-success/10 border border-success/30 text-success text-xs">
                      {updateSuccess}
                    </div>
                  )}

                  <Button
                    type="submit"
                    className="w-full text-xs font-bold gap-2"
                    isLoading={updateShipmentMutation.isPending}
                    disabled={!selectedStatus}
                  >
                    <Send size={14} />
                    <span>Apply Milestone Transition</span>
                  </Button>
                </form>
              ) : (
                <div className="p-4 rounded-lg bg-muted text-center text-xs text-muted-foreground">
                  Order is in terminal milestone:{" "}
                  <strong>
                    {ORDER_STATUS_LABELS[currentShipmentStatus] ||
                      currentShipmentStatus}
                  </strong>
                  . No further admin transitions allowed.
                </div>
              )}
            </Card>

            <ShipmentEventHistory
              title="Full Order & Shipment Audit Log"
              subtitle="Complete chronological audit trail of every action across the order lifecycle."
              events={order.shipment?.events ?? []}
              assignments={order.shipment?.assignments ?? []}
              isAdmin={true}
            />
          </div>
        </div>
      </div>
    </RequireAdmin>
  );
}
