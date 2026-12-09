"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Calendar, MapPin, Ticket } from "lucide-react";
import type { EventStatus, EventWithRelations } from "@/types";
import { cn, formatCurrency, formatEventDate, formatEventTimeRange } from "@/lib/utils";
import { Badge, type BadgeVariant } from "@/components/ui";

export interface EventCardProps {
  event: EventWithRelations;
  variant?: "grid" | "list";
  showStatus?: boolean;
  actions?: React.ReactNode;
  className?: string;
}

const STATUS_BADGE_MAP: Record<EventStatus, { label: string; variant: BadgeVariant }> = {
  published: { label: "Published", variant: "success" },
  draft: { label: "Draft", variant: "warning" },
  cancelled: { label: "Cancelled", variant: "danger" },
  completed: { label: "Completed", variant: "neutral" },
};

function getLowestPrice(event: EventWithRelations): number {
  if (typeof event.min_price === "number") return event.min_price;
  if (!event.ticket_types || event.ticket_types.length === 0) return 0;
  return Math.min(...event.ticket_types.map((t) => t.price));
}

function getAvailableSeats(event: EventWithRelations): number {
  if (typeof event.total_available === "number") return event.total_available;
  if (!event.ticket_types || event.ticket_types.length === 0) return 0;
  return event.ticket_types.reduce((sum, t) => sum + t.available_quantity, 0);
}

export function EventCard({
  event,
  variant = "grid",
  showStatus = false,
  actions,
  className,
}: EventCardProps) {
  const [imgSrc, setImgSrc] = useState(
    event.cover_image || "/images/events/placeholder.svg"
  );

  const minPrice = getLowestPrice(event);
  const availableSeats = getAvailableSeats(event);
  const hasMultipleTiers = (event.ticket_types?.length ?? 0) > 1 && minPrice > 0;
  const categoryName = event.category?.name ?? "Event";
  const statusInfo = STATUS_BADGE_MAP[event.status];
  const eventHref = `/events/${event.slug}`;

  if (variant === "list") {
    return (
      <article
        className={cn(
          "group flex flex-col overflow-hidden rounded-2xl border border-[#EFEFEA] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-all duration-200 hover:border-[#DFDFD8] hover:shadow-[0_10px_28px_-14px_rgba(26,29,38,0.14)] sm:flex-row",
          className
        )}
      >
        <Link
          href={eventHref}
          className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#F4F3EF] sm:aspect-auto sm:w-64"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imgSrc}
            alt={event.title}
            onError={() => setImgSrc("/images/events/placeholder.svg")}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            <Badge variant="glass" size="sm">
              {categoryName}
            </Badge>
          </div>
        </Link>

        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
                <Calendar className="h-3.5 w-3.5 text-[#F26B27]" aria-hidden="true" />
                <span>{formatEventDate(event.start_datetime)}</span>
                <span aria-hidden="true">·</span>
                <span>{formatEventTimeRange(event.start_datetime, event.end_datetime)}</span>
              </div>

              {showStatus ? (
                <Badge variant={statusInfo.variant} size="sm" dot>
                  {statusInfo.label}
                </Badge>
              ) : null}
            </div>

            <Link href={eventHref} className="mt-2 block">
              <h3 className="line-clamp-1 text-base font-bold tracking-tight text-[#1A1D26] transition-colors group-hover:text-[#F26B27]">
                {event.title}
              </h3>
            </Link>

            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#78716C]">
              {event.description}
            </p>

            <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[#78716C]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#78716C]" aria-hidden="true" />
              <span className="line-clamp-1">
                {event.venue}, {event.location}
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEFEA] pt-3.5">
            <div className="flex items-baseline gap-2.5">
              <span className="tabular-nums text-base font-extrabold text-[#F26B27]">
                {hasMultipleTiers ? `From ${formatCurrency(minPrice)}` : formatCurrency(minPrice)}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-[#78716C]">
                <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                {availableSeats > 0 ? `${availableSeats} left` : "Sold out"}
              </span>
            </div>

            {actions ?? (
              <Link
                href={eventHref}
                className="inline-flex items-center gap-1 rounded-full bg-[#FFF2EA] px-3.5 py-1.5 text-xs font-semibold text-[#F26B27] transition-colors hover:bg-[#F26B27] hover:text-white"
              >
                <span>View Details</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border border-[#EFEFEA] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#DFDFD8] hover:shadow-[0_12px_28px_-14px_rgba(26,29,38,0.14)]",
        className
      )}
    >
      <Link
        href={eventHref}
        className="relative aspect-[16/9] w-full overflow-hidden bg-[#F4F3EF]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imgSrc}
          alt={event.title}
          onError={() => setImgSrc("/images/events/placeholder.svg")}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <Badge variant="glass" size="sm">
            {categoryName}
          </Badge>
        </div>
        {showStatus ? (
          <div className="absolute top-3 right-3">
            <Badge variant={statusInfo.variant} size="sm" dot>
              {statusInfo.label}
            </Badge>
          </div>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4.5">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#78716C]">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#F26B27]" aria-hidden="true" />
            <span className="truncate">
              {formatEventDate(event.start_datetime)} ·{" "}
              {formatEventTimeRange(event.start_datetime, event.end_datetime)}
            </span>
          </div>

          <Link href={eventHref} className="mt-2 block">
            <h3 className="line-clamp-1 text-[15px] font-bold tracking-tight text-[#1A1D26] transition-colors group-hover:text-[#F26B27]">
              {event.title}
            </h3>
          </Link>

          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#78716C]">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#A8A29E]" aria-hidden="true" />
            <span className="line-clamp-1">
              {event.venue}, {event.location}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#EFEFEA] pt-3.5">
          <div>
            <p className="tabular-nums text-[15px] font-extrabold text-[#F26B27]">
              {hasMultipleTiers ? `From ${formatCurrency(minPrice)}` : formatCurrency(minPrice)}
            </p>
            <p className="text-[11px] font-medium text-[#78716C]">
              {availableSeats > 0 ? `${availableSeats} seats left` : "Sold out"}
            </p>
          </div>

          {actions ?? (
            <Link
              href={eventHref}
              className="inline-flex items-center gap-1 rounded-full bg-[#FFF2EA] px-3 py-1.5 text-xs font-semibold text-[#F26B27] transition-colors hover:bg-[#F26B27] hover:text-white"
            >
              <span>View Details</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
