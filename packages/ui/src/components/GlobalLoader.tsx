"use client";

import React from "react";
import { cn } from "../lib/utils";

export interface GlobalLoaderProps {
  /** Optional status message shown beneath the spinner */
  label?: string;
  /** Size of the loader ring */
  size?: "sm" | "md" | "lg";
  /**
   * - `inline`: compact centered block (default, great for sections/cards)
   * - `fullscreen`: fixed viewport overlay with backdrop blur
   */
  variant?: "inline" | "fullscreen";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<GlobalLoaderProps["size"]>, string> = {
  sm: "h-5 w-5 border-2",
  md: "h-9 w-9 border-[3px]",
  lg: "h-12 w-12 border-[3px]",
};

export function GlobalLoader({
  label = "Loading...",
  size = "md",
  variant = "inline",
  className,
}: GlobalLoaderProps) {
  const content = (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center gap-3 text-center",
        variant === "inline" && "w-full py-12",
        className,
      )}
    >
      <div className="relative flex items-center justify-center">
        {/* Subtle outer halo */}
        <span
          aria-hidden="true"
          className={cn(
            "absolute rounded-full bg-primary/10 animate-ping",
            size === "sm" ? "h-6 w-6" : size === "md" ? "h-11 w-11" : "h-14 w-14",
          )}
          style={{ animationDuration: "1.8s" }}
        />
        {/* Crisp primary ring */}
        <span
          aria-hidden="true"
          className={cn(
            "relative rounded-full border-primary/20 border-t-primary animate-spin",
            SIZE_CLASSES[size],
          )}
        />
      </div>

      {label ? (
        <p className="text-xs font-medium tracking-wide text-muted-foreground">
          {label}
        </p>
      ) : (
        <span className="sr-only">Loading</span>
      )}
    </div>
  );

  if (variant === "fullscreen") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
        {content}
      </div>
    );
  }

  return content;
}
