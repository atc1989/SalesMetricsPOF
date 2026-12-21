"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, FolderOpen, Printer, Save, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import {
  fetchRecentPrints,
  fetchSubmissionById,
  logPrint,
  upsertSubmissionForPrint,
  type FormType,
  type RecentPrintRow,
} from "@/services/formPrintTracking.service";

// Shared by the three event forms: props, print tracking, saved-draft load, toolbar and action row.

export type EventFormProps = {
  showBackButton?: boolean;
  embedded?: boolean;
  showToolbar?: boolean;
  showPrintRoot?: boolean;
  showActions?: boolean;
  onRegisterActions?: (actions: {
    getState: () => unknown;
    setState: (state: unknown) => void;
    resetState: () => void;
    validateBeforeSave?: () => boolean;
    save?: () => void;
    load?: () => void;
    clear?: () => void;
    print?: () => void;
  }) => void;
};

export const printText = (value: string) => value.trim() || "\u00A0";

/** Hands the saved draft's raw JSON to `apply`, or alerts when there is none or it cannot be read. */
export function loadSavedForm(storageKey: string, apply: (saved: string) => void) {
  const saved = localStorage.getItem(storageKey);
  if (!saved) {
    window.alert("No saved data yet.");
    return;
  }

  try {
    apply(saved);
  } catch {
    window.alert("No saved data yet.");
  }
}

/** Submission id, reference number, print log and recent prints for one form type. */
export function usePrintTracking(formType: FormType) {
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [referenceNo, setReferenceNo] = useState<string | null>(null);
  const [printedAt, setPrintedAt] = useState<string | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [recentPrints, setRecentPrints] = useState<RecentPrintRow[]>([]);

  const loadRecentPrints = useCallback(async () => {
    const result = await fetchRecentPrints({ formType });
    if (!result.error) setRecentPrints(result.data);
  }, [formType]);

  useEffect(() => {
    loadRecentPrints();
  }, [loadRecentPrints]);

  /** Saves the payload as a submission, logs the print, then opens the print dialog. */
  const print = async (payload: Record<string, unknown>) => {
    if (isPrinting) return;
    setIsPrinting(true);
    const now = new Date().toLocaleString();
    setPrintedAt(now);

    try {
      const upsert = await upsertSubmissionForPrint({ submissionId, formType, payload });

      if (upsert.error || !upsert.data) {
        window.alert(upsert.error || "Failed to save print submission.");
        return;
      }

      setSubmissionId(upsert.data.id);
      setReferenceNo(upsert.data.reference_no);

      const logResult = await logPrint({
        submissionId: upsert.data.id,
        formType,
        referenceNo: upsert.data.reference_no,
      });

      if (logResult.error) {
        window.alert(logResult.error);
        return;
      }

      await loadRecentPrints();
      window.print();
    } finally {
      setIsPrinting(false);
    }
  };

  /** Loads a past submission and hands its payload to `apply`. */
  const loadSubmission = async (id: string, apply: (payload: unknown) => void) => {
    const result = await fetchSubmissionById(id);
    if (result.error || !result.data) {
      window.alert(result.error || "Failed to load submission.");
      return;
    }

    apply(result.data.payload);
    setSubmissionId(result.data.id);
    setReferenceNo(result.data.reference_no);
    notify(FolderOpen, `Loaded ${result.data.reference_no}`);
  };

  return { referenceNo, printedAt, isPrinting, recentPrints, print, loadSubmission };
}

/** Reference number and print date lines at the top of every printed form. */
export function PrintMeta({
  referenceNo,
  printedAt,
}: {
  referenceNo: string | null;
  printedAt: string | null;
}) {
  return (
    <div className="print-section">
      <div className="print-line">
        <span className="print-label">Reference No:</span>
        <span className="print-value">{referenceNo ?? "\u2014"}</span>
      </div>
      <div className="print-line">
        <span className="print-label">Date Printed:</span>
        <span className="print-value">{printedAt ?? new Date().toLocaleString()}</span>
      </div>
    </div>
  );
}

export function FormToolbar({
  showBackButton,
  className = "form-toolbar no-print",
  leftClassName = "form-toolbar__left",
  type,
}: {
  showBackButton: boolean;
  className?: string;
  leftClassName?: string;
  type?: "button";
}) {
  const router = useRouter();

  return (
    <div className={className}>
      {showBackButton ? (
        <div className={leftClassName}>
          <Button
            variant="outline"
            size="sm"
            className="no-print"
            type={type}
            onClick={() => router.push("/event-forms")}
          >
            <ArrowLeft data-icon="inline-start" />
            Back to Forms
          </Button>
        </div>
      ) : (
        <div />
      )}
    </div>
  );
}

export function FormBottomActions({
  onSave,
  onLoad,
  onClear,
  onPrint,
  isPrinting,
  type,
}: {
  onSave: () => void;
  onLoad: () => void;
  onClear: () => void;
  onPrint: () => void;
  isPrinting: boolean;
  type?: "button";
}) {
  return (
    <div className="form-actions-bottom no-print">
      <Button variant="outline" size="sm" className="no-print" type={type} onClick={onSave}>
        <Save className="form-btn__icon" />
        Save
      </Button>
      <Button variant="outline" size="sm" className="no-print" type={type} onClick={onLoad}>
        <Download className="form-btn__icon" />
        Load
      </Button>
      <Button variant="outline" size="sm" className="no-print" type={type} onClick={onClear}>
        <Trash2 className="form-btn__icon" />
        Clear
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="no-print"
        type={type}
        onClick={onPrint}
        disabled={isPrinting}
      >
        <Printer className="form-btn__icon" />
        Print
      </Button>
      <span className="print-hint no-print">
        Disable Headers and Footers in the print dialog for best results.
      </span>
    </div>
  );
}
