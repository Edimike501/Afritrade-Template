"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  LifeBuoy,
  Plus,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ArrowRight,
  Flag,
  MessageSquare,
} from "lucide-react";
import { TicketStatus, type TicketDto } from "@afritrade/shared";
import {
  useMyTickets,
  useCreateTicket,
  useUploadMedia,
  ApiError,
} from "@afritrade/hooks";
import {
  Card,
  Badge,
  Button,
  EmptyState,
  ReportTicketDrawer,
  TICKET_REASON_LABELS,
  useAuth,
  type ReportTicketSubmitPayload,
} from "@afritrade/ui";
import { buildUploadMediaPayload } from "@/lib/file-to-base64";

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  switch (status) {
    case TicketStatus.RESOLVED:
      return (
        <Badge variant="success" size="sm" icon={<CheckCircle2 size={12} />}>
          RESOLVED
        </Badge>
      );
    case TicketStatus.DISMISSED:
      return (
        <Badge variant="secondary" size="sm" icon={<XCircle size={12} />}>
          DISMISSED
        </Badge>
      );
    case TicketStatus.IN_REVIEW:
      return (
        <Badge variant="primary" size="sm" icon={<Clock size={12} />}>
          IN_REVIEW
        </Badge>
      );
    case TicketStatus.OPEN:
    default:
      return (
        <Badge variant="warning" size="sm" icon={<AlertCircle size={12} />}>
          OPEN
        </Badge>
      );
  }
}

export function getTicketLinkedEntityLabel(ticket: TicketDto): {
  type: string;
  id: string;
  href?: string;
} {
  if (ticket.orderId) {
    return {
      type: "Order",
      id: ticket.orderId,
      href: `/orders/${ticket.orderId}`,
    };
  }
  if (ticket.requirementId) {
    return {
      type: "Requirement",
      id: ticket.requirementId,
      href: `/dashboard/requirements/${ticket.requirementId}`,
    };
  }
  if (ticket.bidId) {
    return { type: "Bid", id: ticket.bidId };
  }
  if (ticket.productId) {
    return {
      type: "Product",
      id: ticket.productId,
      href: `/marketplace/${ticket.productId}`,
    };
  }
  if (ticket.shipmentId) {
    return { type: "Shipment", id: ticket.shipmentId };
  }
  return {
    type: "Account",
    id: ticket.reportedUserId || ticket.reporterId,
  };
}

export function TicketsConsole() {
  const { user } = useAuth();
  const { data: tickets = [], isLoading, error } = useMyTickets();
  const createTicketMutation = useCreateTicket();
  const uploadMediaMutation = useUploadMedia();

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uploadedEvidenceId, setUploadedEvidenceId] = useState<
    string | undefined
  >(undefined);

  async function handleUploadEvidence(file: File): Promise<string | void> {
    try {
      const payload = await buildUploadMediaPayload(file);
      const asset = await uploadMediaMutation.mutateAsync(payload);
      setUploadedEvidenceId(asset.id);
      return asset.id;
    } catch (err: unknown) {
      if (err instanceof Error) {
        setSubmitError(err.message);
      }
    }
  }

  async function handleCreateTicket(payload: ReportTicketSubmitPayload) {
    setSubmitError(null);
    try {
      await createTicketMutation.mutateAsync({
        reason: payload.reason,
        description: payload.description,
        reportedUserId:
          user?.id ?? "00000000-0000-4000-8000-000000000001",
        ...(payload.mediaAssetId ? { mediaAssetId: payload.mediaAssetId } : {}),
      });
      setIsDrawerOpen(false);
      setUploadedEvidenceId(undefined);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else if (err instanceof Error) {
        setSubmitError(err.message);
      } else {
        setSubmitError("Unable to create support ticket.");
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground tracking-tight">
              Support &amp; Dispute Tickets
            </h1>
            <Badge variant="outline" size="sm">
              24h Response / 72h Resolution SLA
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Track reported order issues, requirement disputes, and counterparty
            compliance tickets handled by AfriTrade Trade Operations.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          leftIcon={<Plus size={16} />}
          onClick={() => {
            setSubmitError(null);
            setIsDrawerOpen(true);
          }}
        >
          New Support Ticket
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Card key={idx} className="h-32 animate-pulse bg-muted/40 p-5" />
          ))}
        </div>
      ) : error ? (
        <Card className="p-6 border-destructive/30 bg-destructive/10 text-destructive text-sm">
          Failed to load support tickets.
        </Card>
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No support tickets submitted"
          description="You don't have any active or historical dispute tickets. You can report an issue from any order, requirement, or product listing, or open a new support ticket here."
          action={
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Flag size={14} />}
              onClick={() => setIsDrawerOpen(true)}
            >
              New Support Ticket
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {tickets.map((ticket) => {
            const linked = getTicketLinkedEntityLabel(ticket);
            const reasonLabel =
              TICKET_REASON_LABELS[ticket.reason] ?? ticket.reason;

            return (
              <Card
                key={ticket.id}
                className="p-5 border border-border bg-card hover:border-primary/40 transition-colors space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-muted-foreground">
                        #{ticket.id.slice(0, 8).toUpperCase()}
                      </span>
                      <TicketStatusBadge status={ticket.status} />
                      <Badge variant="outline" size="sm" icon={<Flag size={11} />}>
                        {linked.type} #{linked.id.slice(0, 8).toUpperCase()}
                      </Badge>
                    </div>
                    <Link
                      href={`/tickets/${ticket.id}`}
                      className="block group"
                    >
                      <h3 className="font-display font-bold text-base text-foreground group-hover:text-primary transition-colors">
                        {reasonLabel}
                      </h3>
                    </Link>
                  </div>

                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`/tickets/${ticket.id}`}
                      className="inline-flex items-center gap-1.5"
                    >
                      <MessageSquare size={14} />
                      <span>Open Thread</span>
                      <ArrowRight size={13} />
                    </Link>
                  </Button>
                </div>

                <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                  {ticket.description}
                </p>

                <div className="pt-2.5 border-t border-border/50 flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted-foreground font-mono tabular-nums">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} className="text-primary" />
                      <span>
                        First Response Due:{" "}
                        {new Date(ticket.firstResponseDueAt).toLocaleString(
                          "en-GB",
                          {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <LifeBuoy size={12} className="text-accent" />
                      <span>
                        Resolution Due:{" "}
                        {new Date(ticket.resolutionDueAt).toLocaleString(
                          "en-GB",
                          {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </span>
                    </span>
                  </div>

                  <span>
                    Opened {new Date(ticket.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ReportTicketDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        targetType="User"
        targetId={user?.id}
        targetLabel={user?.fullName || "General Account Support"}
        onSubmit={handleCreateTicket}
        onUploadEvidence={handleUploadEvidence}
        uploadedMediaAssetId={uploadedEvidenceId}
        isSubmitting={createTicketMutation.isPending}
        isUploadingEvidence={uploadMediaMutation.isPending}
        error={submitError}
      />
    </div>
  );
}
