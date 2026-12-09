"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Bell,
  CalendarDays,
  CalendarPlus,
  Compass,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import type { Profile, UserRole } from "@/types";
import { cn } from "@/lib/utils";
import { Badge, useToast } from "@/components/ui";

export interface DashboardShellProps {
  user: Pick<Profile, "id" | "full_name" | "email" | "avatar_url" | "role" | "organization_name">;
  mode?: "supabase" | "local-sqlite";
  title: string;
  subtitle?: string;
  activeTab?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

interface SidebarNavItem {
  label: string;
  href: string;
  tabKey?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_NAV_ITEMS: Record<UserRole, SidebarNavItem[]> = {
  attendee: [
    { label: "Overview", href: "/dashboard", tabKey: "overview", icon: LayoutDashboard },
    { label: "My Bookings", href: "/dashboard?tab=bookings", tabKey: "bookings", icon: Ticket },
    { label: "Browse Events", href: "/events", icon: Compass },
    { label: "Profile", href: "/dashboard?tab=profile", tabKey: "profile", icon: UserCircle2 },
  ],
  organizer: [
    { label: "Overview", href: "/organizer", tabKey: "overview", icon: LayoutDashboard },
    { label: "My Events", href: "/organizer?tab=events", tabKey: "events", icon: CalendarDays },
    { label: "Create Event", href: "/organizer?tab=create", tabKey: "create", icon: CalendarPlus },
    { label: "Attendees", href: "/organizer?tab=attendees", tabKey: "attendees", icon: Users },
    { label: "Browse Events", href: "/events", icon: Compass },
  ],
  admin: [
    { label: "Overview", href: "/admin", tabKey: "overview", icon: LayoutDashboard },
    { label: "Event Moderation", href: "/admin?tab=events", tabKey: "events", icon: ShieldCheck },
    { label: "User Management", href: "/admin?tab=users", tabKey: "users", icon: Users },
    { label: "Categories", href: "/admin?tab=categories", tabKey: "categories", icon: FolderKanban },
    { label: "Browse Events", href: "/events", icon: Compass },
  ],
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DashboardShell({
  user,
  mode,
  title,
  subtitle,
  activeTab,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search anything...",
  headerActions,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Determine which role navigation set matches current route or user role
  const currentPortalRole: UserRole = pathname.startsWith("/admin")
    ? "admin"
    : pathname.startsWith("/organizer")
      ? "organizer"
      : user.role === "admin" || user.role === "organizer"
        ? pathname.startsWith("/dashboard")
          ? "attendee"
          : user.role
        : "attendee";

  const navItems = ROLE_NAV_ITEMS[currentPortalRole];
  const resolvedTab = activeTab ?? searchParams.get("tab") ?? "overview";
  const firstName = user.full_name.trim().split(/\s+/)[0] || "there";
  const greetingSubtitle = subtitle ?? `Hello ${firstName}, welcome back!`;

  const effectiveSearch = searchValue !== undefined ? searchValue : localSearch;

  function handleSearchInputChange(value: string) {
    if (onSearchChange) {
      onSearchChange(value);
    } else {
      setLocalSearch(value);
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (onSearchChange) return;
    const query = localSearch.trim();
    router.push(query ? `/events?q=${encodeURIComponent(query)}` : "/events");
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error("Logout failed");
      toast.success("Signed out", "See you again soon.");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Sign out failed", "Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  const settingsHref =
    currentPortalRole === "attendee"
      ? "/dashboard?tab=profile"
      : currentPortalRole === "organizer"
        ? "/organizer"
        : "/admin";

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand Header */}
      <div className="flex h-17 items-center justify-between border-b border-[#EFEFEA] px-5">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F26B27] text-white shadow-[0_4px_12px_rgba(242,107,39,0.28)] transition-transform duration-150 group-hover:scale-105">
            <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-[#1A1D26]">
            EventHub
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="rounded-xl p-1.5 text-[#78716C] hover:bg-[#F8F8F6] hover:text-[#1A1D26] lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary Role Navigation */}
      <nav aria-label="Dashboard Navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        <p className="mb-2 px-3 text-[11px] font-bold tracking-wider text-[#A8A29E] uppercase">
          {currentPortalRole} Menu
        </p>

        {navItems.map((item) => {
          const Icon = item.icon;
          const isBrowseLink = item.href === "/events";
          const isActive = isBrowseLink
            ? pathname === "/events"
            : item.tabKey === resolvedTab &&
              ((currentPortalRole === "attendee" && pathname.startsWith("/dashboard")) ||
                (currentPortalRole === "organizer" && pathname.startsWith("/organizer")) ||
                (currentPortalRole === "admin" && pathname.startsWith("/admin")));

          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => setSidebarOpen(false)}
              className={cn(
                "relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors",
                isActive
                  ? "bg-[#FFF2EA] font-semibold text-[#F26B27]"
                  : "font-medium text-[#78716C] hover:bg-[#F8F8F6] hover:text-[#1A1D26]"
              )}
            >
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 left-0 h-6 w-1 -translate-y-1/2 rounded-r-full bg-[#F26B27]"
                />
              ) : null}
              <Icon
                className={cn(
                  "h-4.5 w-4.5 shrink-0",
                  isActive ? "text-[#F26B27]" : "text-[#78716C]"
                )}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {/* Portal Switcher for Organizer & Admin */}
        {user.role === "organizer" || user.role === "admin" ? (
          <div className="pt-5">
            <p className="mb-2 px-3 text-[11px] font-bold tracking-wider text-[#A8A29E] uppercase">
              Switch Portal
            </p>
            <div className="space-y-1">
              {user.role === "admin" && !pathname.startsWith("/admin") ? (
                <Link
                  href="/admin"
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium text-[#78716C] transition-colors hover:bg-[#F8F8F6] hover:text-[#1A1D26]"
                >
                  <ShieldCheck className="h-4 w-4 text-[#F26B27]" />
                  <span>Admin Console</span>
                </Link>
              ) : null}
              {(user.role === "admin" || user.role === "organizer") &&
              !pathname.startsWith("/organizer") ? (
                <Link
                  href="/organizer"
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium text-[#78716C] transition-colors hover:bg-[#F8F8F6] hover:text-[#1A1D26]"
                >
                  <CalendarDays className="h-4 w-4 text-[#F26B27]" />
                  <span>Organizer Studio</span>
                </Link>
              ) : null}
              {!pathname.startsWith("/dashboard") ? (
                <Link
                  href="/dashboard"
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium text-[#78716C] transition-colors hover:bg-[#F8F8F6] hover:text-[#1A1D26]"
                >
                  <Ticket className="h-4 w-4 text-[#78716C]" />
                  <span>Attendee View</span>
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </nav>

      {/* Sidebar Bottom: Sign Out */}
      <div className="border-t border-[#EFEFEA] p-3">
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#78716C] transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
        >
          <LogOut className="h-4.5 w-4.5 shrink-0" />
          <span>{loggingOut ? "Signing out..." : "Sign Out"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-[#1A1D26]">
      {/* Fixed 240px Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[240px] lg:border-r lg:border-[#EFEFEA]">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1A1D26]/40 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[256px] max-w-[82vw] border-r border-[#EFEFEA] bg-white shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-[240px]">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 border-b border-[#EFEFEA]/90 bg-[#F8F8F6]/92 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            {/* Left: Mobile Trigger + Title & Greeting */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation sidebar"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#EFEFEA] bg-white text-[#1A1D26] shadow-2xs hover:bg-[#F8F8F6] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-lg font-bold tracking-tight text-[#1A1D26] sm:text-xl">
                    {title}
                  </h1>
                  {mode === "local-sqlite" ? (
                    <Badge
                      variant="orange"
                      size="sm"
                      dot
                      title="Running in Local Demo Mode backed by SQLite."
                    >
                      Local Demo Mode
                    </Badge>
                  ) : null}
                </div>
                <p className="text-xs text-[#78716C]">{greetingSubtitle}</p>
              </div>
            </div>

            {/* Right: Pill Search + Action Icons + Profile Pill */}
            <div className="flex flex-1 items-center justify-end gap-2.5 sm:gap-3">
              <form
                onSubmit={handleSearchSubmit}
                className="relative hidden w-full max-w-[260px] md:block lg:max-w-[300px]"
              >
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={effectiveSearch}
                  onChange={(e) => handleSearchInputChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="h-10 w-full rounded-full border border-[#EFEFEA] bg-white pr-4 pl-10 text-sm text-[#1A1D26] shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-colors placeholder:text-[#A8A29E] focus:border-[#F26B27] focus:ring-2 focus:ring-[#F26B27]/15 focus:outline-none"
                />
              </form>

              {headerActions}

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Notifications"
                  className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#EFEFEA] bg-white text-[#78716C] transition-colors hover:border-[#DCDAD3] hover:text-[#1A1D26]"
                >
                  <Bell className="h-4.5 w-4.5" />
                  <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-[#F26B27]" />
                </button>

                {notifOpen ? (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[#EFEFEA] bg-white p-4 shadow-[0_14px_34px_-10px_rgba(26,29,38,0.16)]">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[#1A1D26]">Workspace Status</p>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-[#78716C] hover:text-[#1A1D26]"
                      >
                        Close
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#78716C]">
                      {mode === "local-sqlite"
                        ? "Connected to local SQLite demo database. Bookings use simulated checkout with zero real card charges."
                        : "Connected to live Supabase workspace. All changes persist automatically."}
                    </p>
                  </div>
                ) : null}
              </div>

              {/* Settings Link */}
              <Link
                href={settingsHref}
                aria-label="Workspace settings"
                className="hidden h-10 w-10 items-center justify-center rounded-full border border-[#EFEFEA] bg-white text-[#78716C] transition-colors hover:border-[#DCDAD3] hover:text-[#1A1D26] sm:inline-flex"
              >
                <Settings className="h-4.5 w-4.5" />
              </Link>

              {/* User Profile Pill */}
              <div className="flex items-center gap-2.5 rounded-full border border-[#EFEFEA] bg-white py-1 pr-3.5 pl-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                {user.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatar_url}
                    alt={user.full_name}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF2EA] text-xs font-bold text-[#F26B27]">
                    {getInitials(user.full_name)}
                  </span>
                )}
                <div className="hidden min-w-0 text-left sm:block">
                  <p className="max-w-[130px] truncate text-xs font-bold text-[#1A1D26]">
                    {user.full_name}
                  </p>
                  <p className="text-[11px] capitalize text-[#78716C]">{user.role}</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
