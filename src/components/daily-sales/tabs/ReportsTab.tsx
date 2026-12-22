'use client';

import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { MultiSelect } from '@/components/arc/multi-select/multi-select';
import { SearchField } from '@/components/arc/search-field/search-field';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import { TextMorph } from '@/components/arc/text-morph/text-morph';
import { DataPanel } from '@/components/layout/DataPanel';
import { FilterBar, FilterField } from '@/components/layout/FilterBar';
import { ModifyGgTransNoModal } from '@/components/daily-sales/ModifyGgTransNoModal';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { notify, notifyError, notifySuccess } from '@/lib/notify';
import { Check, CircleAlert, Download, ReceiptText } from 'lucide-react';
import { formatMemberName, formatPaymentMode, formatPofNumber, formatZeroOne } from '@/lib/dailySalesDisplay';
import { buildPofPrintHtml, type DailySalesPrintDetail } from '@/lib/print/buildPofPrintHtml';
import { buildSoaPrintHtml, SOA_PRINT_STYLES } from '@/lib/print/buildSoaPrintHtml';
import { openPrintWindow } from '@/lib/print/openPrintWindow';
import type { RecentSale } from '@/types/dailySales';
import { formatPeso, reportToday } from './reportToday';

type ReportRangeType = 'daily' | 'weekly' | 'monthly' | 'custom';

const validPaymentModes: Array<RecentSale['paymentMode']> = [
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
  'AR(LEADERSUPPORT)',
];

const toIsoDate = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const reportDateToday = reportToday;
const formatDisplayDate = (value: string) =>
  value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
// Hides the Arc field's own label: the FilterField label above names the control.
const HIDE_ARC_LABEL = '[&_label]:sr-only [&>span:first-child]:sr-only';

type ReportsSaleRow = RecentSale & {
  dailySalesIds: number[];
  usernames: string[];
  pofNumbers: string[];
  quantity: number;
  originalPrice: number;
  discount: number;
  discountedPrice: number;
  releasedBottle: number;
  releasedBlister: number;
  balanceBottle: number;
  balanceBlister: number;
  paymentModes: string[];
};

type ReportsRawSaleRow = {
  id: string;
  dailySalesId: number;
  rawPofNumber: string;
  pofNumber: string;
  ggTransNo: string;
  date: string;
  memberName: string;
  zeroOne: string;
  packageType: string;
  bottles: number;
  blisters: number;
  sales: number;
  paymentMode: RecentSale['paymentMode'];
  paymentModeTwo: string;
  status: 'Released';
  quantity: number;
  originalPrice: number;
  discount: number;
  discountedPrice: number;
  releasedBottle: number;
  releasedBlister: number;
  balanceBottle: number;
  balanceBlister: number;
};

function normalizePaymentMode(value: string | null): RecentSale['paymentMode'] {
  if (!value) {
    return 'CASH';
  }

  if (validPaymentModes.includes(value as RecentSale['paymentMode'])) {
    return value as RecentSale['paymentMode'];
  }

  return 'CASH';
}

const calculateRange = (
  type: ReportRangeType,
  startDate: string,
  endDate: string,
  fallbackDate: string
): { from: string; to: string } => {
  const anchorValue = endDate || fallbackDate;
  const anchor = new Date(`${anchorValue}T00:00:00`);

  if (type === 'custom') {
    return {
      from: startDate,
      to: endDate,
    };
  }

  if (type === 'daily') {
    const day = toIsoDate(anchor);
    return { from: day, to: day };
  }

  if (type === 'weekly') {
    const fromDate = new Date(anchor);
    fromDate.setDate(anchor.getDate() - anchor.getDay());
    const toDate = new Date(fromDate);
    toDate.setDate(fromDate.getDate() + 6);
    return {
      from: toIsoDate(fromDate),
      to: toIsoDate(toDate),
    };
  }

  const firstDay = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const lastDay = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return {
    from: toIsoDate(firstDay),
    to: toIsoDate(lastDay),
  };
};

function comparePofNumbers(left: string, right: string) {
  const normalize = (value: string) => value.trim();
  const leftValue = normalize(left);
  const rightValue = normalize(right);

  const leftMatch = leftValue.match(/^(\d{6})\s*-\s*(\d+)$/);
  const rightMatch = rightValue.match(/^(\d{6})\s*-\s*(\d+)$/);

  if (leftMatch && rightMatch) {
    const [, leftBase, leftSuffix] = leftMatch;
    const [, rightBase, rightSuffix] = rightMatch;

    if (leftBase !== rightBase) {
      return leftBase.localeCompare(rightBase);
    }

    return Number(leftSuffix) - Number(rightSuffix);
  }

  return leftValue.localeCompare(rightValue, undefined, { numeric: true, sensitivity: 'base' });
}

async function fetchSalesReportRows(dateFrom: string, dateTo: string) {
  const params = new URLSearchParams({
    dateFrom,
    dateTo,
  });
  const response = await fetch(`/api/reports/sales-report?${params.toString()}`);
  const payload = (await response.json()) as {
    success: boolean;
    rows?: Array<{
      daily_sales_id: number;
      pof_number: string | null;
      trans_date: string | null;
      member_name: string | null;
      username: string | null;
      package_type: string | null;
      quantity: number;
      original_price: number;
      discount: number;
      price_after_discount: number;
      bottle_count: number;
      blister_count: number;
      released_count: number;
      released_blpk_count: number;
      to_follow_count: number;
      to_follow_blpk_count: number;
      sales: number;
      mode_of_payment: string | null;
      mode_of_payment_two: string | null;
    }>;
    message?: string;
  };

  if (!response.ok || !payload.success || !payload.rows) {
    throw new Error(payload.message ?? 'Failed to load sales report.');
  }

  return payload.rows.map((row, index) => ({
    id: `${row.daily_sales_id ?? row.pof_number ?? 'sales'}-${index}`,
    dailySalesId: row.daily_sales_id ?? 0,
    rawPofNumber: row.pof_number ?? '',
    pofNumber: formatPofNumber(row.pof_number),
    ggTransNo: formatZeroOne(row.username) || 'N/A',
    date: row.trans_date ?? '',
    memberName: formatMemberName(row.member_name),
    zeroOne: formatZeroOne(row.username),
    packageType: row.package_type ?? '',
    bottles: row.bottle_count ?? 0,
    blisters: row.blister_count ?? 0,
    sales: row.sales ?? 0,
    paymentMode: normalizePaymentMode(row.mode_of_payment),
    paymentModeTwo: row.mode_of_payment_two ?? '',
    status: 'Released' as const,
    quantity: row.quantity ?? 0,
    originalPrice: row.original_price ?? 0,
    discount: row.discount ?? 0,
    discountedPrice: row.price_after_discount ?? 0,
    releasedBottle: row.released_count ?? 0,
    releasedBlister: row.released_blpk_count ?? 0,
    balanceBottle: row.to_follow_count ?? 0,
    balanceBlister: row.to_follow_blpk_count ?? 0,
  }));
}

export function ReportsTab() {
  const [pendingType, setPendingType] = useState<ReportRangeType>('daily');
  const [pendingStartDate, setPendingStartDate] = useState(reportDateToday);
  const [pendingEndDate, setPendingEndDate] = useState(reportDateToday);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPaymentMethods, setSelectedPaymentMethods] = useState<string[]>([]);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [selectedModifyRow, setSelectedModifyRow] = useState<{ id: string; dailySalesIds: number[]; pofNumber: string; ggTransNo: string } | null>(null);
  const [isModifyModalOpen, setIsModifyModalOpen] = useState(false);
  const [isSavingGgTransNo, setIsSavingGgTransNo] = useState(false);
  const [selectedRemoveRow, setSelectedRemoveRow] = useState<ReportsSaleRow | null>(null);
  // Lines of the POF ticked for deletion. All ticked by default; untick a line to keep it.
  const [removeIds, setRemoveIds] = useState<number[]>([]);
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);
  const [isRemovingRow, setIsRemovingRow] = useState(false);

  const [reportType, setReportType] = useState<ReportRangeType>('daily');
  const [startDate, setStartDate] = useState(reportDateToday);
  const [endDate, setEndDate] = useState(reportDateToday);
  const [rawRows, setRawRows] = useState<ReportsRawSaleRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasGenerated, setHasGenerated] = useState(false);

  const activeRange = useMemo(
    () => calculateRange(reportType, startDate, endDate, reportDateToday),
    [reportType, startDate, endDate]
  );

  const rows = useMemo<ReportsSaleRow[]>(() => {
    const grouped = new Map<string, ReportsSaleRow>();

    for (const row of rawRows) {
      const normalizedUsername = row.ggTransNo.trim().toLowerCase();
      const normalizedPofNumber = row.rawPofNumber.trim().toLowerCase();
      const groupKey = `${normalizedPofNumber || 'no-pof'}::${normalizedUsername || 'no-username'}`;
      const paymentModes = [row.paymentMode, row.paymentModeTwo]
        .map((value) => value.trim())
        .filter((value) => value.length > 0 && value !== 'N/A');

      const existing = grouped.get(groupKey);
      if (!existing) {
        grouped.set(groupKey, {
          id: groupKey,
          dailySalesIds: [row.dailySalesId],
          usernames: row.ggTransNo ? [row.ggTransNo] : [],
          pofNumbers: row.rawPofNumber ? [row.rawPofNumber] : [],
          pofNumber: formatPofNumber(row.rawPofNumber),
          ggTransNo: row.ggTransNo || 'N/A',
          date: row.date,
          memberName: row.memberName,
          zeroOne: row.zeroOne,
          packageType: row.packageType,
          bottles: row.bottles,
          blisters: row.blisters,
          sales: row.sales,
          paymentMode: (paymentModes.join(', ') || 'CASH') as RecentSale['paymentMode'],
          paymentModes,
          status: 'Released',
          quantity: row.quantity,
          originalPrice: row.originalPrice,
          discount: row.discount,
          discountedPrice: row.discountedPrice,
          releasedBottle: row.releasedBottle,
          releasedBlister: row.releasedBlister,
          balanceBottle: row.balanceBottle,
          balanceBlister: row.balanceBlister,
        });
        continue;
      }

      existing.dailySalesIds.push(row.dailySalesId);
      if (row.ggTransNo && !existing.usernames.includes(row.ggTransNo)) {
        existing.usernames.push(row.ggTransNo);
      }
      if (row.rawPofNumber && !existing.pofNumbers.includes(row.rawPofNumber)) {
        existing.pofNumbers.push(row.rawPofNumber);
      }
      if (row.date > existing.date) {
        existing.date = row.date;
      }
      if (!existing.memberName && row.memberName) {
        existing.memberName = row.memberName;
      }

      existing.bottles += row.bottles;
      existing.blisters += row.blisters;
      existing.sales += row.sales;
      existing.quantity += row.quantity;
      existing.originalPrice += row.originalPrice;
      existing.discount += row.discount;
      existing.discountedPrice += row.discountedPrice;
      existing.releasedBottle += row.releasedBottle;
      existing.releasedBlister += row.releasedBlister;
      existing.balanceBottle += row.balanceBottle;
      existing.balanceBlister += row.balanceBlister;

      for (const mode of paymentModes) {
        if (!existing.paymentModes.includes(mode)) {
          existing.paymentModes.push(mode);
        }
      }

      existing.paymentMode = (existing.paymentModes.join(', ') || 'CASH') as RecentSale['paymentMode'];
      existing.pofNumber = existing.pofNumbers.map((value) => formatPofNumber(value)).join(', ');
    }

    return Array.from(grouped.values()).sort((left, right) => {
      const dateCompare = right.date.localeCompare(left.date);
      if (dateCompare !== 0) {
        return dateCompare;
      }

      return comparePofNumbers(left.pofNumbers[0] ?? left.pofNumber, right.pofNumbers[0] ?? right.pofNumber);
    });
  }, [rawRows]);

  const filteredRows = useMemo(() => {
    const search = searchQuery.trim().toLowerCase();

    return rows.filter((row) => {
      if (activeRange.from && row.date < activeRange.from) {
        return false;
      }

      if (activeRange.to && row.date > activeRange.to) {
        return false;
      }

      const rowText = [
        row.date,
        row.pofNumber,
        row.ggTransNo,
        row.memberName,
        row.sales.toString(),
        row.paymentMode,
        row.paymentModes.map(formatPaymentMode).join(' '),
        row.bottles.toString(),
        row.blisters.toString(),
      ]
        .join(' ')
        .toLowerCase();

      if (search && !rowText.includes(search)) {
        return false;
      }

      if (
        selectedPaymentMethods.length > 0 &&
        row.paymentModes.some((mode) => selectedPaymentMethods.includes(mode))
      ) {
        return false;
      }

      return true;
    });
  }, [activeRange, searchQuery, selectedPaymentMethods, rows]);

  const paymentMethodOptions = useMemo(() => {
    const options = new Set<string>();
    for (const mode of validPaymentModes) {
      options.add(mode);
    }
    for (const row of rows) {
      for (const mode of row.paymentModes) {
        if (mode) {
          options.add(mode);
        }
      }
    }
    return Array.from(options).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const totals = useMemo(
    () =>
      filteredRows.reduce(
        (acc, row) => ({
          totalSales: acc.totalSales + row.sales,
          totalBottles: acc.totalBottles + row.bottles,
          totalBlisters: acc.totalBlisters + row.blisters,
        }),
        { totalSales: 0, totalBottles: 0, totalBlisters: 0 }
      ),
    [filteredRows]
  );

  const dateInputsReadOnly = pendingType !== 'custom';

  const loadReport = async (type: ReportRangeType, from: string, to: string) => {
    setReportType(type);
    setStartDate(from);
    setEndDate(to);
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const mappedRows = await fetchSalesReportRows(from, to);
      setRawRows(mappedRows);
    } catch {
      setErrorMessage('Failed to load sales report.');
      setRawRows([]);
    } finally {
      setHasGenerated(true);
      setIsLoading(false);
    }
  };

  // First load: today's report. Loading starts true, so the effect only sets state from the fetch callbacks.
  useEffect(() => {
    fetchSalesReportRows(reportDateToday, reportDateToday)
      .then(setRawRows)
      .catch(() => setErrorMessage('Failed to load sales report.'))
      .finally(() => {
        setHasGenerated(true);
        setIsLoading(false);
      });
  }, []);

  const onReportTypeChange = (nextType: ReportRangeType) => {
    setPendingType(nextType);

    // Custom keeps the current dates so they can be adjusted; the other types load right away.
    if (nextType === 'custom') {
      return;
    }

    const nextRange = calculateRange(nextType, '', '', reportDateToday);
    setPendingStartDate(nextRange.from);
    setPendingEndDate(nextRange.to);
    void loadReport(nextType, nextRange.from, nextRange.to);
  };

  const onGenerateReport = () => {
    if (!pendingStartDate || !pendingEndDate || pendingStartDate > pendingEndDate) {
      notifyError(CircleAlert, 'Pick a From date on or before the To date.');
      return;
    }

    void loadReport(pendingType, pendingStartDate, pendingEndDate);
  };

  const onRowError = (message: string) => notifyError(CircleAlert, message);

  const onOpenModifyGgTransNo = (row: ReportsSaleRow) => {
    setSelectedModifyRow({
      id: row.id,
      dailySalesIds: row.dailySalesIds,
      pofNumber: row.pofNumber,
      ggTransNo: row.ggTransNo,
    });
    setIsModifyModalOpen(true);
  };

  const onSaveModifyGgTransNo = async (newValue: string) => {
    if (!selectedModifyRow) {
      return;
    }

    setIsSavingGgTransNo(true);

    try {
      const response = await fetch('/api/daily-sales/modify-gg-trans-no', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dailySalesId: selectedModifyRow.dailySalesIds[0],
          daily_sales_id: selectedModifyRow.dailySalesIds[0],
          username: newValue,
          ggTransNo: newValue,
          gg_trans_no: newValue,
        }),
      });

      const firstPayload = (await response.json()) as { success?: boolean; message?: string };

      if (!response.ok || !firstPayload.success) {
        throw new Error(firstPayload.message ?? 'Failed to modify GG transaction number.');
      }

      for (const dailySalesId of selectedModifyRow.dailySalesIds.slice(1)) {
        const batchResponse = await fetch('/api/daily-sales/modify-gg-trans-no', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dailySalesId,
            daily_sales_id: dailySalesId,
            username: newValue,
            ggTransNo: newValue,
            gg_trans_no: newValue,
          }),
        });

        const batchPayload = (await batchResponse.json()) as { success?: boolean; message?: string };
        if (!batchResponse.ok || !batchPayload.success) {
          throw new Error(batchPayload.message ?? 'Failed to modify GG transaction number.');
        }
      }

      setRawRows((prev) =>
        prev.map((row) =>
          selectedModifyRow.dailySalesIds.includes(row.dailySalesId)
            ? { ...row, ggTransNo: newValue, zeroOne: newValue }
            : row
        )
      );
      setIsModifyModalOpen(false);
      setSelectedModifyRow(null);
      notifySuccess(Check, `GG transaction number updated for POF ${selectedModifyRow.pofNumber}.`);
    } catch (error) {
      onRowError(
        error instanceof Error ? error.message : 'Failed to modify GG transaction number.'
      );
    } finally {
      setIsSavingGgTransNo(false);
    }
  };

  const fetchPrintRows = async (row: ReportsSaleRow) => {
    const params = new URLSearchParams({
      pofNumber: row.pofNumbers[0] ?? '',
      username: row.ggTransNo,
    });

    const response = await fetch(`/api/daily-sales/get?${params.toString()}`);
    const payload = (await response.json()) as {
      success?: boolean;
      message?: string;
      data?: DailySalesPrintDetail[];
    };

    if (!response.ok || !payload.success || !payload.data?.length) {
      throw new Error(payload.message ?? 'Failed to load print details.');
    }

    return payload.data;
  };

  const onPrintRow = async (row: ReportsSaleRow) => {
    try {
      openPrintWindow('Package / Retail Order Form', buildPofPrintHtml(await fetchPrintRows(row)));
    } catch (error) {
      onRowError(error instanceof Error ? error.message : `Failed to print ${row.pofNumber}.`);
    }
  };

  const onPrintSoaRow = async (row: ReportsSaleRow) => {
    try {
      openPrintWindow('Statement of Account', buildSoaPrintHtml(await fetchPrintRows(row)), SOA_PRINT_STYLES);
    } catch (error) {
      onRowError(error instanceof Error ? error.message : `Failed to print SOA for ${row.pofNumber}.`);
    }
  };

  const onOpenRemoveRow = (row: ReportsSaleRow) => {
    setSelectedRemoveRow(row);
    setRemoveError(null);
    setRemoveIds(row.dailySalesIds);
    setIsRemoveModalOpen(true);
  };

  const onCloseRemoveModal = () => {
    if (isRemovingRow) {
      return;
    }

    setIsRemoveModalOpen(false);
    setSelectedRemoveRow(null);
  };

  const onConfirmRemoveRow = async () => {
    if (!selectedRemoveRow || removeIds.length === 0) {
      return;
    }

    setIsRemovingRow(true);

    try {
      const response = await fetch('/api/daily-sales/remove-pof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dailySalesIds: removeIds,
        }),
      });

      const firstPayload = (await response.json()) as { success?: boolean; message?: string };

      if (!response.ok || !firstPayload.success) {
        throw new Error(firstPayload.message ?? 'Failed to delete row.');
      }

      const deletedIds = new Set(removeIds);
      const isWholePof = removeIds.length === selectedRemoveRow.dailySalesIds.length;
      setRawRows((prev) =>
        prev.filter((row) => !deletedIds.has(row.dailySalesId))
      );
      setIsRemoveModalOpen(false);
      notifySuccess(
        Check,
        isWholePof
          ? `POF ${selectedRemoveRow.pofNumber} deleted.`
          : `Deleted ${removeIds.length} line(s) of POF ${selectedRemoveRow.pofNumber}. The other lines were kept.`,
      );
      setSelectedRemoveRow(null);
    } catch (error) {
      setRemoveError(error instanceof Error ? error.message : 'Failed to delete row.');
    } finally {
      setIsRemovingRow(false);
    }
  };

  const onExportCsv = () => {
    const headers = [
      'Date',
      'POF Number',
      'GG Trans No.',
      'Total Sales',
      'Mode of Payment',
      'Total Bottles',
      'Total Blisters',
    ];

    const toCsv = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;

    const lines = [
      headers.map((header) => toCsv(header)).join(','),
      ...filteredRows.map((row) =>
        [
          row.date,
          row.pofNumber,
          row.ggTransNo,
          row.sales,
          row.paymentModes.map(formatPaymentMode).join(', ') || 'CASH',
          row.bottles,
          row.blisters,
        ]
          .map((value) => toCsv(value))
          .join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF', lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'pof.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(Download, `Exported ${filteredRows.length.toLocaleString()} rows`);
  };

  const rangeLabel =
    activeRange.from === activeRange.to
      ? formatDisplayDate(activeRange.to)
      : `${formatDisplayDate(activeRange.from)} to ${formatDisplayDate(activeRange.to)}`;
  const hasFilters = searchQuery.trim().length > 0 || selectedPaymentMethods.length > 0;

  return (
    <section id="reports" className="space-y-6">
      <FilterBar>
        <FilterField label="Report type" htmlFor="reportType" className="max-w-48">
          <Select
            value={pendingType}
            onValueChange={(value) => onReportTypeChange(value as ReportRangeType)}
          >
            <SelectTrigger id="reportType" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="custom">Custom range</SelectItem>
            </SelectContent>
          </Select>
        </FilterField>
        <FilterField label="From" htmlFor="startDate" className="max-w-52">
          <DatePicker
            id="startDate"
            value={pendingStartDate}
            onChange={setPendingStartDate}
            placeholder="From"
            disabled={dateInputsReadOnly}
          />
        </FilterField>
        <FilterField label="To" htmlFor="endDate" className="max-w-52">
          <DatePicker
            id="endDate"
            value={pendingEndDate}
            onChange={setPendingEndDate}
            placeholder="To"
            disabled={dateInputsReadOnly}
          />
        </FilterField>
        <Button id="generateReport" onClick={onGenerateReport} disabled={isLoading}>
          <TextMorph>{isLoading ? 'Generating' : 'Generate report'}</TextMorph>
        </Button>
        <FilterField label="Search" htmlFor="tblSalesReportSearch" className={HIDE_ARC_LABEL}>
          <SearchField
            id="tblSalesReportSearch"
            label="Search"
            value={searchQuery}
            onValueChange={setSearchQuery}
            placeholder="POF, member, trans no."
          />
        </FilterField>
        <FilterField label="Excluded payment methods">
          <MultiSelect
            label="Excluded payment methods"
            className={HIDE_ARC_LABEL}
            value={selectedPaymentMethods}
            onValueChange={setSelectedPaymentMethods}
            placeholder="None excluded"
            options={paymentMethodOptions.map((method) => ({ value: method, label: formatPaymentMode(method) }))}
          />
        </FilterField>
      </FilterBar>

      {errorMessage ? (
        <Alert tone="danger" title="Could not load the sales report">
          {errorMessage} Check the dates and generate the report again.
        </Alert>
      ) : null}

      <DataPanel
        title="POFs"
        description={`${filteredRows.length.toLocaleString('en-PH')} POF${filteredRows.length === 1 ? '' : 's'} · ${rangeLabel}`}
        actions={
          <Button id="exportSalesReport" variant="outline" onClick={onExportCsv} disabled={filteredRows.length === 0}>
            <Download />
            Excel
          </Button>
        }
        footer={
          <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 text-sm tabular-nums">
            <span className="text-muted-foreground">
              Bottles <span className="font-medium text-foreground">{totals.totalBottles.toLocaleString('en-PH')}</span>
            </span>
            <span className="text-muted-foreground">
              Blisters <span className="font-medium text-foreground">{totals.totalBlisters.toLocaleString('en-PH')}</span>
            </span>
            <span className="text-muted-foreground">
              Total <span className="font-medium text-foreground">{formatPeso(totals.totalSales)}</span>
            </span>
          </div>
        }
      >
        {isLoading ? (
          <div className="p-5">
            <Skeleton lines={5} label="Loading sales report" />
          </div>
        ) : filteredRows.length === 0 ? (
          <EmptyState
            icon={<ReceiptText size={24} />}
            title={hasFilters && hasGenerated && rows.length > 0 ? 'No POFs match these filters' : 'No sales in this range'}
            description={
              hasFilters && rows.length > 0
                ? 'Clear the search or the excluded payment methods.'
                : 'Pick Weekly or Monthly, or a custom range, then generate the report.'
            }
            action={
              hasFilters && rows.length > 0 ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedPaymentMethods([]);
                  }}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="app-table-scroll">
            <table id="tblSalesReport" className="min-w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">POF number</th>
                  <th className="px-4 py-2.5 font-medium">Member</th>
                  <th className="px-4 py-2.5 font-medium">GG trans no.</th>
                  <th className="px-4 py-2.5 text-right font-medium">Total sales</th>
                  <th className="px-4 py-2.5 font-medium">Payment</th>
                  <th className="px-4 py-2.5 text-right font-medium">Bottles</th>
                  <th className="px-4 py-2.5 text-right font-medium">Blisters</th>
                  <th className="px-4 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row.id} className="border-t border-border transition-colors hover:bg-muted/40">
                    <td className="whitespace-nowrap px-4 py-2 tabular-nums">{formatDisplayDate(row.date)}</td>
                    <td className="whitespace-nowrap px-4 py-2 font-medium tabular-nums">{row.pofNumber}</td>
                    <td className="px-4 py-2">{row.memberName}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-muted-foreground">{row.ggTransNo}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{formatPeso(row.sales)}</td>
                    <td className="px-4 py-2">{row.paymentModes.map(formatPaymentMode).join(', ') || 'CASH'}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{row.bottles}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{row.blisters}</td>
                    <td className="px-4 py-2">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => onOpenModifyGgTransNo(row)}>
                          Trans no.
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => onPrintRow(row)}>
                          Print
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => onPrintSoaRow(row)}>
                          SOA
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => onOpenRemoveRow(row)}>
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataPanel>

      <ModifyGgTransNoModal
        isOpen={isModifyModalOpen}
        row={selectedModifyRow}
        onSave={onSaveModifyGgTransNo}
        isSaving={isSavingGgTransNo}
        onClose={() => {
          if (isSavingGgTransNo) {
            return;
          }

          setIsModifyModalOpen(false);
          setSelectedModifyRow(null);
        }}
      />
      <ConfirmDeleteDialog
        isOpen={isRemoveModalOpen}
        title={`Delete POF ${selectedRemoveRow?.pofNumber ?? ''}`}
        isDeleting={isRemovingRow}
        error={removeError}
        confirmDisabled={removeIds.length === 0}
        onClose={onCloseRemoveModal}
        onConfirm={() => void onConfirmRemoveRow()}
      >
        <div className="space-y-2">
          <p className="font-medium">
            {selectedRemoveRow?.memberName} · {selectedRemoveRow?.dailySalesIds.length} line(s)
          </p>
          {selectedRemoveRow && selectedRemoveRow.dailySalesIds.length > 1 ? (
            <fieldset className="space-y-1">
              <legend className="text-sm">This POF has several lines. Untick any line you want to keep.</legend>
              {rawRows
                .filter((line) => selectedRemoveRow.dailySalesIds.includes(line.dailySalesId))
                .map((line) => (
                  <label key={line.dailySalesId} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={removeIds.includes(line.dailySalesId)}
                      disabled={isRemovingRow}
                      onChange={(event) =>
                        setRemoveIds((prev) =>
                          event.target.checked
                            ? [...prev, line.dailySalesId]
                            : prev.filter((id) => id !== line.dailySalesId),
                        )
                      }
                    />
                    <span className="flex-1">
                      {line.packageType} × {line.quantity}
                    </span>
                    <span className="tabular-nums">{formatPeso(line.sales)}</span>
                  </label>
                ))}
            </fieldset>
          ) : null}
          <p className="text-muted-foreground">Only the ticked line(s) are deleted.</p>
        </div>
      </ConfirmDeleteDialog>
    </section>
  );
}
