"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Download, FileText, Plus, SearchX } from "lucide-react";

import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import {
  getBudgetSummary,
  listBudgets,
  listBudgetsForExport,
  type BudgetSummary,
} from "@/services/budget.service";
import { listVendors } from "@/services/vendors.service";
import type { Budget, BudgetStatus, Vendor } from "@/types/billing";
import {
  exportBudgetsToCSV,
  exportBudgetsToExcel,
  exportBudgetsToPDF,
} from "@/utils/budgetExport";
import { ExportButtons, type ExportType } from "@/components/BillingListParts";

import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Pagination } from "@/components/arc/pagination/pagination";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { DataPanel } from "@/components/layout/DataPanel";
import { FilterBar, FilterField } from "@/components/layout/FilterBar";
import { KpiCard } from "@/components/layout/KpiCard";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BUDGET_STATUS,
  BUDGET_STATUS_ORDER,
  BudgetStatusBadge,
  PriorityBadge,
  formatPaymentMethod,
  formatPeso,
  formatRequestDate,
  isBudgetStatus,
} from "./budgetStatus";

type BudgetRow = Budget & {
  vendor?: { id: string; name: string };
  payment_methods: string[];
  categories?: string[];
};

const PAGE_SIZE = 10;
const ALL = "all";

export function BudgetPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Status and vendor live in the URL so KPIs, vendor links and other pages can deep-link here.
  const statusParam = searchParams.get("status");
  const status: BudgetStatus | undefined = isBudgetStatus(statusParam) ? statusParam : undefined;
  const vendorId = searchParams.get("vendor") ?? "";

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  // The page resets to 1 whenever any filter changes.
  const filterKey = [status, vendorId, search, dateFrom, dateTo].join("|");
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;

  const [reloadKey, setReloadKey] = useState(0);
  // The last answer, tagged with the request it answers; loading until it matches the current filters.
  const requestKey = [filterKey, page, reloadKey].join("|");
  const [list, setList] = useState<{ key: string; rows: BudgetRow[]; count: number; error: string | null }>({
    key: "",
    rows: [],
    count: 0,
    error: null,
  });
  const isLoading = list.key !== requestKey;
  const { rows, count: totalCount } = list;
  const errorMessage = isLoading ? null : list.error;
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [exporting, setExporting] = useState<ExportType | null>(null);

  useEffect(() => {
    document.title = "Budget | GuildLedger";
    listVendors().then((result) => setVendors(result.data));
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const setParam = (key: "status" | "vendor", value: string | undefined) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value && value !== ALL) next.set(key, value);
    else next.delete(key);
    const query = next.toString();
    router.replace(query ? `/budget?${query}` : "/budget", { scroll: false });
  };

  useEffect(() => {
    let active = true;
    listBudgets({
      status,
      vendorId: vendorId || undefined,
      search,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      page,
      pageSize: PAGE_SIZE,
    })
      .then((result) => {
        if (!active) return;
        setList({
          key: requestKey,
          rows: result.error ? [] : (result.data as BudgetRow[]),
          count: result.error ? 0 : result.count,
          error: result.error,
        });
      })
      .catch((error: Error) => {
        if (!active) return;
        setList({ key: requestKey, rows: [], count: 0, error: error.message || "Failed to load payment requests." });
      });
    return () => {
      active = false;
    };
  }, [requestKey, status, vendorId, search, dateFrom, dateTo, page]);

  useEffect(() => {
    let active = true;
    getBudgetSummary({
      vendorId: vendorId || undefined,
      search,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    }).then((result) => active && setSummary(result.data));
    return () => {
      active = false;
    };
  }, [vendorId, search, dateFrom, dateTo, reloadKey]);

  const vendorName = vendors.find((v) => v.id === vendorId)?.name;
  const hasFilters = Boolean(status || vendorId || searchInput || dateFrom || dateTo);
  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setDateFrom("");
    setDateTo("");
    router.replace("/budget", { scroll: false });
  };

  const exportFilters = () => {
    const parts: string[] = [];
    if (status) parts.push(`Status: ${BUDGET_STATUS[status].label}`);
    if (vendorName) parts.push(`Vendor: ${vendorName}`);
    if (search) parts.push(`Search: ${search}`);
    if (dateFrom) parts.push(`From: ${dateFrom}`);
    if (dateTo) parts.push(`To: ${dateTo}`);
    return parts.length ? parts.join(" | ") : "All records";
  };

  const handleExport = async (type: ExportType) => {
    setExporting(type);
    try {
      const result = await listBudgetsForExport({
        status,
        vendorId: vendorId || undefined,
        search,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      if (result.error) throw new Error(result.error);
      if (!result.data.length) {
        notify(SearchX, "No rows to export");
        return;
      }
      if (type === "csv") exportBudgetsToCSV(result.data);
      if (type === "xlsx") exportBudgetsToExcel(result.data);
      if (type === "pdf") exportBudgetsToPDF(result.data, { filters: exportFilters() });
      notify(Download, `Exported ${result.data.length} rows`);
    } catch (error) {
      console.error(error);
      notify(AlertCircle, "Export failed");
    } finally {
      setExporting(null);
    }
  };

  const s = summary;
  const submitted = s
    ? (["awaiting_approval", "approved", "paid", "rejected"] as const).reduce(
        (acc, key) => ({ count: acc.count + s[key].count, amount: acc.amount + s[key].amount }),
        { count: 0, amount: 0 },
      )
    : { count: 0, amount: 0 };
  const kpis: { label: string; amount: number; context: string; status?: BudgetStatus }[] = [
    { label: "Requested", amount: submitted.amount, context: `${submitted.count} submitted requests` },
    {
      label: "Awaiting approval",
      amount: s?.awaiting_approval.amount ?? 0,
      context: `${s?.awaiting_approval.count ?? 0} to review`,
      status: "awaiting_approval",
    },
    {
      label: "Approved, not paid",
      amount: s?.approved.amount ?? 0,
      context: `${s?.approved.count ?? 0} to pay out`,
      status: "approved",
    },
    { label: "Paid", amount: s?.paid.amount ?? 0, context: `${s?.paid.count ?? 0} paid`, status: "paid" },
  ];

  const allCount = s ? BUDGET_STATUS_ORDER.reduce((sum, key) => sum + s[key].count, 0) : null;
  const statusOptions = [
    { value: ALL, label: "All", count: allCount },
    ...BUDGET_STATUS_ORDER.map((key) => ({
      value: key,
      label: BUDGET_STATUS[key].label,
      count: s ? s[key].count : null,
    })),
  ].map(({ count, ...option }) => ({
    ...option,
    accessory:
      count === null ? undefined : (
        <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
      ),
  }));

  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const firstRow = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastRow = Math.min(page * PAGE_SIZE, totalCount);

  return (
    <PageShell
      title="Budget"
      subtitle="Payment requests from request to payout"
      actions={
        <Button onClick={() => router.push("/budget/new")}>
          <Plus data-icon="inline-start" />
          New request
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const isActive = kpi.status ? status === kpi.status : !status;
          return (
            <button
              key={kpi.label}
              type="button"
              aria-pressed={isActive}
              onClick={() => setParam("status", kpi.status)}
              className="rounded-(--radius-panel) text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <KpiCard
                label={kpi.label}
                value={kpi.amount}
                prefix="₱"
                decimals={2}
                context={kpi.context}
                className={cn(
                  "h-full transition-colors hover:bg-muted/40",
                  isActive && "border-primary",
                )}
              />
            </button>
          );
        })}
      </div>

      <FilterBar>
        <FilterField label="Status" className="basis-full">
          <SegmentedControl
            label="Status"
            value={status ?? ALL}
            onValueChange={(value) => setParam("status", value)}
            options={statusOptions}
          />
        </FilterField>
        <FilterField label="Search" htmlFor="budget-search" className="min-w-64 flex-[2]">
          <Input
            id="budget-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Reference, vendor or purpose"
          />
        </FilterField>
        <FilterField label="Vendor" htmlFor="budget-vendor">
          <Select value={vendorId || ALL} onValueChange={(value) => setParam("vendor", value)}>
            <SelectTrigger id="budget-vendor" className="w-full">
              <SelectValue placeholder="All vendors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All vendors</SelectItem>
              {vendors.map((vendor) => (
                <SelectItem key={vendor.id} value={vendor.id}>
                  {vendor.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>
        <FilterField label="From" htmlFor="budget-from">
          <DatePicker id="budget-from" value={dateFrom} onChange={setDateFrom} placeholder="Any date" />
        </FilterField>
        <FilterField label="To" htmlFor="budget-to">
          <DatePicker id="budget-to" value={dateTo} onChange={setDateTo} placeholder="Any date" />
        </FilterField>
        {hasFilters ? (
          <Button variant="ghost" onClick={clearFilters}>
            Clear filters
          </Button>
        ) : null}
      </FilterBar>

      <DataPanel
        description={
          isLoading && rows.length === 0
            ? "Loading payment requests…"
            : `${totalCount} payment ${totalCount === 1 ? "request" : "requests"}${vendorName ? ` from ${vendorName}` : ""}`
        }
        actions={<ExportButtons exporting={exporting} onExport={handleExport} />}
        footer={
          rows.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm tabular-nums text-muted-foreground">
                Showing {firstRow}–{lastRow} of {totalCount}
              </span>
              {pageCount > 1 ? (
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  onPageChange={(next) => setPageState({ key: filterKey, page: next })}
                  label="Payment request pages"
                />
              ) : null}
            </div>
          ) : undefined
        }
      >
        {errorMessage ? (
          <div className="space-y-3 p-5">
            <Alert tone="danger" title="Couldn't load payment requests">
              {errorMessage}
            </Alert>
            <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
              Try again
            </Button>
          </div>
        ) : isLoading && rows.length === 0 ? (
          <div className="p-5">
            <Skeleton lines={6} label="Loading payment requests" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<FileText size={24} />}
            title={hasFilters ? "No matching payment requests" : "No payment requests yet"}
            description={
              hasFilters
                ? "Nothing matches these filters. Clear them to see every request."
                : "Create the first request to start the approval flow."
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={() => router.push("/budget/new")}>New request</Button>
              )
            }
          />
        ) : (
          <div
            className={cn("overflow-x-auto transition-opacity", isLoading && "opacity-60")}
            aria-busy={isLoading}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Date</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Vendor</TableHead>
                  <TableHead className="hidden xl:table-cell">Method</TableHead>
                  <TableHead className="hidden lg:table-cell">Category</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-5 text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const methods = Array.from(
                    new Set(row.payment_methods?.length ? row.payment_methods : [row.payment_method]),
                  ).filter(Boolean);
                  const categories = Array.from(new Set(row.categories ?? []));
                  return (
                    <TableRow
                      key={row.id}
                      className="cursor-pointer"
                      onClick={() => router.push(`/budget/${row.id}`)}
                    >
                      <TableCell className="whitespace-nowrap pl-5 tabular-nums text-muted-foreground">
                        {formatRequestDate(row.request_date)}
                      </TableCell>
                      <TableCell className="max-w-64">
                        <Link
                          href={`/budget/${row.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-medium tabular-nums hover:underline"
                        >
                          {row.reference_no}
                        </Link>
                        {row.remarks ? (
                          <div className="truncate text-xs text-muted-foreground">{row.remarks}</div>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {row.vendor ? (
                          <Link
                            href={`/budget?vendor=${row.vendor.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="hover:underline"
                            title={`All requests from ${row.vendor.name}`}
                          >
                            {row.vendor.name}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">Unknown</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground xl:table-cell">
                        {methods.map(formatPaymentMethod).join(", ")}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {categories.slice(0, 2).map((category) => (
                            <Badge key={category} size="sm">
                              {category}
                            </Badge>
                          ))}
                          {categories.length > 2 ? (
                            <Badge size="sm" title={categories.join(", ")}>
                              +{categories.length - 2}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <PriorityBadge priority={row.priority_level} />
                      </TableCell>
                      <TableCell>
                        <BudgetStatusBadge status={row.status} size="sm" />
                      </TableCell>
                      <TableCell className="whitespace-nowrap pr-5 text-right font-medium tabular-nums">
                        {formatPeso(row.total_amount)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </DataPanel>
    </PageShell>
  );
}
