import React from "react";
import Link from "next/link";
import { CalendarX2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-[#EFEFEA] bg-white px-6 py-12 text-center shadow-[0_1px_3px_rgba(0,0,0,0.03)]",
        className
      )}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#FFF2EA] text-[#F26B27]">
        {icon ?? <CalendarX2 className="h-6.5 w-6.5" aria-hidden="true" />}
      </div>

      <h3 className="text-base font-bold tracking-tight text-[#1A1D26]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#78716C]">{description}</p>

      {action ? (
        <div className="mt-6">{action}</div>
      ) : actionLabel && actionHref ? (
        <div className="mt-6">
          <Link href={actionHref}>
            <Button variant="primary" pill>
              {actionLabel}
            </Button>
          </Link>
        </div>
      ) : actionLabel && onAction ? (
        <div className="mt-6">
          <Button variant="primary" pill onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
