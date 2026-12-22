"use client";

import { useEffect, useMemo, useState } from "react";

import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CircleCheck,
  Clock,
  Download,
  MoreHorizontal,
  ReceiptText,
  Search,
} from "lucide-react";

import { Alert } from "@/components/arc/alert/alert";
import { BarChart } from "@/components/arc/bar-chart/bar-chart";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { EditSaleLineSheet, type SaleLineQuickFields } from "@/components/daily-sales/EditSaleLineSheet";
import { DataPanel } from "@/components/layout/DataPanel";
import { FilterBar, FilterField } from "@/components/layout/FilterBar";
import { KpiCard } from "@/components/layout/KpiCard";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataPagination } from "@/components/ui/data-pagination";
import { DatePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMemberName, formatPaymentMode, formatPofNumber, formatZeroOne } from "@/lib/dailySalesDisplay";
import { notify, notifySuccess } from "@/lib/notify";
import { cn } from "@/lib/utils";
import type { PaymentMode, RecentSale, RecentSalePayment } from "@/types/dailySales";

const paymentModes: PaymentMode[] = [
  "ALL",
  "CASH",
  "BANK",
  "MAYA(IGI)",
  "MAYA(ATC)",
  "SBCOLLECT(IGI)",
  "SBCOLLECT(ATC)",
  "MAYALINK(IGI)",
  "MAYALINK(ATC)",
  "EWALLET",
  "CHEQUE",
  "EPOINTS",
  "CONSIGNMENT",
  "AR(CSA)",
];

const validPaymentModes: Array<RecentSale["paymentMode"]> = [
  "CASH",
  "BANK",
  "MAYA(IGI)",
  "MAYA(ATC)",
  "SBCOLLECT(IGI)",
  "SBCOLLECT(ATC)",
  "MAYALINK(IGI)",
  "MAYALINK(ATC)",
  "EWALLET",
  "CHEQUE",
  "EPOINTS",
  "CONSIGNMENT",
  "AR(CSA)",
  "AR(LEADERSUPPORT)",
];

function normalizePaymentMode(value: string | null): RecentSale["paymentMode"] {
  if (!value) return "CASH";
  if (validPaymentModes.includes(value as RecentSale["paymentMode"])) {
    return value as RecentSale["paymentMode"];
  }
  return "CASH";
}

type ApiRow = {
  daily_sales_id: number | string | null;
  trans_date: string | null;
  pof_number: string | null;
  member_name: string | null;
  username: string | null;
  package_type: string | null;
  bottle_count: number;
  blister_count: number;
  sales: number;
  mode_of_payment: string | null;
  reference_number: string | null;
  mode_of_payment_two: string | null;
  reference_number_two: string | null;
  mode_of_payment_three: string | null;
  reference_number_three: string | null;
  is_new_member: boolean;
  to_follow_count: number;
  to_follow_blpk_count: number;
  remarks: string | null;
};

type DashboardRow = RecentSale & { isNewMember: boolean };

const hasMode = (mode: string | null) => Boolean(mode?.trim()) && mode?.trim().toUpperCase() !== "N/A";

// Payments on a sale line: slot 1 always, slots 2 and 3 only when a mode was encoded for them.
function toPayments(row: ApiRow): RecentSalePayment[] {
  const payments: RecentSalePayment[] = [
    { slot: 1, mode: row.mode_of_payment?.trim() || "CASH", reference: row.reference_number ?? "" },
  ];
  if (hasMode(row.mode_of_payment_two)) {
    payments.push({ slot: 2, mode: row.mode_of_payment_two!.trim(), reference: row.reference_number_two ?? "" });
  }
  if (hasMode(row.mode_of_payment_three)) {
    payments.push({ slot: 3, mode: row.mode_of_payment_three!.trim(), reference: row.reference_number_three ?? "" });
  }
  return payments;
}

const toRow = (row: ApiRow, index: number): DashboardRow => ({
  id: String(row.daily_sales_id ?? `daily-sales-${index + 1}`),
  pofNumber: formatPofNumber(row.pof_number),
  ggTransNo: formatZeroOne(row.username),
  date: row.trans_date ?? "",
  memberName: formatMemberName(row.member_name),
  zeroOne: formatZeroOne(row.username),
  packageType: row.package_type ?? "",
  bottles: row.bottle_count ?? 0,
  blisters: row.blister_count ?? 0,
  sales: row.sales ?? 0,
  paymentMode: normalizePaymentMode(row.mode_of_payment),
  // A line with bottles or blister packs still owed to the buyer is "To Follow".
  status: (row.to_follow_count ?? 0) + (row.to_follow_blpk_count ?? 0) > 0 ? "To Follow" : "Released",
  remarks: row.remarks ?? "",
  payments: toPayments(row),
  isNewMember: Boolean(row.is_new_member),
});

async function fetchLines(dateFrom: string, dateTo: string, mode: PaymentMode, signal: AbortSignal) {
  const params = new URLSearchParams({ dateFrom, dateTo, modeOfPayment: mode });
  const response = await fetch(`/api/daily-sales/today?${params.toString()}`, { signal });
  const payload = (await response.json()) as { success: boolean; rows?: ApiRow[]; message?: string };
  if (!response.ok || !payload.success || !payload.rows) {
    throw new Error(payload.message ?? "Failed to load daily sales.");
  }
  return payload.rows.map(toRow);
}

const sortRecentSalesAscending = (input: DashboardRow[]) =>
  [...input].sort(
    (left, right) =>
      left.pofNumber.localeCompare(right.pofNumber) ||
      left.date.localeCompare(right.date) ||
      left.memberName.localeCompare(right.memberName),
  );

const formatReferences = (row: RecentSale) =>
  (row.payments ?? [])
    .filter((payment) => payment.reference)
    .map((payment) =>
      (row.payments?.length ?? 0) > 1 ? `${formatPaymentMode(payment.mode)}: ${payment.reference}` : payment.reference,
    )
    .join(" / ");

const formatPhp = (value: number) =>
  `₱${value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatPhpWhole = (value: number) => `₱${Math.round(value).toLocaleString("en-PH")}`;
const isoDate = (date: Date) => format(date, "yyyy-MM-dd");
const shiftDate = (iso: string, days: number) => isoDate(addDays(parseISO(iso), days));
const displayDate = (iso: string) => (iso ? format(parseISO(iso), "MMM d, yyyy") : "");

type SaleGroup = { lines: DashboardRow[]; sales: number };
type SortKey = "pof" | "date" | "member" | "sales";

const groupKey = (row: RecentSale) => `${row.pofNumber}|${row.date}|${row.memberName}`;

// One group per POF: lines that share POF number, date and member, in the order they arrive.
function groupByPof(rows: DashboardRow[]): SaleGroup[] {
  const groups = new Map<string, SaleGroup>();
  for (const row of rows) {
    const key = groupKey(row);
    const group = groups.get(key) ?? { lines: [], sales: 0 };
    group.lines.push(row);
    group.sales += row.sales;
    groups.set(key, group);
  }
  return [...groups.values()];
}

// The five KPI figures for a set of lines. Orders are POFs; new members are counted once each.
function summarize(rows: DashboardRow[]) {
  return {
    sales: rows.reduce((sum, row) => sum + row.sales, 0),
    orders: new Set(rows.map(groupKey)).size,
    newMembers: new Set(rows.filter((row) => row.isNewMember).map((row) => row.memberName)).size,
    bottles: rows.reduce((sum, row) => sum + row.bottles, 0),
    blisters: rows.reduce((sum, row) => sum + row.blisters, 0),
  };
}

const percentChange = (current: number, previous: number) => {
  if (previous <= 0) return undefined;
  const change = Math.round(((current - previous) / previous) * 100);
  return `${change > 0 ? "+" : ""}${change}%`;
};

const groupSorters: Record<SortKey, (left: SaleGroup, right: SaleGroup) => number> = {
  pof: (left, right) => left.lines[0].pofNumber.localeCompare(right.lines[0].pofNumber),
  date: (left, right) => left.lines[0].date.localeCompare(right.lines[0].date),
  member: (left, right) => left.lines[0].memberName.localeCompare(right.lines[0].memberName),
  sales: (left, right) => left.sales - right.sales,
};

const TREND_DAYS = 14;

// Sticky cells need a solid fill; on hover it matches the row's own tint (muted at 50% over the card).
const headClass = "sticky top-0 z-20 bg-card shadow-[inset_0_-1px_0_var(--border)]";
const stickyCellClass =
  "sticky z-10 bg-card group-hover:bg-[color-mix(in_oklab,var(--muted)_50%,var(--card))]";

// Shown in a line whose value repeats the first line of its POF. An empty cell means no value.
const ditto = (
  <span className="text-muted-foreground" title="Same as the first line of this POF">
    <span aria-hidden>″</span>
    <span className="sr-only">Same as the first line of this POF</span>
  </span>
);

export function DashboardTab({
  onEditSale,
  reloadToken = 0,
  searchQuery,
  onSearchQueryChange,
}: {
  onEditSale?: (dailySalesId: string) => void;
  /** Change it to refetch with the current filters (the tab stays mounted while hidden). */
  reloadToken?: number;
  /** The table search, held by the page so other tabs can open the Dashboard on a member's sales. */
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
}) {
  // Local calendar date, not UTC, so early-morning shifts still open on their own day.
  const today = useMemo(() => isoDate(new Date()), []);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("ALL");
  const setSearchQuery = onSearchQueryChange;
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rows, setRows] = useState<DashboardRow[]>([]);
  // Days before the range: the previous period of the same length, and enough days for the 14-day chart.
  const [history, setHistory] = useState<DashboardRow[]>([]);
  // Quick edit panel: bottles, payment references and remarks of one sale line.
  // The row is kept after closing so the panel can slide out with its content.
  const [editRow, setEditRow] = useState<RecentSale | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const openQuickEdit = (row: RecentSale) => {
    setEditRow(row);
    setIsEditOpen(true);
  };

  const applySavedFields = (id: string, saved: SaleLineQuickFields) => {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              bottles: saved.bottles,
              remarks: saved.remarks,
              payments: row.payments?.map((payment) => ({
                ...payment,
                reference: saved.references[payment.slot] ?? "",
              })),
            }
          : row,
      ),
    );
  };

  // A range never runs backwards: moving one end past the other drags the other end along.
  const changeFrom = (value: string) => {
    if (!value) return;
    setFromDate(value);
    if (value > toDate) setToDate(value);
  };
  const changeTo = (value: string) => {
    if (!value) return;
    setToDate(value);
    if (value < fromDate) setFromDate(value);
  };

  const rangeDays = differenceInCalendarDays(parseISO(toDate), parseISO(fromDate)) + 1;
  const previousFrom = shiftDate(fromDate, -rangeDays);
  const historyFrom = [previousFrom, shiftDate(toDate, -(TREND_DAYS - 1))].sort()[0];

  // Delete one sale line. Reloading (not filtering local rows) keeps every total right.
  const [reloadKey, setReloadKey] = useState(0);
  const [deleteRow, setDeleteRow] = useState<RecentSale | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const confirmDelete = async () => {
    if (!deleteRow) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch("/api/daily-sales/remove-pof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dailySalesIds: [deleteRow.id] }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        message?: string;
        deletedCount?: number;
      };

      if (!response.ok || !payload.success) {
        throw new Error(payload.message ?? "Failed to delete sale.");
      }
      if (!payload.deletedCount) {
        throw new Error("This sale was already deleted. Refresh the list.");
      }

      setDeleteRow(null);
      notifySuccess(Check, "Sale line deleted");
      setReloadKey((key) => key + 1);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Failed to delete sale.");
    } finally {
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    async function loadDailySales() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const [current, before] = await Promise.all([
          fetchLines(fromDate, toDate, paymentMode, controller.signal),
          fetchLines(historyFrom, shiftDate(fromDate, -1), paymentMode, controller.signal),
        ]);
        setRows(current);
        setHistory(before);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setErrorMessage("Check your connection, then try again.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void loadDailySales();

    return () => {
      controller.abort();
    };
  }, [fromDate, toDate, historyFrom, paymentMode, reloadKey, reloadToken]);

  const filteredRows = useMemo(() => {
    const search = searchQuery.trim().toLowerCase();

    return sortRecentSalesAscending(
      rows.filter(
        (row) =>
          !search ||
          row.pofNumber.toLowerCase().includes(search) ||
          row.memberName.toLowerCase().includes(search) ||
          row.ggTransNo.toLowerCase().includes(search) ||
          formatPaymentMode(row.paymentMode).toLowerCase().includes(search) ||
          (row.remarks ?? "").toLowerCase().includes(search) ||
          formatReferences(row).toLowerCase().includes(search),
      ),
    );
  }, [rows, searchQuery]);

  const isSearching = searchQuery.trim() !== "";
  const current = useMemo(() => summarize(filteredRows), [filteredRows]);
  const previous = useMemo(
    () => summarize(history.filter((row) => row.date >= previousFrom)),
    [history, previousFrom],
  );
  // A change is only fair against the same filters, so a text search hides it.
  const change = (key: keyof typeof current) => (isSearching ? undefined : percentChange(current[key], previous[key]));
  const kpiContext = isSearching
    ? "Matching the search"
    : rangeDays === 1
      ? "vs previous day"
      : `vs previous ${rangeDays} days`;

  // Sales per day for the 14 days ending on the To date, from the range and the days before it.
  const trend = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const row of [...history, ...rows]) byDay.set(row.date, (byDay.get(row.date) ?? 0) + row.sales);
    return Array.from({ length: TREND_DAYS }, (_, index) => {
      const day = shiftDate(toDate, index - (TREND_DAYS - 1));
      const date = parseISO(day);
      return { key: day, label: format(date, "EEE, MMM d"), axisLabel: format(date, "d"), value: byDay.get(day) ?? 0 };
    });
  }, [history, rows, toDate]);
  const trendPeriod = `${format(parseISO(trend[0].key), "MMM d")} to ${displayDate(toDate)}`;
  const hasTrend = trend.some((day) => day.value > 0);

  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "pof", desc: false });
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const groups = useMemo(() => {
    const sorted = groupByPof(filteredRows).sort(groupSorters[sort.key]);
    return sort.desc ? sorted.reverse() : sorted;
  }, [filteredRows, sort]);
  const pageCount = Math.max(1, Math.ceil(groups.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageGroups = groups.slice((safePage - 1) * pageSize, safePage * pageSize);

  const sortHead = (key: SortKey, label: string, className?: string) => (
    <TableHead
      className={cn(headClass, className)}
      aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}
    >
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-sm font-medium"
        onClick={() => setSort((prev) => ({ key, desc: prev.key === key ? !prev.desc : false }))}
      >
        {label}
        {sort.key !== key ? (
          <ArrowUpDown className="size-3.5 text-muted-foreground" />
        ) : sort.desc ? (
          <ArrowDown className="size-3.5" />
        ) : (
          <ArrowUp className="size-3.5" />
        )}
      </button>
    </TableHead>
  );

  const onExportCsv = () => {
    const headers = [
      "POF Number",
      "Date",
      "Member Name",
      "Zero One",
      "Package",
      "Bottles",
      "Blisters",
      "Sales",
      "Mode of Payment",
      "Payment Reference",
      "Remarks",
      "Status",
    ];
    const toCsv = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const lines = [
      headers.map((header) => toCsv(header)).join(","),
      ...filteredRows.map((row) =>
        [
          row.pofNumber,
          row.date,
          row.memberName,
          row.zeroOne,
          row.packageType,
          row.bottles,
          row.blisters,
          row.sales,
          formatPaymentMode(row.paymentMode),
          formatReferences(row),
          row.remarks ?? "",
          row.status,
        ]
          .map((value) => toCsv(value))
          .join(","),
      ),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = "recent-sales.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(Download, `Exported ${filteredRows.length.toLocaleString()} sale lines`);
  };

  const rangeLabel = rangeDays === 1 ? displayDate(fromDate) : `${displayDate(fromDate)} to ${displayDate(toDate)}`;
  const tableStatus = isLoading
    ? "Loading sales"
    : `${groups.length.toLocaleString()} ${groups.length === 1 ? "POF" : "POFs"} · ${filteredRows.length.toLocaleString()} ${filteredRows.length === 1 ? "line" : "lines"}`;
  const isFirstLoad = isLoading && rows.length === 0;

  return (
    <section className="space-y-6">
      <FilterBar>
        <FilterField label="From" htmlFor="db-start-date">
          <DatePicker id="db-start-date" value={fromDate} onChange={changeFrom} placeholder="Start date" />
        </FilterField>
        <FilterField label="To" htmlFor="db-end-date">
          <DatePicker id="db-end-date" value={toDate} onChange={changeTo} placeholder="End date" />
        </FilterField>
        <FilterField label="Mode of payment" htmlFor="dbPaymentMode">
          <Select value={paymentMode} onValueChange={(value) => setPaymentMode(value as PaymentMode)}>
            <SelectTrigger id="dbPaymentMode" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {paymentModes.map((mode) => (
                <SelectItem key={mode} value={mode}>
                  {mode === "ALL" ? "All modes" : formatPaymentMode(mode)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>
        <FilterField label="Search" htmlFor="tblSalesTodaySearch" className="min-w-56 flex-[1.5]">
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="tblSalesTodaySearch"
              type="search"
              className="pl-9"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setPage(1);
              }}
              placeholder="POF, member, reference or remarks"
            />
          </div>
        </FilterField>
      </FilterBar>

      {errorMessage ? (
        <div className="space-y-2">
          <Alert tone="danger" title="Could not load daily sales">
            {errorMessage}
          </Alert>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <KpiCard
          className="col-span-2 lg:col-span-1"
          label="Total sales"
          value={current.sales}
          prefix="₱"
          decimals={2}
          change={change("sales")}
          context={kpiContext}
        />
        <KpiCard label="Total orders" value={current.orders} change={change("orders")} context={kpiContext} />
        <KpiCard label="New members" value={current.newMembers} change={change("newMembers")} context={kpiContext} />
        <KpiCard label="Bottles sold" value={current.bottles} change={change("bottles")} context={kpiContext} />
        <KpiCard label="Blister packs sold" value={current.blisters} change={change("blisters")} context={kpiContext} />
      </div>

      {hasTrend ? (
        <DataPanel title="Sales per day">
          <div className="px-5 py-4">
            <BarChart
              data={trend}
              label={paymentMode === "ALL" ? "Daily sales" : `Daily sales, ${formatPaymentMode(paymentMode)}`}
              period={trendPeriod}
              valueLabel="Sales"
              formatValue={formatPhpWhole}
            />
          </div>
        </DataPanel>
      ) : null}

      <DataPanel
        title="Recent sales"
        description={rangeLabel}
        actions={
          <>
            <TextShimmer active={isLoading} className="text-sm text-muted-foreground tabular-nums">
              {tableStatus}
            </TextShimmer>
            <Button size="sm" variant="outline" onClick={onExportCsv} disabled={filteredRows.length === 0}>
              <Download />
              Export CSV
            </Button>
          </>
        }
        footer={
          groups.length > 10 ? (
            <div className="flex flex-wrap items-center gap-3">
              <Select
                value={String(pageSize)}
                onValueChange={(value) => {
                  setPageSize(Number(value));
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="POFs per page" className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[10, 20, 50].map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size} per page
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <DataPagination
                className="flex-1"
                page={safePage}
                pageCount={pageCount}
                onPageChange={setPage}
                totalItems={groups.length}
                pageSize={pageSize}
                currentRangeCount={pageGroups.length}
                itemLabel="POFs"
              />
            </div>
          ) : undefined
        }
      >
        {/* Skeleton only for a first load; a refetch keeps the table (and its place) and dims it. */}
        {isFirstLoad ? (
          <div className="p-5">
            <Skeleton lines={6} label="Loading sales" />
          </div>
        ) : filteredRows.length === 0 ? (
          <EmptyState
            icon={isSearching ? <Search size={24} /> : <ReceiptText size={24} />}
            title={isSearching ? "No matching sales" : "No sales in this range"}
            description={
              isSearching
                ? "Nothing in this range matches the search. Try a shorter search or clear it."
                : "No sale lines were encoded for these dates and mode of payment."
            }
            action={
              isSearching ? (
                <>
                  {rangeDays < 30 ? (
                    // A member opened from the Users tab may not have bought today: widen before giving up.
                    <Button variant="outline" onClick={() => setFromDate(shiftDate(toDate, -29))}>
                      Search the last 30 days
                    </Button>
                  ) : null}
                  <Button variant="ghost" onClick={() => setSearchQuery("")}>
                    Clear search
                  </Button>
                </>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => {
                    setFromDate(shiftDate(toDate, -6));
                    setPaymentMode("ALL");
                  }}
                >
                  Show the last 7 days
                </Button>
              )
            }
          />
        ) : (
          // Own scroll box (not <Table>, which scrolls sideways only) so the header can stay pinned.
          <div
            aria-busy={isLoading}
            className={cn(
              "max-h-[70vh] overflow-auto transition-opacity print:max-h-none print:overflow-visible",
              isLoading && "opacity-60",
            )}
          >
            <table className="w-full caption-bottom text-sm">
              <TableHeader>
                <TableRow>
                  {sortHead("pof", "POF number", "left-0 z-30 pl-5")}
                  {sortHead("date", "Date")}
                  {sortHead("member", "Member name")}
                  <TableHead className={headClass}>Zero one</TableHead>
                  <TableHead className={headClass}>Package</TableHead>
                  <TableHead className={cn(headClass, "text-right")}>Bottles</TableHead>
                  <TableHead className={cn(headClass, "text-right")}>Blisters</TableHead>
                  {sortHead("sales", "Sales", "text-right")}
                  <TableHead className={headClass}>Mode of payment</TableHead>
                  <TableHead className={headClass}>Payment reference</TableHead>
                  <TableHead className={cn(headClass, "min-w-64")}>Remarks</TableHead>
                  <TableHead className={headClass}>Status</TableHead>
                  <TableHead className={cn(headClass, "right-0 z-30")}>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageGroups.map((group) =>
                  group.lines.map((row, lineIndex) => {
                    const first = group.lines[0];
                    const isFirst = lineIndex === 0;
                    const canEdit = /^\d+$/.test(row.id);
                    const sameMode = !isFirst && row.paymentMode === first.paymentMode;
                    const sameReference =
                      !isFirst && formatReferences(row) !== "" && formatReferences(row) === formatReferences(first);
                    const sameRemarks = !isFirst && Boolean(row.remarks) && row.remarks === first.remarks;

                    return (
                      <TableRow
                        key={row.id}
                        // No fade: the pinned cells tint instantly, so a fading row would lag behind them.
                        className={cn("group transition-none", lineIndex < group.lines.length - 1 && "border-0")}
                      >
                        <TableCell className={cn(stickyCellClass, "left-0 pl-5")}>
                          {isFirst ? (
                            <>
                              {canEdit ? (
                                // The POF number opens the quick edit panel for its first line.
                                <button
                                  type="button"
                                  className="rounded-sm font-medium underline-offset-4 hover:underline"
                                  onClick={() => openQuickEdit(row)}
                                >
                                  {row.pofNumber}
                                </button>
                              ) : (
                                <div className="font-medium">{row.pofNumber}</div>
                              )}
                              {group.lines.length > 1 ? (
                                <div className="text-xs text-muted-foreground tabular-nums">
                                  {group.lines.length} lines · {formatPhp(group.sales)}
                                </div>
                              ) : null}
                            </>
                          ) : (
                            <span className="sr-only">{row.pofNumber}</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {isFirst ? displayDate(row.date) : null}
                        </TableCell>
                        <TableCell>
                          {isFirst ? (
                            <span className="inline-flex items-center gap-2">
                              {row.memberName}
                              {row.isNewMember ? <Badge variant="neutral">New</Badge> : null}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className={row.zeroOne === row.memberName ? "text-muted-foreground" : undefined}>
                          {isFirst ? row.zeroOne : null}
                        </TableCell>
                        <TableCell>{row.packageType}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.bottles}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.blisters}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{formatPhp(row.sales)}</TableCell>
                        <TableCell>{sameMode ? ditto : formatPaymentMode(row.paymentMode)}</TableCell>
                        <TableCell>
                          {sameReference ? (
                            ditto
                          ) : (
                            <div className="flex flex-col gap-1">
                              {(row.payments ?? []).map((payment) => (
                                <span key={payment.slot}>
                                  {(row.payments?.length ?? 0) > 1 ? (
                                    <span className="text-muted-foreground">{formatPaymentMode(payment.mode)}: </span>
                                  ) : null}
                                  {payment.reference}
                                </span>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="max-w-80 whitespace-normal break-words">
                          {sameRemarks ? ditto : row.remarks}
                        </TableCell>
                        <TableCell>
                          <Badge variant={row.status === "Released" ? "success" : "warning"}>
                            {row.status === "Released" ? <CircleCheck /> : <Clock />}
                            {row.status === "Released" ? "Released" : "To follow"}
                          </Badge>
                        </TableCell>
                        <TableCell className={cn(stickyCellClass, "right-0 py-1")}>
                          {canEdit ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Actions for POF ${row.pofNumber}, ${row.packageType}`}
                                >
                                  <MoreHorizontal />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => openQuickEdit(row)}>Edit</DropdownMenuItem>
                                {onEditSale ? (
                                  <DropdownMenuItem onSelect={() => onEditSale(row.id)}>Edit all fields</DropdownMenuItem>
                                ) : null}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  variant="destructive"
                                  onSelect={() => {
                                    setDeleteError(null);
                                    setDeleteRow(row);
                                  }}
                                >
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    );
                  }),
                )}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={5} className="pl-5">
                    Total · {groups.length.toLocaleString()} {groups.length === 1 ? "POF" : "POFs"},{" "}
                    {filteredRows.length.toLocaleString()} {filteredRows.length === 1 ? "line" : "lines"}
                    {isSearching ? " (matching)" : ""}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{current.bottles.toLocaleString()}</TableCell>
                  <TableCell className="text-right tabular-nums">{current.blisters.toLocaleString()}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPhp(current.sales)}</TableCell>
                  <TableCell colSpan={5} />
                </TableRow>
              </TableFooter>
            </table>
          </div>
        )}
      </DataPanel>

      <EditSaleLineSheet
        row={editRow}
        open={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSaved={applySavedFields}
        onEditAllFields={onEditSale}
      />

      <ConfirmDeleteDialog
        isOpen={deleteRow !== null}
        title="Delete sale"
        isDeleting={isDeleting}
        error={deleteError}
        onClose={() => setDeleteRow(null)}
        onConfirm={() => void confirmDelete()}
      >
        <div className="font-medium">POF {deleteRow?.pofNumber}</div>
        <div className="text-muted-foreground">
          {deleteRow?.memberName} · {deleteRow?.packageType} · {formatPhp(deleteRow?.sales ?? 0)}
        </div>
        <p className="mt-2 text-muted-foreground">Only this line is deleted. Other lines on the same POF stay.</p>
      </ConfirmDeleteDialog>
    </section>
  );
}
