import React from "react";
import {
  Check,
  Warehouse,
  Truck,
  Scale,
  BadgeCheck,
  ChevronRight,
  XCircle,
} from "lucide-react";
import { OrderStatus } from "@afritrade/shared";
import { cn } from "../lib/utils";

export interface CarrierMilestoneMiniTrackerProps {
  currentStatus: OrderStatus;
  isCrossBorder?: boolean;
  className?: string;
}

interface CarrierMilestoneItem {
  status: OrderStatus;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const CARRIER_MILESTONES_MAP: Record<
  | OrderStatus.PICKED_UP
  | OrderStatus.IN_TRANSIT
  | OrderStatus.CUSTOMS
  | OrderStatus.DELIVERED,
  CarrierMilestoneItem
> = {
  [OrderStatus.PICKED_UP]: {
    status: OrderStatus.PICKED_UP,
    label: "Picked Up",
    icon: Warehouse,
  },
  [OrderStatus.IN_TRANSIT]: {
    status: OrderStatus.IN_TRANSIT,
    label: "In Transit",
    icon: Truck,
  },
  [OrderStatus.CUSTOMS]: {
    status: OrderStatus.CUSTOMS,
    label: "Customs",
    icon: Scale,
  },
  [OrderStatus.DELIVERED]: {
    status: OrderStatus.DELIVERED,
    label: "Delivered",
    icon: BadgeCheck,
  },
};

export function CarrierMilestoneMiniTracker({
  currentStatus,
  isCrossBorder = false,
  className,
}: CarrierMilestoneMiniTrackerProps) {
  // If cancelled, show a compact cancelled badge
  if (currentStatus === OrderStatus.CANCELLED) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-destructive/10 text-destructive border border-destructive/30",
          className
        )}
        role="status"
        aria-label="Shipment cancelled"
      >
        <XCircle size={14} className="shrink-0" />
        <span>Shipment Cancelled</span>
      </div>
    );
  }

  // Determine milestone list depending on domestic vs cross-border corridor
  const milestones: CarrierMilestoneItem[] = React.useMemo(() => {
    if (isCrossBorder || currentStatus === OrderStatus.CUSTOMS) {
      return [
        CARRIER_MILESTONES_MAP[OrderStatus.PICKED_UP],
        CARRIER_MILESTONES_MAP[OrderStatus.IN_TRANSIT],
        CARRIER_MILESTONES_MAP[OrderStatus.CUSTOMS],
        CARRIER_MILESTONES_MAP[OrderStatus.DELIVERED],
      ];
    }
    return [
      CARRIER_MILESTONES_MAP[OrderStatus.PICKED_UP],
      CARRIER_MILESTONES_MAP[OrderStatus.IN_TRANSIT],
      CARRIER_MILESTONES_MAP[OrderStatus.DELIVERED],
    ];
  }, [isCrossBorder, currentStatus]);

  // Find index of current milestone
  const activeIndex = milestones.findIndex((m) => m.status === currentStatus);
  const isAllCompleted = currentStatus === OrderStatus.COMPLETED;

  return (
    <nav
      className={cn(
        "inline-flex flex-wrap items-center gap-1 sm:gap-1.5 p-1 rounded-lg bg-secondary/60 border border-border/70 text-xs shadow-2xs",
        className
      )}
      role="group"
      aria-label="Carrier transport milestone tracker"
    >
      {milestones.map((milestone, idx) => {
        let isCompleted = false;
        let isCurrent = false;
        let isPending = false;

        if (isAllCompleted) {
          isCompleted = true;
        } else if (activeIndex !== -1) {
          isCompleted = idx < activeIndex;
          isCurrent = idx === activeIndex;
          isPending = idx > activeIndex;
        } else {
          // Pre-pickup states (e.g. LOGISTICS_ASSIGNED, READY_FOR_PICKUP)
          isPending = true;
        }

        const IconComponent = milestone.icon;

        return (
          <React.Fragment key={milestone.status}>
            {idx > 0 && (
              <ChevronRight
                size={12}
                className={cn(
                  "shrink-0 transition-colors",
                  isCompleted ? "text-primary/70" : "text-muted-foreground/30"
                )}
                aria-hidden="true"
              />
            )}
            <div
              className={cn(
                "inline-flex items-center gap-1.5 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[11px] transition-all select-none",
                isCurrent &&
                  "bg-primary text-primary-foreground font-bold shadow-xs ring-2 ring-primary/20",
                isCompleted &&
                  "bg-primary/10 text-primary font-semibold border border-primary/20",
                isPending &&
                  "text-muted-foreground/70 font-medium"
              )}
              aria-current={isCurrent ? "step" : undefined}
            >
              {isCompleted ? (
                <Check
                  size={11}
                  className="text-primary shrink-0"
                  strokeWidth={3}
                />
              ) : (
                <IconComponent
                  size={12}
                  className={cn(
                    "shrink-0",
                    isCurrent
                      ? "text-primary-foreground animate-pulse"
                      : "text-muted-foreground/60"
                  )}
                />
              )}
              <span>{milestone.label}</span>
            </div>
          </React.Fragment>
        );
      })}
    </nav>
  );
}
