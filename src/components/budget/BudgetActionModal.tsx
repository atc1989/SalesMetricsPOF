"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert, type LucideIcon } from "lucide-react";

import { ModalSummary } from "@/components/billingShared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Priority = "Urgent" | "High" | "Standard" | "Low";
type BudgetAction = "approve" | "reject" | "void";

interface BudgetActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (notes: string) => void;
  action: BudgetAction;
  budgetReference: string;
  budgetVendor: string;
  budgetAmount: number;
  /** Shown as a fourth summary cell when given (approve and reject). */
  budgetPriority?: Priority;
}

const PRIORITY_VARIANT: Record<Priority, "destructive" | "warning" | "secondary" | "neutral"> = {
  Urgent: "destructive",
  High: "warning",
  Standard: "secondary",
  Low: "neutral",
};

const ACTIONS: Record<
  BudgetAction,
  {
    icon: LucideIcon;
    title: string;
    description: string;
    fieldId: string;
    label: string;
    notesRequired: boolean;
    placeholder: string;
    hint: string;
    confirmLabel: string;
    confirmVariant: "default" | "destructive";
  }
> = {
  approve: {
    icon: CheckCircle2,
    title: "Approve Payment Request",
    description: "You are about to approve this payment request for processing.",
    fieldId: "approve-reject-notes",
    label: "Approval notes",
    notesRequired: false,
    placeholder: "Optional notes for audit reference…",
    hint: "Optional. Stored on the bill record for audit history.",
    confirmLabel: "Confirm Approval",
    confirmVariant: "default",
  },
  reject: {
    icon: ShieldAlert,
    title: "Reject Payment Request",
    description: "You are about to reject this payment request and return it to the requester.",
    fieldId: "approve-reject-notes",
    label: "Rejection reason",
    notesRequired: true,
    placeholder: "Enter the reason for rejection…",
    hint: "Required. Sent back to the requester and stored for audit history.",
    confirmLabel: "Confirm Rejection",
    confirmVariant: "destructive",
  },
  void: {
    icon: AlertTriangle,
    title: "Void Payment Request",
    description:
      "Voiding this payment request will permanently cancel it. This action cannot be undone and the request will no longer be payable.",
    fieldId: "void-reason",
    label: "Reason for voiding",
    notesRequired: true,
    placeholder: "Enter the reason for voiding this payment request…",
    hint: "Required for audit history. Voided requests are retained but can no longer be paid.",
    confirmLabel: "Confirm Void",
    confirmVariant: "destructive",
  },
};

/** Approve, reject or void a budget request, with a notes field that is required for reject and void. */
export function BudgetActionModal({
  isOpen,
  onClose,
  onConfirm,
  action,
  budgetReference,
  budgetVendor,
  budgetAmount,
  budgetPriority,
}: BudgetActionModalProps) {
  const [notes, setNotes] = useState("");
  const config = ACTIONS[action];
  const notesMissing = config.notesRequired && !notes.trim();

  useEffect(() => {
    if (!isOpen) setNotes("");
  }, [isOpen]);

  const handleConfirm = () => {
    if (notesMissing) return;
    onConfirm(notes);
    setNotes("");
  };

  const Icon = config.icon;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle
            className={cn("flex items-center gap-2", action === "void" && "text-destructive")}
          >
            <Icon className="size-5" />
            {config.title}
          </DialogTitle>
          <DialogDescription>{config.description}</DialogDescription>
        </DialogHeader>

        <ModalSummary
          referenceLabel="Reference"
          reference={budgetReference}
          amountLabel="Total Amount"
          amount={budgetAmount}
          payeeLabel="Vendor / Payee"
          payee={budgetVendor}
        >
          {budgetPriority && (
            <div>
              <div className="text-xs text-muted-foreground">Priority</div>
              <Badge variant={PRIORITY_VARIANT[budgetPriority]}>{budgetPriority}</Badge>
            </div>
          )}
        </ModalSummary>

        <FieldGroup>
          <Field data-invalid={notesMissing ? true : undefined}>
            <FieldLabel htmlFor={config.fieldId}>
              {config.label}
              {config.notesRequired && <span className="text-destructive"> *</span>}
            </FieldLabel>
            <Textarea
              id={config.fieldId}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              autoFocus
              placeholder={config.placeholder}
            />
            <FieldDescription>{config.hint}</FieldDescription>
          </Field>
        </FieldGroup>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={config.confirmVariant}
            onClick={handleConfirm}
            disabled={notesMissing}
          >
            {config.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
