import React from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant =
  | "orange"
  | "dark"
  | "success"
  | "warning"
  | "danger"
  | "neutral"
  | "glass";

export type BadgeSize = "sm" | "md";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  orange: "bg-[#FFF2EA] text-[#F26B27] border-[#FFE0CC]",
  dark: "bg-[#1A1D26] text-white border-[#1A1D26]",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  warning: "bg-amber-50 text-amber-700 border-amber-200/80",
  danger: "bg-red-50 text-red-700 border-red-200/80",
  neutral: "bg-[#F4F3EF] text-[#78716C] border-[#EFEFEA]",
  glass:
    "bg-white/85 text-[#1A1D26] border-white/60 backdrop-blur-md shadow-[0_2px_8px_rgba(26,29,38,0.12)]",
};

const DOT_COLORS: Record<BadgeVariant, string> = {
  orange: "bg-[#F26B27]",
  dark: "bg-white",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  neutral: "bg-[#78716C]",
  glass: "bg-[#F26B27]",
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: "px-2.5 py-0.5 text-[11px]",
  md: "px-3 py-1 text-xs",
};

export function Badge({
  className,
  variant = "neutral",
  size = "sm",
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold leading-none whitespace-nowrap",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {dot ? (
        <span
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_COLORS[variant])}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}
