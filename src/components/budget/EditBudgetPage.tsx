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

import { Alert } from "@/components/arc/alert/alert";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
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
import { DatePicker } from "@/components/ui/date-picker";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  AttachmentDropzone,
  AttachmentRow,
  BreakdownEditor,
  FormSection,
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
import { BudgetStatusBadge } from "@/components/budget/budgetStatus";

function EditBreadcrumb({ id, reference }: { id?: string; reference?: string }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href="/budget">Budget</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        {reference ? (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={`/budget/${id ?? ""}`}>{reference}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Edit</BreadcrumbPage>
            </BreadcrumbItem>
          </>
        ) : (
          <BreadcrumbItem>
            <BreadcrumbPage>Not found</BreadcrumbPage>
          </BreadcrumbItem>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

export function EditBudgetPage() {
  const params = useParams();
  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id as string | undefined);
  const router = useRouter();
  // Loading until the record for the current id has come back.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const isLoading = Boolean(id) && loadedId !== id;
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
  const [originalReference, setOriginalReference] = useState("");

  useEffect(() => {
    document.title = originalReference ? `Edit ${originalReference} | GuildLedger` : "Edit request | GuildLedger";
  }, [originalReference]);

  useEffect(() => {
    if (!id) return;
    let isMounted = true;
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
        setOriginalReference(budget.reference_no);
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
        setLoadedId(id);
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
        <EditBreadcrumb id={id} reference="Loading" />
        <Card className="p-6">
          <Skeleton lines={4} label="Loading payment request" />
        </Card>
        <Card className="p-6">
          <Skeleton lines={5} label="Loading payment breakdown" />
        </Card>
      </div>
    );
  }

  if (!id || (errorMessage && !BudgetStatus)) {
    return (
      <div className="space-y-6">
        <EditBreadcrumb />
        <Card>
          <EmptyState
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

  const actionButtons = (
    <>
      <Button type="button" variant="ghost" onClick={handleCancel} disabled={isSaving}>
        Cancel
      </Button>
      <Button type="submit" disabled={!canEdit || isSaving}>
        {isSaving && <Loader2 data-icon="inline-start" className="animate-spin" />}
        <TextMorph>{isSaving ? "Saving" : "Save changes"}</TextMorph>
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
      <EditBreadcrumb id={id} reference={originalReference} />

      <PageShell
        title={`Edit ${originalReference}`}
        subtitle={canEdit ? "Changes apply when you save" : "Paid requests are locked and can't be edited"}
        headerCenter={<BudgetStatusBadge status={BudgetStatus} />}
        actions={actionButtons}
      >
        <Alert tone="danger" title="Couldn't save the request" open={Boolean(errorMessage)}>
          {errorMessage ?? ""}
        </Alert>

        <fieldset disabled={!canEdit || isSaving} className="space-y-6">
          <FormSection title="Payee and reference" description="Who gets paid, and when it was requested.">
            <FieldGroup>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <VendorField picker={vendorPicker} idleHint="Pick an existing vendor or type a new name to add it." />

                <Field data-invalid={referenceError ? true : undefined}>
                  <FieldLabel htmlFor="reference">Reference number</FieldLabel>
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
                  <FieldDescription className={cn(referenceError && "text-destructive")}>
                    {referenceError
                      ? referenceError
                      : canEdit
                        ? "Leave blank to auto-generate. Hint: MMDDYY-###"
                        : "Reference number cannot be edited."}
                  </FieldDescription>
                </Field>

                <Field>
                  <FieldLabel htmlFor="requestDate">
                    Request date<span className="text-destructive"> *</span>
                  </FieldLabel>
                  <DatePicker
                    id="requestDate"
                    value={requestDate}
                    onChange={setRequestDate}
                    placeholder="Pick a date"
                    disabled={!canEdit || isSaving}
                  />
                </Field>

                <PriorityField value={priority} onChange={setPriority} />
              </div>
            </FieldGroup>
          </FormSection>

          <FormSection title="Payment breakdown" description="One line per payment method or category.">
            <BreakdownEditor lines={lines} />
          </FormSection>

          <FormSection title="Reason for payment">
            <ReasonField value={reasonForPayment} onChange={setReasonForPayment} />
          </FormSection>

          <FormSection title="Attachments" description="Quotation, invoice or proof. PDF, JPG or PNG, up to 10 MB each.">
            {attachments.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Saved</p>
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
                <p className="text-sm text-muted-foreground">New</p>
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
          </FormSection>
        </fieldset>

        <div className="flex flex-wrap items-center justify-end gap-2 pb-4">{actionButtons}</div>
      </PageShell>
    </form>
  );
}
