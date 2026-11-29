"use client";

import React, { useMemo } from "react";
import { History, Truck } from "lucide-react";
import type {
  OrderShipmentAssignmentDto,
  OrderShipmentEventDto,
} from "@afritrade/shared";
import { Card, CardContent, CardHeader, CardTitle } from "./Card";
import { Badge, OrderStatusBadge } from "./Badge";
import { cn } from "../lib/utils";

export interface ShipmentEventHistoryProps {
  events: OrderShipmentEventDto[];
  assignments?: OrderShipmentAssignmentDto[];
  isAdmin?: boolean;
  title?: string;
  subtitle?: string;
  emptyMessage?: string;
  className?: string;
}

function formatEventTimestamp(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ShipmentEventHistory({
  events,
  assignments = [],
  isAdmin = false,
  title = "Shipment Event History",
  subtitle = "Append-only chronological audit trail (RULES §6).",
  emptyMessage = "No shipment events logged yet.",
  className,
}: ShipmentEventHistoryProps) {
  const chronologicalEvents = useMemo(
    () =>
      [...events].sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      ),
    [events],
  );

  return (
    <Card className={cn("border-border bg-card shadow-xs", className)}>
      <CardHeader className="pb-4 border-b border-border/60 flex flex-row items-center justify-between gap-3">
        <div>
          <CardTitle className="text-base font-bold font-display flex items-center gap-2">
            <History size={18} className="text-primary shrink-0" />
            <span>{title}</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        </div>
        <Badge variant="outline" className="font-mono text-xs shrink-0">
          {chronologicalEvents.length}{" "}
          {chronologicalEvents.length === 1 ? "Event" : "Events"}
        </Badge>
      </CardHeader>

      <CardContent className="pt-5 space-y-6">
        {chronologicalEvents.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-6">
            {emptyMessage}
          </p>
        ) : (
          <ol className="relative border-l border-border ml-3 space-y-5">
            {chronologicalEvents.map((ev) => (
              <li key={ev.id} className="ml-5 space-y-1">
                <span className="absolute -left-2 flex h-4 w-4 items-center justify-center rounded-full bg-primary/20 ring-4 ring-card">
                  <span className="h-2 w-2 rounded-full bg-primary" />
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <OrderStatusBadge status={ev.status} size="sm" />
                  <time className="text-[11px] font-mono tabular-nums text-muted-foreground">
                    {formatEventTimestamp(ev.createdAt)}
                  </time>
                </div>
                {ev.note && (
                  <p className="text-xs text-foreground/90 pt-0.5">{ev.note}</p>
                )}
                {ev.actorRole && (
                  <p className="text-[11px] text-muted-foreground font-mono">
                    Logged by: {ev.actorRole}
                  </p>
                )}
                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-mono text-muted-foreground/80 pt-0.5">
                    <span>Event #{ev.id.slice(0, 8).toUpperCase()}</span>
                    {ev.actorName && (
                      <span>
                        Actor: {ev.actorName}
                        {ev.actorEmail ? ` (${ev.actorEmail})` : ""}
                      </span>
                    )}
                    {ev.actorId && (
                      <span>Actor ID: {ev.actorId.slice(0, 8)}...</span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}

        {isAdmin && assignments.length > 0 && (
          <div className="pt-4 border-t border-border/60 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold font-display text-foreground flex items-center gap-1.5">
                <Truck size={14} className="text-primary" />
                <span>Carrier Assignment History</span>
              </h4>
              <Badge variant="outline" className="font-mono text-[10px]">
                {assignments.length} Attempt{assignments.length === 1 ? "" : "s"}
              </Badge>
            </div>
            <div className="space-y-2">
              {assignments.map((assignment) => (
                <div
                  key={assignment.id}
                  className="rounded-lg border border-border/70 bg-muted/20 p-2.5 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {assignment.providerName ||
                        `Provider #${assignment.providerId.slice(0, 8).toUpperCase()}`}
                    </span>
                    <Badge
                      variant={
                        assignment.status === "ACCEPTED"
                          ? "success"
                          : assignment.status === "DECLINED"
                            ? "destructive"
                            : assignment.status === "ACTIVE"
                              ? "primary"
                              : "outline"
                      }
                      size="sm"
                    >
                      {assignment.status}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground font-mono">
                    <span>
                      Assigned by:{" "}
                      {assignment.assignedByName
                        ? `${assignment.assignedByName} (${assignment.assignedByRole})`
                        : assignment.assignedByRole}
                    </span>
                    <span>
                      {assignment.corridorMatched
                        ? "Corridor Match"
                        : "Off-Corridor"}
                    </span>
                    {typeof assignment.matchScore === "number" && (
                      <span>Score: {assignment.matchScore}</span>
                    )}
                    <span>
                      Assigned: {formatEventTimestamp(assignment.createdAt)}
                    </span>
                    {assignment.respondedAt && (
                      <span>
                        Responded:{" "}
                        {formatEventTimestamp(assignment.respondedAt)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
