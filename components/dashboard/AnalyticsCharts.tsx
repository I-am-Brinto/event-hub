"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CategoryDistributionPoint,
  MonthlyRevenuePoint,
  TicketDistribution,
} from "@/types";
import { cn } from "@/lib/utils";
import { Card, Skeleton } from "@/components/ui";

export interface KpiStatItem {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  hint?: string;
}

export interface KpiStatCardsProps {
  items: KpiStatItem[];
  className?: string;
}

function formatMoneyExact(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function formatCompactAxis(value: number): string {
  if (value >= 1000) {
    const k = value / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `$${value}`;
}

export function KpiStatCards({ items, className }: KpiStatCardsProps) {
  return (
    <div className={cn("grid grid-cols-1 gap-4 sm:grid-cols-3", className)}>
      {items.map((item) => (
        <Card key={item.label} padding="md" className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFF2EA] text-[#F26B27]">
            {item.icon}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#78716C]">{item.label}</p>
            <p className="mt-0.5 tabular-nums text-2xl font-extrabold tracking-tight text-[#1A1D26]">
              {typeof item.value === "number" ? item.value.toLocaleString() : item.value}
            </p>
            {item.hint ? (
              <p className="mt-0.5 truncate text-[11px] font-medium text-[#A8A29E]">
                {item.hint}
              </p>
            ) : null}
          </div>
        </Card>
      ))}
    </div>
  );
}

export interface TicketSalesDonutProps {
  distribution: TicketDistribution;
  title?: string;
  subtitle?: string;
  className?: string;
}

export function TicketSalesDonut({
  distribution,
  title = "Ticket Sales",
  subtitle = "Capacity breakdown",
  className,
}: TicketSalesDonutProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const total = Math.max(0, distribution.totalTickets);
  const sold = Math.max(0, distribution.soldTickets);
  const available = Math.max(0, distribution.availableTickets);
  const reservedOrHeld = Math.max(0, total - sold - available);

  const slices = [
    { name: "Sold / Booked", value: sold, color: "#F26B27" },
    { name: "Reserved / Held", value: reservedOrHeld, color: "#1A1D26" },
    { name: "Available", value: available, color: "#E5E7EB" },
  ];

  const hasData = total > 0;
  const chartData = hasData
    ? slices.filter((s) => s.value > 0)
    : [{ name: "No Capacity", value: 1, color: "#EFEFEA" }];

  return (
    <Card padding="md" className={cn("flex flex-col justify-between", className)}>
      <div>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold tracking-tight text-[#1A1D26]">{title}</h3>
            <p className="text-xs text-[#78716C]">{subtitle}</p>
          </div>
          {distribution.soldOutEventsCount > 0 ? (
            <span className="rounded-full bg-[#FFF2EA] px-2.5 py-1 text-[11px] font-semibold text-[#F26B27]">
              {distribution.soldOutEventsCount} sold out
            </span>
          ) : null}
        </div>

        {/* Thick Ring Donut */}
        <div className="relative mx-auto mt-3 h-[210px] w-full max-w-[240px]">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={64}
                  outerRadius={88}
                  paddingAngle={chartData.length > 1 ? 3 : 0}
                  stroke="none"
                  cornerRadius={6}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                {hasData ? (
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0];
                      const val = Number(item.value ?? 0);
                      const pct = total > 0 ? Math.round((val / total) * 100) : 0;
                      return (
                        <div className="rounded-xl border border-[#EFEFEA] bg-white px-3 py-2 text-xs shadow-[0_8px_24px_-6px_rgba(26,29,38,0.16)]">
                          <p className="font-bold text-[#1A1D26]">{item.name}</p>
                          <p className="mt-0.5 tabular-nums text-[#78716C]">
                            {val.toLocaleString()} tickets ({pct}%)
                          </p>
                        </div>
                      );
                    }}
                  />
                ) : null}
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center">
              <Skeleton rounded="full" className="h-44 w-44" />
            </div>
          )}

          {/* Centered Metric */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[11px] font-medium text-[#78716C]">Total Tickets</span>
            <span className="mt-0.5 tabular-nums text-2xl font-extrabold tracking-tight text-[#1A1D26]">
              {total.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* 3-Row Breakdown Legend */}
      <div className="mt-3 space-y-2.5 border-t border-[#EFEFEA] pt-4">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <div key={slice.name} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-4 w-1.5 rounded-full"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="font-medium text-[#78716C]">{slice.name}</span>
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                <span className="font-bold text-[#1A1D26]">
                  {slice.value.toLocaleString()}
                </span>
                <span className="w-9 text-right text-[11px] font-semibold text-[#78716C]">
                  {pct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export interface SalesRevenueChartProps {
  data: MonthlyRevenuePoint[];
  totalRevenue: number;
  title?: string;
  subtitle?: string;
  className?: string;
}

export function SalesRevenueChart({
  data,
  totalRevenue,
  title = "Sales Revenue",
  subtitle = "Monthly revenue & bookings",
  className,
}: SalesRevenueChartProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const totalBookings = data.reduce((sum, pt) => sum + pt.bookings, 0);

  return (
    <Card padding="md" className={cn("flex flex-col justify-between", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold tracking-tight text-[#1A1D26]">{title}</h3>
          <p className="text-xs text-[#78716C]">{subtitle}</p>
        </div>

        <div className="text-right">
          <p className="text-[11px] font-medium text-[#78716C]">Total Revenue</p>
          <p className="tabular-nums text-xl font-extrabold tracking-tight text-[#1A1D26]">
            {formatMoneyExact(totalRevenue)}
          </p>
          <p className="tabular-nums text-[11px] font-medium text-[#F26B27]">
            {totalBookings.toLocaleString()} bookings
          </p>
        </div>
      </div>

      <div className="mt-4 h-[250px] w-full">
        {mounted ? (
          data.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 6, left: -16, bottom: 0 }}>
                <CartesianGrid
                  stroke="#EFEFEA"
                  strokeDasharray="4 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#78716C", fontSize: 12, fontWeight: 500 }}
                  dy={6}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatCompactAxis}
                  tick={{ fill: "#78716C", fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: "#FFF2EA", fillOpacity: 0.45 }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const point = payload[0].payload as MonthlyRevenuePoint;
                    return (
                      <div className="rounded-xl border border-[#EFEFEA] bg-white px-3.5 py-2.5 text-xs shadow-[0_10px_28px_-8px_rgba(26,29,38,0.18)]">
                        <p className="font-bold text-[#1A1D26]">{label}</p>
                        <p className="mt-1 tabular-nums font-semibold text-[#F26B27]">
                          {formatMoneyExact(point.revenue)}
                        </p>
                        <p className="mt-0.5 tabular-nums text-[#78716C]">
                          {point.bookings.toLocaleString()} bookings
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="revenue"
                  fill="#F26B27"
                  radius={[8, 8, 8, 8]}
                  background={{ fill: "#F4F3EF", radius: 8 }}
                  maxBarSize={34}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#EFEFEA] bg-[#F8F8F6]/60 text-xs text-[#78716C]">
              No revenue data recorded yet.
            </div>
          )
        ) : (
          <Skeleton rounded="xl" className="h-full w-full" />
        )}
      </div>
    </Card>
  );
}

export interface PopularCategoriesCardProps {
  categories: CategoryDistributionPoint[];
  title?: string;
  subtitle?: string;
  className?: string;
}

export function PopularCategoriesCard({
  categories,
  title = "Popular Events",
  subtitle = "Category share across bookings & listings",
  className,
}: PopularCategoriesCardProps) {
  return (
    <Card padding="md" className={className}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold tracking-tight text-[#1A1D26]">{title}</h3>
          <p className="text-xs text-[#78716C]">{subtitle}</p>
        </div>
      </div>

      {categories.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#EFEFEA] bg-[#F8F8F6]/60 px-4 py-8 text-center text-xs text-[#78716C]">
          No category metrics available yet.
        </div>
      ) : (
        <div className="space-y-4">
          {categories.map((cat, idx) => {
            const pct = Math.min(100, Math.max(0, Math.round(cat.sharePercent)));
            const isOrange = idx % 2 === 0;

            return (
              <div key={cat.categoryId || cat.slug || cat.name}>
                <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold text-[#1A1D26]">{cat.name}</span>
                    <span className="shrink-0 text-[11px] text-[#78716C]">
                      ({cat.eventsCount} events · {cat.bookingsCount} bookings)
                    </span>
                  </div>
                  <span className="tabular-nums font-bold text-[#1A1D26]">{pct}%</span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F4F3EF]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      isOrange ? "bg-[#F26B27]" : "bg-[#1A1D26]"
                    )}
                    style={{ width: `${Math.max(pct, 4)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
