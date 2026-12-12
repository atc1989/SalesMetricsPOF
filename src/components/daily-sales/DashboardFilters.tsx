import { Button } from '@/components/ui/button';
import type { PaymentMode } from '@/types/dailySales';
import { formatPaymentMode } from '@/lib/dailySalesDisplay';

type DashboardFiltersProps = {
  fromDate: string;
  toDate: string;
  paymentMode: PaymentMode;
  searchQuery: string;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onPaymentModeChange: (value: PaymentMode) => void;
  onSearchQueryChange: (value: string) => void;
  onApply?: () => void;
};

const paymentModes: PaymentMode[] = [
  'ALL',
  'CASH',
  'BANK',
  'MAYA(IGI)',
  'MAYA(ATC)',
  'SBCOLLECT(IGI)',
  'SBCOLLECT(ATC)',
  'MAYALINK(IGI)',
  'MAYALINK(ATC)',
  'EWALLET',
  'CHEQUE',
  'EPOINTS',
  'CONSIGNMENT',
  'AR(CSA)',
];

export default function DashboardFilters({
  fromDate,
  toDate,
  paymentMode,
  searchQuery,
  onFromDateChange,
  onToDateChange,
  onPaymentModeChange,
  onSearchQueryChange,
  onApply,
}: DashboardFiltersProps) {
  return (
    <div className="mb-4 grid gap-2 rounded-md border border-border bg-card p-3 md:grid-cols-5">
      <label className="flex flex-col text-xs font-medium text-muted-foreground">
        FROM
        <input
          id="db-start-date"
          type="date"
          value={fromDate}
          onChange={(event) => onFromDateChange(event.target.value)}
          className="mt-1 rounded border border-input px-2 py-1 text-sm"
        />
      </label>

      <label className="flex flex-col text-xs font-medium text-muted-foreground">
        TO
        <input
          id="db-end-date"
          type="date"
          value={toDate}
          onChange={(event) => onToDateChange(event.target.value)}
          className="mt-1 rounded border border-input px-2 py-1 text-sm"
        />
      </label>

      <label className="flex flex-col text-xs font-medium text-muted-foreground">
        MODE OF PAYMENT
        <select
          id="dbPaymentMode"
          value={paymentMode}
          onChange={(event) => onPaymentModeChange(event.target.value as PaymentMode)}
          className="mt-1 rounded border border-input px-2 py-1 text-sm"
        >
          {paymentModes.map((mode) => (
            <option key={mode} value={mode}>
              {formatPaymentMode(mode)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col text-xs font-medium text-muted-foreground">
        SEARCH
        <input
          id="tblSalesTodaySearch"
          type="text"
          value={searchQuery}
          onChange={(event) => onSearchQueryChange(event.target.value)}
          placeholder="Search POF, member, mode, GG Trans No"
          className="mt-1 rounded border border-input px-2 py-1 text-sm"
        />
      </label>

      <div className="flex items-end">
        <Button variant="secondary" className="w-full md:w-auto" onClick={() => onApply?.()}>
          Apply
        </Button>
      </div>
    </div>
  );
}
