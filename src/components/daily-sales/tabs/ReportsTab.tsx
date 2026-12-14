'use client';

import { useEffect, useMemo, useState } from 'react';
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
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/Modal';
import { formatMemberName, formatPaymentMode, formatPofNumber, formatZeroOne } from '@/lib/dailySalesDisplay';
import { buildPofPrintHtml, type DailySalesPrintDetail } from '@/lib/print/buildPofPrintHtml';
import { buildSoaPrintHtml, SOA_PRINT_STYLES } from '@/lib/print/buildSoaPrintHtml';
import { openPrintWindow } from '@/lib/print/openPrintWindow';
import type { RecentSale } from '@/types/dailySales';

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
const reportDateToday = toIsoDate(new Date());
const formatPeso = (value: number) =>
  `PHP ${value.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;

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
  const [isWarningOpen, setIsWarningOpen] = useState(false);
  const [isActionNoticeOpen, setIsActionNoticeOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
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
  const [isLoading, setIsLoading] = useState(false);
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

  const onTogglePaymentMethod = (method: string) => {
    setSelectedPaymentMethods((prev) =>
      prev.includes(method) ? prev.filter((value) => value !== method) : [...prev, method]
    );
  };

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

  useEffect(() => {
    const loadCurrentDateReport = async () => {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const mappedRows = await fetchSalesReportRows(reportDateToday, reportDateToday);
        setRawRows(mappedRows);
        setHasGenerated(true);
      } catch {
        setErrorMessage('Failed to load sales report.');
        setRawRows([]);
        setHasGenerated(true);
      } finally {
        setIsLoading(false);
      }
    };

    void loadCurrentDateReport();
  }, []);

  const onReportTypeChange = (nextType: ReportRangeType) => {
    setPendingType(nextType);

    if (nextType === 'custom') {
      setPendingStartDate('');
      setPendingEndDate('');
      return;
    }

    const nextRange = calculateRange(nextType, '', '', reportDateToday);
    setPendingStartDate(nextRange.from);
    setPendingEndDate(nextRange.to);
    setReportType(nextType);
    setStartDate(nextRange.from);
    setEndDate(nextRange.to);
  };

  const onGenerateReport = async () => {
    if (!pendingStartDate || !pendingEndDate) {
      setIsWarningOpen(true);
      return;
    }

    setReportType(pendingType);
    setStartDate(pendingStartDate);
    setEndDate(pendingEndDate);
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const mappedRows = await fetchSalesReportRows(pendingStartDate, pendingEndDate);
      setRawRows(mappedRows);
      setHasGenerated(true);
    } catch {
      setErrorMessage('Failed to load sales report.');
      setRawRows([]);
      setHasGenerated(true);
    } finally {
      setIsLoading(false);
    }
  };

  const onRowAction = (message: string) => {
    setActionNotice(message);
    setIsActionNoticeOpen(true);
  };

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
      onRowAction(`GG Transaction Number updated for ${selectedModifyRow.pofNumber}.`);
    } catch (error) {
      onRowAction(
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
      onRowAction(error instanceof Error ? error.message : `Failed to print ${row.pofNumber}.`);
    }
  };

  const onPrintSoaRow = async (row: ReportsSaleRow) => {
    try {
      openPrintWindow('Statement of Account', buildSoaPrintHtml(await fetchPrintRows(row)), SOA_PRINT_STYLES);
    } catch (error) {
      onRowAction(error instanceof Error ? error.message : `Failed to print SOA for ${row.pofNumber}.`);
    }
  };

  const onOpenRemoveRow = (row: ReportsSaleRow) => {
    setSelectedRemoveRow(row);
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
      onRowAction(
        isWholePof
          ? `Deleted ${selectedRemoveRow.pofNumber} from reports and Supabase.`
          : `Deleted ${removeIds.length} line(s) of ${selectedRemoveRow.pofNumber}. The other lines were kept.`,
      );
      setSelectedRemoveRow(null);
    } catch (error) {
      onRowAction(error instanceof Error ? error.message : 'Failed to delete row.');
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
  };

  return (
    <section id="reports" className="mt-4 space-y-4">
      <Card className="p-3">
        <div className="grid gap-2 md:grid-cols-6">
          <div className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            <label htmlFor="reportType">Report Type</label>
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
                <SelectItem value="custom">Custom Range</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            <label htmlFor="startDate">Start Date</label>
            <DatePicker
              id="startDate"
              value={pendingStartDate}
              onChange={setPendingStartDate}
              placeholder="Start date"
              disabled={dateInputsReadOnly}
            />
          </div>
          <div className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            <label htmlFor="endDate">End Date</label>
            <DatePicker
              id="endDate"
              value={pendingEndDate}
              onChange={setPendingEndDate}
              placeholder="End date"
              disabled={dateInputsReadOnly}
            />
          </div>
          <div className="flex items-end">
            <Button
              id="generateReport"
              className="w-full md:w-auto"
              onClick={onGenerateReport}
            >
              Generate Report
            </Button>
          </div>
          <label className="flex flex-col text-xs font-medium text-muted-foreground">
            Search
            <input
              id="tblSalesReportSearch"
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search table..."
              className="mt-1 rounded border border-input px-2 py-1 text-sm"
            />
          </label>
          <div className="relative flex flex-col text-xs font-medium text-muted-foreground">
            <span>Exclude Payment Methods</span>
            <details className="group mt-1">
              <summary className="list-none cursor-pointer rounded border border-input bg-card px-2 py-1 text-sm text-muted-foreground">
                <span className="block">
                  {selectedPaymentMethods.length === 0
                    ? 'None excluded'
                    : `${selectedPaymentMethods.length} excluded`}
                </span>
              </summary>
              <div className="absolute left-0 right-0 top-full z-50 mt-1 space-y-1 rounded border border-input bg-card px-2 py-2 shadow-lg">
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    className="text-blue-600 hover:underline"
                    onClick={() => setSelectedPaymentMethods(paymentMethodOptions)}
                  >
                    Exclude All
                  </button>
                  <button
                    type="button"
                    className="text-muted-foreground hover:underline"
                    onClick={() => setSelectedPaymentMethods([])}
                  >
                    Include All
                  </button>
                </div>
                <div className="max-h-24 space-y-1 overflow-y-auto">
                  {paymentMethodOptions.map((method) => (
                    <label key={method} className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={selectedPaymentMethods.includes(method)}
                        onChange={() => onTogglePaymentMethod(method)}
                      />
                      <span>{formatPaymentMode(method)}</span>
                    </label>
                  ))}
                </div>
              </div>
            </details>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-end px-4 py-3">
          <Button id="exportSalesReport" size="sm" onClick={onExportCsv}>
            Excel
          </Button>
        </div>
        {isLoading ? <p className="px-4 pb-2 text-xs text-muted-foreground">Loading sales report...</p> : null}
        {errorMessage ? <p className="px-4 pb-2 text-xs text-amber-500">{errorMessage}</p> : null}
        {!isLoading && !errorMessage && hasGenerated && filteredRows.length === 0 ? (
          <p className="px-4 pb-2 text-xs text-muted-foreground">No results for selected date range</p>
        ) : null}
        <div className="app-table-scroll">
          <table id="tblSalesReport" className="min-w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">POF Number</th>
                <th className="px-3 py-2">GG Trans No.</th>
                <th className="px-3 py-2">Total Sales</th>
                <th className="px-3 py-2">Mode of Payment</th>
                <th className="px-3 py-2">Total Bottles</th>
                <th className="px-3 py-2">Total Blisters</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                    No report rows found for the selected filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="px-3 py-2">{row.date}</td>
                    <td className="px-3 py-2">{row.pofNumber}</td>
                    <td className="px-3 py-2">{row.ggTransNo}</td>
                    <td className="px-3 py-2">{formatPeso(row.sales)}</td>
                    <td className="px-3 py-2">{row.paymentModes.map(formatPaymentMode).join(", ") || "CASH"}</td>
                    <td className="px-3 py-2">{row.bottles}</td>
                    <td className="px-3 py-2">{row.blisters}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="secondary" onClick={() => onOpenModifyGgTransNo(row)}>
                          Trans No.
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => onPrintRow(row)}>
                          Print
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => onPrintSoaRow(row)}>
                          SOA
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => onOpenRemoveRow(row)}>
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/50 font-semibold text-muted-foreground">
                <td className="px-3 py-2" colSpan={3}>
                  Total:
                </td>
                <td className="px-3 py-2">{formatPeso(totals.totalSales)}</td>
                <td className="px-3 py-2" />
                <td className="px-3 py-2">{totals.totalBottles}</td>
                <td className="px-3 py-2">{totals.totalBlisters}</td>
                <td className="px-3 py-2" />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <Modal isOpen={isWarningOpen} title="Warning!" onClose={() => setIsWarningOpen(false)}>
        Please input valid date.
      </Modal>
      <Modal isOpen={isActionNoticeOpen} title="Info" onClose={() => setIsActionNoticeOpen(false)}>
        {actionNotice}
      </Modal>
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
      <Modal
        isOpen={isRemoveModalOpen}
        title="Delete Report Row"
        onClose={onCloseRemoveModal}
        footer={
          <>
            <Button variant="secondary" onClick={onCloseRemoveModal} disabled={isRemovingRow}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={onConfirmRemoveRow}
              disabled={isRemovingRow || removeIds.length === 0}
            >
              {isRemovingRow ? 'Deleting...' : 'Delete permanently'}
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">
            Permanently delete POF <span className="text-red-600">{selectedRemoveRow?.pofNumber}</span>?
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
          <p>
            This will delete the ticked line(s) from Supabase. This action cannot be undone.
          </p>
        </div>
      </Modal>
    </section>
  );
}
