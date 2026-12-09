"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui";

export interface MiniCalendarProps {
  eventDates: string[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  initialMonth?: Date;
  className?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function toCalendarDateKey(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function MiniCalendar({
  eventDates,
  selectedDate,
  onSelectDate,
  initialMonth,
  className,
}: MiniCalendarProps) {
  const todayKey = useMemo(() => toCalendarDateKey(new Date().toISOString()), []);

  const [viewMonth, setViewMonth] = useState<Date>(() => {
    if (initialMonth) {
      return new Date(initialMonth.getFullYear(), initialMonth.getMonth(), 1);
    }
    if (selectedDate) {
      const [y, m] = selectedDate.split("-").map(Number);
      if (y && m) return new Date(y, m - 1, 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const eventDateSet = useMemo(() => {
    const set = new Set<string>();
    for (const raw of eventDates) {
      if (raw) set.add(toCalendarDateKey(raw));
    }
    return set;
  }, [eventDates]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const cells: Array<{
      key: string;
      day: number;
      inCurrentMonth: boolean;
    }> = [];

    // Leading days from previous month
    for (let i = firstDayOfWeek - 1; i >= 0; i -= 1) {
      const d = new Date(year, month - 1, daysInPrevMonth - i);
      cells.push({
        key: toCalendarDateKey(d.toISOString()),
        day: d.getDate(),
        inCurrentMonth: false,
      });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(year, month, day);
      cells.push({
        key: toCalendarDateKey(d.toISOString()),
        day,
        inCurrentMonth: true,
      });
    }

    // Trailing days to complete 6 rows (42 cells) or 5 rows (35 cells)
    const totalCells = cells.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (cells.length < totalCells) {
      const d = new Date(year, month + 1, nextDay);
      cells.push({
        key: toCalendarDateKey(d.toISOString()),
        day: nextDay,
        inCurrentMonth: false,
      });
      nextDay += 1;
    }

    return cells;
  }, [viewMonth]);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        month: "long",
        year: "numeric",
      }).format(viewMonth),
    [viewMonth]
  );

  function goToPrevMonth() {
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  }

  function goToNextMonth() {
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  }

  return (
    <Card padding="md" className={className}>
      {/* Header */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold tracking-tight text-[#1A1D26]">{monthLabel}</h3>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedDate ? (
            <button
              type="button"
              onClick={() => onSelectDate(null)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#FFF2EA] px-2.5 py-1 text-[11px] font-semibold text-[#F26B27] transition-colors hover:bg-[#FFE3D2]"
            >
              <span>Clear date</span>
              <X className="h-3 w-3" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={goToPrevMonth}
            aria-label="Previous month"
            className="inline-flex h-7.5 w-7.5 cursor-pointer items-center justify-center rounded-full border border-[#EFEFEA] bg-white text-[#78716C] transition-colors hover:bg-[#F8F8F6] hover:text-[#1A1D26]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={goToNextMonth}
            aria-label="Next month"
            className="inline-flex h-7.5 w-7.5 cursor-pointer items-center justify-center rounded-full border border-[#EFEFEA] bg-white text-[#78716C] transition-colors hover:bg-[#F8F8F6] hover:text-[#1A1D26]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Weekday Labels */}
      <div className="mb-1.5 grid grid-cols-7 text-center">
        {WEEKDAYS.map((day) => (
          <span
            key={day}
            className="py-1 text-[11px] font-semibold tracking-wide text-[#A8A29E]"
          >
            {day}
          </span>
        ))}
      </div>

      {/* Date Grid */}
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {calendarCells.map((cell) => {
          const isSelected = selectedDate === cell.key;
          const isToday = todayKey === cell.key;
          const hasEvent = eventDateSet.has(cell.key);

          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => onSelectDate(isSelected ? null : cell.key)}
              aria-pressed={isSelected}
              aria-label={`Filter events for ${cell.key}`}
              className={cn(
                "relative mx-auto flex h-9 w-9 cursor-pointer flex-col items-center justify-center rounded-full text-xs tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-[#F26B27]",
                isSelected
                  ? "bg-[#F26B27] font-bold text-white shadow-[0_4px_10px_rgba(242,107,39,0.28)]"
                  : isToday
                    ? "bg-[#FFF2EA] font-bold text-[#F26B27]"
                    : cell.inCurrentMonth
                      ? "font-medium text-[#1A1D26] hover:bg-[#F8F8F6]"
                      : "font-normal text-[#C7C4BC] hover:bg-[#F8F8F6]"
              )}
            >
              <span>{cell.day}</span>
              {hasEvent ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute bottom-1 h-1 w-1 rounded-full",
                    isSelected ? "bg-white" : "bg-[#F26B27]"
                  )}
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
