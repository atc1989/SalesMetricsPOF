"use client";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { notify } from "@/lib/notify";

import { createPcfTransaction } from "@/services/pcf.service";

import { Alert } from "@/components/arc/alert/alert";
import { PageShell } from "@/components/layout/PageShell";
import {
  PcfCrumbs,
  PcfFormActions,
  PcfFormBody,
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

const noSubscribe = () => () => {};

export function NewPcfPage() {
  const router = useRouter();
  const [storedDraft, setDraft] = useState<PcfDraft>(loadDraft);
  // Date defaults to today, read on the client only so the server and client render the same first frame.
  const today = useSyncExternalStore(noSubscribe, () => new Date().toLocaleDateString("en-CA"), () => "");
  const draft = { ...storedDraft, date: storedDraft.date || today };
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    document.title = "New voucher | GuildLedger";
  }, []);

  useEffect(() => {
    window.sessionStorage.setItem(draftStorageKey, JSON.stringify(storedDraft));
  }, [storedDraft]);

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
        setErrorMessage(result.error || "Could not save the voucher. Check the fields and try again.");
        return;
      }

      window.sessionStorage.removeItem(draftStorageKey);
      notify(Save, "Voucher saved");
      router.push("/pcf");
    } finally {
      setIsSaving(false);
    }
  };

  const actions = <PcfFormActions isSaving={isSaving} onCancel={handleCancel} saveLabel="Save" />;

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <PcfCrumbs items={[{ label: "New voucher" }]} />
      <PageShell title="New voucher" subtitle="Record cash paid out of, or added to, the fund." actions={actions}>
        <Alert tone="danger" title="Cannot save voucher" open={!!errorMessage}>
          {errorMessage ?? ""}
        </Alert>
        <PcfFormBody draft={draft} onChange={updateDraftField} pcvHint="Leave blank to number it on save." />
        <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div>
      </PageShell>
    </form>
  );
}
