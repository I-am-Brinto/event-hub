"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, LayoutDashboard, LogOut, Menu, Sparkles, X } from "lucide-react";
import type { Profile, UserRole } from "@/types";
import { cn } from "@/lib/utils";
import { Badge, Button, useToast } from "@/components/ui";

export interface NavbarProps {
  user?: Pick<Profile, "id" | "full_name" | "email" | "avatar_url" | "role"> | null;
  mode?: "supabase" | "local-sqlite";
  className?: string;
}

function getDashboardHref(role?: UserRole): string {
  if (role === "admin") return "/admin";
  if (role === "organizer") return "/organizer";
  return "/dashboard";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Navbar({ user = null, mode, className }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const hostHref =
    user?.role === "organizer" || user?.role === "admin"
      ? "/organizer"
      : "/signup?role=organizer";

  const navLinks = [
    { label: "Explore Events", href: "/events" },
    { label: "Categories", href: "/#categories" },
    { label: "How It Works", href: "/#how-it-works" },
    { label: "Host an Event", href: hostHref },
  ];

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        throw new Error("Could not sign out");
      }
      toast.success("Signed out", "Your session has been closed.");
      setMobileOpen(false);
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Sign out failed", "Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-[#EFEFEA] bg-white/95 backdrop-blur-md",
        className
      )}
    >
      <div className="mx-auto flex h-17 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand + Mode Badge */}
        <div className="flex items-center gap-3">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F26B27] text-white shadow-[0_4px_12px_rgba(242,107,39,0.28)] transition-transform duration-150 group-hover:scale-105">
              <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-[#1A1D26]">
              EventHub
            </span>
          </Link>

          {mode === "local-sqlite" ? (
            <span
              title="Running on local SQLite demo database. Add Supabase credentials in .env.local to switch to cloud PostgreSQL."
              className="hidden sm:inline-flex"
            >
              <Badge variant="orange" size="sm" dot>
                Local Demo DB
              </Badge>
            </span>
          ) : null}
        </div>

        {/* Desktop Nav Links */}
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {navLinks.map((item) => {
            const isActive =
              item.href === "/events"
                ? pathname.startsWith("/events")
                : item.href === "/organizer" && pathname.startsWith("/organizer");

            return (
              <Link
                key={item.label}
                href={item.href}
                className={cn(
                  "rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-[#FFF2EA] font-semibold text-[#F26B27]"
                    : "text-[#78716C] hover:bg-[#F8F8F6] hover:text-[#1A1D26]"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Right Actions */}
        <div className="hidden items-center gap-2.5 md:flex">
          {user ? (
            <>
              <Link href={getDashboardHref(user.role)}>
                <Button
                  variant="outline"
                  size="sm"
                  pill
                  leftIcon={<LayoutDashboard className="h-3.5 w-3.5 text-[#F26B27]" />}
                >
                  Dashboard
                </Button>
              </Link>

              <Link
                href={getDashboardHref(user.role)}
                className="flex items-center gap-2 rounded-full border border-[#EFEFEA] bg-[#F8F8F6] py-1 pr-3 pl-1 transition-colors hover:border-[#DCDAD3]"
              >
                {user.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatar_url}
                    alt={user.full_name}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFF2EA] text-[11px] font-bold text-[#F26B27]">
                    {getInitials(user.full_name)}
                  </span>
                )}
                <span className="max-w-[120px] truncate text-xs font-semibold text-[#1A1D26]">
                  {user.full_name}
                </span>
              </Link>

              <Button
                variant="ghost"
                size="sm"
                pill
                loading={loggingOut}
                onClick={handleLogout}
                leftIcon={<LogOut className="h-3.5 w-3.5" />}
                aria-label="Log out"
              >
                Log out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm" pill>
                  Log in
                </Button>
              </Link>
              <Link href="/signup">
                <Button variant="primary" size="sm" pill>
                  Get Started
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#EFEFEA] bg-white text-[#1A1D26] transition-colors hover:bg-[#F8F8F6] md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="border-t border-[#EFEFEA] bg-white px-4 pt-3 pb-5 md:hidden">
          {mode === "local-sqlite" ? (
            <div className="mb-3 flex items-center justify-between rounded-xl bg-[#FFF2EA]/70 px-3 py-2 text-xs text-[#78716C]">
              <span className="font-semibold text-[#F26B27]">Local Demo DB</span>
              <span>SQLite fallback active</span>
            </div>
          ) : null}

          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {navLinks.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#1A1D26] transition-colors hover:bg-[#F8F8F6]"
              >
                <CalendarDays className="h-4 w-4 text-[#F26B27]" aria-hidden="true" />
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-[#EFEFEA] pt-4">
            {user ? (
              <>
                <div className="mb-1 flex items-center gap-2.5 px-1">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF2EA] text-xs font-bold text-[#F26B27]">
                    {getInitials(user.full_name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1A1D26]">{user.full_name}</p>
                    <p className="truncate text-xs capitalize text-[#78716C]">{user.role}</p>
                  </div>
                </div>
                <Link href={getDashboardHref(user.role)} onClick={() => setMobileOpen(false)}>
                  <Button variant="primary" className="w-full" pill>
                    Open Dashboard
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  className="w-full"
                  pill
                  loading={loggingOut}
                  onClick={handleLogout}
                  leftIcon={<LogOut className="h-4 w-4" />}
                >
                  Log out
                </Button>
              </>
            ) : (
              <>
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full" pill>
                    Log in
                  </Button>
                </Link>
                <Link href="/signup" onClick={() => setMobileOpen(false)}>
                  <Button variant="primary" className="w-full" pill>
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
