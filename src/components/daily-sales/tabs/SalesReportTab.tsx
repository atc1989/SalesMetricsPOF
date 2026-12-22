'use client';

import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { InViewTitle } from '@/components/arc/in-view-title/in-view-title';
import { TextMorph } from '@/components/arc/text-morph/text-morph';
import { DataPanel } from '@/components/layout/DataPanel';
import { FilterBar, FilterField } from '@/components/layout/FilterBar';
import { KpiCard } from '@/components/layout/KpiCard';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { notifyError, notifySuccess } from '@/lib/notify';
import { Check, CircleAlert, Printer } from 'lucide-react';
import {
  defaultSkuCatalog,
  getDailySalesNetPrice,
  getDailySalesPackagePrice,
  type SkuCatalog,
} from '@/lib/dailySalesPackages';
import { useSkuCatalog } from '@/lib/useSkuPricing';
import { openSalesReportPrintWindow } from '@/lib/salesReportPrint';
import { formatPeso, reportToday } from './reportToday';

type PackageRow = {
  label: string;
  qty: number;
  price: number;
  amount?: number;
};

type RetailRow = {
  label: string;
  qty: number;
  price: number;
  amount?: number;
};

type AmountRow = {
  label: string;
  amount: number;
};

type UpgradePackageRow = {
  label: string;
  packageType: string;
  amount: number;
};

type SnapshotData = {
  packageRows: PackageRow[];
  msPackageRows: PackageRow[];
  cdPackageRows: PackageRow[];
  retailRows: RetailRow[];
  msRetailRows: RetailRow[];
  cdRetailRows: RetailRow[];
  paymentBreakdownRows: AmountRow[];
  newAccounts: { silver: number; gold: number; platinum: number };
  upgrades: { silver: number; gold: number; platinum: number };
  upgradePackages: UpgradePackageRow[];
};

type PackageTotalsApiRow = {
  package_type: string;
  total_quantity: number;
  total_bottles: number;
  total_blisters: number;
  total_sales: number;
};

type PaymentSummaryApiRow = {
  mode_of_payment: string;
  total_sales: number;
  transactions: number;
};

type SalesReportApiPayload = {
  success: boolean;
  message?: string;
  packageTotals?: PackageTotalsApiRow[];
  paymentSummary?: PaymentSummaryApiRow[];
  totals?: {
    total_sales: number;
    total_bottles: number;
    total_blisters: number;
    total_transactions: number;
  };
  stockistPackageTotals?: PackageTotalsApiRow[];
  stockistRetailTotals?: PackageTotalsApiRow[];
  centerPackageTotals?: PackageTotalsApiRow[];
  centerRetailTotals?: PackageTotalsApiRow[];
  newAccounts?: { silver: number; gold: number; platinum: number };
  upgrades?: { silver: number; gold: number; platinum: number };
};

type CashOnHandApiRow = {
  pcs_one_thousand?: number | string | null;
  pcs_five_hundred?: number | string | null;
  pcs_two_hundred?: number | string | null;
  pcs_one_hundred?: number | string | null;
  pcs_fifty?: number | string | null;
  pcs_twenty?: number | string | null;
  pcs_ten?: number | string | null;
  pcs_five?: number | string | null;
  pcs_one?: number | string | null;
  pcs_cents?: number | string | null;
} | null;

type CashOnHandApiPayload = {
  success: boolean;
  message?: string;
  row?: CashOnHandApiRow;
  total_cash?: number;
};

type CashFieldId =
  | 'cohOneThousand'
  | 'cohFiveHundred'
  | 'cohTwoHundred'
  | 'cohOneHundred'
  | 'cohFifty'
  | 'cohTwenty'
  | 'cohTen'
  | 'cohFive'
  | 'cohOne'
  | 'cohCents';

const paymentTypeTableIds: Array<{ id: string; title: string; label: string }> = [
  { id: 'tblEwallet', title: 'BPI', label: 'BPI' },
  { id: 'tblBank', title: 'Bank', label: 'Bank Transfer - Maya Bank' },
  { id: 'tblMayaIgi', title: 'Maya(IGI)', label: 'Maya (IGI)' },
  { id: 'tblMayaAtc', title: 'Maya(ATC)', label: 'Maya (ATC)' },
  { id: 'tblSbCollectIgi', title: 'SbCollect(IGI)', label: 'SB Collect (IGI)' },
  { id: 'tblSbCollectAtc', title: 'SbCollect(ATC)', label: 'SB Collect (ATC)' },
  { id: 'tblMayaLinkIgi', title: 'Maya Link(IGI)', label: 'Maya Link (IGI)' },
  { id: 'tblMayaLinkAtc', title: 'Maya Link(ATC)', label: 'Maya Link (ATC)' },
  { id: 'tblArCsa', title: 'AR(CSA)', label: 'Accounts Receivable - CSA' },
  { id: 'tblArLeaderSupport', title: 'AR Leader Support', label: 'Accounts Receivable - Leaders Support' },
  { id: 'tblCreditCard', title: 'Credit Card', label: 'Credit Card' },
  { id: 'tblCheque', title: 'Cheque', label: 'Cheque' },
  { id: 'tblEpoints', title: 'Epoints', label: 'E-Points' },
  { id: 'tblConsignment', title: 'Consignment', label: 'Consignment' },
];

const cashDenominations: Array<{ label: string; id: CashFieldId; spanId: string; multiplier: number }> = [
  { label: '1000.00', id: 'cohOneThousand', spanId: 'spnOneThousand', multiplier: 1000 },
  { label: '500.00', id: 'cohFiveHundred', spanId: 'spnFiveHundred', multiplier: 500 },
  { label: '200.00', id: 'cohTwoHundred', spanId: 'spnTwoHundred', multiplier: 200 },
  { label: '100.00', id: 'cohOneHundred', spanId: 'spnOneHundred', multiplier: 100 },
  { label: '50.00', id: 'cohFifty', spanId: 'spnFifty', multiplier: 50 },
  { label: '20.00', id: 'cohTwenty', spanId: 'spnTwenty', multiplier: 20 },
  { label: '10.00', id: 'cohTen', spanId: 'spnTen', multiplier: 10 },
  { label: '5.00', id: 'cohFive', spanId: 'spnFive', multiplier: 5 },
  { label: '1.00', id: 'cohOne', spanId: 'spnOne', multiplier: 1 },
  { label: '0.25', id: 'cohCents', spanId: 'spnCents', multiplier: 0.25 },
];

const reportDateToday = reportToday;

const buildDefaultSnapshot = (pricing: SkuCatalog): SnapshotData => ({
  packageRows: [
    { label: 'Mobile Stockist', qty: 0, price: 250000 },
    { label: 'Platinum', qty: 0, price: getDailySalesPackagePrice('PLATINUM', pricing) },
    { label: 'Gold', qty: 0, price: getDailySalesPackagePrice('GOLD', pricing) },
    { label: 'Silver', qty: 0, price: getDailySalesPackagePrice('SILVER', pricing) },
  ],
  msPackageRows: [
    { label: 'Platinum', qty: 0, price: getDailySalesNetPrice('STOCKIST', 'PLATINUM', pricing) },
    { label: 'Gold', qty: 0, price: getDailySalesNetPrice('STOCKIST', 'GOLD', pricing) },
    { label: 'Silver', qty: 0, price: getDailySalesNetPrice('STOCKIST', 'SILVER', pricing) },
  ],
  cdPackageRows: [
    { label: 'Platinum', qty: 0, price: getDailySalesNetPrice('CENTER', 'PLATINUM', pricing) },
    { label: 'Gold', qty: 0, price: getDailySalesNetPrice('CENTER', 'GOLD', pricing) },
    { label: 'Silver', qty: 0, price: getDailySalesNetPrice('CENTER', 'SILVER', pricing) },
  ],
  retailRows: [
    { label: 'SynBIOTIC+ (Bottle)', qty: 0, price: 2580 },
    { label: 'SynBIOTIC+ (Blister)', qty: 0, price: 1499 },
    { label: 'Employees Discount', qty: 0, price: 1200 },
  ],
  msRetailRows: [{ label: 'SynBIOTIC+ (Bottle)', qty: 0, price: 2365 }],
  cdRetailRows: [{ label: 'SynBIOTIC+ (Bottle)', qty: 0, price: 2150 }],
  paymentBreakdownRows: [
    { label: 'Cash on hand', amount: 0 },
    { label: 'BPI', amount: 0 },
    { label: 'Bank Transfer - Maya Bank', amount: 0 },
    { label: 'Maya (IGI)', amount: 0 },
    { label: 'Maya (ATC)', amount: 0 },
    { label: 'SB Collect (IGI)', amount: 0 },
    { label: 'SB Collect (ATC)', amount: 0 },
    { label: 'Maya Link (IGI)', amount: 0 },
    { label: 'Maya Link (ATC)', amount: 0 },
    { label: 'Accounts Receivable - CSA', amount: 0 },
    { label: 'Accounts Receivable - Leaders Support', amount: 0 },
    { label: 'Cheque', amount: 0 },
    { label: 'E-Points', amount: 0 },
    { label: 'Consignment', amount: 0 },
  ],
  newAccounts: { silver: 0, gold: 0, platinum: 0 },
  upgrades: { silver: 0, gold: 0, platinum: 0 },
  upgradePackages: [
    { label: 'USilverGold', packageType: 'USILVERGOLD', amount: 0 },
    { label: 'UGoldPlatinum', packageType: 'UGOLDPLATINUM', amount: 0 },
    { label: 'USilverPlatinum', packageType: 'USILVERPLATINUM', amount: 0 },
  ],
});

const defaultCashPieces: Record<CashFieldId, number> = {
  cohOneThousand: 0,
  cohFiveHundred: 0,
  cohTwoHundred: 0,
  cohOneHundred: 0,
  cohFifty: 0,
  cohTwenty: 0,
  cohTen: 0,
  cohFive: 0,
  cohOne: 0,
  cohCents: 0,
};

const paymentLabelToModes: Record<string, string[]> = {
  BPI: ['EWALLET', 'E-WALLET'], // shown as BPI; stored as EWALLET
  'Bank Transfer - Maya Bank': ['BANK'],
  'Maya (IGI)': ['MAYA(IGI)'],
  'Maya (ATC)': ['MAYA(ATC)'],
  'SB Collect (IGI)': ['SBCOLLECT(IGI)', 'SBCOLLECT (IGI)'],
  'SB Collect (ATC)': ['SBCOLLECT(ATC)', 'SBCOLLECT (ATC)'],
  'Maya Link (IGI)': ['MAYALINK(IGI)', 'MAYA LINK(IGI)'],
  'Maya Link (ATC)': ['MAYALINK(ATC)', 'MAYA LINK(ATC)'],
  'Accounts Receivable - CSA': ['AR(CSA)'],
  'Accounts Receivable - Leaders Support': ['AR(LEADERSUPPORT)', 'AR LEADER SUPPORT'],
  Cheque: ['CHEQUE'],
  'E-Points': ['EPOINTS', 'E-POINTS'],
  Consignment: ['CONSIGNMENT'],
};

const paymentTitleToModes: Record<string, string[]> = {
  BPI: ['EWALLET', 'E-WALLET'],
  BANK: ['BANK'],
  'MAYA(IGI)': ['MAYA(IGI)'],
  'MAYA(ATC)': ['MAYA(ATC)'],
  'SBCOLLECT(IGI)': ['SBCOLLECT(IGI)', 'SBCOLLECT (IGI)'],
  'SBCOLLECT(ATC)': ['SBCOLLECT(ATC)', 'SBCOLLECT (ATC)'],
  'MAYA LINK(IGI)': ['MAYALINK(IGI)', 'MAYA LINK(IGI)'],
  'MAYA LINK(ATC)': ['MAYALINK(ATC)', 'MAYA LINK(ATC)'],
  'AR(CSA)': ['AR(CSA)'],
  'AR LEADER SUPPORT': ['AR(LEADERSUPPORT)', 'AR LEADER SUPPORT'],
  'CREDIT CARD': ['CREDIT CARD'],
  CHEQUE: ['CHEQUE'],
  EPOINTS: ['EPOINTS', 'E-POINTS'],
  CONSIGNMENT: ['CONSIGNMENT'],
};

const normalizeKey = (value: string) => value.trim().toUpperCase();
const CASH_MODES = ['CASH'];

const sumForModes = (
  paymentTotals: Map<string, number>,
  modes: string[],
) => modes.reduce((sum, mode) => sum + (paymentTotals.get(normalizeKey(mode)) ?? 0), 0);

const toNumber = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return 0;
};

const sumCashRowPieces = (row: CashOnHandApiRow) =>
  toNumber(row?.pcs_one_thousand) +
  toNumber(row?.pcs_five_hundred) +
  toNumber(row?.pcs_two_hundred) +
  toNumber(row?.pcs_one_hundred) +
  toNumber(row?.pcs_fifty) +
  toNumber(row?.pcs_twenty) +
  toNumber(row?.pcs_ten) +
  toNumber(row?.pcs_five) +
  toNumber(row?.pcs_one) +
  toNumber(row?.pcs_cents);

const formatDateDMYY = (value: string) => {
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  const day = String(parsed.getDate()).padStart(2, '0');
  const month = parsed.toLocaleString('en-US', { month: 'short' });
  const year = String(parsed.getFullYear()).slice(-2);
  return `${day}-${month}-${year}`;
};

const formatAmount = formatPeso;

const sortByLabelAscending = <T extends { label: string }>(rows: T[]) =>
  [...rows].sort((left, right) => left.label.localeCompare(right.label));

const tableShell = 'app-table-scroll overflow-hidden rounded-(--radius-control) border border-border';
const headRow = 'bg-muted/50 text-left text-xs text-muted-foreground';
const cell = 'px-3 py-2';
const num = 'px-3 py-2 text-right tabular-nums';
const totalRow = 'border-t border-border bg-muted/30 font-medium';

function PackageTable({
  id,
  title,
  rows,
  totalLabel,
  includeGrandTotal = false,
}: {
  id: string;
  title: string;
  rows: PackageRow[];
  totalLabel: string;
  includeGrandTotal?: boolean;
}) {
  const sortedRows = sortByLabelAscending(rows);
  const rowAmounts = sortedRows.map((row) => row.amount ?? row.qty * row.price);
  const total = rowAmounts.reduce((sum, amount) => sum + amount, 0);

  return (
    <div className={tableShell}>
      <table id={id} className="min-w-full border-collapse text-sm">
        <thead className={headRow}>
          <tr>
            <th className={`${cell} font-medium`}>{title}</th>
            <th className={`${num} font-medium`}>Qty</th>
            <th className={`${num} font-medium`}>Price</th>
            <th className={`${num} font-medium`}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row, index) => (
            <tr key={`${id}-${row.label}`} className="border-t border-border">
              <td className={cell}>{row.label}</td>
              <td className={num}>{row.qty.toLocaleString('en-PH')}</td>
              <td className={num}>{formatAmount(row.price)}</td>
              <td className={num}>{formatAmount(rowAmounts[index])}</td>
            </tr>
          ))}
          <tr className={totalRow}>
            <td className={cell} colSpan={3}>
              {totalLabel}
            </td>
            <td className={num}>{formatAmount(total)}</td>
          </tr>
          {includeGrandTotal ? (
            <tr className={totalRow}>
              <td className={cell} colSpan={3}>
                Grand total
              </td>
              <td className={num}>{formatAmount(total)}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

function PaymentTable({ id, title, rows }: { id: string; title: string; rows: AmountRow[] }) {
  const sortedRows = sortByLabelAscending(rows);
  const total = sortedRows.reduce((sum, row) => sum + row.amount, 0);

  return (
    <div className={tableShell}>
      <table id={id} className="min-w-full border-collapse text-sm">
        <thead className={headRow}>
          <tr>
            <th className={`${cell} font-medium`} colSpan={2}>
              {title}
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row) => (
            <tr key={`${id}-${row.label}`} className="border-t border-border">
              <td className={cell}>{row.label}</td>
              <td className={num}>{formatAmount(row.amount)}</td>
            </tr>
          ))}
          <tr className={totalRow}>
            <td className={cell}>Total</td>
            <td className={num}>{formatAmount(total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function CountTable({ id, title, counts }: { id: string; title: string; counts: { silver: number; gold: number; platinum: number } }) {
  return (
    <div className={tableShell}>
      <table id={id} className="min-w-full border-collapse text-sm">
        <thead className={headRow}>
          <tr>
            <th className={`${cell} font-medium`} colSpan={3}>
              {title}
            </th>
          </tr>
          <tr className="border-t border-border">
            <th className={`${num} font-medium`}>Silver</th>
            <th className={`${num} font-medium`}>Gold</th>
            <th className={`${num} font-medium`}>Platinum</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-border">
            <td className={num}>{counts.silver}</td>
            <td className={num}>{counts.gold}</td>
            <td className={num}>{counts.platinum}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function SalesReportTab() {
  const [transDateDailySales, setTransDateDailySales] = useState(reportDateToday);
  const [selectedDate, setSelectedDate] = useState(reportDateToday);
  const { catalog: pricing } = useSkuCatalog();
  const defaultSnapshot = useMemo(() => buildDefaultSnapshot(pricing), [pricing]);
  const [snapshot, setSnapshot] = useState<SnapshotData>(() => buildDefaultSnapshot(defaultSkuCatalog));
  const [cashPieces, setCashPieces] = useState<Record<CashFieldId, number>>(defaultCashPieces);
  const [isOverwriteCashOpen, setIsOverwriteCashOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingCashOnHand, setIsSavingCashOnHand] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [hasGenerated, setHasGenerated] = useState(false);
  const [loadedFromBackend, setLoadedFromBackend] = useState(false);
  const [packageTotals, setPackageTotals] = useState<PackageTotalsApiRow[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummaryApiRow[]>([]);
  const [totalCashFromBackend, setTotalCashFromBackend] = useState<number | null>(null);
  const [salesTotals, setSalesTotals] = useState<SalesReportApiPayload['totals'] | null>(null);

  const dateCaption = `${formatDateDMYY(selectedDate)}`;

  const cashAmounts = useMemo(
    () =>
      cashDenominations.reduce(
        (acc, entry) => ({
          ...acc,
          [entry.id]: cashPieces[entry.id] * entry.multiplier,
        }),
        {} as Record<CashFieldId, number>
      ),
    [cashPieces]
  );

  const totalCashOnHand = useMemo(
    () => Object.values(cashAmounts).reduce((sum, value) => sum + value, 0),
    [cashAmounts]
  );
  const hasCashPieces = useMemo(
    () => Object.values(cashPieces).some((value) => value > 0),
    [cashPieces]
  );
  const displayedTotalCash = hasCashPieces ? totalCashOnHand : (totalCashFromBackend ?? totalCashOnHand);

  const paymentTypeRows = useMemo(
    () => {
      const paymentTotals = new Map<string, number>();
      for (const row of paymentSummary) {
        const key = normalizeKey(row.mode_of_payment);
        paymentTotals.set(key, (paymentTotals.get(key) ?? 0) + toNumber(row.total_sales));
      }

      return [...paymentTypeTableIds]
        .sort((left, right) => left.title.localeCompare(right.title))
        .map((item) => ({
        id: item.id,
        title: item.title,
        rows: [
          {
            label: item.label,
            amount: sumForModes(
              paymentTotals,
              paymentTitleToModes[normalizeKey(item.title)] ?? []
            ),
          },
        ],
      }));
    },
    [paymentSummary]
  );

  const onGenerateDailySales = async () => {
    if (!transDateDailySales) {
      notifyError(CircleAlert, 'Pick a date first.');
      return;
    }

    setSelectedDate(transDateDailySales);
    setErrorMessage('');
    setIsLoading(true);
    setHasGenerated(true);

    try {
      const params = new URLSearchParams({ transDate: transDateDailySales });
      const [salesResponse, cashResponse] = await Promise.all([
        fetch(`/api/daily-sales/sales-report?${params.toString()}`),
        fetch(`/api/cash-on-hand/get?${params.toString()}`),
      ]);

      const salesPayload = (await salesResponse.json()) as SalesReportApiPayload;
      const cashPayload = (await cashResponse.json()) as CashOnHandApiPayload;

      if (!salesResponse.ok || !salesPayload.success) {
        throw new Error(salesPayload.message ?? 'Failed to load sales report');
      }

      if (!cashResponse.ok || !cashPayload.success) {
        throw new Error(cashPayload.message ?? 'Failed to load cash on hand');
      }

      const packageMap = new Map(
        (salesPayload.packageTotals ?? []).map((row) => [normalizeKey(row.package_type), row]),
      );
      const stockistPackageMap = new Map(
        (salesPayload.stockistPackageTotals ?? []).map((row) => [normalizeKey(row.package_type), row]),
      );
      const stockistRetailMap = new Map(
        (salesPayload.stockistRetailTotals ?? []).map((row) => [normalizeKey(row.package_type), row]),
      );
      const centerPackageMap = new Map(
        (salesPayload.centerPackageTotals ?? []).map((row) => [normalizeKey(row.package_type), row]),
      );
      const centerRetailMap = new Map(
        (salesPayload.centerRetailTotals ?? []).map((row) => [normalizeKey(row.package_type), row]),
      );

      const packageRows: PackageRow[] = defaultSnapshot.packageRows.map((row) => {
        if (row.label === 'Mobile Stockist') {
          const mobile = packageMap.get('MOBILE STOCKIST');
          const qty = mobile?.total_quantity ?? 0;
          const amount = mobile?.total_sales ?? 0;
          return {
            ...row,
            qty,
            price: qty > 0 ? amount / qty : row.price,
            amount,
          };
        }

        const totals = packageMap.get(normalizeKey(row.label));
        const qty = totals?.total_quantity ?? 0;
        const amount = totals?.total_sales ?? 0;
        return {
          ...row,
          qty,
          price: qty > 0 ? amount / qty : row.price,
          amount,
        };
      });
      const msPackageRows: PackageRow[] = defaultSnapshot.msPackageRows.map((row) => {
        const totals = stockistPackageMap.get(normalizeKey(row.label));
        const qty = totals?.total_quantity ?? 0;
        const amount = totals?.total_sales ?? 0;
        return {
          ...row,
          qty,
          price: qty > 0 ? amount / qty : row.price,
          amount,
        };
      });
      const cdPackageRows: PackageRow[] = defaultSnapshot.cdPackageRows.map((row) => {
        const totals = centerPackageMap.get(normalizeKey(row.label));
        const qty = totals?.total_quantity ?? 0;
        const amount = totals?.total_sales ?? 0;
        return {
          ...row,
          qty,
          price: qty > 0 ? amount / qty : row.price,
          amount,
        };
      });

      const retailBottle = packageMap.get('RETAIL');
      const retailBlister = packageMap.get('BLISTER');
      const retailRows: RetailRow[] = defaultSnapshot.retailRows.map((row) => {
        if (row.label === 'SynBIOTIC+ (Bottle)') {
          const qty = retailBottle?.total_bottles ?? 0;
          const amount = retailBottle?.total_sales ?? 0;
          return {
            ...row,
            qty,
            price: qty > 0 ? amount / qty : row.price,
            amount,
          };
        }

        if (row.label === 'SynBIOTIC+ (Blister)') {
          const qty = retailBlister?.total_blisters ?? 0;
          const amount = retailBlister?.total_sales ?? 0;
          return {
            ...row,
            qty,
            price: qty > 0 ? amount / qty : row.price,
            amount,
          };
        }

        return { ...row, qty: 0, amount: 0 };
      });
      const msRetailRows: RetailRow[] = defaultSnapshot.msRetailRows.map((row) => {
        const totals = stockistRetailMap.get('RETAIL');
        const qty = totals?.total_bottles ?? 0;
        const amount = totals?.total_sales ?? 0;
        return {
          ...row,
          qty,
          price: qty > 0 ? amount / qty : row.price,
          amount,
        };
      });
      const cdRetailRows: RetailRow[] = defaultSnapshot.cdRetailRows.map((row) => {
        const totals = centerRetailMap.get('RETAIL');
        const qty = totals?.total_bottles ?? 0;
        const amount = totals?.total_sales ?? 0;
        return {
          ...row,
          qty,
          price: qty > 0 ? amount / qty : row.price,
          amount,
        };
      });

      const paymentTotals = new Map<string, number>();
      const backendPaymentSummary = salesPayload.paymentSummary ?? [];
      for (const row of backendPaymentSummary) {
        const key = normalizeKey(row.mode_of_payment);
        paymentTotals.set(key, (paymentTotals.get(key) ?? 0) + toNumber(row.total_sales));
      }

      const cashSalesAmount = sumForModes(paymentTotals, CASH_MODES);
      const hasCashSales = cashSalesAmount > 0;
      const savedCashPiecesCount = sumCashRowPieces(cashPayload.row ?? null);
      const hasCashOnHandRow = Boolean(cashPayload.row) && savedCashPiecesCount > 0;
      const effectiveCashOnHandTotal = hasCashSales
        ? (hasCashOnHandRow ? toNumber(cashPayload.total_cash ?? 0) : cashSalesAmount)
        : 0;

      const paymentBreakdownRows: AmountRow[] = defaultSnapshot.paymentBreakdownRows.map((row) => {
        if (row.label === 'Cash on hand') {
          return { ...row, amount: effectiveCashOnHandTotal };
        }

        const modes = paymentLabelToModes[row.label];
        if (!modes) {
          return { ...row, amount: 0 };
        }

        return { ...row, amount: sumForModes(paymentTotals, modes) };
      });

      const cashRow = cashPayload.row;
      const mappedCashPieces: Record<CashFieldId, number> = hasCashSales
        ? {
            cohOneThousand: toNumber(cashRow?.pcs_one_thousand),
            cohFiveHundred: toNumber(cashRow?.pcs_five_hundred),
            cohTwoHundred: toNumber(cashRow?.pcs_two_hundred),
            cohOneHundred: toNumber(cashRow?.pcs_one_hundred),
            cohFifty: toNumber(cashRow?.pcs_fifty),
            cohTwenty: toNumber(cashRow?.pcs_twenty),
            cohTen: toNumber(cashRow?.pcs_ten),
            cohFive: toNumber(cashRow?.pcs_five),
            cohOne: toNumber(cashRow?.pcs_one),
            cohCents: toNumber(cashRow?.pcs_cents),
          }
        : defaultCashPieces;

      setSnapshot((prev) => ({
        ...prev,
        packageRows,
        msPackageRows,
        cdPackageRows,
        retailRows,
        msRetailRows,
        cdRetailRows,
        paymentBreakdownRows,
        newAccounts: salesPayload.newAccounts ?? defaultSnapshot.newAccounts,
        upgrades: salesPayload.upgrades ?? defaultSnapshot.upgrades,
        upgradePackages: defaultSnapshot.upgradePackages.map((row) => {
          const totals = packageMap.get(row.packageType);
          return { ...row, amount: totals?.total_sales ?? 0 };
        }),
      }));
      setPackageTotals(salesPayload.packageTotals ?? []);
      setSalesTotals(salesPayload.totals ?? null);
      setPaymentSummary(backendPaymentSummary);
      setCashPieces(mappedCashPieces);
      setTotalCashFromBackend(effectiveCashOnHandTotal);
      setLoadedFromBackend(true);
    } catch {
      setSnapshot(defaultSnapshot);
      setPackageTotals([]);
      setSalesTotals(null);
      setPaymentSummary([]);
      setCashPieces(defaultCashPieces);
      setTotalCashFromBackend(null);
      setErrorMessage('The report could not be loaded. The tables show empty totals until it loads.');
      setLoadedFromBackend(false);
    } finally {
      setIsLoading(false);
    }
  };

  const onCashPieceChange = (id: CashFieldId, value: string) => {
    const parsed = Number(value);
    setCashPieces((prev) => ({
      ...prev,
      [id]: Number.isFinite(parsed) ? Math.max(parsed, 0) : 0,
    }));
  };

  // A count already saved for the day is replaced on save, so ask first in that case.
  const onSaveCashOnHand = () => {
    if (!selectedDate) {
      notifyError(CircleAlert, 'Pick a date first.');
      return;
    }
    if ((totalCashFromBackend ?? 0) > 0) {
      setIsOverwriteCashOpen(true);
      return;
    }
    void saveCashOnHand();
  };

  const saveCashOnHand = async () => {
    if (!selectedDate) {
      notifyError(CircleAlert, 'Pick a date first.');
      return;
    }

    setIsSavingCashOnHand(true);

    try {
      const response = await fetch('/api/cash-on-hand/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transDate: selectedDate,
          trans_date: selectedDate,
          pcs_one_thousand: cashPieces.cohOneThousand,
          pcs_five_hundred: cashPieces.cohFiveHundred,
          pcs_two_hundred: cashPieces.cohTwoHundred,
          pcs_one_hundred: cashPieces.cohOneHundred,
          pcs_fifty: cashPieces.cohFifty,
          pcs_twenty: cashPieces.cohTwenty,
          pcs_ten: cashPieces.cohTen,
          pcs_five: cashPieces.cohFive,
          pcs_one: cashPieces.cohOne,
          pcs_cents: cashPieces.cohCents,
        }),
      });

      const payload = (await response.json()) as { success?: boolean; message?: string };

      if (!response.ok || !payload.success) {
        throw new Error(payload.message ?? 'Failed to save cash on hand.');
      }

      setTotalCashFromBackend(totalCashOnHand);
      notifySuccess(Check, `Cash on hand saved for ${selectedDate}.`);
    } catch (error) {
      notifyError(CircleAlert, error instanceof Error ? error.message : 'Failed to save cash on hand.');
    } finally {
      setIsSavingCashOnHand(false);
      setIsOverwriteCashOpen(false);
    }
  };

  const onUpsertCashOnHand = () => {
    const cashRows = cashDenominations.map((entry) => ({
      label: entry.label,
      pieces: cashPieces[entry.id],
      amount: cashAmounts[entry.id],
    }));

    openSalesReportPrintWindow({
      dateCaption,
      snapshot: {
        ...snapshot,
        paymentBreakdownRows: snapshot.paymentBreakdownRows,
      },
      cashRows,
      totalCash: displayedTotalCash,
      paymentTypeRows,
    });
  };

  // Open on today's report instead of an empty template.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot load on mount; the handler shows its own loading state
    void onGenerateDailySales();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const displayDate = selectedDate ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : '';
  const newAccountCount = snapshot.newAccounts.silver + snapshot.newAccounts.gold + snapshot.newAccounts.platinum;
  const isEmptyDay = !isLoading && hasGenerated && loadedFromBackend && packageTotals.length === 0;

  return (
    <>
      <section id="daily-sales" className="space-y-6">
        <FilterBar>
          <FilterField label="Date" htmlFor="transDateDailySales" className="max-w-56">
            <DatePicker
              id="transDateDailySales"
              value={transDateDailySales}
              onChange={setTransDateDailySales}
              placeholder="Pick a date"
            />
          </FilterField>
          <Button id="generateDailySales" onClick={onGenerateDailySales} disabled={isLoading}>
            <TextMorph>{isLoading ? 'Generating' : 'Generate report'}</TextMorph>
          </Button>
        </FilterBar>

        {errorMessage ? (
          <Alert tone="danger" title="Could not load the daily sales report">
            {errorMessage}
          </Alert>
        ) : null}
        {isEmptyDay ? (
          <Alert tone="info" title="No sales on this date">
            Pick another date. Cash on hand can still be counted and saved.
          </Alert>
        ) : null}

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard label="Total sales" value={toNumber(salesTotals?.total_sales)} prefix="₱" decimals={2} context={displayDate} />
          <KpiCard label="Transactions" value={toNumber(salesTotals?.total_transactions)} context="Sales lines encoded" />
          <KpiCard label="Cash on hand" value={displayedTotalCash} prefix="₱" decimals={2} context={hasCashPieces ? 'From the cash count' : 'Cash sales for the day'} />
          <KpiCard label="New accounts" value={newAccountCount} context={`${toNumber(salesTotals?.total_bottles)} bottles, ${toNumber(salesTotals?.total_blisters)} blisters`} />
        </div>

        <DataPanel
          title="Daily sales report"
          description={`Innovision Grand International · ${displayDate}`}
          actions={
            <>
              <Button
                id="saveCashOnHand"
                variant="outline"
                onClick={onSaveCashOnHand}
                disabled={isSavingCashOnHand || isLoading}
              >
                <TextMorph>{isSavingCashOnHand ? 'Saving' : 'Save cash on hand'}</TextMorph>
              </Button>
              <Button id="upsertCashOnHand" variant="outline" onClick={onUpsertCashOnHand}>
                <Printer />
                Print
              </Button>
            </>
          }
        >
          <div id="cntnrDailySales" className="space-y-6 p-5">
            <span id="spnTransDate" className="sr-only">{dateCaption}</span>
            <div className="grid gap-6 xl:grid-cols-2">
              <div className="space-y-3">
                <InViewTitle text="Packages and retail" as="h3" className="text-sm font-medium" />
                <PackageTable id="tblPackage" title="Package" rows={snapshot.packageRows} totalLabel="Total package sales" />
                <PackageTable
                  id="tblMsPackage"
                  title="Mobile stockist package"
                  rows={snapshot.msPackageRows}
                  totalLabel="Total mobile stockist package sales"
                />
                <PackageTable id="tblCdPackage" title="Depot package" rows={snapshot.cdPackageRows} totalLabel="Total depot package sales" />
                <PackageTable id="tblRetail" title="Retail" rows={snapshot.retailRows} totalLabel="Total retail sales" includeGrandTotal />
                <PackageTable
                  id="tblMsRetail"
                  title="Mobile stockist retail"
                  rows={snapshot.msRetailRows}
                  totalLabel="Total mobile stockist retail sales"
                  includeGrandTotal
                />
                <PackageTable id="tblCdRetail" title="Depot retail" rows={snapshot.cdRetailRows} totalLabel="Total depot retail sales" />
              </div>

              <div className="space-y-3">
                <InViewTitle text="Cash and payments" as="h3" className="text-sm font-medium" />
                <div className={tableShell}>
                  <table id="tblCashOnHand" className="min-w-full border-collapse text-sm">
                    <thead className={headRow}>
                      <tr>
                        <th className={`${cell} font-medium`}>Cash on hand</th>
                        <th className={`${num} font-medium`}>Pieces</th>
                        <th className={`${num} font-medium`}>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cashDenominations.map((entry) => (
                        <tr key={entry.id} className="border-t border-border">
                          <td className={`${cell} tabular-nums`}>
                            <label htmlFor={entry.id}>{formatPeso(entry.multiplier)}</label>
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <Input
                              id={entry.id}
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={cashPieces[entry.id]}
                              onChange={(event) => onCashPieceChange(entry.id, event.target.value)}
                              className="ml-auto w-24 text-right tabular-nums"
                            />
                          </td>
                          <td className={num}>
                            <span id={entry.spanId}>{formatAmount(cashAmounts[entry.id])}</span>
                          </td>
                        </tr>
                      ))}
                      <tr className={totalRow}>
                        <td className={cell} colSpan={2}>
                          Total cash on hand
                        </td>
                        <td className={num}>
                          <span id="spnTotal">{formatAmount(displayedTotalCash)}</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <PaymentTable id="tblPaymentBreakdown" title="Payment breakdown" rows={snapshot.paymentBreakdownRows} />
              </div>
            </div>

            <div className="space-y-3">
              <InViewTitle text="Accounts and upgrades" as="h3" className="text-sm font-medium" />
              <div className="grid gap-3 md:grid-cols-2">
                <CountTable id="tblNewAccounts" title="New accounts" counts={snapshot.newAccounts} />
                <CountTable id="tblUpgrades" title="Upgrades" counts={snapshot.upgrades} />
              </div>
            </div>

            <div className="space-y-3">
              <InViewTitle text="Payment types and upgrade packages" as="h3" className="text-sm font-medium" />
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {paymentTypeRows.map((table) => (
                  <PaymentTable key={table.id} id={table.id} title={table.title} rows={table.rows} />
                ))}
                {snapshot.upgradePackages.map((row) => (
                  <PaymentTable
                    key={row.packageType}
                    id={`tbl${row.packageType}`}
                    title={row.label}
                    rows={[{ label: row.label, amount: row.amount }]}
                  />
                ))}
              </div>
            </div>
          </div>
        </DataPanel>
      </section>

      <ConfirmDialog
        isOpen={isOverwriteCashOpen}
        title="Replace the saved cash count?"
        description={`A cash count of ${formatAmount(totalCashFromBackend ?? 0)} is already saved for ${selectedDate}. Saving replaces it with ${formatAmount(totalCashOnHand)}.`}
        confirmLabel="Replace"
        busyLabel="Saving..."
        isBusy={isSavingCashOnHand}
        destructive
        onClose={() => setIsOverwriteCashOpen(false)}
        onConfirm={() => void saveCashOnHand()}
      />
    </>
  );
}
