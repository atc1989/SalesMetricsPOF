"use client";
import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { CheckCircle2, SearchX } from "lucide-react";
import { notify } from "@/lib/notify";

import {
  getPcfTransactionById,
  updatePcfTransaction,
} from "@/services/pcf.service";
import type { PcfTransaction } from "@/types/billing";

import { Alert } from "@/components/arc/alert/alert";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  PcfCrumbs,
  PcfFormActions,
  PcfFormBody,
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
  const [isLoading, setIsLoading] = useState(Boolean(id));
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadedTransaction, setLoadedTransaction] = useState<PcfTransaction | null>(null);

  const draftStorageKey = useMemo(
    () => (id ? getDraftStorageKey(id) : null),
    [id],
  );

  useEffect(() => {
    let isMounted = true;
    if (!id) return;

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
      notify(CheckCircle2, "Voucher updated");
      router.push(`/pcf/${id}`);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PcfCrumbs items={[{ label: "Edit" }]} />
        <Card className="p-5">
          <Skeleton label="Loading voucher" lines={5} />
        </Card>
      </div>
    );
  }

  if (!id || (errorMessage && !loadedTransaction)) {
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

  const pcvLabel = loadedTransaction?.pcv_number?.trim() || draft.pcvNo || "Voucher";
  const actions = <PcfFormActions isSaving={isSaving} onCancel={handleCancel} saveLabel="Save changes" />;

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <PcfCrumbs items={[{ label: pcvLabel, href: id ? `/pcf/${id}` : undefined }, { label: "Edit" }]} />
      <PageShell title={`Edit ${pcvLabel}`} subtitle={loadedTransaction?.payee ?? undefined} actions={actions}>
        <Alert tone="danger" title="Cannot save voucher" open={!!errorMessage}>
          {errorMessage ?? ""}
        </Alert>
        <PcfFormBody draft={draft} onChange={updateDraftField} />
        <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div>
      </PageShell>
    </form>
  );
}
