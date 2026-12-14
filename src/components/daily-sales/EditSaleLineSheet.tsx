"use client";

import { useState } from "react";

import { Check } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { formatPaymentMode } from "@/lib/dailySalesDisplay";
import { notifySuccess } from "@/lib/notify";
import type { RecentSale, RecentSalePayment } from "@/types/dailySales";

type Slot = RecentSalePayment["slot"];

/** The fields this panel edits. Everything else on the line is changed in the encoder form. */
export type SaleLineQuickFields = {
  bottles: number;
  remarks: string;
  references: Partial<Record<Slot, string>>;
};

type FormValues = { bottles: string; remarks: string; references: Partial<Record<Slot, string>> };

type Props = {
  /** The line being edited. Kept by the parent after closing so the panel can slide out. */
  row: RecentSale | null;
  open: boolean;
  onClose: () => void;
  /** Called after each field the server accepted, so the table shows what is really saved. */
  onSaved: (id: string, saved: SaleLineQuickFields) => void;
  onEditAllFields?: (id: string) => void;
};

async function post(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as { success?: boolean; message?: string } | null;
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.message ?? "Failed to save.");
  }
}

export function EditSaleLineSheet({ row, open, onClose, onSaved, onEditAllFields }: Props) {
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const close = () => {
    setDirty(false);
    onClose();
  };

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (next || saving) return;
          // Covers the X, Escape and a click outside: ask first once something changed.
          if (dirty) setConfirmDiscard(true);
          else close();
        }}
      >
        <SheetContent className="w-full gap-0 sm:max-w-md">
          {row ? (
            // Radix unmounts the content when closed, so the form starts fresh on every open.
            <SaleLineForm
              row={row}
              saving={saving}
              setSaving={setSaving}
              setDirty={setDirty}
              onCancel={() => (dirty ? setConfirmDiscard(true) : close())}
              onDone={close}
              onSaved={onSaved}
              onEditAllFields={onEditAllFields}
            />
          ) : null}
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard changes?</AlertDialogTitle>
            <AlertDialogDescription>
              The changes you made to this sale line have not been saved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={close}>Discard</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function SaleLineForm({
  row,
  saving,
  setSaving,
  setDirty,
  onCancel,
  onDone,
  onSaved,
  onEditAllFields,
}: {
  row: RecentSale;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  setDirty: (dirty: boolean) => void;
  onCancel: () => void;
  onDone: () => void;
  onSaved: Props["onSaved"];
  onEditAllFields?: (id: string) => void;
}) {
  const payments = row.payments ?? [];
  const initial: FormValues = {
    bottles: String(row.bottles),
    remarks: row.remarks ?? "",
    references: Object.fromEntries(payments.map((payment) => [payment.slot, payment.reference])),
  };
  // `saved` is what the server holds; it moves forward field by field while saving.
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const isChanged = (next: FormValues, base: FormValues) =>
    next.bottles.trim() !== base.bottles ||
    next.remarks.trim() !== base.remarks.trim() ||
    payments.some((payment) => (next.references[payment.slot] ?? "").trim() !== (base.references[payment.slot] ?? ""));

  const update = (next: FormValues) => {
    setForm(next);
    setDirty(isChanged(next, saved));
  };

  const bottles = Number(form.bottles);
  const bottlesInvalid = form.bottles.trim() === "" || !Number.isInteger(bottles) || bottles < 0;
  const referenceLabel = (payment: RecentSalePayment) =>
    payments.length > 1 ? `${formatPaymentMode(payment.mode)} reference` : "Payment reference";

  const save = async () => {
    if (bottlesInvalid) return;
    setSaving(true);
    setError(null);

    // The routes save one field each, so save in order and stop at the first failure.
    // What was saved before the failure stays saved and is reported as such.
    const done: string[] = [];
    let current = saved;
    let failure: string | null = null;
    const step = async (label: string, next: FormValues, run: () => Promise<void>) => {
      if (failure) return;
      try {
        await run();
        current = next;
        done.push(label);
      } catch (cause) {
        failure = `${label} was not saved: ${cause instanceof Error ? cause.message : "Failed to save."}`;
      }
    };

    if (form.bottles.trim() !== current.bottles) {
      await step("Bottles", { ...current, bottles: form.bottles.trim() }, () =>
        post("/api/daily-sales/modify-line", { dailySalesId: row.id, field: "bottles", value: form.bottles.trim() }),
      );
    }
    for (const payment of payments) {
      const value = (form.references[payment.slot] ?? "").trim();
      if (value !== (current.references[payment.slot] ?? "")) {
        await step(
          referenceLabel(payment),
          { ...current, references: { ...current.references, [payment.slot]: value } },
          () =>
            post("/api/daily-sales/modify-line", {
              dailySalesId: row.id,
              field: "reference",
              slot: payment.slot,
              value,
            }),
        );
      }
    }
    if (form.remarks.trim() !== current.remarks.trim()) {
      await step("Remarks", { ...current, remarks: form.remarks.trim() }, () =>
        post("/api/daily-sales/modify-remarks", { dailySalesId: row.id, remarks: form.remarks }),
      );
    }

    setSaving(false);
    if (done.length > 0) {
      setSaved(current);
      onSaved(row.id, {
        bottles: Number(current.bottles),
        remarks: current.remarks,
        references: current.references,
      });
    }

    if (failure) {
      setError(done.length > 0 ? `${failure} Already saved: ${done.join(", ")}.` : failure);
      setDirty(isChanged(form, current));
      return;
    }

    if (done.length > 0) notifySuccess(Check, "Sale line saved");
    onDone();
  };

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <SheetHeader className="border-b pr-10">
        <SheetTitle>Edit sale line</SheetTitle>
        <SheetDescription>
          POF {row.pofNumber} · {row.memberName} · {row.packageType}
        </SheetDescription>
      </SheetHeader>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <FieldGroup>
          {error ? (
            <Alert variant="destructive">
              <AlertTitle>Not everything was saved</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <Field data-invalid={bottlesInvalid || undefined}>
            <FieldLabel htmlFor="edit-line-bottles">Bottles</FieldLabel>
            <Input
              id="edit-line-bottles"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              className="tabular-nums"
              value={form.bottles}
              disabled={saving}
              aria-invalid={bottlesInvalid}
              aria-describedby="edit-line-bottles-hint"
              onChange={(event) => update({ ...form, bottles: event.target.value })}
            />
            <FieldDescription id="edit-line-bottles-hint" className={bottlesInvalid ? "text-destructive" : undefined}>
              {bottlesInvalid
                ? "Enter a whole number, 0 or more."
                : "Released bottles follow the new total. Bottles still to follow stay as encoded."}
            </FieldDescription>
          </Field>

          {payments.map((payment) => (
            <Field key={payment.slot}>
              <FieldLabel htmlFor={`edit-line-reference-${payment.slot}`}>{referenceLabel(payment)}</FieldLabel>
              <Input
                id={`edit-line-reference-${payment.slot}`}
                maxLength={200}
                value={form.references[payment.slot] ?? ""}
                disabled={saving}
                onChange={(event) =>
                  update({ ...form, references: { ...form.references, [payment.slot]: event.target.value } })
                }
              />
            </Field>
          ))}

          <Field>
            <FieldLabel htmlFor="edit-line-remarks">Remarks</FieldLabel>
            <Textarea
              id="edit-line-remarks"
              rows={4}
              maxLength={1000}
              value={form.remarks}
              disabled={saving}
              onChange={(event) => update({ ...form, remarks: event.target.value })}
            />
          </Field>
        </FieldGroup>
      </div>

      <SheetFooter className="flex-row flex-wrap items-center border-t">
        {onEditAllFields ? (
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            disabled={saving || isChanged(form, saved)}
            title={isChanged(form, saved) ? "Save or discard your changes first" : undefined}
            onClick={() => {
              onDone();
              onEditAllFields(row.id);
            }}
          >
            Edit all fields
          </Button>
        ) : null}
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving || bottlesInvalid || !isChanged(form, saved)}>
          {saving ? "Saving..." : "Save changes"}
        </Button>
      </SheetFooter>
    </form>
  );
}
