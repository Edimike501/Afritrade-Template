"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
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
import { AdminSidebar } from "./AdminSidebar";
import { resolveAdminNotificationRoute } from "@/lib/notification-routes";

export interface AdminShellProps {
  children: React.ReactNode;
}

export function AdminShell({ children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, signOut } = useAuth();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Login page does not use the full admin shell layout
  const isLoginPage = pathname === "/login";
  const notificationsEnabled = !isLoginPage && !loading && Boolean(user);
  const { data: notificationsData, isLoading: notificationsLoading } =
    useNotifications({ limit: 20 }, { enabled: notificationsEnabled });
  const { data: unreadCountData } = useUnreadNotificationCount({
    enabled: notificationsEnabled,
  });
  const markReadMutation = useMarkNotificationRead();
  const markAllReadMutation = useMarkAllNotificationsRead();

  if (isLoginPage) {
    return <main className="min-h-screen bg-background">{children}</main>;
  }

  const handleSignOut = async () => {
    await signOut();
    router.push("/login");
  };

  const notificationItems = notificationsData?.items ?? [];
  const unreadCount =
    unreadCountData?.unreadCount ?? notificationsData?.unreadCount;

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row antialiased">
      {/* Desktop Persistent Left Sidebar */}
      <div className="hidden md:block fixed inset-y-0 left-0 z-40 w-72 h-screen">
        <AdminSidebar user={user} onSignOut={handleSignOut} />
      </div>

      {/* Mobile Top App Bar with Drawer Toggle */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-16 bg-card border-b border-border">
        <Link href="/" className="flex items-center gap-2">
          <BrandLogo size={30} showText={true} />
        </Link>
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] p-2 rounded-lg text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Open operations menu"
        >
          <Menu size={24} />
        </button>
      </header>

      {/* Mobile Drawer (Sheet) */}
      <Sheet
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        side="left"
        className="p-0 w-80 max-w-[85vw]"
      >
        <AdminSidebar
          user={user}
          onSignOut={handleSignOut}
          onItemClick={() => setMobileDrawerOpen(false)}
          className="w-full h-full border-none"
        />
      </Sheet>

      {/* Main Content Area */}
      <div className="flex-1 md:ml-72 flex flex-col min-h-screen min-w-0">
        {/* Persistent Top Utility Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 bg-card/90 backdrop-blur-md border-b border-border flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-primary" />
            <span className="font-display font-bold text-sm text-foreground">
              AfriTrade Operations Console
            </span>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle size={18} />
            <NotificationBell
              notifications={notificationItems}
              unreadCount={unreadCount}
              isLoading={notificationsLoading}
              onMarkRead={(id) => markReadMutation.mutate(id)}
              onMarkAllRead={() => markAllReadMutation.mutate()}
              onNotificationClick={(notification) => {
                const target = resolveAdminNotificationRoute(notification);
                if (target) {
                  router.push(target);
                }
              }}
            />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
        <footer className="border-t border-border py-4 px-6 text-center text-xs text-muted-foreground bg-muted/10">
          AfriTrade Connect Operations Portal · Authorized Administrative Personnel Only
        </footer>
      </div>
    </div>
  );
}
