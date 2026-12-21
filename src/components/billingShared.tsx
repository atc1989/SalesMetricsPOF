import type { PaymentMethod } from "@/types/billing";

export type BadgeVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "outline"
  | "success"
  | "warning"
  | "neutral";

export interface PaymentBreakdown {
  id: string;
  payment_method: PaymentMethod;
  category: string;
  description: string;
  amount: string;
  bank_name: string;
  bank_account_name: string;
  bank_account_no: string;
}

export const PRIORITY_OPTIONS = [
  { value: "Urgent", label: "Urgent" },
  { value: "High", label: "High" },
  { value: "Standard", label: "Standard" },
  { value: "Low", label: "Low" },
] as const;

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  bank_transfer: "Bank Transfer",
  check: "Check",
  cash: "Cash",
  other: "Other",
};

export const formatPeso = (amount: number) =>
  `₱${amount.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const getDisplayValue = (value?: string | null) => {
  const normalized = (value ?? "").trim();
  return normalized || "—";
};

export function DetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="space-y-1">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={mono ? "font-mono text-sm" : "text-sm"}>{value}</div>
    </div>
  );
}

/** Reference / amount / payee box shown at the top of the approve, reject and void modals. */
export function ModalSummary({
  referenceLabel,
  reference,
  amountLabel,
  amount,
  payeeLabel,
  payee,
  children,
}: {
  referenceLabel: string;
  reference: string;
  amountLabel: string;
  amount: number;
  payeeLabel: string;
  payee: string;
  /** Optional fourth cell. Without it the payee spans both columns. */
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-md border bg-muted/40 p-4">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <div className="text-xs text-muted-foreground">{referenceLabel}</div>
          <div className="font-medium">{reference}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">{amountLabel}</div>
          <div className="font-semibold tabular-nums">
            ₱
            {amount.toLocaleString("en-PH", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
        </div>
        <div className={children ? undefined : "col-span-2"}>
          <div className="text-xs text-muted-foreground">{payeeLabel}</div>
          <div className="font-medium">{payee}</div>
        </div>
        {children}
      </div>
    </div>
  );
}
