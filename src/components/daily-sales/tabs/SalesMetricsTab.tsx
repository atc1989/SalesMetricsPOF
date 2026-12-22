"use client";

import { useEffect, useMemo, useState } from "react";
import { ChartNoAxesColumn } from "lucide-react";

import { Alert } from "@/components/arc/alert/alert";
import { BarChart } from "@/components/arc/bar-chart/bar-chart";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { InViewTitle } from "@/components/arc/in-view-title/in-view-title";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { SortableDataTable } from "@/components/arc/sortable-data-table/sortable-data-table";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { FilterBar, FilterField } from "@/components/layout/FilterBar";
import { KpiCard } from "@/components/layout/KpiCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { toNumber } from "@/lib/coerce";
import type { TimeRange } from "@/types/dashboard";
import { addDays, formatPeso, reportToday } from "./reportToday";

type LeaderRow = {
  leader: string;
  sales: number;
  expenses: number;
  ratio: number;
  performance: number;
  bottles: number;
  newMembers: number;
  activeMembers: number;
};

type Snapshot = { leaders: LeaderRow[]; targetRatio: number };
type TrendDay = { date: string; sales: number };

const RANGE_OPTIONS: { value: TimeRange; label: string }[] = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "custom", label: "Custom" },
];

const dayCount = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5) + 1;

const resolveRange = (range: TimeRange, customFrom: string, customTo: string) => {
  if (range === "custom") return { from: customFrom, to: customTo };
  if (range === "weekly") return { from: addDays(reportToday, -6), to: reportToday };
  if (range === "monthly") return { from: `${reportToday.slice(0, 8)}01`, to: reportToday };
  return { from: reportToday, to: reportToday };
};

const shortDate = (iso: string, withYear = false) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });

const periodLabel = (from: string, to: string) =>
  from === to ? shortDate(to, true) : `${shortDate(from)} to ${shortDate(to, true)}`;

const toLeaderRows = (rows: unknown[]): Snapshot => {
  const records = rows.filter((row): row is Record<string, unknown> => row !== null && typeof row === "object");
  return {
    targetRatio: toNumber(records[0]?.target_ratio),
    leaders: records.map((row) => ({
      leader: String(row.leader_name ?? "Unassigned"),
      sales: toNumber(row.sales),
      expenses: toNumber(row.expenses),
      ratio: toNumber(row.actual_ratio),
      performance: toNumber(row.perf_perc),
      bottles: toNumber(row.bottle_count),
      newMembers: toNumber(row.new_members),
      activeMembers: toNumber(row.active_count),
    })),
  };
};

async function fetchSnapshot(from: string, to: string, signal: AbortSignal): Promise<Snapshot> {
  const params = new URLSearchParams({ dateFrom: from, dateTo: to });
  const response = await fetch(`/api/sales/performance?${params.toString()}`, { signal });
  const payload = (await response.json()) as { success?: boolean; rawData?: unknown[]; message?: string };
  if (!response.ok || !payload.success) throw new Error(payload.message ?? "Failed to load sales performance.");
  return toLeaderRows(payload.rawData ?? []);
}

async function fetchTrend(from: string, to: string, signal: AbortSignal): Promise<TrendDay[]> {
  const params = new URLSearchParams({ dateFrom: from, dateTo: to });
  const response = await fetch(`/api/daily-sales/sales-trend?${params.toString()}`, { signal });
  const payload = (await response.json()) as { success?: boolean; days?: TrendDay[]; message?: string };
  if (!response.ok || !payload.success) throw new Error(payload.message ?? "Failed to load the sales trend.");
  return payload.days ?? [];
}

const sum = (rows: LeaderRow[], key: keyof Omit<LeaderRow, "leader">) => rows.reduce((total, row) => total + row[key], 0);

const changeText = (current: number, previous: number) => {
  if (previous <= 0) return undefined;
  const pct = ((current - previous) / previous) * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
};

export function SalesMetricsTab() {
  const [range, setRange] = useState<TimeRange>("weekly");
  const [customFrom, setCustomFrom] = useState(addDays(reportToday, -29));
  const [customTo, setCustomTo] = useState(reportToday);
  const [appliedCustom, setAppliedCustom] = useState({ from: addDays(reportToday, -29), to: reportToday });
  const [reloadKey, setReloadKey] = useState(0);
  // The last finished load, keyed by what it was for; loading = no result yet for the current key.
  const [result, setResult] = useState<{
    key: string;
    current?: Snapshot;
    previous?: Snapshot;
    trend?: TrendDay[];
    error?: string;
  } | null>(null);

  const { from, to } = useMemo(
    () => resolveRange(range, appliedCustom.from, appliedCustom.to),
    [range, appliedCustom],
  );
  const span = dayCount(from, to);
  // A single day has no trend of its own, so the chart shows the 14 days that end on it.
  const trendFrom = span < 2 ? addDays(to, -13) : from;

  const requestKey = `${from}|${to}|${reloadKey}`;
  const isLoading = result?.key !== requestKey;
  const current = result?.current ?? null;
  const previous = result?.previous ?? null;
  const trend = result?.trend ?? [];
  const errorMessage = isLoading ? null : (result?.error ?? null);

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      fetchSnapshot(from, to, controller.signal),
      fetchSnapshot(addDays(from, -span), addDays(from, -1), controller.signal),
      fetchTrend(trendFrom, to, controller.signal),
    ])
      .then(([currentSnapshot, previousSnapshot, trendDays]) =>
        setResult({ key: requestKey, current: currentSnapshot, previous: previousSnapshot, trend: trendDays }),
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult((prev) => ({
          ...prev,
          key: requestKey,
          error: error instanceof Error ? error.message : "Failed to load sales performance.",
        }));
      });

    return () => controller.abort();
  }, [from, to, span, trendFrom, requestKey]);

  const leaders = useMemo(() => current?.leaders ?? [], [current]);
  const prevLeaders = previous?.leaders ?? [];
  const totalSales = sum(leaders, "sales");
  const totalExpenses = sum(leaders, "expenses");
  const ratio = totalExpenses > 0 ? totalSales / totalExpenses : 0;
  const comparedTo = span === 1 ? "vs the day before" : `vs the previous ${span} days`;
  const period = periodLabel(from, to);
  const customInvalid = !customFrom || !customTo || customFrom > customTo;

  const chartData = trend.map((day) => ({
    key: day.date,
    label: new Date(`${day.date}T00:00:00`).toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" }),
    axisLabel: trend.length <= 7
      ? new Date(`${day.date}T00:00:00`).toLocaleDateString("en-PH", { weekday: "short" })
      : shortDate(day.date),
    value: day.sales,
  }));

  return (
    <section id="sales-metrics" className="space-y-6">
      <FilterBar>
        <FilterField label="Range" className="flex-none">
          <SegmentedControl
            label="Range"
            value={range}
            onValueChange={(value) => setRange(value as TimeRange)}
            options={RANGE_OPTIONS}
          />
        </FilterField>
        {range === "custom" ? (
          <>
            <FilterField label="From" htmlFor="metricsFrom" className="max-w-56">
              <DatePicker id="metricsFrom" value={customFrom} onChange={setCustomFrom} placeholder="From" />
            </FilterField>
            <FilterField label="To" htmlFor="metricsTo" className="max-w-56">
              <DatePicker id="metricsTo" value={customTo} onChange={setCustomTo} placeholder="To" />
            </FilterField>
            <Button disabled={customInvalid} onClick={() => setAppliedCustom({ from: customFrom, to: customTo })}>
              Apply
            </Button>
          </>
        ) : null}
        <p className="ml-auto self-center text-sm text-muted-foreground tabular-nums">
          <TextMorph>{period}</TextMorph>
        </p>
      </FilterBar>

      {errorMessage ? (
        <Alert tone="danger" title="Could not load sales metrics">
          <span className="flex flex-wrap items-center gap-3">
            {errorMessage}
            <Button size="sm" variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
              Try again
            </Button>
          </span>
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Total sales"
          value={totalSales}
          prefix="₱"
          decimals={2}
          change={changeText(totalSales, sum(prevLeaders, "sales"))}
          context={comparedTo}
        />
        <KpiCard
          label="Bottles sold"
          value={sum(leaders, "bottles")}
          change={changeText(sum(leaders, "bottles"), sum(prevLeaders, "bottles"))}
          context={comparedTo}
        />
        <KpiCard
          label="New members"
          value={sum(leaders, "newMembers")}
          change={changeText(sum(leaders, "newMembers"), sum(prevLeaders, "newMembers"))}
          context={comparedTo}
        />
        <KpiCard
          label="Sales to expenses"
          value={ratio}
          suffix="x"
          decimals={2}
          context={current?.targetRatio ? `Target ${current.targetRatio.toFixed(2)}x` : `Expenses ${formatPeso(totalExpenses)}`}
        />
      </div>

      <Card className="gap-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <InViewTitle text="Sales per day" as="h2" className="text-base font-medium" />
          {isLoading ? <TextShimmer className="text-sm text-muted-foreground">Loading trend…</TextShimmer> : null}
        </div>
        {isLoading && trend.length === 0 ? (
          <Skeleton lines={4} label="Loading sales trend" />
        ) : trend.some((day) => day.sales > 0) ? (
          <BarChart
            data={chartData}
            label="Sales"
            period={periodLabel(trendFrom, to)}
            valueLabel="Sales"
            formatValue={(value) => `₱${Math.round(value).toLocaleString("en-PH")}`}
          />
        ) : (
          <EmptyState
            icon={<ChartNoAxesColumn size={24} />}
            title="No sales in this range"
            description="Pick Monthly or a wider custom range to see the trend."
          />
        )}
      </Card>

      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <InViewTitle text="Leaders" as="h2" className="text-base font-medium" />
          <span className="text-sm text-muted-foreground">Group totals from the sales API for {period}</span>
        </div>
        {isLoading && leaders.length === 0 ? (
          <Card className="p-5">
            <Skeleton lines={5} label="Loading leaders" />
          </Card>
        ) : (
          <SortableDataTable
            rows={leaders}
            rowKey="leader"
            caption={`Leader sales for ${period}`}
            itemName={{ one: "leader", other: "leaders" }}
            emptyMessage="No leader sales in this range. Try Weekly or Monthly."
            defaultSort={{ key: "sales", direction: "desc" }}
            columns={[
              { key: "leader", label: "Leader" },
              { key: "sales", label: "Sales", numeric: true, render: (value) => formatPeso(Number(value)) },
              { key: "expenses", label: "Expenses", numeric: true, render: (value) => formatPeso(Number(value)) },
              { key: "ratio", label: "Ratio", numeric: true, render: (value) => `${Number(value).toFixed(2)}x` },
              { key: "performance", label: "Performance", numeric: true, render: (value) => `${Number(value).toFixed(1)}%` },
              { key: "bottles", label: "Bottles", numeric: true },
              { key: "newMembers", label: "New members", numeric: true },
              { key: "activeMembers", label: "Active members", numeric: true },
            ]}
          />
        )}
      </div>
    </section>
  );
}
