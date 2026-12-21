"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { notify } from "@/lib/notify";

import { createPcfTransaction } from "@/services/pcf.service";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import {
  PcfAmountFields,
  PcfDescriptionField,
  PcfFormActions,
  PcfReferenceFields,
  emptyPcfDraft,
  normalizePcfDraft,
  toPcfPayload,
  type PcfDraft,
} from "@/components/pcf/PcfFormParts";

const draftStorageKey = "pcf.newEntryDraft";

const loadDraft = (): PcfDraft => {
  if (typeof window === "undefined") return emptyPcfDraft;
  try {
    const savedDraft = window.sessionStorage.getItem(draftStorageKey);
    if (!savedDraft) return emptyPcfDraft;
    return normalizePcfDraft(JSON.parse(savedDraft));
  } catch {
    return emptyPcfDraft;
  }
};

export function NewPcfPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<PcfDraft>(loadDraft);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    document.title = "New PCV Entry | GuildLedger";
  }, []);

  useEffect(() => {
    window.sessionStorage.setItem(draftStorageKey, JSON.stringify(draft));
  }, [draft]);

  const updateDraftField = (field: keyof PcfDraft, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleCancel = () => {
    window.sessionStorage.removeItem(draftStorageKey);
    router.push("/pcf");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);

    try {
      const result = await createPcfTransaction(toPcfPayload(draft));

      if (result.error || !result.data) {
        setErrorMessage(result.error || "Failed to save petty cash transaction.");
        return;
      }

      window.sessionStorage.removeItem(draftStorageKey);
      notify(Save, "PCV saved.");
      router.push("/pcf");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Breadcrumb */}
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/pcf">Petty Cash Fund</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>New PCV Entry</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">New PCV Entry</h1>
          <p className="text-sm text-muted-foreground">
            Create a new petty cash voucher entry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PcfFormActions isSaving={isSaving} onCancel={handleCancel} saveLabel="Save" />
        </div>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertTitle>Cannot save PCV</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {/* Voucher Reference */}
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
        <div className="space-y-1">
          <h2 className="font-semibold">Voucher Reference</h2>
          <p className="text-muted-foreground text-sm">
            When the voucher is for, and its identifying numbers.
          </p>
        </div>
        <FieldGroup className="md:col-span-2">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="date">Date</FieldLabel>
              <DatePicker
                id="date"
                value={draft.date}
                onChange={(value) => updateDraftField("date", value)}
                placeholder="Pick a date"
              />
            </Field>

            <PcfReferenceFields
              draft={draft}
              onChange={updateDraftField}
              pcvHint="Leave blank to auto-generate on save."
            />
          </div>
        </FieldGroup>
      </div>

      <Separator className="my-10" />

      {/* Description */}
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
        <div className="space-y-1">
          <h2 className="font-semibold">Description</h2>
          <p className="text-muted-foreground text-sm">
            What the voucher is for — visible in reports and audit trail.
          </p>
        </div>
        <FieldGroup className="md:col-span-2">
          <PcfDescriptionField draft={draft} onChange={updateDraftField} />
        </FieldGroup>
      </div>

      <Separator className="my-10" />

      {/* Amounts */}
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
        <div className="space-y-1">
          <h2 className="font-semibold">Amounts</h2>
          <p className="text-muted-foreground text-sm">
            Cash in vs. cash out. Fill one or the other depending on transaction type.
          </p>
        </div>
        <FieldGroup className="md:col-span-2">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <PcfAmountFields draft={draft} onChange={updateDraftField} />
          </div>
        </FieldGroup>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-end gap-2 pb-4">
        <PcfFormActions isSaving={isSaving} onCancel={handleCancel} saveLabel="Save" />
      </div>
    </form>
  );
}
