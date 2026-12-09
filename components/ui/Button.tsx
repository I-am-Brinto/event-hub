"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  pill?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#F26B27] text-white hover:bg-[#DF5A18] active:bg-[#CC4E11] shadow-[0_1px_2px_rgba(242,107,39,0.22)] border border-transparent",
  secondary:
    "bg-[#1A1D26] text-white hover:bg-[#2B303E] active:bg-[#14171E] shadow-[0_1px_2px_rgba(26,29,38,0.16)] border border-transparent",
  outline:
    "bg-white text-[#1A1D26] border border-[#EFEFEA] hover:bg-[#F8F8F6] hover:border-[#DFDFD8] shadow-[0_1px_2px_rgba(0,0,0,0.02)]",
  ghost:
    "bg-transparent text-[#78716C] hover:bg-[#F3F2EE] hover:text-[#1A1D26] border border-transparent",
  danger:
    "bg-[#DC2626] text-white hover:bg-[#B91C1C] active:bg-[#991B1B] shadow-[0_1px_2px_rgba(220,38,38,0.2)] border border-transparent",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3.5 text-xs gap-1.5",
  md: "h-10 px-4.5 text-sm gap-2",
  lg: "h-11.5 px-6 text-sm gap-2",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      pill = false,
      loading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          "inline-flex cursor-pointer items-center justify-center font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F26B27] disabled:cursor-not-allowed disabled:opacity-55",
          pill ? "rounded-full" : "rounded-xl",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : leftIcon ? (
          <span className="inline-flex shrink-0 items-center" aria-hidden="true">
            {leftIcon}
          </span>
        ) : null}
        {children ? <span>{children}</span> : null}
        {!loading && rightIcon ? (
          <span className="inline-flex shrink-0 items-center" aria-hidden="true">
            {rightIcon}
          </span>
        ) : null}
      </button>
    );
  }
);

Button.displayName = "Button";
