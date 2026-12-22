"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Ban, Edit2, FilePlus2, ReceiptText, SearchX, Trash2, Wallet, WalletMinimal } from "lucide-react";
import { notify } from "@/lib/notify";

import { PcfConfirmModal } from "./PcfConfirmModal";
import { PCF_STATUS, PcfStatusBadge, formatPcfDate } from "./PcfStatusBadge";
import { PcfCrumbs } from "./PcfFormParts";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import {
  deletePcfTransaction,
  getPcfTransactionById,
  setPcfLiquidationState,
  updatePcfTransactionStatus,
} from "@/services/pcf.service";
import type { PcfTransaction, PcfTransactionStatus, PcfTransactionType } from "@/types/billing";

import { Alert } from "@/components/arc/alert/alert";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { InViewTitle } from "@/components/arc/in-view-title/in-view-title";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { Timeline, type TimelineEvent } from "@/components/arc/timeline/timeline";
import { KpiCard } from "@/components/layout/KpiCard";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DetailRow, formatPeso, getDisplayValue } from "@/components/billingShared";

const TYPE_LABEL: Record<PcfTransactionType, string> = {
  beginning_balance: "Beginning balance",
  replenishment: "Replenishment",
  expense: "Expense",
};

const formatStamp = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString("en-PH", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Manila",
      })
    : "—";

const amountOf = (t: PcfTransaction) => Number(t.amount_out || t.amount_in || 0);

// History from the fields the voucher keeps: when it was recorded, liquidated, and its latest status.
function buildHistory(t: PcfTransaction): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const out = Number(t.amount_out ?? 0);
  const amount = `${formatPeso(amountOf(t))} ${out > 0 ? "out" : "in"}`;
  if (t.created_at) {
    events.push({
      id: "recorded",
      at: t.created_at,
      icon: <FilePlus2 size={14} />,
      title: `Recorded ${TYPE_LABEL[t.transaction_type]?.toLowerCase() ?? "voucher"}, ${amount}`,
      meta: `Dated ${formatPcfDate(t.date)}`,
      detail: t.description?.trim() ? <p className="text-sm text-muted-foreground">{t.description}</p> : undefined,
    });
  }
  if (t.liquidated_at) {
    events.push({
      id: "liquidated",
      at: t.liquidated_at,
      icon: <ReceiptText size={14} />,
      title: "Liquidated with receipts",
      meta: t.invoice_no ? `Invoice ${t.invoice_no}` : undefined,
      tone: "success",
    });
  }
  const changed = t.updated_at && t.created_at && Date.parse(t.updated_at) - Date.parse(t.created_at) > 60_000;
  if (changed && t.updated_at) {
    const tone = t.status === "rejected" || t.status === "void" ? "danger" : t.status === "paid" || t.status === "approved" ? "success" : "neutral";
    events.push({ id: "status", at: t.updated_at, title: `Marked ${PCF_STATUS[t.status].label.toLowerCase()}`, meta: "Last update", tone });
  }
  return events;
}

export function ViewPcfPage() {
  const params = useParams();
  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id as string | undefined);
  const router = useRouter();
  const [transaction, setTransaction] = useState<PcfTransaction | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(id));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isVoidModalOpen, setIsVoidModalOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [approveRejectModal, setApproveRejectModal] = useState({
    isOpen: false,
    action: "approve" as "approve" | "reject",
  });
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let isMounted = true;
    if (!id) return;

    getPcfTransactionById(id)
      .then((result) => {
        if (!isMounted) return;
        if (result.error || !result.data) {
          setTransaction(null);
          setErrorMessage(result.error || "Voucher not found.");
        } else {
          setTransaction(result.data);
          setErrorMessage(null);
        }
      })
      .catch((error) => {
        if (!isMounted) return;
        setTransaction(null);
        setErrorMessage(error.message || "Could not load the voucher.");
      })
      .finally(() => {
        if (!isMounted) return;
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id]);

  useEffect(() => {
    document.title = transaction?.pcv_number ? `${transaction.pcv_number} | GuildLedger` : "Voucher | GuildLedger";
  }, [transaction?.pcv_number]);

  const history = useMemo(() => (transaction ? buildHistory(transaction) : []), [transaction]);

  const applyStatus = async (status: PcfTransactionStatus) => {
    if (!transaction || isUpdating) return false;
    setActionError(null);
    setIsUpdating(true);
    const result = await updatePcfTransactionStatus(transaction.id, status);
    setIsUpdating(false);
    if (result.error || !result.data) {
      setActionError(result.error || "Could not update the status. Try again.");
      return false;
    }
    setTransaction(result.data);
    notify(PCF_STATUS[status].icon, `Voucher marked ${PCF_STATUS[status].label.toLowerCase()}`);
    return true;
  };

  const handleLiquidationToggle = async (isLiquidated: boolean) => {
    if (!transaction || isUpdating) return;
    setActionError(null);
    setIsUpdating(true);
    const result = await setPcfLiquidationState(transaction.id, isLiquidated);
    setIsUpdating(false);
    if (result.error || !result.data) {
      setActionError(result.error || "Could not update liquidation. Try again.");
      return;
    }
    setTransaction(result.data);
    notify(isLiquidated ? Wallet : WalletMinimal, isLiquidated ? "Voucher liquidated" : "Liquidation undone");
  };

  const handleConfirmApproveReject = async () => {
    const ok = await applyStatus(approveRejectModal.action === "approve" ? "approved" : "rejected");
    if (ok) setApproveRejectModal({ isOpen: false, action: "approve" });
  };

  const handleConfirmVoid = async () => {
    if (await applyStatus("void")) setIsVoidModalOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!transaction || isDeleting) return;
    setDeleteError(null);
    setIsDeleting(true);
    const result = await deletePcfTransaction(transaction.id);
    if (result.error) {
      setIsDeleting(false);
      setDeleteError(result.error);
      return;
    }
    router.push("/pcf");
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PcfCrumbs items={[{ label: "Voucher" }]} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <Card key={key} className="p-5">
              <Skeleton label="Loading amounts" lines={2} />
            </Card>
          ))}
        </div>
        <Card className="p-5">
          <Skeleton label="Loading voucher" lines={5} />
        </Card>
      </div>
    );
  }

  if (!id || errorMessage || !transaction) {
    return (
      <div className="space-y-4">
        <PcfCrumbs items={[{ label: "Not found" }]} />
        <EmptyState
          icon={<SearchX size={24} />}
          title="Voucher not found"
          description={errorMessage || "It may have been deleted."}
          action={<Button onClick={() => router.push("/pcf")}>Back to petty cash</Button>}
        />
      </div>
    );
  }

  const pcvLabel = transaction.pcv_number?.trim() || TYPE_LABEL[transaction.transaction_type];
  const payee = transaction.payee?.trim();
  const canEdit = transaction.transaction_type !== "beginning_balance" && transaction.status !== "void";
  const canVoid = transaction.status !== "paid" && transaction.status !== "void";
  const amountIn = Number(transaction.amount_in ?? 0);
  const amountOut = Number(transaction.amount_out ?? 0);

  const headerActions = (
    <>
      {canEdit && (
        <Button variant="outline" onClick={() => router.push(`/pcf/${transaction.id}/edit`)}>
          <Edit2 data-icon="inline-start" />
          Edit
        </Button>
      )}
      {canVoid && (
        <Button variant="outline" onClick={() => setIsVoidModalOpen(true)} disabled={isUpdating}>
          <Ban data-icon="inline-start" />
          Void
        </Button>
      )}
      <Button
        variant="destructive"
        onClick={() => {
          setDeleteError(null);
          setIsDeleteOpen(true);
        }}
        disabled={isUpdating}
      >
        <Trash2 data-icon="inline-start" />
        Delete
      </Button>
    </>
  );

  // The next step in the approval flow for this status. One primary per surface.
  const workflow = (() => {
    switch (transaction.status) {
      case "draft":
        return <Button onClick={() => applyStatus("awaiting_approval")} disabled={isUpdating}>Send for approval</Button>;
      case "rejected":
        return <Button onClick={() => applyStatus("awaiting_approval")} disabled={isUpdating}>Resubmit</Button>;
      case "awaiting_approval":
        return (
          <>
            <Button variant="outline" onClick={() => setApproveRejectModal({ isOpen: true, action: "reject" })} disabled={isUpdating}>
              Reject
            </Button>
            <Button onClick={() => setApproveRejectModal({ isOpen: true, action: "approve" })} disabled={isUpdating}>
              Approve
            </Button>
          </>
        );
      case "approved":
        return (
          <>
            <Button variant="outline" onClick={() => handleLiquidationToggle(!transaction.is_liquidated)} disabled={isUpdating}>
              <TextMorph>{transaction.is_liquidated ? "Undo liquidation" : "Liquidate"}</TextMorph>
            </Button>
            <Button onClick={() => applyStatus("paid")} disabled={isUpdating}>
              Mark paid
            </Button>
          </>
        );
      default:
        return null;
    }
  })();

  return (
    <div className="space-y-4">
      <PcfCrumbs items={[{ label: pcvLabel }]} />
      <PageShell
        title={pcvLabel}
        subtitle={`${payee || "No payee"} · ${formatPcfDate(transaction.date)}`}
        actions={headerActions}
      >
        <Alert tone="danger" title="Action failed" open={!!actionError}>
          {actionError ?? ""}
        </Alert>

        {/* Status line: badge, muted facts, then this step's buttons. */}
        <Card className="flex-row flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <PcfStatusBadge status={transaction.status} liquidated={transaction.is_liquidated} />
            <span>Updated {formatStamp(transaction.updated_at ?? transaction.created_at)}</span>
          </div>
          {workflow ? <div className="flex flex-wrap items-center gap-2">{workflow}</div> : null}
        </Card>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <KpiCard label="Amount out" value={amountOut} prefix="₱" decimals={2} context={amountOut > 0 ? "Paid from the fund" : "No cash out"} />
          <KpiCard label="Amount in" value={amountIn} prefix="₱" decimals={2} context={amountIn > 0 ? "Added to the fund" : "No cash in"} />
          <KpiCard label="Fund balance after" value={Number(transaction.balance ?? 0)} prefix="₱" decimals={2} context="Running balance" />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="gap-5 p-5 lg:col-span-2">
            <h2 className="text-base font-medium">Details</h2>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <DetailRow
                label="Date"
                value={
                  <Link className="underline-offset-4 hover:underline" href={`/pcf?from=${transaction.date}&to=${transaction.date}`}>
                    {formatPcfDate(transaction.date)}
                  </Link>
                }
              />
              <DetailRow label="PCV no." value={getDisplayValue(transaction.pcv_number)} mono />
              <DetailRow
                label="Payee"
                value={
                  payee ? (
                    <Link className="underline-offset-4 hover:underline" href={`/pcf?q=${encodeURIComponent(payee)}`}>
                      {payee}
                    </Link>
                  ) : (
                    "—"
                  )
                }
              />
              <DetailRow label="Invoice no." value={getDisplayValue(transaction.invoice_no)} mono />
              <DetailRow label="Type" value={TYPE_LABEL[transaction.transaction_type] ?? "—"} />
              <DetailRow label="Liquidated" value={transaction.liquidated_at ? formatStamp(transaction.liquidated_at) : "Not yet"} />
            </div>
            <DetailRow
              label="Description"
              value={<span className="whitespace-pre-wrap">{transaction.description?.trim() || "No description."}</span>}
            />
            {transaction.notes?.trim() ? <DetailRow label="Notes" value={transaction.notes} /> : null}
          </Card>

          <Card className="gap-4 p-5">
            <InViewTitle text="History" as="h2" className="text-base font-medium" />
            {history.length ? (
              <Timeline events={history} now={now} label="Voucher history" timeZone="Asia/Manila" locale="en-PH" headingLevel={3} />
            ) : (
              <p className="text-sm text-muted-foreground">No history recorded.</p>
            )}
          </Card>
        </div>
      </PageShell>

      <PcfConfirmModal
        action="void"
        isOpen={isVoidModalOpen}
        onClose={() => setIsVoidModalOpen(false)}
        onConfirm={handleConfirmVoid}
        pcvNumber={getDisplayValue(transaction.pcv_number)}
        payee={getDisplayValue(transaction.payee)}
        amount={amountOf(transaction)}
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        title="Delete voucher"
        isDeleting={isDeleting}
        error={deleteError}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      >
        <div className="font-medium">{getDisplayValue(transaction.pcv_number)}</div>
        <div className="text-muted-foreground tabular-nums">
          {getDisplayValue(transaction.payee)} · {formatPeso(amountOf(transaction))}
        </div>
      </ConfirmDeleteDialog>

      <PcfConfirmModal
        isOpen={approveRejectModal.isOpen}
        onClose={() => setApproveRejectModal({ isOpen: false, action: "approve" })}
        onConfirm={handleConfirmApproveReject}
        action={approveRejectModal.action}
        pcvNumber={getDisplayValue(transaction.pcv_number)}
        payee={getDisplayValue(transaction.payee)}
        amount={amountOf(transaction)}
      />
    </div>
  );
}
