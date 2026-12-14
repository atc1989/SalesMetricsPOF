"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ArrowDown, ArrowUp, ArrowUpDown, Check, CircleCheck, Clock, MoreHorizontal, Search } from "lucide-react";

import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DataPagination } from "@/components/ui/data-pagination";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMemberName, formatPaymentMode, formatPofNumber, formatZeroOne } from "@/lib/dailySalesDisplay";
import { notifySuccess } from "@/lib/notify";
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

const sortRecentSalesAscending = (input: RecentSale[]) =>
  [...input].sort(
    (left, right) =>
      left.pofNumber.localeCompare(right.pofNumber) ||
      left.date.localeCompare(right.date) ||
      left.memberName.localeCompare(right.memberName),
  );

const hasMode = (mode: string | null) => Boolean(mode?.trim()) && mode?.trim().toUpperCase() !== "N/A";

// Payments on a sale line: slot 1 always, slots 2 and 3 only when a mode was encoded for them.
function toPayments(row: {
  mode_of_payment: string | null;
  reference_number: string | null;
  mode_of_payment_two: string | null;
  reference_number_two: string | null;
  mode_of_payment_three: string | null;
  reference_number_three: string | null;
}): RecentSalePayment[] {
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

const formatReferences = (row: RecentSale) =>
  (row.payments ?? [])
    .filter((payment) => payment.reference)
    .map((payment) =>
      (row.payments?.length ?? 0) > 1 ? `${formatPaymentMode(payment.mode)}: ${payment.reference}` : payment.reference,
    )
    .join(" / ");

const formatPhp = (value: number) =>
  `PHP ${value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type SaleGroup = { lines: RecentSale[]; sales: number };
type SortKey = "pof" | "date" | "member" | "sales";

// One group per POF: lines that share POF number, date and member, in the order they arrive.
function groupByPof(rows: RecentSale[]): SaleGroup[] {
  const groups = new Map<string, SaleGroup>();
  for (const row of rows) {
    const key = `${row.pofNumber}|${row.date}|${row.memberName}`;
    const group = groups.get(key) ?? { lines: [], sales: 0 };
    group.lines.push(row);
    group.sales += row.sales;
    groups.set(key, group);
  }
  return [...groups.values()];
}

const groupSorters: Record<SortKey, (left: SaleGroup, right: SaleGroup) => number> = {
  pof: (left, right) => left.lines[0].pofNumber.localeCompare(right.lines[0].pofNumber),
  date: (left, right) => left.lines[0].date.localeCompare(right.lines[0].date),
  member: (left, right) => left.lines[0].memberName.localeCompare(right.lines[0].memberName),
  sales: (left, right) => left.sales - right.sales,
};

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

export function DashboardTab({ onEditSale }: { onEditSale?: (dailySalesId: string) => void }) {
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [pendingFromDate, setPendingFromDate] = useState(today);
  const [pendingToDate, setPendingToDate] = useState(today);
  const [pendingPaymentMode, setPendingPaymentMode] = useState<PaymentMode>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rows, setRows] = useState<RecentSale[]>([]);
  // Inline remarks edit: changes only that sale line's remarks, nothing else on the POF.
  const [editingRemarks, setEditingRemarks] = useState<{ id: string; value: string } | null>(null);
  const [isSavingRemarks, setIsSavingRemarks] = useState(false);
  const [remarksError, setRemarksError] = useState<string | null>(null);

  // Inline bottles / payment reference edit: changes only that field of the sale line.
  const [editingField, setEditingField] = useState<
    { id: string; field: "bottles"; value: string } | { id: string; field: "reference"; slot: 1 | 2 | 3; value: string } | null
  >(null);
  const [isSavingField, setIsSavingField] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const startEditBottles = (row: RecentSale) => {
    setFieldError(null);
    setEditingField({ id: row.id, field: "bottles", value: String(row.bottles) });
  };

  const startEditReference = (row: RecentSale, payment: RecentSalePayment) => {
    setFieldError(null);
    setEditingField({ id: row.id, field: "reference", slot: payment.slot, value: payment.reference });
  };

  const saveField = async () => {
    if (!editingField) return;
    const edit = editingField;
    setIsSavingField(true);
    setFieldError(null);

    try {
      const response = await fetch("/api/daily-sales/modify-line", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailySalesId: edit.id,
          field: edit.field,
          slot: edit.field === "reference" ? edit.slot : undefined,
          value: edit.field === "bottles" ? edit.value.trim() : edit.value,
        }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        message?: string;
        row?: {
          bottle_count: number | null;
          reference_number: string | null;
          reference_number_two: string | null;
          reference_number_three: string | null;
        };
      };

      if (!response.ok || !payload.success || !payload.row) {
        throw new Error(payload.message ?? "Failed to save.");
      }

      const saved = payload.row;
      const references = {
        1: saved.reference_number,
        2: saved.reference_number_two,
        3: saved.reference_number_three,
      };
      setRows((prev) =>
        prev.map((row) =>
          row.id === edit.id
            ? {
                ...row,
                bottles: Number(saved.bottle_count) || 0,
                payments: row.payments?.map((payment) => ({
                  ...payment,
                  reference: references[payment.slot] ?? "",
                })),
              }
            : row,
        ),
      );
      setEditingField(null);
      notifySuccess(Check, edit.field === "bottles" ? "Bottles saved" : "Payment reference saved");
    } catch (error) {
      setFieldError(error instanceof Error ? error.message : "Failed to save.");
    } finally {
      setIsSavingField(false);
    }
  };

  const fieldEditor = (label: string, numeric: boolean) =>
    editingField ? (
      <div className="flex min-w-40 flex-col gap-1.5">
        <Input
          autoFocus
          aria-label={label}
          type={numeric ? "number" : "text"}
          min={numeric ? 0 : undefined}
          step={numeric ? 1 : undefined}
          maxLength={numeric ? undefined : 200}
          value={editingField.value}
          disabled={isSavingField}
          onChange={(event) => setEditingField({ ...editingField, value: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === "Enter") void saveField();
            if (event.key === "Escape") setEditingField(null);
          }}
        />
        <div className="flex gap-1.5">
          <Button size="sm" onClick={() => void saveField()} disabled={isSavingField}>
            {isSavingField ? "Saving..." : "Save"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditingField(null)} disabled={isSavingField}>
            Cancel
          </Button>
        </div>
        {fieldError ? <span className="text-xs text-destructive">{fieldError}</span> : null}
      </div>
    ) : null;

  const startEditRemarks = (row: RecentSale) => {
    setRemarksError(null);
    setEditingRemarks({ id: row.id, value: row.remarks ?? "" });
  };

  const saveRemarks = async () => {
    if (!editingRemarks) return;
    setIsSavingRemarks(true);
    setRemarksError(null);

    try {
      const response = await fetch("/api/daily-sales/modify-remarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dailySalesId: editingRemarks.id, remarks: editingRemarks.value }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        message?: string;
        row?: { remarks: string | null };
      };

      if (!response.ok || !payload.success) {
        throw new Error(payload.message ?? "Failed to save remarks.");
      }

      const savedId = editingRemarks.id;
      setRows((prev) =>
        prev.map((row) => (row.id === savedId ? { ...row, remarks: payload.row?.remarks ?? "" } : row)),
      );
      setEditingRemarks(null);
      notifySuccess(Check, "Remarks saved");
    } catch (error) {
      setRemarksError(error instanceof Error ? error.message : "Failed to save remarks.");
    } finally {
      setIsSavingRemarks(false);
    }
  };
  const [totals, setTotals] = useState({
    totalSales: 0,
    totalBottles: 0,
    totalBlisters: 0,
    totalTransactions: 0,
    newMembers: 0,
  });

  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("ALL");

  // Delete one sale line. Reloading (not filtering local rows) keeps the server totals right.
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
        const params = new URLSearchParams({
          dateFrom: fromDate,
          dateTo: toDate,
          modeOfPayment: paymentMode,
        });
        const response = await fetch(`/api/daily-sales/today?${params.toString()}`, {
          signal: controller.signal,
        });
        const payload = (await response.json()) as {
          success: boolean;
          rows?: Array<{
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
            remarks: string | null;
          }>;
          totals?: {
            totalSales: number;
            totalBottles: number;
            totalBlisters: number;
            totalTransactions: number;
            newMembers: number;
          };
          message?: string;
        };

        if (!response.ok || !payload.success || !payload.rows) {
          throw new Error(payload.message ?? "Failed to load daily sales.");
        }

        const mappedRows: RecentSale[] = payload.rows.map((row, index) => ({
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
          status: "Released",
          remarks: row.remarks ?? "",
          payments: toPayments(row),
        }));

        setRows(mappedRows);
        if (payload.totals) setTotals(payload.totals);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setErrorMessage("Failed to load daily sales.");
      } finally {
        setIsLoading(false);
      }
    }

    void loadDailySales();

    return () => {
      controller.abort();
    };
  }, [fromDate, toDate, paymentMode, reloadKey]);

  const filteredRows = useMemo(() => {
    const search = searchQuery.trim().toLowerCase();

    return sortRecentSalesAscending(
      rows.filter((row) => {
        if (
          search &&
          !row.pofNumber.toLowerCase().includes(search) &&
          !row.memberName.toLowerCase().includes(search) &&
          !row.ggTransNo.toLowerCase().includes(search) &&
          !formatPaymentMode(row.paymentMode).toLowerCase().includes(search) &&
          !(row.remarks ?? "").toLowerCase().includes(search) &&
          !formatReferences(row).toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      }),
    );
  }, [rows, searchQuery]);

  const totalSales = filteredRows.reduce((sum, row) => sum + row.sales, 0);
  const totalOrders = filteredRows.length;
  const totalNewMembers = totals.newMembers;
  const totalBottles = filteredRows.reduce((sum, row) => sum + row.bottles, 0);
  const totalBlisters = filteredRows.reduce((sum, row) => sum + row.blisters, 0);

  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "pof", desc: false });
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  // Set when a menu item opens an inline editor, so the menu does not pull focus back to its button.
  const openingEditor = useRef(false);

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

  const onApply = () => {
    const nextFromDate = pendingFromDate || pendingToDate || today;
    const nextToDate = pendingToDate || pendingFromDate || today;

    setPendingFromDate(nextFromDate);
    setPendingToDate(nextToDate);
    setFromDate(nextFromDate);
    setToDate(nextToDate);
    setPaymentMode(pendingPaymentMode);
  };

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
  };

  const kpiCards = [
    { label: "Total Sales", value: formatPhp(totalSales) },
    { label: "Total Orders", value: totalOrders.toLocaleString() },
    { label: "New Members", value: totalNewMembers.toLocaleString() },
    { label: "Total Bottles Sold", value: totalBottles.toLocaleString() },
    { label: "Total Blister Sold", value: totalBlisters.toLocaleString() },
  ];

  return (
    <section className="space-y-4">
      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>Narrow down the daily sales view.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_1.25fr] lg:items-end">
              <Field>
                <FieldLabel htmlFor="db-start-date">From</FieldLabel>
                <DatePicker
                  id="db-start-date"
                  value={pendingFromDate}
                  onChange={setPendingFromDate}
                  placeholder="Start date"
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="db-end-date">To</FieldLabel>
                <DatePicker
                  id="db-end-date"
                  value={pendingToDate}
                  onChange={setPendingToDate}
                  placeholder="End date"
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="dbPaymentMode">Mode of Payment</FieldLabel>
                <Select
                  value={pendingPaymentMode}
                  onValueChange={(value) => setPendingPaymentMode(value as PaymentMode)}
                >
                  <SelectTrigger id="dbPaymentMode" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {paymentModes.map((mode) => (
                      <SelectItem key={mode} value={mode}>
                        {formatPaymentMode(mode)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <Button
                  id="db-apply-custom-date"
                  className="w-full lg:w-auto"
                  onClick={onApply}
                >
                  Apply
                </Button>
              </Field>

              <Field>
                <FieldLabel htmlFor="tblSalesTodaySearch">Search</FieldLabel>
                <InputGroup>
                  <InputGroupAddon>
                    <Search />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="tblSalesTodaySearch"
                    type="text"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search table…"
                  />
                </InputGroup>
              </Field>
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpiCards.map((card) => (
          <Card key={card.label}>
            <CardHeader>
              <CardDescription>{card.label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{card.value}</CardTitle>
            </CardHeader>
            <CardContent />
          </Card>
        ))}
      </div>

      {/* Recent Sales */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">Recent Sales</CardTitle>
          <Button size="sm" onClick={onExportCsv}>
            Excel
          </Button>
        </CardHeader>
        <CardContent className="overflow-hidden p-0">
          {errorMessage ? (
            <div className="px-4 pb-4">
              <Alert variant="destructive">
                <AlertTitle>Could not load daily sales</AlertTitle>
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            </div>
          ) : null}

          {isLoading ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="p-4">
              <Empty className="border-0">
                <EmptyHeader>
                  <EmptyTitle>No recent sales</EmptyTitle>
                  <EmptyDescription>
                    No recent sales found for the selected filters.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          ) : (
            <>
              {/* Own scroll box (not <Table>, which scrolls sideways only) so the header can stay pinned. */}
              <div className="max-h-[70vh] overflow-auto print:max-h-none print:overflow-visible">
                <table className="w-full caption-bottom text-sm">
                  <TableHeader>
                    <TableRow>
                      {sortHead("pof", "POF Number", "left-0 z-30 pl-4")}
                      {sortHead("date", "Date")}
                      {sortHead("member", "Member Name")}
                      <TableHead className={headClass}>Zero One</TableHead>
                      <TableHead className={headClass}>Package</TableHead>
                      <TableHead className={cn(headClass, "text-right")}>Bottles</TableHead>
                      <TableHead className={cn(headClass, "text-right")}>Blisters</TableHead>
                      {sortHead("sales", "Sales", "text-right")}
                      <TableHead className={headClass}>Mode of Payment</TableHead>
                      <TableHead className={headClass}>Payment Reference</TableHead>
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
                        const editingBottles = editingField?.id === row.id && editingField.field === "bottles";
                        const editingReference = editingField?.id === row.id && editingField.field === "reference";
                        const sameMode = !isFirst && row.paymentMode === first.paymentMode;
                        const sameReference =
                          !isFirst &&
                          !editingReference &&
                          formatReferences(row) !== "" &&
                          formatReferences(row) === formatReferences(first);
                        const sameRemarks = !isFirst && Boolean(row.remarks) && row.remarks === first.remarks;

                        return (
                          <TableRow
                            key={row.id}
                            className={cn("group", lineIndex < group.lines.length - 1 && "border-0")}
                          >
                            <TableCell className={cn(stickyCellClass, "left-0 pl-4")}>
                              {isFirst ? (
                                <>
                                  <div className="font-medium">{row.pofNumber}</div>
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
                            <TableCell className="text-sm">{isFirst ? row.date : null}</TableCell>
                            <TableCell>{isFirst ? row.memberName : null}</TableCell>
                            <TableCell
                              className={row.zeroOne === row.memberName ? "text-muted-foreground" : undefined}
                            >
                              {isFirst ? row.zeroOne : null}
                            </TableCell>
                            <TableCell>{row.packageType}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {editingBottles ? fieldEditor(`Bottles for POF ${row.pofNumber}`, true) : row.bottles}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{row.blisters}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">
                              {formatPhp(row.sales)}
                            </TableCell>
                            <TableCell>{sameMode ? ditto : formatPaymentMode(row.paymentMode)}</TableCell>
                            <TableCell className="text-sm">
                              {sameReference ? (
                                ditto
                              ) : (
                                <div className="flex flex-col gap-1">
                                  {(row.payments ?? []).map((payment) =>
                                    editingReference && editingField.slot === payment.slot ? (
                                      <div key={payment.slot}>
                                        {fieldEditor(
                                          `${formatPaymentMode(payment.mode)} reference for POF ${row.pofNumber}`,
                                          false,
                                        )}
                                      </div>
                                    ) : (
                                      <span key={payment.slot}>
                                        {(row.payments?.length ?? 0) > 1 ? (
                                          <span className="text-muted-foreground">
                                            {formatPaymentMode(payment.mode)}:{" "}
                                          </span>
                                        ) : null}
                                        {payment.reference || <span className="text-muted-foreground">—</span>}
                                      </span>
                                    ),
                                  )}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="max-w-80 whitespace-normal break-words text-sm">
                              {editingRemarks?.id === row.id ? (
                                <div className="flex min-w-56 flex-col gap-1.5">
                                  <Input
                                    autoFocus
                                    aria-label={`Remarks for POF ${row.pofNumber}`}
                                    value={editingRemarks.value}
                                    maxLength={1000}
                                    disabled={isSavingRemarks}
                                    onChange={(event) =>
                                      setEditingRemarks({ id: row.id, value: event.target.value })
                                    }
                                    onKeyDown={(event) => {
                                      if (event.key === "Enter") void saveRemarks();
                                      if (event.key === "Escape") setEditingRemarks(null);
                                    }}
                                  />
                                  <div className="flex gap-1.5">
                                    <Button size="sm" onClick={() => void saveRemarks()} disabled={isSavingRemarks}>
                                      {isSavingRemarks ? "Saving..." : "Save"}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setEditingRemarks(null)}
                                      disabled={isSavingRemarks}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                  {remarksError ? (
                                    <span className="text-xs text-destructive">{remarksError}</span>
                                  ) : null}
                                </div>
                              ) : sameRemarks ? (
                                ditto
                              ) : (
                                row.remarks
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  row.status === "Released"
                                    ? "success"
                                    : row.status === "To Follow"
                                      ? "warning"
                                      : "neutral"
                                }
                              >
                                {row.status === "Released" ? <CircleCheck /> : <Clock />}
                                {row.status}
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
                                  <DropdownMenuContent
                                    align="end"
                                    onCloseAutoFocus={(event) => {
                                      // An inline editor is opening: let its input keep the focus.
                                      if (openingEditor.current) event.preventDefault();
                                      openingEditor.current = false;
                                    }}
                                  >
                                    {onEditSale ? (
                                      <DropdownMenuItem onSelect={() => onEditSale(row.id)}>
                                        Edit sale
                                      </DropdownMenuItem>
                                    ) : null}
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        openingEditor.current = true;
                                        startEditBottles(row);
                                      }}
                                    >
                                      Edit bottles
                                    </DropdownMenuItem>
                                    {(row.payments ?? []).map((payment) => (
                                      <DropdownMenuItem
                                        key={payment.slot}
                                        onSelect={() => {
                                          openingEditor.current = true;
                                          startEditReference(row, payment);
                                        }}
                                      >
                                        Edit{" "}
                                        {(row.payments?.length ?? 0) > 1 ? `${formatPaymentMode(payment.mode)} ` : ""}
                                        reference
                                      </DropdownMenuItem>
                                    ))}
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        openingEditor.current = true;
                                        startEditRemarks(row);
                                      }}
                                    >
                                      Edit remarks
                                    </DropdownMenuItem>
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
                      <TableCell colSpan={5} className="pl-4">
                        Total · {groups.length.toLocaleString()} {groups.length === 1 ? "POF" : "POFs"},{" "}
                        {filteredRows.length.toLocaleString()} {filteredRows.length === 1 ? "line" : "lines"}
                        {searchQuery.trim() ? " (matching)" : ""}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{totalBottles.toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular-nums">{totalBlisters.toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatPhp(totalSales)}</TableCell>
                      <TableCell colSpan={5} />
                    </TableRow>
                  </TableFooter>
                </table>
              </div>

              {groups.length > 10 ? (
                <div className="flex flex-wrap items-center gap-3 border-t p-3">
                  <Select
                    value={String(pageSize)}
                    onValueChange={(value) => {
                      setPageSize(Number(value));
                      setPage(1);
                    }}
                  >
                    <SelectTrigger size="sm" aria-label="POFs per page">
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
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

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
        <p className="mt-2 text-muted-foreground">
          Only this line is deleted. Other lines on the same POF stay.
        </p>
      </ConfirmDeleteDialog>
    </section>
  );
}
