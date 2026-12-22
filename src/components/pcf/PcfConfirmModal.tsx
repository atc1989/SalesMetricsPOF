"use client";

import { AlertTriangle, CheckCircle2, ShieldAlert, type LucideIcon } from "lucide-react";

import { ModalSummary } from "@/components/billingShared";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type PcfAction = "approve" | "reject" | "void";

interface PcfConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  action: PcfAction;
  pcvNumber: string;
  payee: string;
  amount: number;
}

const ACTIONS: Record<
  PcfAction,
  {
    icon: LucideIcon;
    title: string;
    description: string;
    confirmLabel: string;
    confirmVariant: "default" | "destructive";
  }
> = {
  approve: {
    icon: CheckCircle2,
    title: "Approve voucher",
    description:
      "The voucher can then be liquidated and marked paid.",
    confirmLabel: "Approve",
    confirmVariant: "default",
  },
  reject: {
    icon: ShieldAlert,
    title: "Reject voucher",
    description: "The requester can edit the voucher and resubmit it.",
    confirmLabel: "Reject",
    confirmVariant: "destructive",
  },
  void: {
    icon: AlertTriangle,
    title: "Void voucher",
    description:
      "The voucher stays in history for audit but can no longer be paid. This cannot be undone.",
    confirmLabel: "Void voucher",
    confirmVariant: "destructive",
  },
};

/** Confirm approving, rejecting or voiding a petty cash voucher. */
export function PcfConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  action,
  pcvNumber,
  payee,
  amount,
}: PcfConfirmModalProps) {
  const config = ACTIONS[action];
  const Icon = config.icon;

  return (
    <AlertDialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle
            className={cn("flex items-center gap-2", action === "void" && "text-destructive")}
          >
            <Icon className="size-5" />
            {config.title}
          </AlertDialogTitle>
          <AlertDialogDescription>{config.description}</AlertDialogDescription>
        </AlertDialogHeader>

        <ModalSummary
          referenceLabel="PCV no."
          reference={pcvNumber}
          amountLabel="Amount"
          amount={amount}
          payeeLabel="Payee"
          payee={payee}
        />

        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className={cn(buttonVariants({ variant: config.confirmVariant }))}
          >
            {config.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
