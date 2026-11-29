"use client";

import React, { useState, useRef, useEffect } from "react";
import { Bell, Check, CheckCheck } from "lucide-react";
import type { NotificationDto } from "@afritrade/shared";
import { cn } from "../lib/utils";
import { Button } from "./Button";

export interface NotificationBellProps {
  notifications: NotificationDto[];
  unreadCount?: number;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onNotificationClick?: (notification: NotificationDto) => void;
  isLoading?: boolean;
  className?: string;
}

function formatNotificationTimestamp(isoDate: string): string {
  const date = new Date(isoDate);
  const timeMs = date.getTime();
  if (Number.isNaN(timeMs)) return isoDate;

  const diffMin = Math.floor((Date.now() - timeMs) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

export function NotificationBell({
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onNotificationClick,
  isLoading = false,
  className,
}: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const computedUnread =
    typeof unreadCount === "number"
      ? unreadCount
      : notifications.filter((n) => !n.readAt).length;

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className={cn("relative inline-block", className)}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={
          computedUnread > 0
            ? `Notifications (${computedUnread} unread)`
            : "Notifications"
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-sm border border-border bg-card text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bell size={18} />
        {computedUnread > 0 && (
          <span className="absolute -top-1 -right-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-mono font-bold text-primary-foreground tabular-nums shadow-xs">
            {computedUnread > 99 ? "99+" : computedUnread}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="absolute right-0 z-50 mt-2 w-80 sm:w-96 rounded-md border border-border bg-popover text-popover-foreground shadow-md overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border/60 bg-muted/30">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-bold text-sm text-foreground">
                Notifications
              </h3>
              {computedUnread > 0 && (
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-mono font-bold text-primary tabular-nums">
                  {computedUnread} new
                </span>
              )}
            </div>

            {notifications.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onMarkAllRead()}
                leftIcon={<CheckCheck size={13} />}
                className="h-7 px-2 text-xs text-primary"
              >
                Mark all read
              </Button>
            )}
          </div>

          {/* Notification List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-border/50">
            {isLoading ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Loading notifications…
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No notifications yet.
              </div>
            ) : (
              notifications.map((item) => {
                const isUnread = !item.readAt;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "p-3.5 transition-colors flex items-start justify-between gap-3",
                      isUnread
                        ? "bg-primary/5 hover:bg-primary/10"
                        : "bg-popover hover:bg-muted/30",
                    )}
                  >
                    <div
                      className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer"
                      onClick={() => {
                        if (isUnread) {
                          onMarkRead(item.id);
                        }
                        if (onNotificationClick) {
                          setIsOpen(false);
                          onNotificationClick(item);
                        }
                      }}
                    >
                      {isUnread ? (
                        <span
                          data-testid={`unread-dot-${item.id}`}
                          aria-label="Unread"
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                        />
                      ) : (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-transparent" />
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p
                            className={cn(
                              "text-xs truncate",
                              isUnread
                                ? "font-bold text-foreground"
                                : "font-medium text-foreground/90",
                            )}
                          >
                            {item.title}
                          </p>
                          <span className="text-[10px] font-mono text-muted-foreground shrink-0 tabular-nums">
                            {formatNotificationTimestamp(item.createdAt)}
                          </span>
                        </div>
                        {item.body && (
                          <p className="text-xs text-muted-foreground leading-snug break-words">
                            {item.body}
                          </p>
                        )}
                      </div>
                    </div>

                    {isUnread && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        aria-label={`Mark "${item.title}" as read`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xs border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                      >
                        <Check size={13} />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
