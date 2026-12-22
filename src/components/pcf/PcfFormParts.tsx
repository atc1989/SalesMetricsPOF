"use client";
// Pieces shared by NewPcfPage and EditPcfPage. Each page keeps its own draft storage key and save call.
import Link from "next/link";
import { Fragment } from "react";

import { MoneyInput } from "@/components/arc/money-input/money-input";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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

// The draft keeps pesos as text; MoneyInput works in centavos.
const toCentavos = (pesos: string) => (pesos.trim() === "" || Number.isNaN(Number(pesos)) ? null : Math.round(Number(pesos) * 100));
const toPesos = (centavos: number | null) => (centavos == null ? "" : String(centavos / 100));

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 border-t p-5 first:border-t-0 md:grid-cols-3 md:gap-10">
      <h2 className="text-base font-medium">{title}</h2>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:col-span-2">{children}</div>
    </div>
  );
}

/** The voucher form: reference, description and amounts. Same layout on new and edit. */
export function PcfFormBody({ draft, onChange, pcvHint }: DraftFieldProps & { pcvHint?: string }) {
  const text = (field: keyof PcfDraft) => ({
    id: field,
    value: draft[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(field, e.target.value),
  });

  return (
    <Card className="gap-0 py-0">
      <Section title="Voucher">
        <Field>
          <FieldLabel htmlFor="date">Date</FieldLabel>
          <DatePicker id="date" value={draft.date} onChange={(value) => onChange("date", value)} placeholder="Pick a date" />
        </Field>
        <Field>
          <FieldLabel htmlFor="pcvNo">PCV no.</FieldLabel>
          <Input {...text("pcvNo")} placeholder="PCV-0001" />
          {pcvHint ? <FieldDescription>{pcvHint}</FieldDescription> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="payee">Payee</FieldLabel>
          <Input {...text("payee")} placeholder="Who received the cash" />
        </Field>
        <Field>
          <FieldLabel htmlFor="invoiceNo">Invoice no.</FieldLabel>
          <Input {...text("invoiceNo")} placeholder="OR-000000" />
        </Field>
      </Section>

      <Section title="Description">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="description">What it was for</FieldLabel>
          <Textarea {...text("description")} rows={4} placeholder="Logbooks and pens for the front desk" />
        </Field>
      </Section>

      <Section title="Amount">
        {(["amountOut", "amountIn"] as const).map((field) => (
          <MoneyInput
            key={field}
            id={field}
            label={field === "amountOut" ? "Amount out" : "Amount in"}
            description={field === "amountOut" ? "Expense paid from the fund. Fill one amount only." : "Cash added back to the fund."}
            value={toCentavos(draft[field])}
            onValueChange={(value) => onChange(field, toPesos(value))}
            currencies={["PHP"]}
            locale="en-PH"
            quickAdd={[]}
            min={0}
          />
        ))}
      </Section>
    </Card>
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
        <TextMorph>{isSaving ? "Saving" : saveLabel}</TextMorph>
      </Button>
    </>
  );
}

/** "Petty cash › PCV-0012 › Edit". Items with an href are links; the last one is the current page. */
export function PcfCrumbs({ items }: { items: { label: string; href?: string }[] }) {
  const all = [{ label: "Petty cash", href: "/pcf" }, ...items];
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {all.map((item, index) => (
          <Fragment key={item.label + index}>
            {index > 0 ? <BreadcrumbSeparator /> : null}
            <BreadcrumbItem>
              {item.href && index < all.length - 1 ? (
                <BreadcrumbLink asChild>
                  <Link href={item.href}>{item.label}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{item.label}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
