"use client";

import React, { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { Role } from "@afritrade/shared";
import {
  useAuth,
  BrandLogo,
  Sheet,
  NotificationBell,
  ThemeToggle,
} from "@afritrade/ui";
import {
  useNotifications,
  useUnreadNotificationCount,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
} from "@afritrade/hooks";
import { DashboardSidebar } from "@/components/SidebarNav";
import { CurrencySelector } from "@/components/CurrencySelector";
import { resolveWebNotificationRoute } from "@/lib/notification-routes";

interface DashboardLayoutProps {
  children: ReactNode;
  buyer: ReactNode;
  supplier: ReactNode;
  logistics: ReactNode;
}

function DashboardSkeleton() {
  return (
    <div
      className="min-h-screen bg-background flex flex-col md:flex-row antialiased"
      aria-busy="true"
      aria-label="Loading dashboard session"
    >
      {/* Desktop Sidebar Skeleton */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 z-40 w-64 h-screen bg-card border-r border-border flex-col justify-between p-5 animate-pulse">
        <div className="space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-muted" />
              <div className="space-y-1.5">
                <div className="h-4 w-24 rounded-sm bg-muted" />
                <div className="h-2.5 w-14 rounded-sm bg-muted/70" />
              </div>
            </div>
            <div className="h-5 w-14 rounded-full bg-muted" />
          </div>

          <div className="space-y-2">
            <div className="h-3 w-28 rounded-sm bg-muted/70" />
            <div className="h-9 w-full rounded-sm bg-muted" />
          </div>

          <div className="space-y-2 pt-2">
            <div className="h-3 w-12 rounded-sm bg-muted/70 mb-3" />
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-10 w-full rounded-lg bg-muted/80" />
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-border flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-muted shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-24 rounded-sm bg-muted" />
            <div className="h-2.5 w-32 rounded-sm bg-muted/70" />
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar Skeleton */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-16 bg-card border-b border-border animate-pulse">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-muted" />
          <div className="h-4 w-24 rounded-sm bg-muted" />
        </div>
        <div className="w-10 h-10 rounded-lg bg-muted" />
      </header>

      {/* Main Content Area Skeleton */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen min-w-0">
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6 animate-pulse">
          {/* Page Header Placeholder */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
            <div className="space-y-2">
              <div className="h-7 w-56 rounded-sm bg-muted" />
              <div className="h-4 w-80 max-w-full rounded-sm bg-muted/70" />
            </div>
            <div className="flex items-center gap-3">
              <div className="h-9 w-28 rounded-sm bg-muted" />
              <div className="h-9 w-24 rounded-sm bg-muted" />
            </div>
          </div>

          {/* KPI Metric Cards Placeholder */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="p-5 rounded-md bg-card border border-border space-y-3"
              >
                <div className="h-3.5 w-24 rounded-sm bg-muted/80" />
                <div className="h-7 w-20 rounded-sm bg-muted" />
                <div className="h-3 w-32 rounded-sm bg-muted/60" />
              </div>
            ))}
          </div>

          {/* Main Table / Activity Card Placeholder */}
          <div className="p-6 rounded-md bg-card border border-border space-y-4">
            <div className="h-5 w-44 rounded-sm bg-muted" />
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-12 w-full rounded-sm bg-muted/60" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RoleDashboardLayout({
  children,
  buyer,
  supplier,
  logistics,
}: DashboardLayoutProps) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const notificationsEnabled = !loading && Boolean(user);
  const { data: notificationsData, isLoading: notificationsLoading } =
    useNotifications({ limit: 20 }, { enabled: notificationsEnabled });
  const { data: unreadCountData } = useUnreadNotificationCount({
    enabled: notificationsEnabled,
  });
  const markReadMutation = useMarkNotificationRead();
  const markAllReadMutation = useMarkAllNotificationsRead();

  React.useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return <DashboardSkeleton />;
  }

  // Determine active role
  const isBuyer = user.role === Role.BUYER;
  const isSupplier = user.role === Role.SUPPLIER;
  const isLogistics = user.role === Role.LOGISTICS;

  if (!isBuyer && !isSupplier && !isLogistics) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md w-full p-6 rounded-lg bg-card border border-destructive/30 text-destructive text-sm text-center">
          Unauthorized: You do not have permissions to access this dashboard.
        </div>
      </div>
    );
  }

  const activeRole = isBuyer
    ? Role.BUYER
    : isSupplier
      ? Role.SUPPLIER
      : Role.LOGISTICS;

  const activeSlot = isBuyer ? buyer : isSupplier ? supplier : logistics;
  const roleContextLabel = isBuyer
    ? "Buyer Procurement Console"
    : isSupplier
      ? "Supplier Trade Console"
      : "Logistics Fleet Console";
  const notificationItems = notificationsData?.items ?? [];
  const unreadCount =
    unreadCountData?.unreadCount ?? notificationsData?.unreadCount;

  const handleNotificationClick = (
    notification: (typeof notificationItems)[number],
  ) => {
    const target = resolveWebNotificationRoute(notification, activeRole);
    if (target) {
      router.push(target);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row antialiased">
      {/* Desktop Left Sidebar */}
      <div className="hidden md:block fixed inset-y-0 left-0 z-40 w-64 h-screen">
        <DashboardSidebar role={activeRole} />
      </div>

      {/* Mobile Top App Bar with Drawer Toggle */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-16 bg-card border-b border-border">
        <div className="flex items-center gap-2">
          <Link href="/" className="flex items-center gap-2">
            <BrandLogo size={30} showText={true} />
          </Link>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
            {isBuyer ? "Buyer" : isSupplier ? "Supplier" : "Logistics"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <NotificationBell
            notifications={notificationItems}
            unreadCount={unreadCount}
            isLoading={notificationsLoading}
            onMarkRead={(id) => markReadMutation.mutate(id)}
            onMarkAllRead={() => markAllReadMutation.mutate()}
            onNotificationClick={handleNotificationClick}
          />
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="inline-flex items-center justify-center min-w-11 min-h-11 p-2 rounded-lg text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Open navigation menu"
          >
            <Menu size={24} />
          </button>
        </div>
      </header>

      {/* Mobile Drawer (Sheet) */}
      <Sheet
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        side="left"
        className="p-0 w-72 max-w-[85vw]"
      >
        <DashboardSidebar
          role={activeRole}
          onItemClick={() => setMobileDrawerOpen(false)}
          className="w-full h-full border-none"
        />
      </Sheet>

      {/* Main Content Area */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen min-w-0">
        {/* Persistent Top Utility Bar */}
        <header className="hidden md:flex sticky top-0 z-30 h-16 px-6 lg:px-8 bg-card/90 backdrop-blur-md border-b border-border items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-primary" />
            <span className="font-display font-bold text-sm text-foreground">
              {roleContextLabel}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <CurrencySelector showLabel={false} size="sm" />
            <ThemeToggle size={18} />
            <NotificationBell
              notifications={notificationItems}
              unreadCount={unreadCount}
              isLoading={notificationsLoading}
              onMarkRead={(id) => markReadMutation.mutate(id)}
              onMarkAllRead={() => markAllReadMutation.mutate()}
              onNotificationClick={handleNotificationClick}
            />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeSlot || children}
        </main>
      </div>
    </div>
  );
}
