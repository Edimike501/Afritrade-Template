"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Truck,
  Route,
  ShieldCheck,
  ShieldAlert,
  XCircle,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw,
  Settings,
  AlertTriangle,
  Package,
  Building2,
} from "lucide-react";
import {
  Role,
  KybStatus,
  OrderStatus,
  AssignmentStatus,
  type LogisticsDashboardDto,
} from "@afritrade/shared";
import {
  RequireRole,
  useAuth,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  MetricCard,
  OrderStatusBadge,
  CorridorBadge,
  EmptyState,
} from "@afritrade/ui";
import {
  useDashboardSummary,
  useMyLogisticsProfile,
  useMyBusinessProfile,
  useMyLogisticsShipments,
  useRespondLogisticsAssignment,
  ApiError,
  type LogisticsShipmentDto,
} from "@afritrade/hooks";
import { ProfileModal } from "@/components/ProfileModal";
import {
  getShipmentAssignmentState,
  getShipmentCargoSummary,
  getShipmentCorridorCodes,
} from "@/lib/logistics-helpers";

export default function LogisticsDashboardPage() {
  const { user } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const {
    data: summary,
    isLoading: summaryLoading,
    refetch: refetchSummary,
  } = useDashboardSummary({ refetchInterval: 8000 });
  const {
    data: logisticsProfile,
    isLoading: profileLoading,
    refetch: refetchLogisticsProfile,
  } = useMyLogisticsProfile();
  const { data: businessProfile, isLoading: businessLoading } =
    useMyBusinessProfile();
  const {
    data: shipments = [],
    isLoading: shipmentsLoading,
    refetch: refetchShipments,
  } = useMyLogisticsShipments();

  const respondAssignmentMutation = useRespondLogisticsAssignment();

  const logisticsSummary =
    summary?.role === "LOGISTICS"
      ? (summary as LogisticsDashboardDto)
      : undefined;

  const kybStatus: KybStatus =
    (businessProfile?.kybStatus as KybStatus | undefined) ??
    (logisticsProfile?.businessProfile?.kybStatus as KybStatus | undefined) ??
    logisticsSummary?.kybStatus ??
    KybStatus.NOT_SUBMITTED;

  const isVerified = kybStatus === KybStatus.APPROVED;

  const activeCorridorsList = (logisticsProfile?.corridors ?? []).filter(
    (c) => c.isActive !== false,
  );
  const activeCorridorsCount =
    activeCorridorsList.length || logisticsSummary?.activeCorridors || 0;

  const fleetList = logisticsProfile?.fleet ?? [];
  const totalFleetVehicles =
    fleetList.reduce((sum, entry) => sum + entry.quantity, 0) ||
    logisticsSummary?.totalFleetVehicles ||
    0;
  const totalPayloadCapacityKg = fleetList.reduce(
    (sum, entry) => sum + entry.quantity * entry.maxPayloadKg,
    0,
  );

  const pendingShipments = shipments.filter(
    (s) => getShipmentAssignmentState(s) === "PENDING",
  );
  const pendingAssignments =
    pendingShipments.length || logisticsSummary?.assignedShipments || 0;

  const activeTransitCount =
    shipments.filter(
      (s) =>
        s.status === OrderStatus.PICKED_UP ||
        s.status === OrderStatus.IN_TRANSIT ||
        s.status === OrderStatus.CUSTOMS,
    ).length ||
    logisticsSummary?.inTransitShipments ||
    0;

  const completedDeliveries =
    shipments.filter(
      (s) =>
        s.status === OrderStatus.DELIVERED ||
        s.status === OrderStatus.COMPLETED,
    ).length ||
    logisticsSummary?.deliveredShipments ||
    0;

  const totalAssignedCount =
    shipments.length ||
    pendingAssignments + activeTransitCount + completedDeliveries;

  const handleRefresh = () => {
    refetchSummary();
    refetchLogisticsProfile();
    refetchShipments();
  };

  async function handleRespond(
    shipmentId: string,
    decision: "ACCEPTED" | "DECLINED",
  ) {
    setRespondingId(shipmentId);
    setActionError(null);
    setActionSuccess(null);

    try {
      await respondAssignmentMutation.mutateAsync({
        shipmentId,
        input: { decision },
      });
      setActionSuccess(
        decision === "ACCEPTED"
          ? "Shipment assignment accepted. You can now report pickup and transit milestones."
          : "Shipment assignment declined and returned to the assignment queue.",
      );
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError("Unable to respond to shipment assignment.");
      }
    } finally {
      setRespondingId(null);
    }
  }

  const isLoading =
    summaryLoading && profileLoading && businessLoading && shipmentsLoading;

  const carrierDisplayName =
    logisticsProfile?.name ||
    businessProfile?.businessName ||
    user?.fullName ||
    "Logistics Carrier";

  return (
    <RequireRole roles={[Role.LOGISTICS]}>
      <div className="space-y-6">
        {/* Dashboard Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-1">
              <h1 className="text-2xl font-bold tracking-tight font-display text-foreground">
                {carrierDisplayName}
              </h1>
              <Badge
                variant="outline"
                className="text-xs font-semibold uppercase"
              >
                Logistics Provider
              </Badge>
              {user?.countryCode && (
                <Badge
                  variant="secondary"
                  className="text-xs font-mono font-medium"
                >
                  {user.countryCode}
                </Badge>
              )}
              {isVerified ? (
                <Badge
                  variant="success"
                  size="sm"
                  icon={<ShieldCheck size={12} />}
                >
                  KYB Verified Carrier
                </Badge>
              ) : (
                <Badge
                  variant="warning"
                  size="sm"
                  icon={<ShieldAlert size={12} />}
                >
                  KYB: {kybStatus}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Cross-border freight assignments, corridor fleet capacity, and
              customs milestone telemetry.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              className="gap-1.5 text-xs"
            >
              <RefreshCw size={14} />
              <span>Refresh</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsProfileOpen(true)}
              className="gap-1.5 text-xs"
            >
              <Settings size={14} />
              <span>Account Settings</span>
            </Button>
            <Button asChild size="sm" className="gap-1.5 text-xs">
              <Link href="/fleet">
                <Route size={14} />
                <span>Manage Fleet &amp; Corridors</span>
              </Link>
            </Button>
          </div>
        </header>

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

        {/* 4-Card KPI Overview Grid (tabular-nums) */}
        <section
          aria-label="Logistics KPI Overview"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 tabular-nums"
        >
          <MetricCard
            label="Assigned Shipments"
            value={totalAssignedCount}
            isLoading={isLoading}
            icon={<Package size={18} />}
            subtitle={
              <span className="tabular-nums">
                <strong className="text-foreground">{pendingAssignments}</strong>{" "}
                pending acceptance
              </span>
            }
          />

          <MetricCard
            label="Active Transit & Customs"
            value={activeTransitCount}
            isLoading={isLoading}
            icon={<Truck size={18} />}
            subtitle={
              <span className="tabular-nums">
                <strong className="text-foreground">
                  {completedDeliveries}
                </strong>{" "}
                completed deliveries
              </span>
            }
          />

          <MetricCard
            label="Active Corridors & Fleet Capacity"
            value={`${activeCorridorsCount} Corridors`}
            isLoading={isLoading}
            icon={<Route size={18} />}
            subtitle={
              <span className="tabular-nums font-mono">
                {totalPayloadCapacityKg.toLocaleString()} kg ({totalFleetVehicles}{" "}
                vehicles)
              </span>
            }
          />

          <MetricCard
            label="KYB & Carrier Verification"
            value={
              <span className="inline-flex items-center gap-2 text-lg sm:text-xl">
                <span>{kybStatus}</span>
                {isVerified ? (
                  <Badge variant="success" size="sm">
                    Verified
                  </Badge>
                ) : (
                  <Badge variant="warning" size="sm">
                    Unverified
                  </Badge>
                )}
              </span>
            }
            isLoading={isLoading}
            icon={<ShieldCheck size={18} />}
            subtitle={
              <Link
                href={isVerified ? "/fleet" : "/kyb"}
                className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
              >
                <span>
                  {isVerified ? "Configure Fleet & Corridors" : "Complete KYB"}
                </span>
                <ArrowRight size={12} />
              </Link>
            }
          />
        </section>

        {/* Pending Assignment Action Queue */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-4 border-b border-border/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold font-display flex items-center gap-2">
                <Clock size={18} className="text-primary" />
                <span>Pending Assignment Action Queue</span>
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Shipments assigned to your fleet awaiting carrier acceptance or
                decline before pickup.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant={pendingShipments.length > 0 ? "warning" : "secondary"}
                size="sm"
              >
                {pendingShipments.length} Pending
              </Badge>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href="/shipments">
                  <span>All Shipments</span>
                  <ArrowRight size={13} />
                </Link>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pt-5">
            {pendingShipments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                No pending shipment assignments awaiting response. View all
                active and delivered shipments in the{" "}
                <Link
                  href="/shipments"
                  className="text-primary font-semibold hover:underline"
                >
                  Assigned Shipments Console
                </Link>
                .
              </div>
            ) : (
              <div className="space-y-3">
                {pendingShipments.map((shipment) => {
                  const { origin, destination } =
                    getShipmentCorridorCodes(shipment);
                  const cargoSummary = getShipmentCargoSummary(shipment);
                  const isResponding = respondingId === shipment.id;

                  return (
                    <div
                      key={shipment.id}
                      className="rounded-lg border border-primary/30 bg-primary/5 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-xs text-foreground">
                            Order #{shipment.orderId.slice(0, 8).toUpperCase()}
                          </span>
                          <CorridorBadge
                            origin={origin}
                            destination={destination}
                            size="sm"
                          />
                          <OrderStatusBadge status={shipment.status} size="sm" />
                          <Badge variant="warning" size="sm">
                            Assignment: PENDING
                          </Badge>
                        </div>

                        <p className="font-display font-bold text-sm text-foreground">
                          {cargoSummary}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          {shipment.order?.seller?.businessName && (
                            <span>
                              Exporter:{" "}
                              <strong className="text-foreground">
                                {shipment.order.seller.businessName}
                              </strong>
                            </span>
                          )}
                          {shipment.order?.buyer?.fullName && (
                            <span>
                              Consignee:{" "}
                              <strong className="text-foreground">
                                {shipment.order.buyer.fullName}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          isLoading={isResponding}
                          leftIcon={<CheckCircle2 size={14} />}
                          onClick={() => handleRespond(shipment.id, "ACCEPTED")}
                        >
                          Accept Assignment
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isResponding}
                          leftIcon={<XCircle size={14} />}
                          onClick={() => handleRespond(shipment.id, "DECLINED")}
                        >
                          Decline Assignment
                        </Button>
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/shipments/${shipment.id}`}>
                            <span>Inspect</span>
                            <ArrowRight size={13} />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Active Corridors & Fleet Snapshot */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Active Corridors Snapshot */}
          <Card className="lg:col-span-6 border-border bg-card shadow-xs">
            <CardHeader className="pb-4 border-b border-border/60 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-bold font-display flex items-center gap-2">
                  <Route size={18} className="text-primary" />
                  <span>Active Trade Corridors</span>
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Directional cross-border lanes registered for suggestion
                  ranking.
                </p>
              </div>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href="/fleet">
                  <span>Edit Corridors</span>
                  <ArrowRight size={13} />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-5">
              {activeCorridorsList.length === 0 ? (
                <EmptyState
                  icon={<Route size={26} />}
                  title="No Operating Corridors Configured"
                  description="Add your origin → destination trade corridors so exporters can assign shipments to your fleet."
                  action={
                    <Button asChild size="sm">
                      <Link href="/fleet">Configure Corridors</Link>
                    </Button>
                  }
                  className="my-2 p-6"
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeCorridorsList.map((corridor) => {
                    const originCode =
                      corridor.origin?.isoCode || corridor.originCountryId;
                    const destCode =
                      corridor.destination?.isoCode ||
                      corridor.destinationCountryId;
                    const originName = corridor.origin?.name || originCode;
                    const destName = corridor.destination?.name || destCode;

                    return (
                      <div
                        key={corridor.id}
                        className="rounded-lg border border-border bg-muted/20 p-3.5 flex items-center justify-between gap-2"
                      >
                        <div className="space-y-1 min-w-0">
                          <CorridorBadge
                            origin={originCode}
                            destination={destCode}
                            size="sm"
                          />
                          <p className="text-xs font-medium text-foreground truncate">
                            {originName} ➔ {destName}
                          </p>
                        </div>
                        <Badge variant="success" size="sm">
                          Active
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Fleet Capacity Snapshot */}
          <Card className="lg:col-span-6 border-border bg-card shadow-xs">
            <CardHeader className="pb-4 border-b border-border/60 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-bold font-display flex items-center gap-2">
                  <Truck size={18} className="text-primary" />
                  <span>Fleet Capacity Snapshot</span>
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Aggregate payload capacity:{" "}
                  <strong className="text-foreground font-mono tabular-nums">
                    {totalPayloadCapacityKg.toLocaleString()} kg
                  </strong>{" "}
                  across{" "}
                  <strong className="text-foreground tabular-nums">
                    {totalFleetVehicles}
                  </strong>{" "}
                  vehicles.
                </p>
              </div>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href="/fleet">
                  <span>Manage Fleet</span>
                  <ArrowRight size={13} />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-5">
              {fleetList.length === 0 ? (
                <EmptyState
                  icon={<Building2 size={26} />}
                  title="No Fleet Vehicles Registered"
                  description="Register your vehicle types, unit quantities, and payload ratings to qualify for cargo suggestions."
                  action={
                    <Button asChild size="sm">
                      <Link href="/fleet">Register Fleet Assets</Link>
                    </Button>
                  }
                  className="my-2 p-6"
                />
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
                  {fleetList.map((entry) => {
                    const label =
                      entry.vehicleType?.label ||
                      entry.vehicleType?.code ||
                      "Freight Vehicle";
                    const totalLineKg = entry.quantity * entry.maxPayloadKg;

                    return (
                      <div
                        key={entry.id}
                        className="p-3.5 bg-card flex items-center justify-between gap-3 text-xs tabular-nums"
                      >
                        <div className="space-y-0.5">
                          <p className="font-semibold text-foreground text-sm">
                            {label}
                          </p>
                          <p className="text-muted-foreground font-mono">
                            {entry.quantity} units ×{" "}
                            {entry.maxPayloadKg.toLocaleString()} kg max payload
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          size="sm"
                          className="font-mono tabular-nums"
                        >
                          {totalLineKg.toLocaleString()} kg
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <ProfileModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
        />
      </div>
    </RequireRole>
  );
}
