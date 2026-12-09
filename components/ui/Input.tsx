"use client";

import React, { useId } from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  pill?: boolean;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      containerClassName,
      label,
      helperText,
      error,
      pill = false,
      leftIcon,
      rightElement,
      id,
      required,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;
    const describedBy = error ? errorId : helperText ? helperId : undefined;

    return (
      <div className={cn("w-full", containerClassName)}>
        {label ? (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-xs font-semibold tracking-tight text-[#1A1D26]"
          >
            {label}
            {required ? <span className="ml-0.5 text-[#F26B27]">*</span> : null}
          </label>
        ) : null}

        <div className="relative flex items-center">
          {leftIcon ? (
            <span
              className="pointer-events-none absolute left-3.5 inline-flex items-center text-[#78716C]"
              aria-hidden="true"
            >
              {leftIcon}
            </span>
          ) : null}

          <input
            ref={ref}
            id={inputId}
            required={required}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={cn(
              "h-10.5 w-full border bg-white text-sm text-[#1A1D26] transition-colors placeholder:text-[#A8A29E] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F8F8F6] disabled:text-[#78716C]",
              pill ? "rounded-full" : "rounded-xl",
              leftIcon ? "pl-10" : "pl-3.5",
              rightElement ? "pr-10" : "pr-3.5",
              error
                ? "border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-500/15"
                : "border-[#EFEFEA] hover:border-[#DCDAD3] focus:border-[#F26B27] focus:ring-2 focus:ring-[#F26B27]/15",
              className
            )}
            {...props}
          />

          {rightElement ? (
            <div className="absolute right-3 inline-flex items-center">{rightElement}</div>
          ) : null}
        </div>

        {error ? (
          <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-red-600">
            {error}
          </p>
        ) : helperText ? (
          <p id={helperId} className="mt-1.5 text-xs text-[#78716C]">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
