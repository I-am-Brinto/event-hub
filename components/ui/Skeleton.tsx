import React from "react";
import { cn } from "@/lib/utils";

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  rounded?: "sm" | "md" | "lg" | "xl" | "2xl" | "full";
}

const ROUNDED_MAP: Record<NonNullable<SkeletonProps["rounded"]>, string> = {
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-lg",
  xl: "rounded-xl",
  "2xl": "rounded-2xl",
  full: "rounded-full",
};

export function Skeleton({ className, rounded = "xl", ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse bg-[#EFEFEA]",
        ROUNDED_MAP[rounded],
        className
      )}
      {...props}
    />
  );
}

export function KpiCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex items-center gap-4 rounded-2xl border border-[#EFEFEA] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]",
        className
      )}
    >
      <Skeleton rounded="full" className="h-12 w-12 shrink-0 bg-[#FFF2EA]" />
      <div className="flex-1 space-y-2">
        <Skeleton rounded="md" className="h-3.5 w-24" />
        <Skeleton rounded="lg" className="h-7 w-16" />
      </div>
    </div>
  );
}

export function EventCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "overflow-hidden rounded-2xl border border-[#EFEFEA] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.03)]",
        className
      )}
    >
      <div className="relative aspect-[16/9] w-full bg-[#EFEFEA]">
        <Skeleton rounded="md" className="h-full w-full rounded-none" />
        <Skeleton rounded="full" className="absolute top-3 left-3 h-6 w-20 bg-white/75" />
      </div>
      <div className="space-y-3 p-4.5">
        <Skeleton rounded="md" className="h-3.5 w-28" />
        <Skeleton rounded="md" className="h-5 w-4/5" />
        <Skeleton rounded="md" className="h-3.5 w-3/5" />
        <div className="flex items-center justify-between border-t border-[#EFEFEA] pt-3">
          <Skeleton rounded="md" className="h-5 w-16" />
          <Skeleton rounded="full" className="h-8 w-24" />
        </div>
      </div>
    </div>
  );
}

export function TableRowSkeleton({
  columns = 5,
  className,
}: {
  columns?: number;
  className?: string;
}) {
  return (
    <tr aria-hidden="true" className={cn("border-b border-[#EFEFEA]", className)}>
      {Array.from({ length: columns }).map((_, idx) => (
        <td key={idx} className="px-4 py-3.5">
          <Skeleton
            rounded="md"
            className={cn(
              "h-4",
              idx === 0 ? "w-36" : idx === columns - 1 ? "ml-auto w-20" : "w-24"
            )}
          />
        </td>
      ))}
    </tr>
  );
}
