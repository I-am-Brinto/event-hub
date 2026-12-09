import React from "react";
import Link from "next/link";
import { CalendarDays, Clock } from "lucide-react";
import type { EventWithRelations } from "@/types";
import { cn, formatEventTimeRange } from "@/lib/utils";
import { Badge, Button, Card } from "@/components/ui";

export interface UpcomingScheduleListProps {
  events: EventWithRelations[];
  title?: string;
  emptyMessage?: string;
  selectedDate?: string | null;
  onClearDate?: () => void;
  maxItems?: number;
  className?: string;
}

function getDateTileParts(iso: string): { dayNum: string; weekday: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { dayNum: "--", weekday: "---" };
  }
  const dayNum = String(d.getDate()).padStart(2, "0");
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(d);
  return { dayNum, weekday };
}

export function UpcomingScheduleList({
  events,
  title = "Upcoming Schedule",
  emptyMessage = "No scheduled events for this selection.",
  selectedDate,
  onClearDate,
  maxItems = 5,
  className,
}: UpcomingScheduleListProps) {
  const visibleEvents = events.slice(0, maxItems);

  return (
    <Card padding="md" className={className}>
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold tracking-tight text-[#1A1D26]">{title}</h3>
          {selectedDate ? (
            <p className="mt-0.5 text-[11px] font-medium text-[#F26B27]">
              Filtered by {selectedDate}
            </p>
          ) : (
            <p className="mt-0.5 text-[11px] text-[#78716C]">Next scheduled experiences</p>
          )}
        </div>

        {selectedDate && onClearDate ? (
          <Button variant="ghost" size="sm" pill onClick={onClearDate}>
            Show all
          </Button>
        ) : null}
      </div>

      {visibleEvents.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#EFEFEA] bg-[#F8F8F6]/60 px-4 py-7 text-center">
          <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#FFF2EA] text-[#F26B27]">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-medium text-[#78716C]">{emptyMessage}</p>
          {selectedDate && onClearDate ? (
            <button
              type="button"
              onClick={onClearDate}
              className="mt-2.5 cursor-pointer text-xs font-semibold text-[#F26B27] hover:underline"
            >
              Reset date filter
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleEvents.map((event) => {
            const { dayNum, weekday } = getDateTileParts(event.start_datetime);
            const categoryName = event.category?.name ?? "Event";

            return (
              <Link
                key={event.id}
                href={`/events/${event.slug}`}
                className={cn(
                  "group flex items-center gap-3.5 rounded-xl border border-[#EFEFEA] bg-white p-2.5 transition-all duration-150 hover:border-[#F26B27]/40 hover:bg-[#FFF9F5]"
                )}
              >
                {/* Dark Rounded Date Tile */}
                <div className="flex h-13 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[#1A1D26] text-white transition-colors group-hover:bg-[#F26B27]">
                  <span className="tabular-nums text-base leading-none font-extrabold">
                    {dayNum}
                  </span>
                  <span className="mt-1 text-[10px] font-semibold tracking-wide text-white/75 uppercase">
                    {weekday}
                  </span>
                </div>

                {/* Event Details */}
                <div className="min-w-0 flex-1">
                  <h4 className="line-clamp-1 text-xs font-bold text-[#1A1D26] transition-colors group-hover:text-[#F26B27]">
                    {event.title}
                  </h4>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-[#78716C]">
                    {event.venue} · {event.location}
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <Badge variant="orange" size="sm" className="px-2 py-0.5 text-[10px]">
                      {categoryName}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#78716C]">
                      <Clock className="h-3 w-3 text-[#A8A29E]" aria-hidden="true" />
                      {formatEventTimeRange(event.start_datetime, event.end_datetime)}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </Card>
  );
}
