import React from "react";
import { Tag } from "lucide-react";
import { cn } from "../lib/utils";
import { Badge } from "./Badge";

export interface CategoryBadgeCategoryRef {
  id?: string;
  slug?: string;
  name: string;
}

export interface CategoryBadgeMeasureUnitRef {
  code?: string;
  name?: string;
  symbol?: string;
}

export interface CategoryBadgeProps {
  category: CategoryBadgeCategoryRef | string;
  measureUnit?: CategoryBadgeMeasureUnitRef | string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function CategoryBadge({
  category,
  measureUnit,
  size = "sm",
  className,
}: CategoryBadgeProps) {
  const categoryName =
    typeof category === "string" ? category : category.name;

  const unitLabel =
    typeof measureUnit === "string"
      ? measureUnit
      : measureUnit
        ? measureUnit.symbol || measureUnit.name || measureUnit.code || null
        : null;

  const iconSize = size === "sm" ? 12 : size === "lg" ? 16 : 14;

  return (
    <Badge
      variant="secondary"
      size={size}
      className={cn("font-medium max-w-full min-w-0", className)}
      icon={<Tag size={iconSize} className="text-primary shrink-0" />}
    >
      <span className="truncate max-w-[240px]" title={categoryName}>
        {categoryName}
      </span>
      {unitLabel && (
        <span className="ml-1.5 shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
          {unitLabel}
        </span>
      )}
    </Badge>
  );
}
