'use client';

import { useEffect, useMemo, useState } from 'react';
import { CircleAlert, PackageSearch, Printer } from 'lucide-react';
import { Alert } from '@/components/arc/alert/alert';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { SearchField } from '@/components/arc/search-field/search-field';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import { TextMorph } from '@/components/arc/text-morph/text-morph';
import { DataPanel } from '@/components/layout/DataPanel';
import { FilterBar, FilterField } from '@/components/layout/FilterBar';
import { KpiCard } from '@/components/layout/KpiCard';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { notifyError } from '@/lib/notify';
import { formatMemberName, formatPaymentMode, formatPofNumber, formatZeroOne } from '@/lib/dailySalesDisplay';
import {
  defaultSkuCatalog,
  getDailySalesPackageConfig,
  getDailySalesPackagePrice,
  normalizeDailySalesPackageType,
  type SkuCatalog,
} from '@/lib/dailySalesPackages';
import { useSkuCatalog } from '@/lib/useSkuPricing';
import { openPrintWindow } from '@/lib/print/openPrintWindow';
import { escapeHtml } from '@/lib/salesReportPrint';
import { formatPeso, reportToday } from './reportToday';

type InventoryReportRow = {
  id: string;
  date: string;
  name: string;
  ggTransNo: string;
  memberType: string;
  pofNumber: string;
  platinum: number;
  gold: number;
  silver: number;
  oldPlatinum: number;
  oldGold: number;
  oldSilver: number;
  synbioticBottle: number;
  synbioticBlister: number;
  voucher: number;
  employeeDiscount: number;
  silverBag: number;
  blueBag: number;
  brochure: number;
  trifold: number;
  flyers: number;
  tumbler: number;
  numberOfBottles: number;
  numberOfBlisters: number;
  releasedBottle: number;
  releasedBlister: number;
  toFollowBottle: number;
  toFollowBlister: number;
  amount: number;
  modeOfPayment: string;
};

type DailyInventoryApiRow = {
  trans_date: string | null;
  member_name: string;
  username: string;
  member_type: string;
  pof_number: string;
  package_type: string;
  quantity: number;
  bottle_count: number;
  blister_count: number;
  released_count: number;
  released_blpk_count: number;
  to_follow_count: number;
  to_follow_blpk_count: number;
  sales: number | null;
  mode_of_payment: string;
  mode_of_payment_two: string;
  mode_of_payment_three: string;
  bag_type: string;
  bag_quantity: number;
  marketing_tool: string;
  marketing_quantity: number;
};

type DailyInventoryApiResponse = {
  success: boolean;
  message?: string;
  rows?: DailyInventoryApiRow[];
};

const formatAmount = formatPeso;

const formatModeOfPayment = (...values: Array<string | null | undefined>) => {
  const uniqueModes = values
    .map((value) => formatPaymentMode(value))
    .filter((value): value is string => Boolean(value && value.length > 0 && value.toUpperCase() !== 'N/A'))
    .filter((value, index, list) => list.indexOf(value) === index);

  return uniqueModes.join(' / ') || 'N/A';
};

const comparePofNumbers = (left: string, right: string) => {
  const normalize = (value: string) => {
    const trimmed = value.trim();
    const match = /^(\d+)\s*-\s*(\d+)$/.exec(trimmed);

    if (!match) {
      return { base: trimmed, suffix: Number.NaN };
    }

    return { base: match[1], suffix: Number(match[2]) };
  };

  const leftPof = normalize(left);
  const rightPof = normalize(right);
  const baseComparison = leftPof.base.localeCompare(rightPof.base, undefined, { numeric: true });

  if (baseComparison !== 0) {
    return baseComparison;
  }

  if (Number.isFinite(leftPof.suffix) && Number.isFinite(rightPof.suffix)) {
    return leftPof.suffix - rightPof.suffix;
  }

  return left.localeCompare(right, undefined, { numeric: true });
};

const sortInventoryRowsAscending = (input: InventoryReportRow[]) =>
  [...input].sort(
    (left, right) =>
      comparePofNumbers(left.pofNumber, right.pofNumber) ||
      left.name.localeCompare(right.name) ||
      left.ggTransNo.localeCompare(right.ggTransNo, undefined, { numeric: true }),
  );

const sumInventoryRows = (input: InventoryReportRow[]) =>
  input.reduce(
    (totals, row) => ({
      platinum: totals.platinum + row.platinum,
      gold: totals.gold + row.gold,
      silver: totals.silver + row.silver,
      oldPlatinum: totals.oldPlatinum + row.oldPlatinum,
      oldGold: totals.oldGold + row.oldGold,
      oldSilver: totals.oldSilver + row.oldSilver,
      synbioticBottle: totals.synbioticBottle + row.synbioticBottle,
      synbioticBlister: totals.synbioticBlister + row.synbioticBlister,
      voucher: totals.voucher + row.voucher,
      employeeDiscount: totals.employeeDiscount + row.employeeDiscount,
      silverBag: totals.silverBag + row.silverBag,
      blueBag: totals.blueBag + row.blueBag,
      brochure: totals.brochure + row.brochure,
      trifold: totals.trifold + row.trifold,
      flyers: totals.flyers + row.flyers,
      tumbler: totals.tumbler + row.tumbler,
      numberOfBottles: totals.numberOfBottles + row.numberOfBottles,
      numberOfBlisters: totals.numberOfBlisters + row.numberOfBlisters,
      releasedBottle: totals.releasedBottle + row.releasedBottle,
      releasedBlister: totals.releasedBlister + row.releasedBlister,
      toFollowBottle: totals.toFollowBottle + row.toFollowBottle,
      toFollowBlister: totals.toFollowBlister + row.toFollowBlister,
      amount: totals.amount + row.amount,
    }),
    {
      platinum: 0,
      gold: 0,
      silver: 0,
      oldPlatinum: 0,
      oldGold: 0,
      oldSilver: 0,
      synbioticBottle: 0,
      synbioticBlister: 0,
      voucher: 0,
      employeeDiscount: 0,
      silverBag: 0,
      blueBag: 0,
      brochure: 0,
      trifold: 0,
      flyers: 0,
      tumbler: 0,
      numberOfBottles: 0,
      numberOfBlisters: 0,
      releasedBottle: 0,
      releasedBlister: 0,
      toFollowBottle: 0,
      toFollowBlister: 0,
      amount: 0,
    },
  );

const abbreviateMemberType = (value: string) => {
  const normalized = value.trim().toUpperCase();

  switch (normalized) {
    case 'MOBILE STOCKIST':
      return 'MS';
    case 'CITY STOCKIST':
      return 'CS';
    case 'DISTRIBUTOR':
      return 'D';
    case 'CENTER':
      return 'CD';
    case 'NON-MEMBER':
      return 'NM';
    default: {
      const initials = normalized
        .split(/[\s-]+/)
        .filter((part) => part.length > 0)
        .map((part) => part[0])
        .join('');
      return initials || 'N/A';
    }
  }
};

const renderInventoryPrintHtml = (rows: InventoryReportRow[], dateRange: string) => {
  const sortedRows = sortInventoryRowsAscending(rows);
  const totals = sumInventoryRows(sortedRows);
  const bodyRows =
    sortedRows.length === 0
      ? `<tr><td colspan="28">No inventory results for selected range</td></tr>`
      : sortedRows
          .map(
            (row) => `
              <tr>
                <td>${escapeHtml(row.name)}</td>
                <td>${escapeHtml(row.ggTransNo)}</td>
                <td>${escapeHtml(row.pofNumber)}</td>
                <td>${row.platinum}</td>
                <td>${row.gold}</td>
                <td>${row.silver}</td>
                <td>${row.oldPlatinum}</td>
                <td>${row.oldGold}</td>
                <td>${row.oldSilver}</td>
                <td>${row.synbioticBottle}</td>
                <td>${row.synbioticBlister}</td>
                <td>${row.voucher}</td>
                <td>${row.employeeDiscount}</td>
                <td>${row.silverBag}</td>
                <td>${row.blueBag}</td>
                <td>${row.brochure}</td>
                <td>${row.trifold}</td>
                <td>${row.flyers}</td>
                <td>${row.tumbler}</td>
                <td>${row.numberOfBottles}</td>
                <td>${row.numberOfBlisters}</td>
                <td>${row.releasedBottle}</td>
                <td>${row.releasedBlister}</td>
                <td>${row.toFollowBottle}</td>
                <td>${row.toFollowBlister}</td>
                <td>${escapeHtml(formatAmount(row.amount))}</td>
                <td>${escapeHtml(row.modeOfPayment)}</td>
                <td>${escapeHtml(row.memberType)}</td>
              </tr>`,
          )
          .join('');

  return `
    <div class="card table-container tbl-di-container" id="cntnrDailyInventory">
      <div class="form-row form-header" style="justify-content: center;">
        <p></p>
        <span style="font-weight: bold;">Innovision Grand International</span>
        <p></p>
      </div>

      <div class="form-row form-header" style="justify-content: center;">
        <p></p>
        <span style="font-weight: bold;">Inventory Report</span>
        <p></p>
      </div>

      <div class="form-row form-header" style="justify-content: center;">
        <p></p>
        <span id="spnTransDate" style="font-weight: bold;">${escapeHtml(dateRange)}</span>
        <p></p>
      </div>

      <br />
      <table class="tbl-daily-inventory">
        <thead>
          <tr>
            <th rowspan="2">NAME</th>
            <th rowspan="2">GG TRANS NO.</th>
            <th rowspan="2">POF NUMBER</th>
            <th colspan="6">PACKAGE TYPE</th>
            <th colspan="4">RETAIL</th>
            <th colspan="6">OTHERS</th>
            <th rowspan="2">NUMBER OF BOTTLES</th>
            <th rowspan="2">NUMBER OF BLISTERS</th>
            <th rowspan="2">RELEASED (BOTTLE)</th>
            <th rowspan="2">RELEASED (BLISTER)</th>
            <th rowspan="2">TO FOLLOW (BOTTLE)</th>
            <th rowspan="2">TO FOLLOW (BLISTER)</th>
            <th rowspan="2">AMOUNT</th>
            <th rowspan="2">MODE OF PAYMENT</th>
            <th rowspan="2">MEMBER TYPE</th>
          </tr>
          <tr>
            <th>PLATINUM</th>
            <th>GOLD</th>
            <th>SILVER</th>
            <th>OLD PLATINUM</th>
            <th>OLD GOLD</th>
            <th>OLD SILVER</th>
            <th>SYNBIOTIC+ BOTTLE</th>
            <th>SYNBIOTIC+ BLISTER</th>
            <th>VOUCHER</th>
            <th>EMPLOYEE DISCOUNT</th>
            <th>SILVER BAG</th>
            <th>BLUE BAG</th>
            <th>BROCHURE</th>
            <th>TRIFOLD</th>
            <th>FLYERS</th>
            <th>TUMBLER</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRows}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="3"><strong>TOTAL</strong></td>
            <td>${totals.platinum}</td>
            <td>${totals.gold}</td>
            <td>${totals.silver}</td>
            <td>${totals.oldPlatinum}</td>
            <td>${totals.oldGold}</td>
            <td>${totals.oldSilver}</td>
            <td>${totals.synbioticBottle}</td>
            <td>${totals.synbioticBlister}</td>
            <td>${totals.voucher}</td>
            <td>${totals.employeeDiscount}</td>
            <td>${totals.silverBag}</td>
            <td>${totals.blueBag}</td>
            <td>${totals.brochure}</td>
            <td>${totals.trifold}</td>
            <td>${totals.flyers}</td>
            <td>${totals.tumbler}</td>
            <td>${totals.numberOfBottles}</td>
            <td>${totals.numberOfBlisters}</td>
            <td>${totals.releasedBottle}</td>
            <td>${totals.releasedBlister}</td>
            <td>${totals.toFollowBottle}</td>
            <td>${totals.toFollowBlister}</td>
            <td>${escapeHtml(formatAmount(totals.amount))}</td>
            <td></td>
            <td></td>
          </tr>
        </tfoot>
      </table>

      <br />
      <div class="form-row" style="justify-content: space-around;">
        <p>Prepared By:<br /><span id="txtPreparedBy" style="font-weight: bold;">Alaiza Jane Emoylan</span><br />CSR</p>
        <p>Prepared By:<br /><span id="txtPreparedBy" style="font-weight: bold;">Angelique Blythe Mabul</span><br />CSR</p>
        <p>Prepared By:<br /><span id="txtPreparedBy" style="font-weight: bold;">Mary Grace Damasin</span><br />CSR</p>
        <p>Checked By:<br /><span id="txtCheckedBy" style="font-weight: bold;">Carlie Jean Gitacay</span><br />Accounting Staff</p>
      </div>
    </div>
  `;
};

const mapApiRowToReportRow = (
  row: DailyInventoryApiRow,
  index: number,
  catalog: SkuCatalog = defaultSkuCatalog,
): InventoryReportRow => {
  const upperPackageType = row.package_type.toUpperCase();
  const normalizedPackageType = normalizeDailySalesPackageType(row.package_type, catalog);
  // SKUs added in SKU Management have no column of their own; count their stock in the SynBIOTIC+ columns.
  const customProduct =
    normalizedPackageType && catalog.byType[normalizedPackageType] && !catalog.byType[normalizedPackageType].isBuiltin
      ? getDailySalesPackageConfig(normalizedPackageType, catalog)
      : null;
  const isBlister =
    normalizedPackageType === 'BLISTER' ||
    normalizedPackageType === 'SILVER_RETAIL_BLISTER' ||
    normalizedPackageType === 'GOLD_RETAIL_BLISTER' ||
    normalizedPackageType === 'PLATINUM_RETAIL_BLISTER' ||
    (customProduct?.bundledBlisterCount ?? 0) > 0;
  const isRetail =
    normalizedPackageType === 'RETAIL' ||
    normalizedPackageType === 'RETAIL_MM' ||
    normalizedPackageType === 'SILVER_RETAIL_BOTTLE' ||
    normalizedPackageType === 'GOLD_RETAIL_BOTTLE' ||
    normalizedPackageType === 'PLATINUM_RETAIL_BOTTLE' ||
    (customProduct?.bottleCount ?? 0) > 0;
  const upperBagType = (row.bag_type ?? '').toUpperCase();
  const upperMarketingTool = (row.marketing_tool ?? '').toUpperCase();
  // Stored sales is real cash (after member + voucher discounts), even when 0; list price only if missing.
  const amountMultiplier =
    row.sales != null
      ? 0
      : normalizedPackageType
        ? getDailySalesPackagePrice(normalizedPackageType, catalog)
        : 0;
  const totalQuantity = row.quantity ?? 0;
  const totalBottles = row.bottle_count ?? 0;
  const totalBlisters = row.blister_count ?? 0;
  const bagQuantity = row.bag_quantity ?? 0;
  const marketingQuantity = row.marketing_quantity ?? 0;

  return {
    id: `api-${index}-${upperPackageType}`,
    date: row.trans_date ?? '',
    name: formatMemberName(row.member_name) || 'N/A',
    ggTransNo: formatZeroOne(row.username) || '-',
    memberType: abbreviateMemberType(row.member_type) || 'N/A',
    pofNumber: formatPofNumber(row.pof_number) || '-',
    platinum:
      normalizedPackageType === 'PLATINUM' || normalizedPackageType === 'CD_PLATINUM'
        ? totalQuantity
        : 0,
    gold:
      normalizedPackageType === 'GOLD' || normalizedPackageType === 'CD_GOLD'
        ? totalQuantity
        : 0,
    silver:
      normalizedPackageType === 'SILVER' || normalizedPackageType === 'CD_SILVER'
        ? totalQuantity
        : 0,
    oldPlatinum: normalizedPackageType === 'OLD_PLATINUM' ? totalQuantity : 0,
    oldGold: normalizedPackageType === 'OLD_GOLD' ? totalQuantity : 0,
    oldSilver: normalizedPackageType === 'OLD_SILVER' ? totalQuantity : 0,
    synbioticBottle: isRetail ? totalBottles : 0,
    synbioticBlister: isBlister ? totalBlisters : 0,
    voucher: 0,
    employeeDiscount: 0,
    silverBag: upperBagType.includes('SILVER_BAG') || upperBagType.includes('SILVER BAG') ? bagQuantity : 0,
    blueBag: upperBagType.includes('BLUE_BAG') || upperBagType.includes('BLUE BAG') ? bagQuantity : 0,
    brochure: upperMarketingTool.includes('BROCHURE') ? marketingQuantity : 0,
    trifold: upperMarketingTool.includes('TRIFOLD') ? marketingQuantity : 0,
    flyers: upperMarketingTool.includes('FLYERS') ? marketingQuantity : 0,
    tumbler: upperMarketingTool.includes('TUMBLER') ? marketingQuantity : 0,
    numberOfBottles: totalBottles,
    numberOfBlisters: totalBlisters,
    releasedBottle: row.released_count ?? 0,
    releasedBlister: row.released_blpk_count ?? 0,
    toFollowBottle: row.to_follow_count ?? 0,
    toFollowBlister: row.to_follow_blpk_count ?? 0,
    amount: row.sales != null ? Number(row.sales) : totalQuantity * amountMultiplier,
    modeOfPayment: formatModeOfPayment(
      row.mode_of_payment,
      row.mode_of_payment_two,
      row.mode_of_payment_three,
    ),
  };
};

const formatDateDMYY = (value: string) => {
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
};

// Column order shared by the header, rows and totals: [key, label].
const COUNT_COLUMNS: Array<[keyof ReturnType<typeof sumInventoryRows>, string]> = [
  ['platinum', 'Platinum'],
  ['gold', 'Gold'],
  ['silver', 'Silver'],
  ['oldPlatinum', 'Old platinum'],
  ['oldGold', 'Old gold'],
  ['oldSilver', 'Old silver'],
  ['synbioticBottle', 'SynBIOTIC+ bottle'],
  ['synbioticBlister', 'SynBIOTIC+ blister'],
  ['voucher', 'Voucher'],
  ['employeeDiscount', 'Employee discount'],
  ['silverBag', 'Silver bag'],
  ['blueBag', 'Blue bag'],
  ['brochure', 'Brochure'],
  ['trifold', 'Trifold'],
  ['flyers', 'Flyers'],
  ['tumbler', 'Tumbler'],
];
const MOVEMENT_COLUMNS: Array<[keyof ReturnType<typeof sumInventoryRows>, string]> = [
  ['numberOfBottles', 'Bottles'],
  ['numberOfBlisters', 'Blisters'],
  ['releasedBottle', 'Released (bottle)'],
  ['releasedBlister', 'Released (blister)'],
  ['toFollowBottle', 'To follow (bottle)'],
  ['toFollowBlister', 'To follow (blister)'],
];

const th = 'whitespace-nowrap px-3 py-2.5 font-medium';
const numTh = `${th} text-right`;
const td = 'whitespace-nowrap px-3 py-2';
const numTd = `${td} text-right tabular-nums`;

export function InventoryReportTab() {
  const { catalog } = useSkuCatalog();
  const [pendingFromDate, setPendingFromDate] = useState(reportToday);
  const [pendingToDate, setPendingToDate] = useState(reportToday);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [rows, setRows] = useState<InventoryReportRow[]>([]);
  const [displayDateRange, setDisplayDateRange] = useState(
    `${formatDateDMYY(reportToday)} To ${formatDateDMYY(reportToday)}`
  );

  const loadInventory = async (from: string, to: string) => {
    const response = await fetch(
      `/api/reports/daily-inventory?dateFrom=${encodeURIComponent(from)}&dateTo=${encodeURIComponent(to)}`
    );
    const payload = (await response.json()) as DailyInventoryApiResponse;

    if (!response.ok || !payload.success) {
      throw new Error(payload.message ?? 'Request failed');
    }

    return (payload.rows ?? []).map((row, index) => mapApiRowToReportRow(row, index, catalog));
  };

  const showResult = (load: Promise<InventoryReportRow[]>) =>
    load
      .then(setRows)
      .catch(() => {
        setRows([]);
        setErrorMessage('Failed to load inventory report.');
      })
      .finally(() => setIsLoading(false));

  // Open on today's movements. Loading starts true, so the effect only sets state from the fetch callbacks.
  useEffect(() => {
    void showResult(loadInventory(reportToday, reportToday));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onGenerate = () => {
    if (!pendingFromDate || !pendingToDate || pendingFromDate > pendingToDate) {
      notifyError(CircleAlert, 'Pick a From date on or before the To date.');
      return;
    }

    setDisplayDateRange(`${formatDateDMYY(pendingFromDate)} To ${formatDateDMYY(pendingToDate)}`);
    setIsLoading(true);
    setErrorMessage('');
    void showResult(loadInventory(pendingFromDate, pendingToDate));
  };

  const onPrint = () => {
    const printHtml = renderInventoryPrintHtml(rows, displayDateRange);
    openPrintWindow('Inventory Report', printHtml);
  };

  const visibleRows = useMemo(() => {
    const search = searchQuery.trim().toLowerCase();
    const sorted = sortInventoryRowsAscending(rows);
    if (!search) return sorted;
    return sorted.filter((row) =>
      [row.name, row.ggTransNo, row.pofNumber, row.modeOfPayment, row.memberType]
        .join(' ')
        .toLowerCase()
        .includes(search),
    );
  }, [rows, searchQuery]);
  const totals = sumInventoryRows(visibleRows);
  const rangeText = displayDateRange.replace(' To ', ' to ');

  return (
    <section id="inventory-report" className="w-full min-w-0 space-y-6">
      <FilterBar>
        <FilterField label="From" htmlFor="transDateFrom" className="max-w-52">
          <DatePicker id="transDateFrom" value={pendingFromDate} onChange={setPendingFromDate} placeholder="From" />
        </FilterField>
        <FilterField label="To" htmlFor="transDateTo" className="max-w-52">
          <DatePicker id="transDateTo" value={pendingToDate} onChange={setPendingToDate} placeholder="To" />
        </FilterField>
        <Button id="generateDailyInventory" onClick={onGenerate} disabled={isLoading}>
          <TextMorph>{isLoading ? 'Generating' : 'Generate report'}</TextMorph>
        </Button>
        <FilterField label="Search" htmlFor="tblDailyInventorySearch" className="[&_label]:sr-only">
          <SearchField
            id="tblDailyInventorySearch"
            label="Search"
            value={searchQuery}
            onValueChange={setSearchQuery}
            placeholder="Name, POF, trans no."
          />
        </FilterField>
      </FilterBar>

      {errorMessage ? (
        <Alert tone="danger" title="Could not load the inventory report">
          {errorMessage} Check the dates and generate the report again.
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label="Bottles out" value={totals.numberOfBottles} context={`${totals.releasedBottle.toLocaleString('en-PH')} released`} />
        <KpiCard label="Blisters out" value={totals.numberOfBlisters} context={`${totals.releasedBlister.toLocaleString('en-PH')} released`} />
        <KpiCard
          label="To follow"
          value={totals.toFollowBottle + totals.toFollowBlister}
          context={`${totals.toFollowBottle.toLocaleString('en-PH')} bottles, ${totals.toFollowBlister.toLocaleString('en-PH')} blisters`}
        />
        <KpiCard label="Amount" value={totals.amount} prefix="₱" decimals={2} context={rangeText} />
      </div>

      <DataPanel
        title="Inventory report"
        description={`${visibleRows.length.toLocaleString('en-PH')} line${visibleRows.length === 1 ? '' : 's'} · ${rangeText}`}
        actions={
          <Button id="printDailyInventory" data-print-exclude="true" variant="outline" onClick={onPrint}>
            <Printer />
            Print
          </Button>
        }
      >
        <span id="spnTransDate" className="sr-only">{displayDateRange}</span>
        {isLoading ? (
          <div className="p-5">
            <Skeleton lines={5} label="Loading inventory report" />
          </div>
        ) : visibleRows.length === 0 ? (
          <EmptyState
            icon={<PackageSearch size={24} />}
            title={searchQuery && rows.length > 0 ? 'No lines match your search' : 'No inventory movement in this range'}
            description={
              searchQuery && rows.length > 0
                ? 'Try a shorter search or clear it.'
                : 'Pick a wider From and To range, then generate the report.'
            }
            action={
              searchQuery && rows.length > 0 ? (
                <Button variant="outline" onClick={() => setSearchQuery('')}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div id="cntnrDailyInventory" className="app-table-scroll w-full">
            <table id="tblDailyInventory" className="min-w-[2400px] text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th rowSpan={2} className={th}>Name</th>
                  <th rowSpan={2} className={th}>GG trans no.</th>
                  <th rowSpan={2} className={th}>POF number</th>
                  <th colSpan={6} className={`${th} border-l border-border text-center`}>Package type</th>
                  <th colSpan={4} className={`${th} border-l border-border text-center`}>Retail</th>
                  <th colSpan={6} className={`${th} border-l border-border text-center`}>Others</th>
                  {MOVEMENT_COLUMNS.map(([key, label]) => (
                    <th key={key} rowSpan={2} className={numTh}>{label}</th>
                  ))}
                  <th rowSpan={2} className={numTh}>Amount</th>
                  <th rowSpan={2} className={th}>Payment</th>
                  <th rowSpan={2} className={th}>Member type</th>
                </tr>
                <tr className="border-t border-border">
                  {COUNT_COLUMNS.map(([key, label]) => (
                    <th key={key} className={numTh}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.id} className="border-t border-border transition-colors hover:bg-muted/40">
                    <td className={td}>{row.name}</td>
                    <td className={`${td} text-muted-foreground`}>{row.ggTransNo}</td>
                    <td className={`${td} font-medium tabular-nums`}>{row.pofNumber}</td>
                    {COUNT_COLUMNS.map(([key]) => (
                      <td key={key} className={`${numTd} ${row[key] === 0 ? 'text-muted-foreground' : ''}`}>{row[key]}</td>
                    ))}
                    {MOVEMENT_COLUMNS.map(([key]) => (
                      <td key={key} className={numTd}>{row[key]}</td>
                    ))}
                    <td className={numTd}>{formatPeso(row.amount)}</td>
                    <td className={td}>{row.modeOfPayment}</td>
                    <td className={td}>{row.memberType}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-border bg-muted/50 font-medium">
                <tr>
                  <td colSpan={3} className={td}>Total</td>
                  {[...COUNT_COLUMNS, ...MOVEMENT_COLUMNS].map(([key]) => (
                    <td key={key} className={numTd}>{totals[key]}</td>
                  ))}
                  <td className={numTd}>{formatPeso(totals.amount)}</td>
                  <td className={td} />
                  <td className={td} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </DataPanel>
    </section>
  );
}
