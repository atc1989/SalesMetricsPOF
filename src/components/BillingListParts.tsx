"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";

import { type BadgeVariant } from "@/components/billingShared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/data-pagination";
import { DatePicker } from "@/components/ui/date-picker";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { BudgetStatus } from "@/types/billing";

// Shared by the Budget and PCF list pages. Budget and PCF use the same six statuses.

export type ExportType = "csv" | "xlsx" | "pdf";

const STATUS_BY_TAB = {
  All: undefined,
  Draft: "draft",
  "Awaiting Approval": "awaiting_approval",
  Rejected: "rejected",
  Approved: "approved",
  Paid: "paid",
  Void: "void",
} as const satisfies Record<string, BudgetStatus | undefined>;

export type StatusTab = keyof typeof STATUS_BY_TAB;

const STATUS_TABS = Object.keys(STATUS_BY_TAB) as StatusTab[];

export const formatStatus = (status: string) =>
  STATUS_TABS.find((tab) => STATUS_BY_TAB[tab] === status) ?? status;

const STATUS_VARIANT: Record<BudgetStatus, BadgeVariant> = {
  draft: "neutral",
  awaiting_approval: "warning",
  rejected: "destructive",
  approved: "secondary",
  paid: "success",
  void: "outline",
};

export const getStatusVariant = (status: string): BadgeVariant =>
  STATUS_VARIANT[status as BudgetStatus] ?? "neutral";

/** Tab, search, date range and page state. Changing any filter goes back to page 1. */
export function useListFilters() {
  const [activeTab, setActiveTab] = useState<StatusTab>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };

  return {
    activeTab,
    statusFilter: STATUS_BY_TAB[activeTab],
    searchQuery,
    dateFrom,
    dateTo,
    page,
    pageSize: 10,
    setPage,
    setActiveTab: resetPage(setActiveTab),
    setSearchQuery: resetPage(setSearchQuery),
    setDateFrom: resetPage(setDateFrom),
    setDateTo: resetPage(setDateTo),
    clearFilters: () => {
      setSearchQuery("");
      setDateFrom("");
      setDateTo("");
      setPage(1);
    },
  };
}

type ListFilters = ReturnType<typeof useListFilters>;

const EXPORT_LABELS: [ExportType, string][] = [
  ["csv", "CSV"],
  ["xlsx", "Excel"],
  ["pdf", "PDF"],
];

export function ExportButtons({
  exporting,
  onExport,
}: {
  exporting: ExportType | null;
  onExport: (type: ExportType) => void;
}) {
  return (
    <>
      {EXPORT_LABELS.map(([type, label]) => (
        <Button
          key={type}
          variant="outline"
          size="sm"
          onClick={() => onExport(type)}
          disabled={exporting !== null}
        >
          {exporting === type ? (
            <>
              <Loader2 data-icon="inline-start" className="animate-spin" />
              Exporting…
            </>
          ) : (
            label
          )}
        </Button>
      ))}
    </>
  );
}

/** Status tabs followed by the search and date-range card. */
export function ListFilterBar({
  filters,
  searchPlaceholder,
}: {
  filters: ListFilters;
  searchPlaceholder: string;
}) {
  return (
    <>
      <Tabs
        value={filters.activeTab}
        onValueChange={(value) => filters.setActiveTab(value as StatusTab)}
      >
        <TabsList className="flex flex-wrap">
          {STATUS_TABS.map((tab) => (
            <TabsTrigger key={tab} value={tab}>
              {tab}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <InputGroup>
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder={searchPlaceholder}
                  value={filters.searchQuery}
                  onChange={(e) => filters.setSearchQuery(e.target.value)}
                />
              </InputGroup>
            </div>
            <DatePicker
              value={filters.dateFrom}
              onChange={filters.setDateFrom}
              placeholder="From"
            />
            <DatePicker value={filters.dateTo} onChange={filters.setDateTo} placeholder="To" />
            <div className="flex items-center">
              <Button variant="link" className="px-0" onClick={filters.clearFilters}>
                Clear filters
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

/** Loading, error, table-with-pagination or empty state for a list page. */
export function ListTableCard({
  isLoading,
  errorMessage,
  filters,
  totalCount,
  rowCount,
  empty,
  children,
}: {
  isLoading: boolean;
  errorMessage: string | null;
  filters: ListFilters;
  totalCount: number;
  rowCount: number;
  empty: React.ReactNode;
  /** The <Table>. Rendered only when there are rows. */
  children: React.ReactNode;
}) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="space-y-3 p-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (errorMessage) {
    return (
      <Card>
        <CardContent className="py-16 text-center text-sm text-destructive">
          {errorMessage}
        </CardContent>
      </Card>
    );
  }

  if (rowCount === 0) return <>{empty}</>;

  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">{children}</div>

        <div className="border-t px-4 py-3">
          <DataPagination
            page={filters.page}
            pageCount={Math.max(1, Math.ceil(totalCount / filters.pageSize))}
            onPageChange={filters.setPage}
            totalItems={totalCount}
            pageSize={filters.pageSize}
            currentRangeCount={rowCount}
            itemLabel="results"
          />
        </div>
      </CardContent>
    </Card>
  );
}
