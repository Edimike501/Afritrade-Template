"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  LifeBuoy,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  AlertCircle,
  ArrowRight,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  User,
} from "lucide-react";
import {
  Role,
  TICKET_REASONS,
  TicketStatus,
  type TicketDto,
  type TicketReason,
} from "@afritrade/shared";
import { useAdminTickets } from "@afritrade/hooks";
import {
  RequireAdmin,
  Card,
  Badge,
  Button,
  Dropdown,
  EmptyState,
  MetricCard,
  TICKET_REASON_LABELS,
  type DropdownOption,
} from "@afritrade/ui";
import {
  type SlaBadgeState,
  getFirstResponseSlaState,
  getResolutionSlaState,
  SlaStatusBadge,
  AdminTicketStatusBadge,
  TicketEntityDeepLinks,
} from "@/lib/ticket-sla";

const STATUS_FILTER_OPTIONS = [
  "ALL",
  TicketStatus.OPEN,
  TicketStatus.IN_REVIEW,
  TicketStatus.RESOLVED,
  TicketStatus.DISMISSED,
] as const;

const REASON_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: "ALL", label: "All Report Reasons" },
  ...(Object.values(TICKET_REASONS) as TicketReason[]).map((reason) => ({
    value: reason,
    label: TICKET_REASON_LABELS[reason] ?? reason,
  })),
];

export default function AdminTicketsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [reasonFilter, setReasonFilter] = useState<string>("ALL");
  const [page, setPage] = useState<number>(1);

  const {
    data: ticketsData,
    isLoading,
    refetch,
  } = useAdminTickets({
    status:
      statusFilter === "ALL" ? undefined : (statusFilter as TicketStatus),
    reason:
      reasonFilter === "ALL" ? undefined : (reasonFilter as TicketReason),
    page,
    limit: 20,
  });

  const tickets: TicketDto[] = ticketsData?.items ?? [];
  const totalTickets = ticketsData?.total ?? tickets.length;
  const totalPages = ticketsData?.totalPages ?? 1;

  const nowMs = Date.now();
  const activeCount = tickets.filter(
    (t) =>
      t.status === TicketStatus.OPEN || t.status === TicketStatus.IN_REVIEW,
  ).length;
  const breachedCount = tickets.filter(
    (t) =>
      getFirstResponseSlaState(t, nowMs) === "SLA Breached" ||
      getResolutionSlaState(t, nowMs) === "SLA Breached",
  ).length;
  const dueSoonCount = tickets.filter(
    (t) =>
      getFirstResponseSlaState(t, nowMs) === "Due Soon" ||
      getResolutionSlaState(t, nowMs) === "Due Soon",
  ).length;

  return (
    <RequireAdmin>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2">
              <LifeBuoy size={14} className="text-primary" />
              <span>
                Trade Operations Dispute Resolution · 24h First Response / 72h
                Resolution SLA
              </span>
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
              Support &amp; Incident Tickets Queue
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Triage reported trade orders, requirements, bids, products, and
              counterparty violations with real-time SLA tracking and trust
              demotion enforcement.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw size={14} />}
            onClick={() => refetch()}
          >
            Refresh Queue
          </Button>
        </div>

        {/* KPI Summary Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Total Filtered Tickets"
            value={String(totalTickets)}
            subtitle="Matching active filters"
          />
          <MetricCard
            label="Open / In Review"
            value={String(activeCount)}
            subtitle="Requires active operations triage"
          />
          <MetricCard
            label="Approaching SLA Window"
            value={String(dueSoonCount)}
            subtitle="First response < 4h or resolution < 12h"
          />
          <MetricCard
            label="SLA Breached"
            value={String(breachedCount)}
            subtitle="Immediate escalation required"
          />
        </div>

        {/* Filter Controls */}
        <Card className="p-4 bg-card border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTER_OPTIONS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted/60 text-muted-foreground hover:text-foreground"
                }`}
              >
                {st === "ALL" ? "All Statuses" : st}
              </button>
            ))}
          </div>

          <div className="w-full md:w-72">
            <Dropdown<string>
              id="admin-tickets-reason-filter"
              value={reasonFilter}
              onChange={(val) => {
                setReasonFilter(val);
                setPage(1);
              }}
              options={REASON_FILTER_OPTIONS}
              showSearch={false}
            />
          </div>
        </Card>

        {/* Tickets List */}
        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Card key={idx} className="h-36 animate-pulse bg-muted/40 p-5" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <EmptyState
            title="No Support Tickets Matching Filters"
            description="There are currently no support or dispute tickets matching the selected status and reason filters."
          />
        ) : (
          <div className="space-y-4">
            {tickets.map((ticket) => {
              const firstResponseState = getFirstResponseSlaState(
                ticket,
                nowMs,
              );
              const resolutionState = getResolutionSlaState(ticket, nowMs);
              const reasonLabel =
                TICKET_REASON_LABELS[ticket.reason] ?? ticket.reason;

              return (
                <Card
                  key={ticket.id}
                  className="p-5 bg-card border-border hover:border-primary/40 transition-colors space-y-3.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-muted-foreground">
                          #{ticket.id.slice(0, 8).toUpperCase()}
                        </span>
                        <AdminTicketStatusBadge status={ticket.status} />
                        <Badge
                          variant="outline"
                          size="sm"
                          icon={<ShieldAlert size={11} />}
                        >
                          {reasonLabel}
                        </Badge>
                        <span className="text-xs text-muted-foreground font-mono">
                          Reporter:{" "}
                          {ticket.reporterName ||
                            `#${ticket.reporterId.slice(0, 8)}`}
                        </span>
                      </div>

                      <Link
                        href={`/tickets/${ticket.id}`}
                        className="block group"
                      >
                        <h2 className="font-display font-bold text-base text-foreground group-hover:text-primary transition-colors">
                          {reasonLabel} — Case #{ticket.id.slice(0, 8)}
                        </h2>
                      </Link>
                    </div>

                    <Button asChild variant="primary" size="sm">
                      <Link
                        href={`/tickets/${ticket.id}`}
                        className="inline-flex items-center gap-1.5"
                      >
                        <span>Inspect &amp; Resolve</span>
                        <ArrowRight size={14} />
                      </Link>
                    </Button>
                  </div>

                  <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 leading-relaxed">
                    {ticket.description}
                  </p>

                  {/* Deep Links & SLA Badges Row */}
                  <div className="pt-3 border-t border-border/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <TicketEntityDeepLinks ticket={ticket} />

                    <div className="flex flex-wrap items-center gap-2">
                      <SlaStatusBadge
                        label="24h First Response"
                        state={firstResponseState}
                      />
                      <SlaStatusBadge
                        label="72h Resolution"
                        state={resolutionState}
                      />
                    </div>
                  </div>
                </Card>
              );
            })}

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-muted-foreground font-mono tabular-nums">
                  Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </RequireAdmin>
  );
}
