"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Truck,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Flag,
  Warehouse,
  Scale,
  BadgeCheck,
  Package,
} from "lucide-react";
import {
  Role,
  OrderStatus,
  ORDER_STATUS_LABELS,
} from "@afritrade/shared";
import {
  useMyLogisticsShipments,
  useRespondLogisticsAssignment,
  useUpdateLogisticsShipmentStatus,
  useCreateTicket,
  useUploadMedia,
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
  OrderTracker,
  CarrierMilestoneMiniTracker,
  ShipmentEventHistory,
  CorridorBadge,
  ReportTicketDrawer,
  type ReportTicketSubmitPayload,
} from "@afritrade/ui";
import { buildUploadMediaPayload } from "@/lib/file-to-base64";
import {
  getShipmentAssignmentState,
  getShipmentCargoSummary,
  getShipmentCorridorCodes,
} from "@/lib/logistics-helpers";

type CarrierMilestoneStatus =
  | OrderStatus.PICKED_UP
  | OrderStatus.IN_TRANSIT
  | OrderStatus.CUSTOMS
  | OrderStatus.DELIVERED;

const MILESTONE_ACTION_LABELS: Record<
  CarrierMilestoneStatus,
  { label: string; description: string; icon: React.ComponentType<any> }
> = {
  [OrderStatus.PICKED_UP]: {
    label: "Confirm Cargo Picked Up (PICKED_UP)",
    description:
      "Confirm physical collection of the commodity lot from the exporter warehouse.",
    icon: Warehouse,
  },
  [OrderStatus.IN_TRANSIT]: {
    label: "Advance to In Transit (IN_TRANSIT)",
    description:
      "Confirm vehicle departure along the designated cross-border trade corridor.",
    icon: Truck,
  },
  [OrderStatus.CUSTOMS]: {
    label: "Log Arrival at Border Customs (CUSTOMS)",
    description:
      "Record arrival at the border post for AfCFTA statutory inspection and clearance.",
    icon: Scale,
  },
  [OrderStatus.DELIVERED]: {
    label: "Confirm Final Consignee Delivery (DELIVERED)",
    description:
      "Record successful handover at the buyer destination facility or port.",
    icon: BadgeCheck,
  },
};

export default function LogisticsShipmentDetailPage() {
  const params = useParams();
  const id = params?.id as string;

  const {
    data: shipments = [],
    isLoading,
    error,
    refetch,
  } = useMyLogisticsShipments();

  const respondAssignmentMutation = useRespondLogisticsAssignment();
  const updateShipmentStatusMutation = useUpdateLogisticsShipmentStatus();
  const createTicketMutation = useCreateTicket();
  const uploadMediaMutation = useUploadMedia();

  const [declineNote, setDeclineNote] = useState("");
  const [milestoneNote, setMilestoneNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [uploadedEvidenceId, setUploadedEvidenceId] = useState<
    string | undefined
  >(undefined);

  const shipment = useMemo(
    () => shipments.find((s) => s.id === id || s.orderId === id),
    [shipments, id],
  );

  const chronologicalEvents = useMemo(() => {
    const list = [...(shipment?.events ?? [])];
    return list.sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  }, [shipment?.events]);

  async function handleRespondAssignment(decision: "ACCEPTED" | "DECLINED") {
    if (!shipment) return;
    setActionError(null);
    setActionSuccess(null);

    try {
      await respondAssignmentMutation.mutateAsync({
        shipmentId: shipment.id,
        input: {
          decision,
          ...(declineNote.trim() ? { note: declineNote.trim() } : {}),
        },
      });
      setDeclineNote("");
      setActionSuccess(
        decision === "ACCEPTED"
          ? "Assignment accepted. Transport Milestone Progression Console is now unlocked."
          : "Assignment declined and returned to the exporter/admin assignment queue.",
      );
      refetch();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError("Unable to submit assignment response.");
      }
    }
  }

  async function handleAdvanceMilestone(targetStatus: CarrierMilestoneStatus) {
    if (!shipment) return;
    setActionError(null);
    setActionSuccess(null);

    try {
      await updateShipmentStatusMutation.mutateAsync({
        shipmentId: shipment.id,
        input: {
          status: targetStatus,
          ...(milestoneNote.trim() ? { note: milestoneNote.trim() } : {}),
        },
      });
      setMilestoneNote("");
      setActionSuccess(
        `Shipment milestone advanced to ${ORDER_STATUS_LABELS[targetStatus]} (${targetStatus}). Append-only event recorded.`,
      );
      refetch();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError("Unable to advance shipment status.");
      }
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
    if (!shipment) return;
    setReportError(null);
    try {
      await createTicketMutation.mutateAsync({
        shipmentId: shipment.id,
        orderId: shipment.orderId,
        reason: payload.reason,
        description: payload.description,
        ...(payload.mediaAssetId ? { mediaAssetId: payload.mediaAssetId } : {}),
      });
      setIsReportOpen(false);
      setUploadedEvidenceId(undefined);
      setActionSuccess(
        "Shipment incident ticket submitted to AfriTrade Trade Operations.",
      );
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setReportError(err.message);
      } else if (err instanceof Error) {
        setReportError(err.message);
      } else {
        setReportError("Unable to submit shipment issue ticket.");
      }
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto py-8 space-y-6 animate-pulse">
        <div className="h-8 w-48 bg-muted rounded" />
        <div className="h-36 bg-muted rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-80 bg-muted rounded-xl" />
          <div className="lg:col-span-5 h-80 bg-muted rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !shipment) {
    return (
      <RequireRole roles={[Role.LOGISTICS]}>
        <div className="max-w-xl mx-auto py-12">
          <Card className="p-8 text-center space-y-4">
            <AlertTriangle size={36} className="mx-auto text-destructive" />
            <h2 className="font-display font-bold text-lg text-foreground">
              Shipment Not Found
            </h2>
            <p className="text-xs text-muted-foreground">
              The requested shipment could not be found in your assigned carrier
              queue.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href="/shipments">Back to Assigned Shipments</Link>
            </Button>
          </Card>
        </div>
      </RequireRole>
    );
  }

  const assignmentState = getShipmentAssignmentState(shipment);
  const { origin, destination } = getShipmentCorridorCodes(shipment);
  const cargoSummary = getShipmentCargoSummary(shipment);
  const isCrossBorder = Boolean(
    origin &&
      destination &&
      origin !== "ORIG" &&
      destination !== "DEST" &&
      origin !== destination,
  );

  const nextMilestone = useMemo<CarrierMilestoneStatus | null>(() => {
    switch (shipment.status) {
      case OrderStatus.LOGISTICS_ASSIGNED:
      case OrderStatus.READY_FOR_PICKUP:
        return OrderStatus.PICKED_UP;
      case OrderStatus.PICKED_UP:
        return OrderStatus.IN_TRANSIT;
      case OrderStatus.IN_TRANSIT:
        return isCrossBorder ? OrderStatus.CUSTOMS : OrderStatus.DELIVERED;
      case OrderStatus.CUSTOMS:
        return OrderStatus.DELIVERED;
      default:
        return null;
    }
  }, [shipment.status, isCrossBorder]);

  const nextMilestoneMeta = nextMilestone
    ? MILESTONE_ACTION_LABELS[nextMilestone]
    : null;

  return (
    <RequireRole roles={[Role.LOGISTICS]}>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Bar: Back Link + Report Shipment Issue */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/shipments"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline group"
          >
            <ArrowLeft
              size={16}
              className="group-hover:-translate-x-0.5 transition-transform"
            />
            <span>Back to Assigned Shipments</span>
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
            Report Shipment Issue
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

        {/* Shipment Summary Header Card */}
        <Card className="p-6 bg-card border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
                Shipment #{shipment.id.slice(0, 8).toUpperCase()}
              </h1>
              <CorridorBadge
                origin={origin}
                destination={destination}
                size="md"
              />
              <OrderStatusBadge status={shipment.status} />
              <Badge
                variant={
                  assignmentState === "ACCEPTED"
                    ? "success"
                    : assignmentState === "DECLINED"
                      ? "destructive"
                      : "warning"
                }
                size="sm"
              >
                Assignment: {assignmentState}
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Order{" "}
              <span className="font-mono font-semibold text-foreground">
                #{shipment.orderId.slice(0, 8).toUpperCase()}
              </span>{" "}
              • {cargoSummary}
            </p>
          </div>
        </Card>

        {/* Horizontal Stepper (Rule 22) */}
        <section aria-label="Shipment Milestone Stepper">
          <OrderTracker
            currentStatus={shipment.status}
            showCustoms={isCrossBorder}
            events={chronologicalEvents.map((ev) => ({
              status: ev.status,
              timestamp: ev.createdAt,
              note: ev.note ?? undefined,
            }))}
          />
        </section>

        {/* Two-Column Console: Decision / Milestone Progression + Append-Only Event History */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Assignment Decision OR Transport Milestone Progression */}
          <div className="lg:col-span-7 space-y-6">
            {assignmentState === "PENDING" && (
              <Card className="border-primary/40 bg-primary/5 shadow-xs">
                <CardHeader className="pb-4 border-b border-border/60">
                  <CardTitle className="text-base font-bold font-display flex items-center gap-2">
                    <Clock size={18} className="text-primary" />
                    <span>Assignment Decision Required</span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-1">
                    Review the corridor route and cargo specification below, then
                    accept the assignment to unlock transport milestone
                    reporting, or decline with an optional dispatch note.
                  </p>
                </CardHeader>
                <CardContent className="pt-5 space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="assignment-response-note"
                      className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
                    >
                      Dispatch Response Note (Optional)
                    </label>
                    <textarea
                      id="assignment-response-note"
                      rows={2}
                      placeholder="Add vehicle registration plate, driver contact, or reason for declining..."
                      value={declineNote}
                      onChange={(e) => setDeclineNote(e.target.value)}
                      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={respondAssignmentMutation.isPending}
                      leftIcon={<CheckCircle2 size={15} />}
                      onClick={() => handleRespondAssignment("ACCEPTED")}
                    >
                      Accept Assignment
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={respondAssignmentMutation.isPending}
                      leftIcon={<XCircle size={15} />}
                      onClick={() => handleRespondAssignment("DECLINED")}
                    >
                      Decline Assignment
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Transport Milestone Progression Console (when ACCEPTED) */}
            {assignmentState === "ACCEPTED" && (
              <Card className="border-border bg-card shadow-xs">
                <CardHeader className="pb-4 border-b border-border/60">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base font-bold font-display flex items-center gap-2">
                        <Truck size={18} className="text-primary" />
                        <span>Transport Milestone Progression Console</span>
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-1">
                        Advance the shipment through strict{" "}
                        {isCrossBorder ? "cross-border" : "domestic"} freight
                        milestones. Every status update writes an immutable
                        record to the shipment event log.
                      </p>
                    </div>
                    <CarrierMilestoneMiniTracker
                      currentStatus={shipment.status}
                      isCrossBorder={isCrossBorder}
                    />
                  </div>
                </CardHeader>

                <CardContent className="pt-5 space-y-5">
                  {nextMilestone && nextMilestoneMeta ? (
                    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-lg bg-primary/15 text-primary shrink-0">
                          <nextMilestoneMeta.icon size={20} />
                        </div>
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-primary block">
                            Next Required Carrier Milestone
                          </span>
                          <h3 className="font-display font-bold text-base text-foreground mt-0.5">
                            {ORDER_STATUS_LABELS[nextMilestone]} (
                            {nextMilestone})
                          </h3>
                          <p className="text-xs text-muted-foreground mt-1">
                            {nextMilestoneMeta.description}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="milestone-note"
                          className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
                        >
                          Milestone Telemetry / Waybill Note (Optional)
                        </label>
                        <textarea
                          id="milestone-note"
                          rows={2}
                          placeholder="e.g. Loaded onto 40ft Flatbed #LAG-492-XA, seal #AF-8821 verified at origin warehouse..."
                          value={milestoneNote}
                          onChange={(e) => setMilestoneNote(e.target.value)}
                          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        />
                      </div>

                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          isLoading={updateShipmentStatusMutation.isPending}
                          onClick={() => handleAdvanceMilestone(nextMilestone)}
                        >
                          {nextMilestoneMeta.label}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center gap-3">
                      <CheckCircle2
                        size={24}
                        className="text-emerald-600 dark:text-emerald-400 shrink-0"
                      />
                      <div>
                        <p className="font-bold text-sm text-foreground">
                          All Carrier Transport Milestones Completed
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          This shipment has reached{" "}
                          <strong>
                            {ORDER_STATUS_LABELS[shipment.status]}
                          </strong>
                          . No further carrier transitions are required.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Cargo & Consignee Manifest Card */}
                  <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3 text-xs">
                    <div className="flex items-center gap-2 font-bold text-foreground">
                      <Package size={15} className="text-primary" />
                      <span>Waybill &amp; Cargo Manifest Summary</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-muted-foreground block">
                          Exporter (Origin)
                        </span>
                        <strong className="text-foreground">
                          {shipment.order?.seller?.businessName ||
                            "Verified Exporter"}{" "}
                          ({origin})
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">
                          Consignee (Destination)
                        </span>
                        <strong className="text-foreground">
                          {shipment.order?.buyer?.fullName || "Verified Buyer"}{" "}
                          ({destination})
                        </strong>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-muted-foreground block">
                          Cargo Specification
                        </span>
                        <strong className="text-foreground">
                          {cargoSummary}
                        </strong>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column: Append-Only Shipment Event History */}
          <div className="lg:col-span-5">
            <ShipmentEventHistory events={chronologicalEvents} />
          </div>
        </div>

        <ReportTicketDrawer
          isOpen={isReportOpen}
          onClose={() => setIsReportOpen(false)}
          targetType="Shipment"
          targetId={shipment.id}
          targetLabel={`Shipment #${shipment.id.slice(0, 8).toUpperCase()} (Order #${shipment.orderId.slice(0, 8).toUpperCase()})`}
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
