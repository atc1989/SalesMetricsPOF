"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { notify } from "@/lib/notify";

import {
  getPcfTransactionById,
  updatePcfTransaction,
} from "@/services/pcf.service";
import type { PcfTransaction } from "@/types/billing";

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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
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

const getDraftStorageKey = (id: string) => `pcf.editEntryDraft.${id}`;

const mapTransactionToDraft = (transaction: PcfTransaction): PcfDraft => ({
  date: transaction.date ?? "",
  pcvNo: transaction.pcv_number ?? "",
  payee: transaction.payee ?? "",
  invoiceNo: transaction.invoice_no ?? "",
  description: transaction.description ?? "",
  amountIn: Number(transaction.amount_in ?? 0) > 0 ? String(transaction.amount_in) : "",
  amountOut: Number(transaction.amount_out ?? 0) > 0 ? String(transaction.amount_out) : "",
});

export function EditPcfPage() {
  const params = useParams();
  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id as string | undefined);
  const router = useRouter();
  const [draft, setDraft] = useState<PcfDraft>(emptyPcfDraft);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadedTransaction, setLoadedTransaction] = useState<PcfTransaction | null>(null);

  const draftStorageKey = useMemo(
    () => (id ? getDraftStorageKey(id) : null),
    [id],
  );

  useEffect(() => {
    let isMounted = true;

    if (!id) {
      setIsLoading(false);
      setErrorMessage("PCV not found.");
      return;
    }

    setIsLoading(true);
    getPcfTransactionById(id)
      .then((result) => {
        if (!isMounted) return;
        if (result.error || !result.data) {
          setLoadedTransaction(null);
          setErrorMessage(result.error || "PCV not found.");
          return;
        }
        setLoadedTransaction(result.data);
        setErrorMessage(null);
        const savedDraft = draftStorageKey
          ? window.sessionStorage.getItem(draftStorageKey)
          : null;
        if (savedDraft) {
          setDraft(normalizePcfDraft(JSON.parse(savedDraft)));
          return;
        }
        setDraft(mapTransactionToDraft(result.data));
      })
      .catch((error) => {
        if (!isMounted) return;
        setLoadedTransaction(null);
        setErrorMessage(error.message || "Failed to load petty cash transaction.");
      })
      .finally(() => {
        if (!isMounted) return;
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [draftStorageKey, id]);

  useEffect(() => {
    document.title = loadedTransaction?.pcv_number
      ? `Edit ${loadedTransaction.pcv_number} | GuildLedger`
      : "Edit PCV | GuildLedger";
  }, [loadedTransaction?.pcv_number]);

  useEffect(() => {
    if (!draftStorageKey || !loadedTransaction) return;
    window.sessionStorage.setItem(draftStorageKey, JSON.stringify(draft));
  }, [draft, draftStorageKey, loadedTransaction]);

  const updateDraftField = (field: keyof PcfDraft, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleCancel = () => {
    if (draftStorageKey) window.sessionStorage.removeItem(draftStorageKey);
    if (id) router.push(`/pcf/${id}`);
    else router.push("/pcf");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) {
      setErrorMessage("PCV not found.");
      return;
    }
    setErrorMessage(null);
    setIsSaving(true);
    try {
      const result = await updatePcfTransaction(id, toPcfPayload(draft));
      if (result.error || !result.data) {
        setErrorMessage(result.error || "Failed to update petty cash transaction.");
        return;
      }
      if (draftStorageKey) window.sessionStorage.removeItem(draftStorageKey);
      notify(CheckCircle2, "PCV updated.");
      router.push(`/pcf/${id}`);
    } finally {
      setIsSaving(false);
    }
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

  if (errorMessage && !loadedTransaction) {
    return (
      <div className="space-y-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href="/pcf">Petty Cash</Link>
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
            <EmptyTitle>PCV not found</EmptyTitle>
            <EmptyDescription>
              {errorMessage || "The petty cash transaction you are looking for does not exist."}
            </EmptyDescription>
          </EmptyHeader>
          <Button onClick={() => router.push("/pcf")}>Back to Petty Cash</Button>
        </Empty>
      </div>
    );
  }

  const pcvLabel = loadedTransaction?.pcv_number?.trim() || draft.pcvNo || "PCV";

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Breadcrumb */}
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/pcf">Petty Cash</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            {id ? (
              <BreadcrumbLink asChild>
                <Link href={`/pcf/${id}`}>{pcvLabel}</Link>
              </BreadcrumbLink>
            ) : (
              <BreadcrumbPage>{pcvLabel}</BreadcrumbPage>
            )}
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Edit</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Edit PCV Entry</h1>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{pcvLabel}</span> — update this
            petty cash voucher entry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PcfFormActions isSaving={isSaving} onCancel={handleCancel} saveLabel="Save Changes" />
        </div>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertTitle>Cannot save PCV</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {/* Entry Details */}
      <Card>
        <CardHeader>
          <CardTitle>Entry Details</CardTitle>
          <CardDescription>
            Identification, payee, and amounts for this voucher.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="date">Date</FieldLabel>
                <Input
                  id="date"
                  type="date"
                  value={draft.date}
                  onChange={(e) => updateDraftField("date", e.target.value)}
                />
              </Field>

              <PcfReferenceFields draft={draft} onChange={updateDraftField} />

              <PcfDescriptionField
                draft={draft}
                onChange={updateDraftField}
                className="md:col-span-2"
              />

              <PcfAmountFields draft={draft} onChange={updateDraftField} />
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-end gap-2 pb-4">
        <PcfFormActions isSaving={isSaving} onCancel={handleCancel} saveLabel="Save Changes" />
      </div>
    </form>
  );
}
