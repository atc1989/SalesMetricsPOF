// One place for how a bill's status, priority and payment method read and look (list, view, edit).
import { Ban, Check, CircleCheck, CircleMinus, CircleX, Clock, TriangleAlert } from "lucide-react";

import { Badge, type BadgeTone } from "@/components/arc/badge/badge";
import type { BudgetStatus, PriorityLevel } from "@/types/billing";

// Tone plus its own icon shape, so status never rests on colour alone.
export const BUDGET_STATUS: Record<BudgetStatus, { label: string; tone: BadgeTone; icon: typeof Check }> = {
  draft: { label: "Draft", tone: "neutral", icon: CircleMinus },
  awaiting_approval: { label: "Awaiting approval", tone: "warning", icon: Clock },
  approved: { label: "Approved", tone: "info", icon: Check },
  paid: { label: "Paid", tone: "success", icon: CircleCheck },
  rejected: { label: "Rejected", tone: "danger", icon: CircleX },
  void: { label: "Void", tone: "neutral", icon: Ban },
};

export const BUDGET_STATUS_ORDER: BudgetStatus[] = ["draft", "awaiting_approval", "approved", "paid", "rejected", "void"];

export const isBudgetStatus = (value: string | null | undefined): value is BudgetStatus =>
  !!value && value in BUDGET_STATUS;

export function BudgetStatusBadge({ status, size }: { status: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  if (!isBudgetStatus(status)) return <Badge size={size}>{status || "Unknown"}</Badge>;
  const { label, tone, icon: Icon } = BUDGET_STATUS[status];
  return (
    <Badge tone={tone} size={size} icon={<Icon />}>
      {label}
    </Badge>
  );
}

const PRIORITY: Record<PriorityLevel, { label: string; tone: BadgeTone }> = {
  urgent: { label: "Urgent", tone: "danger" },
  high: { label: "High", tone: "warning" },
  standard: { label: "Standard", tone: "neutral" },
  low: { label: "Low", tone: "neutral" },
};

export function PriorityBadge({ priority }: { priority: string | null | undefined }) {
  const meta = PRIORITY[priority as PriorityLevel];
  if (!meta) return <Badge size="sm">{priority || "Unknown"}</Badge>;
  return (
    <Badge size="sm" tone={meta.tone} icon={priority === "urgent" ? <TriangleAlert /> : undefined}>
      {meta.label}
    </Badge>
  );
}

export const formatPriority = (priority: string | null | undefined) =>
  PRIORITY[priority as PriorityLevel]?.label ?? (priority || "Unknown");

export const formatPeso = (value: unknown) =>
  `₱${Number(value ?? 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PAYMENT_METHOD: Record<string, string> = {
  bank_transfer: "Bank transfer",
  check: "Check",
  cash: "Cash",
  other: "Other",
};

export const formatPaymentMethod = (method: string | null | undefined) =>
  (method && PAYMENT_METHOD[method]) || method || "Unknown";

/** "18 Dec 2026" from a YYYY-MM-DD date, without a time zone shift. */
export const formatRequestDate = (value: string | null | undefined) => {
  if (!value) return "";
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return value;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};
