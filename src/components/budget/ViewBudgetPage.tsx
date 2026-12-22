"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import {
  Ban,
  Check,
  CircleCheck,
  CircleX,
  Download,
  Edit2,
  FileDown,
  FilePlus,
  FileText,
  Paperclip,
  Printer,
  Send,
  Trash2,
} from "lucide-react";

import { BudgetActionModal } from "./BudgetActionModal";
import {
  BudgetStatusBadge,
  PriorityBadge,
  formatPaymentMethod,
  formatPeso,
  formatPriority,
  formatRequestDate,
} from "./budgetStatus";
import { useAuth } from "@/lib/auth/AuthContext";
import { getUserDisplayName } from "@/lib/auth/userDisplayName";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import { deleteBudget, getBudgetById, updateBudgetStatus } from "@/services/budget.service";
import type { BudgetDetails, BudgetStatus } from "@/types/billing";
import { buildReceiptHtml as buildPrintReceiptHtml } from "@/print/receiptTemplate";
import { printReceipt } from "@/print/printReceipt";
import {
  buildA4Html,
  buildReceiptHtml as buildReceiptPdfHtml,
  type PdfTemplateData,
} from "@/pdf/pdfTemplates";
import { downloadBudgetAttachment } from "@/services/budgetAttachments.service";

import { Alert } from "@/components/arc/alert/alert";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { InViewTitle } from "@/components/arc/in-view-title/in-view-title";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { Timeline, type TimelineEvent } from "@/components/arc/timeline/timeline";
import { DataPanel } from "@/components/layout/DataPanel";
import { PageShell } from "@/components/layout/PageShell";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { roundMoney } from "@/lib/coerce";
import { DetailRow } from "@/components/billingShared";

const maskAccountNumber = (accountNumber?: string | null) => {
  if (!accountNumber) return "Not set";
  if (accountNumber.length <= 4) return accountNumber;
  return "****" + accountNumber.slice(-4);
};

const formatStamp = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString("en-PH", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Manila",
      })
    : "";

function BudgetBreadcrumb({ current }: { current: string }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href="/budget">Budget</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

type PendingAction = BudgetStatus | null;

export function ViewBudgetPage() {
  const params = useParams();
  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id as string | undefined);
  const router = useRouter();
  const { user } = useAuth();
  const [now] = useState(() => Date.now());
  const [details, setDetails] = useState<BudgetDetails | null>(null);
  // Loading until the record for the current id has come back.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const isLoading = Boolean(id) && loadedId !== id;
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const [isVoidModalOpen, setIsVoidModalOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [approveRejectModal, setApproveRejectModal] = useState({
    isOpen: false,
    action: "approve" as "approve" | "reject",
  });

  useEffect(() => {
    if (!id) return;
    let isMounted = true;
    getBudgetById(id)
      .then((result) => {
        if (!isMounted) return;
        if (result.error || !result.data) {
          setErrorMessage(result.error || "Payment request not found.");
          setDetails(null);
        } else {
          setDetails(result.data);
          setErrorMessage(null);
        }
        // An attachment upload that failed on create is reported here, once.
        const key = `Budget-${id}-attachmentError`;
        const stored = sessionStorage.getItem(key);
        if (stored) {
          setActionError(stored);
          sessionStorage.removeItem(key);
        }
      })
      .catch((error) => {
        if (!isMounted) return;
        setErrorMessage(error.message || "Failed to load payment request.");
        setDetails(null);
      })
      .finally(() => {
        if (!isMounted) return;
        setLoadedId(id);
      });

    return () => {
      isMounted = false;
    };
  }, [id]);

  const budget = details?.budget;
  const vendor = details?.vendor;
  const breakdowns = details?.breakdowns ?? [];
  const attachments = details?.attachments ?? [];

  const lineTotal = roundMoney(breakdowns.reduce((sum, b) => sum + roundMoney(b.amount), 0));
  const resolvedTotalAmount =
    roundMoney(budget?.total_amount) > 0 ? roundMoney(budget?.total_amount) : lineTotal;
  const requestedByDisplay =
    budget?.created_by === user?.id ? getUserDisplayName(user) : "Another user";

  useEffect(() => {
    document.title = budget?.reference_no
      ? `${budget.reference_no} | GuildLedger`
      : "Payment request | GuildLedger";
  }, [budget?.reference_no]);

  const buildPdfTemplateData = (): PdfTemplateData | null => {
    if (!budget || !vendor) return null;
    return {
      reference_no: budget.reference_no,
      request_date: budget.request_date,
      status: budget.status,
      vendor_name: vendor.name,
      requester_name: requestedByDisplay,
      checked_by: "—",
      approved_by: "—",
      breakdowns: breakdowns.map((breakdown) => ({
        description: breakdown.description,
        amount: breakdown.amount,
        payment_method: breakdown.payment_method,
        bank_name: breakdown.bank_name,
        bank_account_name: breakdown.bank_account_name,
        bank_account_no: breakdown.bank_account_no,
      })),
      total_amount: resolvedTotalAmount,
      remarks: budget.remarks || "",
      attachments: attachments.map((a) => a.file_name),
      company_name: "GuildLedger",
    };
  };

  const handlePrintReceipt = () => {
    const templateData = buildPdfTemplateData();
    if (!templateData) return;
    const receiptHtml = buildPrintReceiptHtml(
      {
        reference_no: templateData.reference_no,
        request_date: templateData.request_date,
        status: templateData.status,
        vendor_name: templateData.vendor_name,
        requester_name: templateData.requester_name,
        breakdowns: templateData.breakdowns,
        total_amount: templateData.total_amount,
        remarks: templateData.remarks,
        company_name: templateData.company_name,
      },
      { paper: "80mm" },
    );
    printReceipt(receiptHtml);
  };

  const handleDownloadA4Pdf = async () => {
    const templateData = buildPdfTemplateData();
    if (!templateData) return;
    const { exportHtmlToPdf } = await import("@/pdf/exportPdf");
    await exportHtmlToPdf({
      html: buildA4Html(templateData),
      filename: `PRF-${templateData.reference_no}-A4.pdf`,
      preset: "A4",
    });
  };

  const handleDownloadReceiptPdf = async () => {
    const templateData = buildPdfTemplateData();
    if (!templateData) return;
    const { exportHtmlToPdf } = await import("@/pdf/exportPdf");
    await exportHtmlToPdf({
      html: buildReceiptPdfHtml(templateData, { paper: "80mm" }),
      filename: `PRF-${templateData.reference_no}-RECEIPT-80mm.pdf`,
      preset: "RECEIPT_80",
    });
  };

  /** Moves the bill to `next` and merges the returned record, history stamps included. */
  const changeStatus = async (next: BudgetStatus, notes?: string) => {
    if (!budget || pending) return false;
    setActionError(null);
    setPending(next);
    const result = await updateBudgetStatus(budget.id, next, notes);
    setPending(null);
    if (result.error || !result.data) {
      setActionError(result.error || "Failed to update the status.");
      return false;
    }
    const updated = result.data;
    setDetails((prev) => (prev ? { ...prev, budget: { ...prev.budget, ...updated } } : prev));
    return true;
  };

  const handleConfirmApproveReject = async (notes: string) => {
    const ok = await changeStatus(approveRejectModal.action === "approve" ? "approved" : "rejected", notes);
    if (ok) setApproveRejectModal({ isOpen: false, action: "approve" });
  };

  const handleConfirmVoid = async (reason: string) => {
    if (await changeStatus("void", reason)) setIsVoidModalOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!budget || isDeleting) return;
    setDeleteError(null);
    setIsDeleting(true);
    const result = await deleteBudget(budget.id);
    if (result.error) {
      setIsDeleting(false);
      setDeleteError(result.error);
      return;
    }
    router.push("/budget");
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <BudgetBreadcrumb current="Loading" />
        <Card className="p-6">
          <Skeleton lines={4} label="Loading payment request" />
        </Card>
        <Card className="p-6">
          <Skeleton lines={5} label="Loading payment breakdown" />
        </Card>
      </div>
    );
  }

  if (!id || errorMessage || !budget || !vendor) {
    return (
      <div className="space-y-6">
        <BudgetBreadcrumb current="Not found" />
        <Card>
          <EmptyState
            icon={<FileText size={24} />}
            title="Payment request not found"
            description={errorMessage || "It may have been deleted. Go back to the list to find another."}
            action={
              <Button variant="outline" onClick={() => router.push("/budget")}>
                Back to budget
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const canEdit = budget.status !== "paid";
  const busy = pending !== null;

  // The approval history, oldest stamp first; the timeline shows the newest on top.
  const history = ([
    {
      id: "created",
      at: budget.created_at || `${budget.request_date}T09:00:00+08:00`,
      title: "Request created",
      meta: `${requestedByDisplay} · ${formatPeso(resolvedTotalAmount)}`,
      icon: <FilePlus />,
    },
    budget.submitted_at && {
      id: "submitted",
      at: budget.submitted_at,
      title: "Submitted for approval",
      icon: <Send />,
    },
    budget.approved_at && {
      id: "approved",
      at: budget.approved_at,
      title: "Approved",
      meta: budget.approval_notes || undefined,
      tone: "success" as const,
      icon: <Check />,
    },
    budget.rejected_at && {
      id: "rejected",
      at: budget.rejected_at,
      title: "Rejected",
      meta: budget.rejection_reason || undefined,
      tone: "danger" as const,
      icon: <CircleX />,
    },
    budget.paid_at && {
      id: "paid",
      at: budget.paid_at,
      title: "Paid",
      meta: budget.payment_reference ? `Payment ref ${budget.payment_reference}` : undefined,
      tone: "success" as const,
      icon: <CircleCheck />,
    },
    budget.voided_at && {
      id: "voided",
      at: budget.voided_at,
      title: "Voided",
      meta: budget.void_reason || undefined,
      tone: "danger" as const,
      icon: <Ban />,
    },
  ] as Array<TimelineEvent | "" | null | undefined>).filter((event): event is TimelineEvent => Boolean(event));

  const statusFact: Record<BudgetStatus, string> = {
    draft: "Not sent yet. Submit it when the details are final.",
    awaiting_approval: budget.submitted_at
      ? `Submitted ${formatStamp(budget.submitted_at)} · waiting for review`
      : "Waiting for review",
    approved: budget.approved_at
      ? `Approved ${formatStamp(budget.approved_at)} · ready to pay`
      : "Ready to pay",
    paid: budget.paid_at ? `Paid ${formatStamp(budget.paid_at)} · locked` : "Paid · locked",
    rejected: budget.rejected_at ? `Rejected ${formatStamp(budget.rejected_at)}` : "Rejected",
    void: budget.voided_at ? `Voided ${formatStamp(budget.voided_at)}` : "Voided",
  };

  return (
    <div className="space-y-6">
      <BudgetBreadcrumb current={budget.reference_no} />

      <PageShell
        title={budget.reference_no}
        subtitle={`${vendor.name} · ${formatRequestDate(budget.request_date)}`}
        actions={
          <>
            {canEdit ? (
              <Button variant="outline" size="sm" onClick={() => router.push(`/budget/${budget.id}/edit`)}>
                <Edit2 data-icon="inline-start" />
                Edit
              </Button>
            ) : null}
            <Button variant="outline" size="sm" onClick={handlePrintReceipt}>
              <Printer data-icon="inline-start" />
              Print
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadA4Pdf}>
              <Download data-icon="inline-start" />
              A4 PDF
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadReceiptPdf}>
              <FileDown data-icon="inline-start" />
              Receipt PDF
            </Button>
            {budget.status !== "paid" && budget.status !== "void" ? (
              <Button variant="ghost" size="sm" onClick={() => setIsVoidModalOpen(true)}>
                <Ban data-icon="inline-start" />
                Void
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="text-(--danger)"
              onClick={() => {
                setDeleteError(null);
                setIsDeleteOpen(true);
              }}
            >
              <Trash2 data-icon="inline-start" />
              Delete
            </Button>
          </>
        }
      >
        {/* Status line: where the request stands, then the next step for it. */}
        <Card className="flex-row flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <BudgetStatusBadge status={budget.status} />
            <span className="text-sm text-muted-foreground">{statusFact[budget.status]}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {budget.status === "draft" ? (
              <Button onClick={() => changeStatus("awaiting_approval")} disabled={busy}>
                <Send data-icon="inline-start" />
                <TextMorph>{pending === "awaiting_approval" ? "Submitting" : "Submit for approval"}</TextMorph>
              </Button>
            ) : null}
            {budget.status === "awaiting_approval" ? (
              <>
                <Button
                  variant="outline"
                  onClick={() => setApproveRejectModal({ isOpen: true, action: "reject" })}
                  disabled={busy}
                >
                  <TextMorph>{pending === "rejected" ? "Rejecting" : "Reject"}</TextMorph>
                </Button>
                <Button
                  onClick={() => setApproveRejectModal({ isOpen: true, action: "approve" })}
                  disabled={busy}
                >
                  <Check data-icon="inline-start" />
                  <TextMorph>{pending === "approved" ? "Approving" : "Approve"}</TextMorph>
                </Button>
              </>
            ) : null}
            {budget.status === "approved" ? (
              <Button onClick={() => changeStatus("paid")} disabled={busy}>
                <CircleCheck data-icon="inline-start" />
                <TextMorph>{pending === "paid" ? "Marking as paid" : "Mark as paid"}</TextMorph>
              </Button>
            ) : null}
          </div>
        </Card>

        <Alert tone="danger" title="Action failed" open={Boolean(actionError)} onDismiss={() => setActionError(null)}>
          {actionError ?? ""}
        </Alert>

        {budget.status === "rejected" && budget.rejection_reason ? (
          <Alert tone="warning" title="Rejected. Edit the request and submit it again.">
            {budget.rejection_reason}
          </Alert>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <Card className="grid grid-cols-2 gap-6 p-5 sm:grid-cols-3">
              <DetailRow
                label="Vendor"
                value={
                  <Link
                    href={`/budget?vendor=${vendor.id}`}
                    className="font-medium hover:underline"
                    title={`All requests from ${vendor.name}`}
                  >
                    {vendor.name}
                  </Link>
                }
              />
              <DetailRow label="Reference" value={budget.reference_no} mono />
              <DetailRow label="Request date" value={formatRequestDate(budget.request_date)} />
              <DetailRow label="Priority" value={<PriorityBadge priority={budget.priority_level} />} />
              <DetailRow label="Requested by" value={requestedByDisplay} />
              <DetailRow
                label="Total"
                value={<span className="text-base font-medium tabular-nums">{formatPeso(resolvedTotalAmount)}</span>}
              />
              <div className="col-span-full">
                <DetailRow
                  label="Reason for payment"
                  value={
                    <span className="whitespace-pre-wrap">{budget.remarks || "No reason given."}</span>
                  }
                />
              </div>
            </Card>

            <DataPanel
              title="Payment breakdown"
              description={`${breakdowns.length} ${breakdowns.length === 1 ? "line" : "lines"}`}
              footer={
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Total</span>
                  <span className="text-base font-medium tabular-nums">{formatPeso(resolvedTotalAmount)}</span>
                </div>
              }
            >
              {breakdowns.length === 0 ? (
                <EmptyState
                  icon={<FileText size={24} />}
                  title="No line items"
                  description="Edit the request to add what this payment covers."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-5">Method</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="pr-5 text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {breakdowns.map((breakdown, index) => (
                        <React.Fragment key={breakdown.id || index}>
                          <TableRow>
                            <TableCell className="pl-5">{formatPaymentMethod(breakdown.payment_method)}</TableCell>
                            <TableCell>{breakdown.category || "Uncategorised"}</TableCell>
                            <TableCell className="text-muted-foreground">
                              {breakdown.description || "No description"}
                            </TableCell>
                            <TableCell className="pr-5 text-right font-medium tabular-nums">
                              {formatPeso(breakdown.amount)}
                            </TableCell>
                          </TableRow>
                          {breakdown.payment_method === "bank_transfer" ? (
                            <TableRow className="bg-muted/30 hover:bg-muted/30">
                              <TableCell colSpan={4} className="px-5">
                                <div className="grid grid-cols-1 gap-4 py-1 sm:grid-cols-3">
                                  <DetailRow label="Bank" value={breakdown.bank_name || "Not set"} />
                                  <DetailRow
                                    label="Account holder"
                                    value={breakdown.bank_account_name || "Not set"}
                                  />
                                  <DetailRow
                                    label="Account number"
                                    value={maskAccountNumber(breakdown.bank_account_no)}
                                    mono
                                  />
                                </div>
                              </TableCell>
                            </TableRow>
                          ) : null}
                        </React.Fragment>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </DataPanel>

            <DataPanel
              title="Attachments"
              description={`${attachments.length} ${attachments.length === 1 ? "file" : "files"}`}
            >
              {attachments.length === 0 ? (
                <EmptyState
                  icon={<Paperclip size={24} />}
                  title="No attachments"
                  description="Add the quotation or receipt so the approver can check it."
                  action={
                    canEdit ? (
                      <Button variant="outline" onClick={() => router.push(`/budget/${budget.id}/edit`)}>
                        Add files
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <ul className="divide-y">
                  {attachments.map((attachment) => (
                    <li key={attachment.id} className="flex items-center justify-between gap-3 px-5 py-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="truncate">{attachment.file_name}</span>
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          const result = await downloadBudgetAttachment(
                            attachment.file_path,
                            attachment.file_name,
                          );
                          if (result.error) setActionError(result.error);
                        }}
                      >
                        <Download data-icon="inline-start" />
                        Download
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </DataPanel>
          </div>

          <Card className="h-fit gap-4 p-5">
            <InViewTitle text="Approval history" variant="blur" as="h2" className="text-base font-medium" />
            <Timeline
              events={history}
              now={now}
              label={`Approval history for ${budget.reference_no}`}
              timeZone="Asia/Manila"
              locale="en-PH"
            />
          </Card>
        </div>
      </PageShell>

      <BudgetActionModal
        action="void"
        isOpen={isVoidModalOpen}
        onClose={() => setIsVoidModalOpen(false)}
        onConfirm={handleConfirmVoid}
        budgetReference={budget.reference_no}
        budgetVendor={vendor.name}
        budgetAmount={resolvedTotalAmount}
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        title="Delete payment request"
        isDeleting={isDeleting}
        error={deleteError}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      >
        <div className="font-medium">{budget.reference_no}</div>
        <div className="text-muted-foreground">
          {vendor.name} · {formatPeso(resolvedTotalAmount)}
        </div>
        <p className="mt-2 text-muted-foreground">
          Its line items and attachments are deleted too.
          {budget.status === "paid" ? " This request is paid: it will no longer appear in the Balance Report." : ""}
        </p>
      </ConfirmDeleteDialog>

      <BudgetActionModal
        isOpen={approveRejectModal.isOpen}
        onClose={() => setApproveRejectModal({ isOpen: false, action: "approve" })}
        onConfirm={handleConfirmApproveReject}
        action={approveRejectModal.action}
        budgetReference={budget.reference_no}
        budgetVendor={vendor.name}
        budgetAmount={resolvedTotalAmount}
        budgetPriority={formatPriority(budget.priority_level) as "Urgent" | "High" | "Standard" | "Low"}
      />
    </div>
  );
}
