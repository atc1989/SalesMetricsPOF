"use client";
// One status look for the PCF list and voucher page. Each tone has its own icon, so status never rests on colour alone.
import { Ban, CheckCheck, CircleCheck, CircleMinus, CircleX, Clock, ReceiptText, type LucideIcon } from "lucide-react";

import { Badge, type BadgeTone } from "@/components/arc/badge/badge";
import type { PcfTransactionStatus } from "@/types/billing";

export const PCF_STATUS: Record<PcfTransactionStatus, { label: string; tone: BadgeTone; icon: LucideIcon }> = {
  draft: { label: "Draft", tone: "neutral", icon: CircleMinus },
  awaiting_approval: { label: "Awaiting approval", tone: "warning", icon: Clock },
  rejected: { label: "Rejected", tone: "danger", icon: CircleX },
  approved: { label: "Approved", tone: "info", icon: CircleCheck },
  paid: { label: "Paid", tone: "success", icon: CheckCheck },
  void: { label: "Void", tone: "neutral", icon: Ban },
};

export function PcfStatusBadge({ status, liquidated }: { status: PcfTransactionStatus; liquidated?: boolean }) {
  const { label, tone, icon: Icon } = PCF_STATUS[status] ?? PCF_STATUS.draft;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge tone={tone} icon={<Icon />}>
        {label}
      </Badge>
      {liquidated && status === "approved" ? (
        <Badge tone="success" icon={<ReceiptText />}>
          Liquidated
        </Badge>
      ) : null}
    </span>
  );
}

// "2026-12-22" → "22 Dec 2026". Read as UTC so the day never shifts.
export const formatPcfDate = (value?: string | null) =>
  value
    ? new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-PH", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
