"use client";

import React from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  loading = false,
}: ConfirmDialogProps) {
  const isDanger = variant === "danger";

  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onClose}
      closeOnBackdrop={!loading}
      showCloseButton={!loading}
      size="sm"
    >
      <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
        <div
          className={cn(
            "mb-4 flex h-11 w-11 items-center justify-center rounded-full",
            isDanger ? "bg-red-50 text-red-600" : "bg-[#FFF2EA] text-[#F26B27]"
          )}
        >
          {isDanger ? (
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          ) : (
            <HelpCircle className="h-5 w-5" aria-hidden="true" />
          )}
        </div>

        <h3 className="text-base font-bold tracking-tight text-[#1A1D26]">{title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[#78716C]">{description}</p>

        <div className="mt-6 flex w-full flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={isDanger ? "danger" : "primary"}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
