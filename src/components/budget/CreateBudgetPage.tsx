"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";

import { useAuth } from "@/lib/auth/AuthContext";
import {
  createBudget,
  isReferenceNoTaken,
  listBudgetCategories,
} from "@/services/budget.service";
import { uploadBudgetAttachments } from "@/services/budgetAttachments.service";
import { createVendor } from "@/services/vendors.service";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  AttachmentDropzone,
  AttachmentRow,
  BreakdownEditor,
  PRF_TAKEN_MESSAGE,
  PRIORITY_MAP,
  PriorityField,
  ReasonField,
  VendorField,
  emptyBreakdownLine,
  isDuplicatePrfError,
  toBreakdownPayload,
  useBreakdowns,
  useVendorPicker,
  validateBreakdownLines,
} from "@/components/budget/BudgetFormParts";

export function CreateBudgetPage() {
  const vendorPicker = useVendorPicker();
  const { vendorInput, selectedVendor } = vendorPicker;

  const [referenceNumber, setReferenceNumber] = useState("");
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [isCheckingReference, setIsCheckingReference] = useState(false);
  const [isReferenceTaken, setIsReferenceTaken] = useState(false);
  const [requestDate, setRequestDate] = useState("");
  const [priority, setPriority] = useState("Standard");
  const [reasonForPayment, setReasonForPayment] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const { user } = useAuth();
  const router = useRouter();

  const lines = useBreakdowns([emptyBreakdownLine("1")]);
  const { breakdowns, totalAmount } = lines;

  useEffect(() => {
    document.title = "Create Budget Request | GuildLedger";
  }, []);

  useEffect(() => {
    let isMounted = true;
    listBudgetCategories().then((result) => {
      if (!isMounted) return;
      setCategoryOptions(result.data);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const trimmedReference = referenceNumber.trim();
    if (!trimmedReference) {
      setReferenceError(null);
      setIsReferenceTaken(false);
      setIsCheckingReference(false);
      return;
    }
    let isMounted = true;
    setIsCheckingReference(true);
    const timeoutId = window.setTimeout(() => {
      isReferenceNoTaken(trimmedReference)
        .then((taken) => {
          if (!isMounted) return;
          setIsReferenceTaken(taken);
          setReferenceError(taken ? PRF_TAKEN_MESSAGE : null);
        })
        .finally(() => {
          if (!isMounted) return;
          setIsCheckingReference(false);
        });
    }, 350);
    return () => {
      isMounted = false;
      window.clearTimeout(timeoutId);
    };
  }, [referenceNumber]);

  const removeAttachment = (index: number) => {
    setAttachments(attachments.filter((_, i) => i !== index));
  };

  const createBillRecord = async (status: "draft" | "awaiting_approval") => {
    setErrorMessage(null);
    setReferenceError(null);
    if (!user) {
      setErrorMessage("You must be logged in to create a budget request.");
      return;
    }
    if (!vendorInput.trim()) {
      setErrorMessage("Vendor name is required.");
      return;
    }
    if (!requestDate) {
      setErrorMessage("Request date is required.");
      return;
    }
    if (referenceNumber.trim()) {
      const referenceTaken = await isReferenceNoTaken(referenceNumber.trim());
      setIsReferenceTaken(referenceTaken);
      if (referenceTaken) {
        setReferenceError(PRF_TAKEN_MESSAGE);
        return;
      }
    }
    const lineError = validateBreakdownLines(breakdowns);
    if (lineError) {
      setErrorMessage(lineError);
      return;
    }
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      setErrorMessage("Total amount must be greater than 0.");
      return;
    }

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
        status,
        remarks: reasonForPayment || null,
        total_amount: totalAmount,
        created_by: user.id,
      },
      breakdowns: toBreakdownPayload(breakdowns),
    };
    const result = await createBudget(payload);
    if (result.error || !result.data) {
      setIsSaving(false);
      if (isDuplicatePrfError(result.error)) {
        setReferenceError(PRF_TAKEN_MESSAGE);
        return;
      }
      const message = typeof result.error === "string" ? result.error : result.error?.message;
      setErrorMessage(message || "Failed to create budget request.");
      return;
    }

    if (attachments.length > 0) {
      const attachmentResult = await uploadBudgetAttachments(
        result.data.id,
        attachments,
        user.id,
      );
      if (attachmentResult.error) {
        setIsSaving(false);
        if (typeof window !== "undefined") {
          sessionStorage.setItem(
            `Budget-${result.data.id}-attachmentError`,
            `Budget created, but attachment upload failed: ${attachmentResult.error}`,
          );
        }
        router.push(`/budget/${result.data.id}`);
        return;
      }
    }

    setIsSaving(false);
    router.push(`/budget/${result.data.id}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await createBillRecord("awaiting_approval");
  };
  const handleSaveDraft = async () => {
    await createBillRecord("draft");
  };

  const actionButtons = (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => router.push("/budget")}
        disabled={isSaving}
      >
        Cancel
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={handleSaveDraft}
        disabled={isSaving}
      >
        Save as Draft
      </Button>
      <Button type="submit" disabled={isSaving}>
        {isSaving && <Loader2 data-icon="inline-start" className="animate-spin" />}
        {isSaving ? "Saving…" : "Submit for Approval"}
      </Button>
    </>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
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
            <BreadcrumbPage>New Budget</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Create New Budget</h1>
          <p className="text-sm text-muted-foreground">
            Create a new payment request for approval.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actionButtons}</div>
      </div>

      {/* Error */}
      {errorMessage && (
        <Alert variant="destructive">
          <AlertTitle>Cannot save Budget</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {/* Payee & Reference */}
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
        <div className="space-y-1">
          <h2 className="font-semibold">Payee & Reference</h2>
          <p className="text-muted-foreground text-sm">
            Vendor, reference number, request date, and priority.
          </p>
        </div>
        <div className="md:col-span-2">
          <FieldGroup>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <VendorField
                picker={vendorPicker}
                idleHint="Existing match will be linked. New names create a vendor on save."
              />

              <Field data-invalid={isReferenceTaken ? true : undefined}>
                <FieldLabel htmlFor="reference">Reference Number</FieldLabel>
                <Input
                  id="reference"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="Optional"
                  aria-invalid={isReferenceTaken || undefined}
                />
                <FieldDescription
                  className={cn(isReferenceTaken && "text-destructive")}
                >
                  {referenceError
                    ? referenceError
                    : isCheckingReference
                      ? "Checking PRF number…"
                      : "Leave blank to auto-generate. Hint: MMDDYY-###"}
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="requestDate">
                  Request Date<span className="text-destructive"> *</span>
                </FieldLabel>
                <DatePicker
                  id="requestDate"
                  value={requestDate}
                  onChange={setRequestDate}
                  placeholder="Pick a date"
                />
              </Field>

              <PriorityField value={priority} onChange={setPriority} />
            </div>
          </FieldGroup>
        </div>
      </div>

      <Separator className="my-10" />

      {/* Payment Breakdown */}
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
        <div className="space-y-1">
          <h2 className="font-semibold">Payment Breakdown</h2>
          <p className="text-muted-foreground text-sm">
            One line per payment method or category.
          </p>
        </div>
        <div className="space-y-4 md:col-span-2">
          <BreakdownEditor lines={lines} categoryOptions={categoryOptions} />
        </div>
      </div>

      <Separator className="my-10" />

      {/* Reason for Payment */}
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
        <div className="space-y-1">
          <h2 className="font-semibold">Reason for Payment</h2>
          <p className="text-muted-foreground text-sm">
            Free-text remarks that accompany this payment request.
          </p>
        </div>
        <div className="md:col-span-2">
          <ReasonField value={reasonForPayment} onChange={setReasonForPayment} />
        </div>
      </div>

      <Separator className="my-10" />

      {/* Attachments */}
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
        <div className="space-y-1">
          <h2 className="font-semibold">Attachments</h2>
          <p className="text-muted-foreground text-sm">
            Attach scanned forms or proof. PDF, JPG, PNG (max 10MB each).
          </p>
        </div>
        <div className="space-y-4 md:col-span-2">
          <AttachmentDropzone
            onFiles={(files) => setAttachments((prev) => [...prev, ...files])}
          />

          {attachments.length > 0 && (
            <ul className="flex flex-col gap-2">
              {attachments.map((file, index) => (
                <AttachmentRow
                  key={index}
                  name={file.name}
                  onRemove={() => removeAttachment(index)}
                  removeLabel="Remove attachment"
                />
              ))}
            </ul>
          )}
        </div>
      </div>

      <Separator className="my-10" />

      {/* Request & Approval Info */}
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
        <div className="space-y-1">
          <h2 className="font-semibold">Request & Approval</h2>
          <p className="text-muted-foreground text-sm">
            Populated after submission and review.
          </p>
        </div>
        <div className="md:col-span-2">
          <FieldGroup>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              <Field data-disabled>
                <FieldLabel>Requested By</FieldLabel>
                <Input value={user?.email || "Current User"} disabled />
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
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-end gap-2 pb-4">{actionButtons}</div>
    </form>
  );
}
