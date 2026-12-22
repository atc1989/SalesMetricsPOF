"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Download, FileText, Plus, SearchX } from "lucide-react";
import { notify } from "@/lib/notify";
import { listPcfTransactions, listPcfTransactionsForExport } from "@/services/pcf.service";
import type { PcfTransaction, PcfTransactionStatus } from "@/types/billing";
import {
  exportPcfToCSV,
  exportPcfToExcel,
  exportPcfToPDF,
  formatPeso as formatExportPeso,
  type PcfExportFilterSummary,
} from "@/utils/pcfExport";

import { Alert } from "@/components/arc/alert/alert";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Pagination } from "@/components/arc/pagination/pagination";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { DataPanel } from "@/components/layout/DataPanel";
import { FilterBar, FilterField } from "@/components/layout/FilterBar";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPeso, getDisplayValue } from "@/components/billingShared";
import {
  ExportButtons,
  formatStatus,
  useListFilters,
  type ExportType,
  type StatusTab,
} from "@/components/BillingListParts";

import { PcfOverview } from "./PcfOverview";
import { PCF_STATUS, PcfStatusBadge, formatPcfDate } from "./PcfStatusBadge";

const STATUS_OPTIONS = Object.entries(PCF_STATUS) as [PcfTransactionStatus, (typeof PCF_STATUS)[PcfTransactionStatus]][];

export function PcfPage() {
  const filters = useListFilters();
  const { activeTab, statusFilter, searchQuery, dateFrom, dateTo, page, pageSize } = filters;
  const router = useRouter();
  const searchParams = useSearchParams();
  const [exporting, setExporting] = useState<ExportType | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Each result remembers the query it answers, so "loading" is simply "the answer is for another query".
  const queryKey = JSON.stringify([statusFilter, searchQuery, dateFrom, dateTo, page, pageSize, reloadKey]);
  const [list, setList] = useState<{ key: string; rows: PcfTransaction[]; count: number; error: string | null } | null>(null);
  // Every voucher, newest first: feeds the cards, the chart and the filtered totals.
  const [overview, setOverview] = useState<{ key: number; rows: PcfTransaction[] | null; error: string | null } | null>(null);
  const isLoading = list?.key !== queryKey;
  const transactions = list?.rows ?? [];
  const totalCount = list?.count ?? 0;
  const errorMessage = isLoading ? null : (list?.error ?? null);
  const allRows = overview?.key === reloadKey ? overview.rows : null;
  const overviewError = overview?.key === reloadKey ? overview.error : null;

  useEffect(() => {
    document.title = "Petty cash | GuildLedger";
  }, []);

  // Links from a voucher (payee, date) and other pages land here pre-filtered: ?q= ?from= ?to= ?status=
  useEffect(() => {
    const q = searchParams.get("q");
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const status = searchParams.get("status");
    if (q) filters.setSearchQuery(q);
    if (from) filters.setDateFrom(from);
    if (to) filters.setDateTo(to);
    if (status && status in PCF_STATUS) filters.setActiveTab(formatStatus(status) as StatusTab);
    // Apply once per URL; the filter setters are recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    let isMounted = true;
    const key = queryKey;
    const done = (rows: PcfTransaction[], count: number, error: string | null) => {
      if (isMounted) setList({ key, rows, count, error });
    };
    listPcfTransactions({
      status: statusFilter,
      search: searchQuery,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      page,
      pageSize,
    })
      .then((result) => (result.error ? done([], 0, result.error) : done(result.data, result.count, null)))
      .catch((error) => done([], 0, error.message || "Could not load vouchers."));
    return () => {
      isMounted = false;
    };
  }, [queryKey, statusFilter, searchQuery, dateFrom, dateTo, page, pageSize]);

  useEffect(() => {
    let isMounted = true;
    const key = reloadKey;
    listPcfTransactionsForExport({})
      .then((result) => {
        if (isMounted) setOverview({ key, rows: result.error ? null : result.data, error: result.error });
      })
      .catch((error) => {
        if (isMounted) setOverview({ key, rows: null, error: error.message || "Could not load the fund summary." });
      });
    return () => {
      isMounted = false;
    };
  }, [reloadKey]);

  // Totals over every voucher matching the filters, not just this page. Mirrors applyPcfFilters in pcf.service.
  const matchTotals = useMemo(() => {
    if (!allRows) return null;
    const q = searchQuery.trim().toLowerCase();
    const matched = allRows.filter(
      (row) =>
        (!statusFilter || row.status === statusFilter) &&
        (!dateFrom || row.date >= dateFrom) &&
        (!dateTo || row.date <= dateTo) &&
        (!q || [row.pcv_number, row.payee, row.description].some((value) => value?.toLowerCase().includes(q))),
    );
    return {
      out: matched.reduce((total, row) => total + Number(row.amount_out ?? 0), 0),
      in: matched.reduce((total, row) => total + Number(row.amount_in ?? 0), 0),
    };
  }, [allRows, statusFilter, searchQuery, dateFrom, dateTo]);

  const hasFilters = Boolean(searchQuery || dateFrom || dateTo || statusFilter);
  const clearAll = () => {
    filters.clearFilters();
    filters.setActiveTab("All");
    if (searchParams.toString()) router.replace("/pcf");
  };

  const getFilterSummary = (rows: PcfTransaction[]): PcfExportFilterSummary => ({
    status: activeTab === "All" ? "All" : activeTab,
    search: searchQuery.trim() || "All",
    from: dateFrom || "All",
    to: dateTo || "All",
    totalReplenishments: formatExportPeso(rows.reduce((sum, t) => sum + Number(t.amount_in ?? 0), 0)),
    totalExpenses: formatExportPeso(rows.reduce((sum, t) => sum + Number(t.amount_out ?? 0), 0)),
    endingBalance: formatExportPeso(Number(rows[0]?.balance ?? 0)),
  });

  const handleExport = async (type: ExportType) => {
    setExporting(type);
    try {
      const result = await listPcfTransactionsForExport({
        status: statusFilter,
        search: searchQuery,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      if (result.error) throw new Error(result.error);
      const rows = result.data;
      if (!rows.length) {
        notify(SearchX, "No rows to export");
        return;
      }
      if (type === "csv") exportPcfToCSV(rows);
      if (type === "xlsx") exportPcfToExcel(rows);
      if (type === "pdf") exportPcfToPDF(rows, { filterSummary: getFilterSummary(rows) });
      notify(Download, `Exported ${rows.length} rows`);
    } catch (error) {
      console.error(error);
      notify(AlertCircle, "Export failed");
    } finally {
      setExporting(null);
    }
  };

  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const firstRow = totalCount ? (page - 1) * pageSize + 1 : 0;
  const lastRow = (page - 1) * pageSize + transactions.length;
  const panelDescription = matchTotals
    ? `${totalCount.toLocaleString("en-PH")} vouchers · ${formatPeso(matchTotals.out)} out · ${formatPeso(matchTotals.in)} in`
    : `${totalCount.toLocaleString("en-PH")} vouchers`;

  let tableBody: ReactNode;
  if (isLoading && !transactions.length) {
    tableBody = (
      <div className="space-y-3 p-5">
        <TextShimmer as="p" className="text-sm text-muted-foreground">
          Loading vouchers…
        </TextShimmer>
        <Skeleton label="Loading vouchers" lines={6} />
      </div>
    );
  } else if (errorMessage) {
    tableBody = (
      <div className="p-5">
        <Alert tone="danger" title="Could not load vouchers">
          <p>{errorMessage}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </Button>
        </Alert>
      </div>
    );
  } else if (!transactions.length) {
    tableBody = (
      <EmptyState
        className="border-0"
        icon={hasFilters ? <SearchX size={24} /> : <FileText size={24} />}
        title={hasFilters ? "No vouchers match" : "No vouchers yet"}
        description={hasFilters ? "Try a wider date range or clear the filters." : "Record the first cash paid out of the fund."}
        action={
          hasFilters ? (
            <Button variant="outline" onClick={clearAll}>
              Clear filters
            </Button>
          ) : (
            <Button onClick={() => router.push("/pcf/new")}>New voucher</Button>
          )
        }
      />
    );
  } else {
    tableBody = (
      <Table aria-busy={isLoading}>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Date</TableHead>
            <TableHead>PCV no.</TableHead>
            <TableHead>Payee</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="text-right">Out</TableHead>
            <TableHead className="text-right">In</TableHead>
            <TableHead className="text-right">Balance</TableHead>
            <TableHead className="pr-5">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className={isLoading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          {transactions.map((t) => {
            const out = Number(t.amount_out ?? 0);
            const inflow = Number(t.amount_in ?? 0);
            return (
              <TableRow key={t.id} className="cursor-pointer" onClick={() => router.push(`/pcf/${t.id}`)}>
                <TableCell className="whitespace-nowrap pl-5 tabular-nums">{formatPcfDate(t.date)}</TableCell>
                <TableCell className="whitespace-nowrap font-medium">
                  <Link href={`/pcf/${t.id}`} onClick={(e) => e.stopPropagation()} className="underline-offset-4 hover:underline">
                    {t.pcv_number?.trim() || (t.transaction_type === "beginning_balance" ? "Opening" : "—")}
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap">{getDisplayValue(t.payee)}</TableCell>
                <TableCell className="max-w-xs text-muted-foreground">
                  <span className="line-clamp-1">{getDisplayValue(t.description)}</span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {out > 0 ? formatPeso(out) : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {inflow > 0 ? formatPeso(inflow) : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">
                  {formatPeso(Number(t.balance ?? 0))}
                </TableCell>
                <TableCell className="pr-5">
                  <PcfStatusBadge status={t.status} liquidated={t.is_liquidated} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  }

  return (
    <PageShell
      title="Petty cash"
      subtitle="The fund's balance, where the cash goes, and every voucher."
      actions={
        <Button onClick={() => router.push("/pcf/new")}>
          <Plus data-icon="inline-start" />
          New voucher
        </Button>
      }
    >
      {overviewError ? (
        <Alert tone="danger" title="Could not load the fund summary">
          <p>{overviewError}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </Button>
        </Alert>
      ) : allRows ? (
        <PcfOverview
          rows={allRows}
          onPickPayee={(payee) => {
            filters.setSearchQuery(payee);
            document.getElementById("pcf-search")?.scrollIntoView({ block: "center" });
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <Card key={key} className="p-5">
                <Skeleton label="Loading fund summary" lines={2} />
              </Card>
            ))}
          </div>
          <Card className="space-y-3 p-5">
            <TextShimmer as="p" className="text-sm text-muted-foreground">
              Loading spending…
            </TextShimmer>
            <Skeleton label="Loading spending chart" lines={4} />
          </Card>
        </>
      )}

      <FilterBar>
        <FilterField label="Search" htmlFor="pcf-search" className="min-w-60 flex-[2]">
          <Input
            id="pcf-search"
            type="search"
            value={searchQuery}
            onChange={(e) => filters.setSearchQuery(e.target.value)}
            placeholder="PCV no., payee or description"
          />
        </FilterField>
        <FilterField label="Status" htmlFor="pcf-status">
          <Select
            value={statusFilter ?? "all"}
            onValueChange={(value) => filters.setActiveTab(value === "all" ? "All" : (formatStatus(value) as StatusTab))}
          >
            <SelectTrigger id="pcf-status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUS_OPTIONS.map(([value, { label }]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>
        <FilterField label="From" htmlFor="pcf-from">
          <DatePicker id="pcf-from" value={dateFrom} onChange={filters.setDateFrom} placeholder="Any date" />
        </FilterField>
        <FilterField label="To" htmlFor="pcf-to">
          <DatePicker id="pcf-to" value={dateTo} onChange={filters.setDateTo} placeholder="Any date" />
        </FilterField>
        {hasFilters ? (
          <Button variant="ghost" onClick={clearAll}>
            Clear all
          </Button>
        ) : null}
      </FilterBar>

      <DataPanel
        title="Vouchers"
        description={panelDescription}
        actions={<ExportButtons exporting={exporting} onExport={handleExport} />}
        footer={
          totalCount > pageSize ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
              <span className="tabular-nums">
                <TextMorph>{`${firstRow} to ${lastRow} of ${totalCount.toLocaleString("en-PH")}`}</TextMorph>
              </span>
              <Pagination page={page} pageCount={pageCount} onPageChange={filters.setPage} label="Voucher pages" />
            </div>
          ) : undefined
        }
      >
        {tableBody}
      </DataPanel>
    </PageShell>
  );
}
