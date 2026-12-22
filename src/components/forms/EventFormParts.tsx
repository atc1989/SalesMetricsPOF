"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Eraser, FolderOpen, Printer, Save } from "lucide-react";

import { Alert } from "@/components/arc/alert/alert";
import { InViewTitle } from "@/components/arc/in-view-title/in-view-title";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { notify } from "@/lib/notify";
import {
  fetchSubmissionById,
  logPrint,
  upsertSubmissionForPrint,
  type FormType,
} from "@/services/formPrintTracking.service";
import "./print.css";

// Shared by the three event forms: print tracking, saved-draft load, header actions, sections and fields.

export const printText = (value: string) => value.trim() || "\u00A0";

/** Hands the saved draft's raw JSON to `apply`, or says there is none. */
export function loadSavedForm(storageKey: string, apply: (saved: string) => void) {
  const saved = localStorage.getItem(storageKey);
  try {
    if (!saved) throw new Error("empty");
    apply(saved);
    notify(FolderOpen, "Draft loaded");
  } catch {
    notify(FolderOpen, "No saved draft yet");
  }
}

/**
 * Submission id, reference number and print log for one form type.
 * Loads `?submission=<id>` from the URL into the form through `apply`.
 */
export function usePrintTracking(formType: FormType, apply: (payload: unknown) => void) {
  const router = useRouter();
  const pathname = usePathname();
  const submissionParam = useSearchParams().get("submission");
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [referenceNo, setReferenceNo] = useState<string | null>(null);
  const [printedAt, setPrintedAt] = useState<string | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printCount, setPrintCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loadedParam, setLoadedParam] = useState<string | null>(null);
  const applyRef = useRef(apply);

  useEffect(() => {
    applyRef.current = apply;
  });

  useEffect(() => {
    if (!submissionParam) return;
    let active = true;
    fetchSubmissionById(submissionParam).then((result) => {
      if (!active) return;
      setLoadedParam(submissionParam);
      if (result.error || !result.data) {
        setError(result.error || "Failed to load submission.");
        return;
      }
      applyRef.current(result.data.payload);
      setSubmissionId(result.data.id);
      setReferenceNo(result.data.reference_no);
      setError(null);
      notify(FolderOpen, `Loaded ${result.data.reference_no}`);
    });
    return () => {
      active = false;
    };
  }, [submissionParam]);

  /** Saves the payload as a submission, logs the print, then opens the print dialog. */
  const print = async (payload: Record<string, unknown>) => {
    if (isPrinting) return;
    setIsPrinting(true);
    setError(null);
    setPrintedAt(new Date().toLocaleString("en-PH"));

    try {
      const upsert = await upsertSubmissionForPrint({ submissionId, formType, payload });
      if (upsert.error || !upsert.data) {
        setError(upsert.error || "Failed to save print submission.");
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
        setError(logResult.error);
        return;
      }

      setPrintCount((count) => count + 1);
      window.print();
    } finally {
      setIsPrinting(false);
    }
  };

  /** Starts a new submission: a cleared form must not print over the one it was loaded from. */
  const reset = () => {
    setSubmissionId(null);
    setReferenceNo(null);
    setError(null);
    if (submissionParam) router.replace(pathname);
  };

  const isLoading = Boolean(submissionParam) && loadedParam !== submissionParam;

  return { referenceNo, printedAt, isPrinting, isLoading, printCount, error, setError, print, reset };
}

/** Muted status line and any print or load error, under the page header. */
export function FormStatus({ tracking }: { tracking: ReturnType<typeof usePrintTracking> }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {tracking.isLoading ? (
          <TextShimmer>Loading saved form…</TextShimmer>
        ) : (
          <TextMorph>
            {tracking.referenceNo
              ? `Editing ${tracking.referenceNo}. Printing again updates it.`
              : "New form. Printing gives it a reference number."}
          </TextMorph>
        )}
      </p>
      <Alert
        open={Boolean(tracking.error)}
        tone="danger"
        title="Couldn't save or print this form"
        onDismiss={() => tracking.setError(null)}
      >
        {tracking.error ?? ""}
      </Alert>
    </div>
  );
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

/** Header actions for a form page. Print is the one primary action. */
export function FormActions({
  onSave,
  onLoad,
  onClear,
  onPrint,
  isPrinting,
}: {
  /** Returns false when validation stops the save. */
  onSave: () => boolean;
  onLoad: () => void;
  onClear: () => void;
  onPrint: () => void;
  isPrinting: boolean;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 1600);
    return () => clearTimeout(timer);
  }, [saved]);

  return (
    <>
      <Button type="button" variant="ghost" onClick={() => router.push("/event-forms")}>
        <ArrowLeft />
        All forms
      </Button>
      <Button type="button" variant="ghost" onClick={() => setConfirmClear(true)}>
        <Eraser />
        Clear
      </Button>
      <Button type="button" variant="outline" onClick={onLoad}>
        <FolderOpen />
        Load draft
      </Button>
      <Button type="button" variant="outline" onClick={() => {
          if (onSave()) setSaved(true);
        }}>
        {saved ? <Check /> : <Save />}
        <TextMorph>{saved ? "Saved" : "Save draft"}</TextMorph>
      </Button>
      <Button type="button" onClick={onPrint} disabled={isPrinting}>
        <Printer />
        <TextMorph>{isPrinting ? "Printing…" : "Print"}</TextMorph>
      </Button>
      <ConfirmDialog
        isOpen={confirmClear}
        title="Clear this form?"
        description="Every field goes back to empty and the saved draft is removed. Printed copies stay in Recent prints."
        confirmLabel="Clear form"
        destructive
        onClose={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          onClear();
        }}
      />
    </>
  );
}

export function PrintHint() {
  return (
    <p className="no-print text-xs text-muted-foreground">
      For a clean page, turn off headers and footers in the print dialog.
    </p>
  );
}

/** One titled card per form section; the title eases in as it scrolls into view. */
export function FormSection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <InViewTitle as="h2" text={title} className="text-base font-medium" />
        {aside}
      </div>
      {children}
    </Card>
  );
}

/** Label above the control, 13px muted, error under the field. */
export function FieldShell({
  label,
  htmlFor,
  requiredMark,
  error,
  errorId,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  requiredMark?: boolean;
  error?: string;
  errorId?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={["flex min-w-0 flex-col gap-1.5", className].filter(Boolean).join(" ")}>
      <label htmlFor={htmlFor} className="text-[13px] text-muted-foreground">
        {label}
        {requiredMark ? (
          <span aria-hidden="true" className="ml-1 text-(--danger)">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={errorId} className="text-xs text-(--danger)">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = ComponentProps<typeof Input> & {
  label: string;
  requiredMark?: boolean;
  error?: string;
};

export function TextField({ label, requiredMark, error, id, className, ...props }: TextFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell
      label={label}
      htmlFor={fieldId}
      requiredMark={requiredMark}
      error={error}
      errorId={`${fieldId}-error`}
      className={className}
    >
      <Input
        id={fieldId}
        aria-required={requiredMark || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        {...props}
      />
    </FieldShell>
  );
}
