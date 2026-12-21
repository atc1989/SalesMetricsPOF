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
    title: "Approve PCV",
    description:
      "Mark this petty cash voucher as approved. It can then be liquidated or marked as paid.",
    confirmLabel: "Confirm Approval",
    confirmVariant: "default",
  },
  reject: {
    icon: ShieldAlert,
    title: "Reject PCV",
    description: "Return this petty cash voucher to draft so it can be edited and resubmitted.",
    confirmLabel: "Confirm Rejection",
    confirmVariant: "destructive",
  },
  void: {
    icon: AlertTriangle,
    title: "Void PCV",
    description:
      "Voiding this petty cash voucher will permanently cancel it. The entry stays in history for audit but can no longer be paid. This action cannot be undone.",
    confirmLabel: "Confirm Void",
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
          referenceLabel="PCV No."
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
