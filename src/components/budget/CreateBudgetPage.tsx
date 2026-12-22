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

import { Alert } from "@/components/arc/alert/alert";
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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { DatePicker } from "@/components/ui/date-picker";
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
  // Defaults to today in Manila; still editable.
  const [requestDate, setRequestDate] = useState(() =>
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }),
  );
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
    document.title = "New request | GuildLedger";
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

  const handleReferenceChange = (value: string) => {
    setReferenceNumber(value);
    const blank = !value.trim();
    setIsCheckingReference(!blank);
    if (blank) {
      setReferenceError(null);
      setIsReferenceTaken(false);
    }
  };

  // Checks the typed PRF number once typing pauses.
  useEffect(() => {
    const trimmedReference = referenceNumber.trim();
    if (!trimmedReference) return;
    let isMounted = true;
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
        variant="ghost"
        onClick={() => router.push("/budget")}
        disabled={isSaving}
      >
        Cancel
      </Button>
      <Button type="button" variant="outline" onClick={handleSaveDraft} disabled={isSaving}>
        Save as draft
      </Button>
      <Button type="submit" disabled={isSaving}>
        {isSaving && <Loader2 data-icon="inline-start" className="animate-spin" />}
        <TextMorph>{isSaving ? "Saving" : "Submit for approval"}</TextMorph>
      </Button>
    </>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/budget">Budget</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>New request</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <PageShell
        title="New request"
        subtitle="Send a payment request for approval"
        actions={actionButtons}
      >
        <Alert tone="danger" title="Couldn't save the request" open={Boolean(errorMessage)}>
          {errorMessage ?? ""}
        </Alert>

        <FormSection title="Payee and reference" description="Who gets paid, and when it was requested.">
          <FieldGroup>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <VendorField
                picker={vendorPicker}
                idleHint="Pick an existing vendor or type a new name to add it."
              />

              <Field data-invalid={isReferenceTaken ? true : undefined}>
                <FieldLabel htmlFor="reference">Reference number</FieldLabel>
                <Input
                  id="reference"
                  value={referenceNumber}
                  onChange={(e) => handleReferenceChange(e.target.value)}
                  placeholder="Optional"
                  aria-invalid={isReferenceTaken || undefined}
                />
                <FieldDescription className={cn(isReferenceTaken && "text-destructive")}>
                  {referenceError
                    ? referenceError
                    : isCheckingReference
                      ? "Checking PRF number…"
                      : "Leave blank to auto-generate. Hint: MMDDYY-###"}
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
                />
              </Field>

              <PriorityField value={priority} onChange={setPriority} />
            </div>
          </FieldGroup>
        </FormSection>

        <FormSection title="Payment breakdown" description="One line per payment method or category.">
          <BreakdownEditor lines={lines} categoryOptions={categoryOptions} />
        </FormSection>

        <FormSection title="Reason for payment">
          <ReasonField value={reasonForPayment} onChange={setReasonForPayment} />
        </FormSection>

        <FormSection title="Attachments" description="Quotation, invoice or proof. PDF, JPG or PNG, up to 10 MB each.">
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
        </FormSection>

        <div className="flex flex-wrap items-center justify-end gap-2 pb-4">{actionButtons}</div>
      </PageShell>
    </form>
  );
}
