"use client";
// Pieces shared by NewPcfPage and EditPcfPage. Each page keeps its own layout, draft storage key and save call.
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";

export type PcfDraft = {
  date: string;
  pcvNo: string;
  payee: string;
  invoiceNo: string;
  description: string;
  amountIn: string;
  amountOut: string;
};

export type UpdatePcfDraftField = (field: keyof PcfDraft, value: string) => void;

export const emptyPcfDraft: PcfDraft = {
  date: "",
  pcvNo: "",
  payee: "",
  invoiceNo: "",
  description: "",
  amountIn: "",
  amountOut: "",
};

export const normalizePcfDraft = (value: unknown): PcfDraft => {
  if (!value || typeof value !== "object") return emptyPcfDraft;
  const parsed = value as Partial<PcfDraft>;
  return {
    date: typeof parsed.date === "string" ? parsed.date : "",
    pcvNo: typeof parsed.pcvNo === "string" ? parsed.pcvNo : "",
    payee: typeof parsed.payee === "string" ? parsed.payee : "",
    invoiceNo: typeof parsed.invoiceNo === "string" ? parsed.invoiceNo : "",
    description: typeof parsed.description === "string" ? parsed.description : "",
    amountIn: typeof parsed.amountIn === "string" ? parsed.amountIn : "",
    amountOut: typeof parsed.amountOut === "string" ? parsed.amountOut : "",
  };
};

export const toPcfPayload = (draft: PcfDraft) => ({
  date: draft.date,
  pcv_number: draft.pcvNo,
  payee: draft.payee,
  invoice_no: draft.invoiceNo,
  description: draft.description,
  amount_in: Number(draft.amountIn || 0),
  amount_out: Number(draft.amountOut || 0),
});

type DraftFieldProps = { draft: PcfDraft; onChange: UpdatePcfDraftField };

/** PCV No., Payee and Invoice No. `pcvHint` adds the helper line under PCV No. (new entries only). */
export function PcfReferenceFields({ draft, onChange, pcvHint }: DraftFieldProps & { pcvHint?: string }) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="pcvNo">PCV No.</FieldLabel>
        <Input
          id="pcvNo"
          value={draft.pcvNo}
          onChange={(e) => onChange("pcvNo", e.target.value)}
          placeholder="Enter PCV number"
        />
        {pcvHint && <FieldDescription>{pcvHint}</FieldDescription>}
      </Field>

      <Field>
        <FieldLabel htmlFor="payee">Payee</FieldLabel>
        <Input
          id="payee"
          value={draft.payee}
          onChange={(e) => onChange("payee", e.target.value)}
          placeholder="Enter payee"
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="invoiceNo">Invoice No.</FieldLabel>
        <Input
          id="invoiceNo"
          value={draft.invoiceNo}
          onChange={(e) => onChange("invoiceNo", e.target.value)}
          placeholder="Enter invoice number"
        />
      </Field>
    </>
  );
}

export function PcfDescriptionField({ draft, onChange, className }: DraftFieldProps & { className?: string }) {
  return (
    <Field className={className}>
      <FieldLabel htmlFor="description">Description</FieldLabel>
      <Textarea
        id="description"
        value={draft.description}
        onChange={(e) => onChange("description", e.target.value)}
        rows={4}
        placeholder="Enter description"
      />
    </Field>
  );
}

function AmountField({
  id,
  label,
  hint,
  draft,
  onChange,
}: DraftFieldProps & { id: "amountIn" | "amountOut"; label: string; hint: string }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupAddon>₱</InputGroupAddon>
        <InputGroupInput
          id={id}
          type="number"
          step="0.01"
          value={draft[id]}
          onChange={(e) => onChange(id, e.target.value)}
          placeholder="0.00"
          className="text-right tabular-nums"
        />
      </InputGroup>
      <FieldDescription>{hint}</FieldDescription>
    </Field>
  );
}

export function PcfAmountFields(props: DraftFieldProps) {
  return (
    <>
      <AmountField id="amountIn" label="Amount In" hint="Replenishment or starting balance." {...props} />

      <AmountField id="amountOut" label="Amount Out" hint="Expense paid from the fund." {...props} />
    </>
  );
}

export function PcfFormActions({
  isSaving,
  onCancel,
  saveLabel,
}: {
  isSaving: boolean;
  onCancel: () => void;
  saveLabel: string;
}) {
  return (
    <>
      <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
        Cancel
      </Button>
      <Button type="submit" disabled={isSaving}>
        {isSaving && <Loader2 data-icon="inline-start" className="animate-spin" />}
        {isSaving ? "Saving…" : saveLabel}
      </Button>
    </>
  );
}
