import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldCheck,
  XCircle,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { Role, TicketStatus } from "@afritrade/shared";
import type { TicketDto } from "@afritrade/hooks";
import { Badge } from "@afritrade/ui";

export type SlaBadgeState =
  | "Responded"
  | "Resolved"
  | "On Track"
  | "Due Soon"
  | "SLA Breached";

export function getFirstResponseSlaState(
  ticket: TicketDto & { firstRespondedAt?: string | null },
  nowMs: number = Date.now(),
): SlaBadgeState {
  const hasAdminMessage = (ticket.messages ?? []).some(
    (m) => m.authorRole === Role.ADMIN,
  );
  if (
    Boolean(ticket.firstRespondedAt) ||
    hasAdminMessage ||
    ticket.status !== TicketStatus.OPEN
  ) {
    return "Responded";
  }

  const dueMs = new Date(ticket.firstResponseDueAt).getTime();
  if (Number.isNaN(dueMs)) return "On Track";
  if (dueMs < nowMs) return "SLA Breached";
  if (dueMs - nowMs <= 4 * 60 * 60 * 1000) return "Due Soon";
  return "On Track";
}

export function getResolutionSlaState(
  ticket: TicketDto,
  nowMs: number = Date.now(),
): SlaBadgeState {
  if (
    Boolean(ticket.resolvedAt) ||
    ticket.status === TicketStatus.RESOLVED ||
    ticket.status === TicketStatus.DISMISSED
  ) {
    return "Resolved";
  }

  const dueMs = new Date(ticket.resolutionDueAt).getTime();
  if (Number.isNaN(dueMs)) return "On Track";
  if (dueMs < nowMs) return "SLA Breached";
  if (dueMs - nowMs <= 12 * 60 * 60 * 1000) return "Due Soon";
  return "On Track";
}

export function SlaStatusBadge({
  label,
  state,
}: {
  label: string;
  state: SlaBadgeState;
}) {
  switch (state) {
    case "Responded":
    case "Resolved":
      return (
        <Badge variant="success" size="sm" icon={<CheckCircle2 size={11} />}>
          {label}: {state}
        </Badge>
      );
    case "SLA Breached":
      return (
        <Badge
          variant="destructive"
          size="sm"
          icon={<AlertTriangle size={11} />}
        >
          {label}: {state}
        </Badge>
      );
    case "Due Soon":
      return (
        <Badge variant="warning" size="sm" icon={<Clock size={11} />}>
          {label}: {state}
        </Badge>
      );
    case "On Track":
    default:
      return (
        <Badge variant="outline" size="sm" icon={<ShieldCheck size={11} />}>
          {label}: {state}
        </Badge>
      );
  }
}

export function AdminTicketStatusBadge({ status }: { status: TicketStatus }) {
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

export function TicketEntityDeepLinks({ ticket }: { ticket: TicketDto }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {ticket.orderId && (
        <Link
          href={`/orders/${ticket.orderId}`}
          className="inline-flex items-center gap-1 rounded-sm border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors"
        >
          <span>Order #{ticket.orderId.slice(0, 8)}</span>
          <ExternalLink size={11} />
        </Link>
      )}
      {ticket.requirementId && (
        <Link
          href="/moderation"
          className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground hover:border-primary/40 transition-colors"
        >
          <span>Requirement #{ticket.requirementId.slice(0, 8)}</span>
        </Link>
      )}
      {ticket.bidId && (
        <span className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
          Bid #{ticket.bidId.slice(0, 8)}
        </span>
      )}
      {ticket.productId && (
        <span className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
          Product #{ticket.productId.slice(0, 8)}
        </span>
      )}
      {ticket.shipmentId && (
        <span className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
          Shipment #{ticket.shipmentId.slice(0, 8)}
        </span>
      )}
      {ticket.reportedUserId && (
        <Link
          href={`/users`}
          className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground hover:border-primary/40 transition-colors"
        >
          <span>User #{ticket.reportedUserId.slice(0, 8)}</span>
        </Link>
      )}
    </div>
  );
}
