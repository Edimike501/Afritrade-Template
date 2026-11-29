"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Truck,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  Package,
  Route,
} from "lucide-react";
import { Role, OrderStatus } from "@afritrade/shared";
import {
  useMyLogisticsShipments,
  useRespondLogisticsAssignment,
  ApiError,
} from "@afritrade/hooks";
import {
  RequireRole,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  OrderStatusBadge,
  CorridorBadge,
  EmptyState,
} from "@afritrade/ui";
import {
  getShipmentAssignmentState,
  getShipmentCargoSummary,
  getShipmentCorridorCodes,
} from "@/lib/logistics-helpers";

type ShipmentFilterTab =
  | "ALL"
  | "PENDING_ACCEPTANCE"
  | "ACTIVE_TRANSIT"
  | "DELIVERED";

const FILTER_TABS: Array<{ id: ShipmentFilterTab; label: string }> = [
  { id: "ALL", label: "All Shipments" },
  { id: "PENDING_ACCEPTANCE", label: "Pending Acceptance" },
  { id: "ACTIVE_TRANSIT", label: "Active Transit & Customs" },
  { id: "DELIVERED", label: "Delivered" },
];

export default function LogisticsShipmentsPage() {
  const {
    data: shipments = [],
    isLoading,
    error,
    refetch,
  } = useMyLogisticsShipments();
  const respondAssignmentMutation = useRespondLogisticsAssignment();

  const [activeFilter, setActiveFilter] = useState<ShipmentFilterTab>("ALL");
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const filteredShipments = useMemo(() => {
    return shipments.filter((shipment) => {
      const assignmentState = getShipmentAssignmentState(shipment);
      if (activeFilter === "PENDING_ACCEPTANCE") {
        return assignmentState === "PENDING";
      }
      if (activeFilter === "ACTIVE_TRANSIT") {
        return (
          shipment.status === OrderStatus.PICKED_UP ||
          shipment.status === OrderStatus.IN_TRANSIT ||
          shipment.status === OrderStatus.CUSTOMS ||
          (shipment.status === OrderStatus.LOGISTICS_ASSIGNED &&
            assignmentState === "ACCEPTED")
        );
      }
      if (activeFilter === "DELIVERED") {
        return (
          shipment.status === OrderStatus.DELIVERED ||
          shipment.status === OrderStatus.COMPLETED
        );
      }
      return true;
    });
  }, [shipments, activeFilter]);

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
          ? "Shipment assignment accepted. Proceed to shipment detail to report pickup and transit milestones."
          : "Shipment assignment declined and released for re-assignment.",
      );
      refetch();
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

  return (
    <RequireRole roles={[Role.LOGISTICS]}>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2">
              <Truck size={14} className="text-primary" />
              <span>Carrier Dispatch &amp; Milestone Console</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground font-display">
              Assigned Freight Shipments
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Accept or decline corridor assignments and update real-time
              transport milestones from pickup through customs clearance to
              delivery.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="gap-1.5"
            >
              <RefreshCw size={15} />
              <span>Refresh</span>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href="/fleet">
                <Route size={15} />
                <span>Fleet &amp; Corridors</span>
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

        {/* Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter assigned shipments by status"
          className="flex flex-wrap items-center gap-2"
        >
          {FILTER_TABS.map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveFilter(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Shipments Console List */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-4 border-b border-border/60 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-bold font-display flex items-center gap-2">
              <Package size={18} className="text-primary" />
              <span>Assigned Shipments ({filteredShipments.length})</span>
            </CardTitle>
            <Badge variant="outline" className="font-mono text-xs tabular-nums">
              {shipments.length} Total Assigned
            </Badge>
          </CardHeader>

          <CardContent className="pt-5">
            {isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-24 w-full rounded-lg bg-muted/50 animate-pulse"
                  />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
                {error instanceof Error
                  ? error.message
                  : "Unable to load assigned shipments."}
              </div>
            ) : filteredShipments.length === 0 ? (
              <EmptyState
                icon={<Truck size={28} />}
                title="No Matching Assigned Shipments"
                description="When verified suppliers or trade operations assign your fleet to an order, it appears here for immediate acceptance and milestone tracking."
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link href="/fleet">Verify Corridor Coverage</Link>
                  </Button>
                }
                className="my-4"
              />
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                {filteredShipments.map((shipment) => {
                  const assignmentState = getShipmentAssignmentState(shipment);
                  const { origin, destination } =
                    getShipmentCorridorCodes(shipment);
                  const cargoSummary = getShipmentCargoSummary(shipment);
                  const isResponding = respondingId === shipment.id;

                  return (
                    <div
                      key={shipment.id}
                      className="p-4 bg-card flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-muted/20 transition-colors"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-xs text-foreground">
                            Order #{shipment.orderId.slice(0, 8).toUpperCase()}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            •
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            Shipment #{shipment.id.slice(0, 8).toUpperCase()}
                          </span>
                          <CorridorBadge
                            origin={origin}
                            destination={destination}
                            size="sm"
                          />
                          <OrderStatusBadge
                            status={shipment.status}
                            size="sm"
                          />
                          <Badge
                            variant={
                              assignmentState === "ACCEPTED"
                                ? "success"
                                : assignmentState === "DECLINED"
                                  ? "destructive"
                                  : "warning"
                            }
                            size="sm"
                            icon={
                              assignmentState === "ACCEPTED" ? (
                                <CheckCircle2 size={12} />
                              ) : assignmentState === "DECLINED" ? (
                                <XCircle size={12} />
                              ) : (
                                <Clock size={12} />
                              )
                            }
                          >
                            Assignment: {assignmentState}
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
                          {shipment.order?.requirement?.destinationCity && (
                            <span>
                              Destination City:{" "}
                              <strong className="text-foreground">
                                {shipment.order.requirement.destinationCity}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {assignmentState === "PENDING" && (
                          <>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              isLoading={isResponding}
                              leftIcon={<CheckCircle2 size={14} />}
                              onClick={() =>
                                handleRespond(shipment.id, "ACCEPTED")
                              }
                            >
                              Accept Assignment
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isResponding}
                              leftIcon={<XCircle size={14} />}
                              onClick={() =>
                                handleRespond(shipment.id, "DECLINED")
                              }
                            >
                              Decline Assignment
                            </Button>
                          </>
                        )}

                        <Button asChild variant="outline" size="sm">
                          <Link href={`/shipments/${shipment.id}`}>
                            <span>Manage Shipment</span>
                            <ArrowRight size={14} />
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
      </div>
    </RequireRole>
  );
}
