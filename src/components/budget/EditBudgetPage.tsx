"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { Loader2 } from "lucide-react";

import { getBudgetById, updateBudget } from "@/services/budget.service";
import {
  deleteBudgetAttachments,
  uploadBudgetAttachments,
} from "@/services/budgetAttachments.service";
import { createVendor } from "@/services/vendors.service";
import { confirmDiscardChanges } from "@/lib/alerts";
import { useAuth } from "@/lib/auth/AuthContext";
import type { BudgetAttachment, PaymentMethod } from "@/types/billing";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { type BadgeVariant } from "@/components/billingShared";
import {
  AttachmentDropzone,
  AttachmentRow,
  BreakdownEditor,
  PRF_TAKEN_MESSAGE,
  PRIORITY_MAP,
  PriorityField,
  ReasonField,
  VendorField,
  isDuplicatePrfError,
  toBreakdownPayload,
  useBreakdowns,
  useVendorPicker,
  validateBreakdownLines,
} from "@/components/budget/BudgetFormParts";

const getStatusVariant = (status?: string | null): BadgeVariant => {
  switch (status) {
    case "draft":
      return "neutral";
    case "awaiting_approval":
      return "warning";
    case "rejected":
      return "destructive";
    case "approved":
      return "secondary";
    case "paid":
      return "success";
    case "void":
      return "outline";
    default:
      return "neutral";
  }
};

const formatStatus = (status: string | null) => {
  switch (status) {
    case "draft":
      return "Draft";
    case "awaiting_approval":
      return "Awaiting Approval";
    case "rejected":
      return "Rejected";
    case "approved":
      return "Approved";
    case "paid":
      return "Paid";
    case "void":
      return "Void";
    default:
      return "—";
  }
};

export function EditBudgetPage() {
  const params = useParams();
  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id as string | undefined);
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [BudgetStatus, setBudgetStatus] = useState<string | null>(null);

  const vendorPicker = useVendorPicker();
  const { vendorInput, setVendorInput, selectedVendor, setSelectedVendor } = vendorPicker;

  const [referenceNumber, setReferenceNumber] = useState("");
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [requestDate, setRequestDate] = useState("");
  const [priority, setPriority] = useState("Standard");
  const [reasonForPayment, setReasonForPayment] = useState("");
  const [attachments, setAttachments] = useState<BudgetAttachment[]>([]);
  const [attachmentsToDelete, setAttachmentsToDelete] = useState<BudgetAttachment[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const lines = useBreakdowns([]);
  const { breakdowns, setBreakdowns, totalAmount } = lines;
  const { user } = useAuth();

  const canEdit = BudgetStatus !== null && BudgetStatus !== "paid";

  useEffect(() => {
    let isMounted = true;
    if (!id) {
      setIsLoading(false);
      setErrorMessage("Budget request not found.");
      return;
    }
    setIsLoading(true);
    getBudgetById(id)
      .then((result) => {
        if (!isMounted) return;
        if (result.error || !result.data) {
          setErrorMessage(result.error || "Budget request not found.");
          return;
        }
        const { budget, vendor, breakdowns: lineItems, attachments: existing } = result.data;
        setBudgetStatus(budget.status);
        setVendorInput(vendor.name);
        setSelectedVendor(vendor);
        setReferenceNumber(budget.reference_no);
        setRequestDate(budget.request_date);
        setPriority(
          budget.priority_level === "urgent"
            ? "Urgent"
            : budget.priority_level === "high"
              ? "High"
              : budget.priority_level === "low"
                ? "Low"
                : "Standard",
        );
        setReasonForPayment(budget.remarks || "");
        setAttachments(existing);
        setAttachmentsToDelete([]);
        setNewFiles([]);
        const nextBreakdowns =
          lineItems.length > 0
            ? lineItems.map((b, idx) => ({
                id: b.id || idx.toString(),
                payment_method: (b.payment_method ?? budget.payment_method ?? "other") as PaymentMethod,
                category: b.category || "",
                description: b.description || "",
                amount: String(b.amount ?? ""),
                bank_name: b.bank_name || "",
                bank_account_name: b.bank_account_name || "",
                bank_account_no: b.bank_account_no || "",
              }))
            : [
                {
                  id: "recovered-breakdown",
                  payment_method: (budget.payment_method ?? "other") as PaymentMethod,
                  category: "",
                  description: "",
                  amount: String(budget.total_amount ?? ""),
                  bank_name: budget.bank_name || "",
                  bank_account_name: budget.bank_account_name || "",
                  bank_account_no: budget.bank_account_no || "",
                },
              ];
        setBreakdowns(nextBreakdowns);
      })
      .catch((error) => {
        if (!isMounted) return;
        setErrorMessage(error.message || "Failed to load budget request.");
      })
      .finally(() => {
        if (!isMounted) return;
        setIsLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [id, setVendorInput, setSelectedVendor, setBreakdowns]);

  const removeAttachment = (index: number) => {
    const removed = attachments[index];
    if (removed) setAttachmentsToDelete((prev) => [...prev, removed]);
    setAttachments(attachments.filter((_, i) => i !== index));
  };
  const removeNewFile = (index: number) => {
    setNewFiles(newFiles.filter((_, i) => i !== index));
  };

  const handleSaveChanges = async () => {
    if (!id) return;
    if (!canEdit) {
      setErrorMessage("Paid budget requests can no longer be edited.");
      return;
    }
    setReferenceError(null);
    if (!vendorInput.trim()) {
      setErrorMessage("Vendor name is required.");
      return;
    }
    if (!requestDate) {
      setErrorMessage("Request date is required.");
      return;
    }
    const lineError = validateBreakdownLines(breakdowns);
    if (lineError) {
      setErrorMessage(lineError);
      return;
    }
    setErrorMessage(null);
    setIsSaving(true);
    let vendorId = selectedVendor?.id;
    if (!vendorId) {
      const vendorResult = await createVendor(vendorInput.trim());
      if (vendorResult.error || !vendorResult.data) {
        setIsSaving(false);
        setErrorMessage(vendorResult.error || "Failed to create vendor.");
        return;
      }
      vendorId = vendorResult.data.id;
    }
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      setIsSaving(false);
      setErrorMessage("Total amount must be greater than 0.");
      return;
    }
    const primaryPaymentMethod = breakdowns[0]?.payment_method ?? "other";
    const payload = {
      budget: {
        vendor_id: vendorId,
        reference_no: referenceNumber,
        request_date: requestDate,
        priority_level: PRIORITY_MAP[priority] || "standard",
        payment_method: primaryPaymentMethod,
        bank_name: null,
        bank_account_name: null,
        bank_account_no: null,
        remarks: reasonForPayment || null,
        total_amount: totalAmount,
      },
      breakdowns: toBreakdownPayload(breakdowns),
    };
    const result = await updateBudget(id, payload);
    if (result.error) {
      setIsSaving(false);
      if (isDuplicatePrfError(result.error)) {
        setReferenceError(PRF_TAKEN_MESSAGE);
        return;
      }
      const message = typeof result.error === "string" ? result.error : result.error?.message;
      setErrorMessage(message || "Failed to update budget request.");
      return;
    }

    if (attachmentsToDelete.length > 0) {
      const deleteResult = await deleteBudgetAttachments(attachmentsToDelete);
      if (deleteResult.error) {
        setIsSaving(false);
        setErrorMessage(`Budget request updated, but failed to delete attachments: ${deleteResult.error}`);
        return;
      }
    }

    if (newFiles.length > 0) {
      const uploadResult = await uploadBudgetAttachments(id, newFiles, user?.id);
      if (uploadResult.error) {
        setIsSaving(false);
        setErrorMessage(`Budget request updated, but attachment upload failed: ${uploadResult.error}`);
        return;
      }
    }

    setIsSaving(false);
    router.push(`/budget/${id}`);
  };

  const handleCancel = async () => {
    const shouldDiscard = await confirmDiscardChanges();
    if (shouldDiscard) router.push(`/budget/${id ?? ""}`);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-10 w-80" />
        <Card>
          <CardContent className="space-y-3 p-6">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (errorMessage && !BudgetStatus) {
    return (
      <div className="space-y-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href="/budget">Bills</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Not found</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Budget request not found</EmptyTitle>
            <EmptyDescription>{errorMessage}</EmptyDescription>
          </EmptyHeader>
          <Button onClick={() => router.push("/budget")}>Back to Bills</Button>
        </Empty>
      </div>
    );
  }

  const actionButtons = (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={handleCancel}
        disabled={isSaving}
      >
        Cancel
      </Button>
      <Button type="submit" disabled={!canEdit || isSaving}>
        {isSaving && <Loader2 data-icon="inline-start" className="animate-spin" />}
        {isSaving ? "Saving…" : "Save Changes"}
      </Button>
    </>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleSaveChanges();
      }}
      className="space-y-6"
    >
      {/* Breadcrumb */}
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/budget">Bills</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={`/budget/${id ?? ""}`}>{referenceNumber}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Edit</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">Edit Payment Request</h1>
            <Badge variant={getStatusVariant(BudgetStatus)}>{formatStatus(BudgetStatus)}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{referenceNumber}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actionButtons}</div>
      </div>

      {/* Read-only banner */}
      {!canEdit && (
        <Alert variant="default">
          <AlertTitle>Read-only</AlertTitle>
          <AlertDescription>
            This Budget is {formatStatus(BudgetStatus)} and can no longer be edited because it is paid.
          </AlertDescription>
        </Alert>
      )}

      {/* Error */}
      {errorMessage && (
        <Alert variant="destructive">
          <AlertTitle>Cannot save Budget</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <fieldset disabled={!canEdit || isSaving} className="space-y-6">
        {/* Payee & Reference */}
        <Card>
          <CardHeader>
            <CardTitle>Payee & Reference</CardTitle>
            <CardDescription>Vendor, reference number, request date, and priority.</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <VendorField picker={vendorPicker} idleHint="Existing match will be linked." />

                <Field data-invalid={referenceError ? true : undefined}>
                  <FieldLabel htmlFor="reference">Reference Number</FieldLabel>
                  <Input
                    id="reference"
                    value={referenceNumber}
                    onChange={(e) => {
                      setReferenceNumber(e.target.value);
                      setReferenceError(null);
                    }}
                    placeholder="Optional"
                    disabled={!canEdit}
                    aria-invalid={referenceError ? true : undefined}
                  />
                  <FieldDescription
                    className={cn(referenceError && "text-destructive")}
                  >
                    {referenceError
                      ? referenceError
                      : canEdit
                        ? "Leave blank to auto-generate. Hint: MMDDYY-###"
                        : "Reference number cannot be edited."}
                  </FieldDescription>
                </Field>

                <Field>
                  <FieldLabel htmlFor="requestDate">
                    Request Date<span className="text-destructive"> *</span>
                  </FieldLabel>
                  <Input
                    id="requestDate"
                    type="date"
                    value={requestDate}
                    onChange={(e) => setRequestDate(e.target.value)}
                    required
                  />
                </Field>

                <PriorityField value={priority} onChange={setPriority} />
              </div>
            </FieldGroup>
          </CardContent>
        </Card>

        {/* Payment Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Payment Breakdown</CardTitle>
            <CardDescription>One line per payment method or category.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <BreakdownEditor lines={lines} />
          </CardContent>
        </Card>

        {/* Reason for Payment */}
        <Card>
          <CardHeader>
            <CardTitle>Reason for Payment</CardTitle>
          </CardHeader>
          <CardContent>
            <ReasonField value={reasonForPayment} onChange={setReasonForPayment} />
          </CardContent>
        </Card>

        {/* Attachments */}
        <Card>
          <CardHeader>
            <CardTitle>Attachments</CardTitle>
            <CardDescription>PDF, JPG, PNG (max 10MB each).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {attachments.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Existing</p>
                <ul className="flex flex-col gap-2">
                  {attachments.map((attachment, index) => (
                    <AttachmentRow
                      key={attachment.id ?? index}
                      name={attachment.file_name}
                      onRemove={() => removeAttachment(index)}
                      removeLabel="Remove attachment"
                    />
                  ))}
                </ul>
              </div>
            )}

            <AttachmentDropzone onFiles={(files) => setNewFiles((prev) => [...prev, ...files])} />

            {newFiles.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">New</p>
                <ul className="flex flex-col gap-2">
                  {newFiles.map((file, index) => (
                    <AttachmentRow
                      key={index}
                      name={file.name}
                      onRemove={() => removeNewFile(index)}
                      removeLabel="Remove file"
                      isNew
                    />
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Request & Approval Info */}
        <Card>
          <CardHeader>
            <CardTitle>Request & Approval</CardTitle>
            <CardDescription>Read-only audit fields.</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-4">
                <Field data-disabled>
                  <FieldLabel>Requested By</FieldLabel>
                  <Input value="—" disabled />
                </Field>
                <Field data-disabled>
                  <FieldLabel>Submitted Date</FieldLabel>
                  <Input value={requestDate || "—"} disabled />
                </Field>
                <Field data-disabled>
                  <FieldLabel>Checked By</FieldLabel>
                  <Input value="—" disabled />
                </Field>
                <Field data-disabled>
                  <FieldLabel>Approved By</FieldLabel>
                  <Input value="—" disabled />
                </Field>
              </div>
            </FieldGroup>
          </CardContent>
        </Card>
      </fieldset>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-end gap-2 pb-4">{actionButtons}</div>
    </form>
  );
}
