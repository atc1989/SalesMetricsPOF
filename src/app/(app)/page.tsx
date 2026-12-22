"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowUpRight, Receipt, RefreshCw } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { Avatar } from "@/components/arc/avatar/avatar";
import { Badge } from "@/components/arc/badge/badge";
import { DonutChart } from "@/components/arc/donut-chart/donut-chart";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { InViewTitle } from "@/components/arc/in-view-title/in-view-title";
import { LineChart } from "@/components/arc/line-chart/line-chart";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { count, longDate, peso, shortDate } from "@/components/dashboard/format";
import { DataPanel } from "@/components/layout/DataPanel";
import { KpiCard } from "@/components/layout/KpiCard";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { DashboardOverview } from "@/types/dashboard";

type OverviewResponse = { success: boolean; data?: DashboardOverview; message?: string };
type RangeKey = "30" | "90";

const RANGE_OPTIONS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
];
const PRIORITY_TONE = { urgent: "danger", high: "warning", standard: "neutral", low: "neutral" } as const;

const changeText = (current: number, previous: number) => {
  if (previous <= 0) return undefined;
  const pct = ((current - previous) / previous) * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
};

const linkClass =
  "block rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [&>*]:h-full [&>*]:transition-colors hover:[&>*]:bg-accent/40";

// A KPI tile that opens the page behind its number.
function KpiLink({ href, children }: { href?: string; children: ReactNode }) {
  return href ? (
    <Link href={href} className={linkClass}>
      {children}
    </Link>
  ) : (
    <>{children}</>
  );
}

function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
      <ArrowUpRight className="size-4" aria-hidden="true" />
    </Link>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <TextShimmer as="p" className="text-sm text-muted-foreground">Loading the business overview</TextShimmer>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((key) => (
          <Card key={key} className="p-5">
            <Skeleton lines={2} label="Loading metric" />
          </Card>
        ))}
      </div>
      <Card className="p-5">
        <Skeleton lines={6} label="Loading sales trend" />
      </Card>
    </div>
  );
}

export default function HomePage() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [range, setRange] = useState<RangeKey>("30");

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const response = await fetch("/api/dashboard/overview", { signal: controller.signal });
        const payload = (await response.json()) as OverviewResponse;
        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(payload.message ?? "Failed to load the dashboard.");
        }
        setOverview(payload.data);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setErrorMessage(error instanceof Error ? error.message : "Failed to load the dashboard.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [reloadKey]);

  const rangeDays = useMemo(() => (overview ? overview.days.slice(-Number(range)) : []), [overview, range]);

  const chartData = useMemo(
    () =>
      rangeDays.map((day, index) => {
        // 7-day average smooths the Sunday dips so the direction of the business is easy to read.
        const window = rangeDays.slice(Math.max(0, index - 6), index + 1);
        const average = window.reduce((total, item) => total + item.sales, 0) / window.length;
        return {
          key: day.date,
          label: longDate(day.date),
          axisLabel: shortDate(day.date),
          values: { sales: day.sales, average: Math.round(average * 100) / 100 },
        };
      }),
    [rangeDays],
  );

  const rangeTotals = rangeDays.reduce(
    (totals, day) => ({ sales: totals.sales + day.sales, orders: totals.orders + day.orders }),
    { sales: 0, orders: 0 },
  );

  const anchor = overview?.days.at(-1);
  const lastWeek = overview?.days.at(-8);
  const breakdown = overview?.ranges[range];
  const operations = overview?.operations ?? null;
  const hasSales = Boolean(overview?.days.some((day) => day.orders > 0));
  const salesLabel = overview?.isToday ? "Today's sales" : "Sales";

  return (
    <PageShell
      title="Dashboard"
      subtitle={
        overview
          ? `${overview.isToday ? "Today" : "Latest day with sales"}, ${longDate(overview.anchorDate)}`
          : "Business overview"
      }
      actions={
        <Button variant="ghost" onClick={() => setReloadKey((key) => key + 1)} disabled={isLoading}>
          <RefreshCw aria-hidden="true" />
          <TextMorph>{isLoading ? "Refreshing" : "Refresh"}</TextMorph>
        </Button>
      }
    >
      {errorMessage ? (
        <Alert tone="danger" title="Could not load the dashboard">
          <span className="flex flex-wrap items-center gap-3">
            {errorMessage}
            <Button variant="outline" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
              Try again
            </Button>
          </span>
        </Alert>
      ) : null}

      {!overview ? (
        isLoading ? (
          <DashboardSkeleton />
        ) : null
      ) : !hasSales ? (
        <Card className="py-0">
          <EmptyState
            icon={<Receipt size={24} />}
            title="No sales in the last 90 days"
            description="Encode the first POF and the dashboard fills in from it."
            action={
              <Button asChild variant="outline">
                <Link href="/encoder">Open encoder</Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 [&>*:last-child]:col-span-2 lg:grid-cols-5 lg:[&>*:last-child]:col-span-1">
            <KpiLink href="/daily-sales">
              <KpiCard
                label={salesLabel}
                value={anchor?.sales ?? 0}
                prefix="₱"
                decimals={2}
                change={changeText(anchor?.sales ?? 0, lastWeek?.sales ?? 0)}
                context="vs same day last week"
              />
            </KpiLink>
            <KpiLink href="/daily-sales">
              <KpiCard
                label="Orders"
                value={anchor?.orders ?? 0}
                change={changeText(anchor?.orders ?? 0, lastWeek?.orders ?? 0)}
                context="POFs encoded"
              />
            </KpiLink>
            <KpiLink href="/daily-sales">
              <KpiCard label="New members" value={anchor?.newMembers ?? 0} context="Joined with a package" />
            </KpiLink>
            <KpiLink href="/inventory-movement">
              <KpiCard
                label="Bottles"
                value={anchor?.bottles ?? 0}
                change={changeText(anchor?.bottles ?? 0, lastWeek?.bottles ?? 0)}
                context="Sold on this day"
              />
            </KpiLink>
            <KpiLink href={operations ? "/cash-flow" : undefined}>
              <KpiCard
                label="Cash on hand"
                value={overview.cashOnHand?.amount ?? 0}
                prefix="₱"
                decimals={2}
                context={overview.cashOnHand ? `Counted ${shortDate(overview.cashOnHand.date)}` : "Not counted yet"}
              />
            </KpiLink>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="gap-4 p-5 lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <InViewTitle text="Sales trend" as="h2" className="text-base font-medium" />
                  <p className="text-sm text-muted-foreground tabular-nums">
                    <TextMorph>{`${peso(rangeTotals.sales)} from ${count(rangeTotals.orders)} orders`}</TextMorph>
                  </p>
                </div>
                <SegmentedControl
                  label="Trend range"
                  value={range}
                  onValueChange={(value) => setRange(value as RangeKey)}
                  options={RANGE_OPTIONS}
                />
              </div>
              <LineChart
                label="Daily sales"
                data={chartData}
                series={[
                  { key: "sales", label: "Daily sales" },
                  { key: "average", label: "7-day average", dashed: true },
                ]}
                formatValue={(value) => peso(value)}
                formatTick={(value) => `₱${Intl.NumberFormat("en-PH", { notation: "compact" }).format(value)}`}
                height={240}
                loading={isLoading}
              />
            </Card>

            <Card className="gap-4 p-5">
              <div className="space-y-1">
                <InViewTitle text="Payment modes" as="h2" className="text-base font-medium" />
                <p className="text-sm text-muted-foreground">
                  <TextMorph>{`Collected in the last ${range} days`}</TextMorph>
                </p>
              </div>
              <DonutChart
                label="Sales by payment mode"
                data={(breakdown?.byMode ?? []).map((item) => ({ key: item.mode, label: item.mode, value: item.amount }))}
                formatValue={(value) => peso(value)}
                totalLabel="Collected"
                size={180}
                maxSegments={6}
              />
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <DataPanel
              className="lg:col-span-2"
              title="Latest POFs"
              description={longDate(overview.anchorDate)}
              actions={<PanelLink href="/daily-sales">Open daily sales</PanelLink>}
            >
              <div className="app-table-scroll">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">POF</th>
                      <th className="px-5 py-2.5 font-medium">Member</th>
                      <th className="px-5 py-2.5 font-medium">Payment</th>
                      <th className="px-5 py-2.5 font-medium">GG</th>
                      <th className="px-5 py-2.5 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.recentPofs.map((pof) => (
                      <tr key={pof.pofNumber} className="border-t transition-colors hover:bg-muted/40">
                        <td className="px-5 py-2.5 whitespace-nowrap tabular-nums">
                          <Link
                            href={`/daily-sales?pof=${encodeURIComponent(pof.pofNumber)}`}
                            className="font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {pof.pofNumber}
                          </Link>
                        </td>
                        <td className="px-5 py-2.5">
                          <div className="flex flex-col">
                            {pof.member}
                            <span className="text-xs text-muted-foreground">{pof.packages}</span>
                          </div>
                        </td>
                        <td className="px-5 py-2.5 whitespace-nowrap">{pof.mode}</td>
                        <td className="px-5 py-2.5">
                          <Badge size="sm" tone={pof.synced ? "success" : "warning"} dot>
                            {pof.synced ? "Synced" : "Pending"}
                          </Badge>
                        </td>
                        <td className="px-5 py-2.5 text-right whitespace-nowrap tabular-nums">{peso(pof.sales)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DataPanel>

            <DataPanel title="Top members" description={`By sales, last ${range} days`}>
              <ul className="divide-y">
                {(breakdown?.topMembers ?? []).map((member) => (
                  <li key={member.name} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={member.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm">{member.name}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">{count(member.orders)} orders</p>
                      </div>
                    </div>
                    <span className="text-sm whitespace-nowrap tabular-nums">{peso(member.sales)}</span>
                  </li>
                ))}
              </ul>
            </DataPanel>
          </div>

          {operations ? (
            <section className="space-y-4">
              <InViewTitle text="Operations" as="h2" className="text-lg font-medium" />
              <div className="grid gap-6 lg:grid-cols-3">
                <DataPanel
                  className="lg:col-span-2"
                  title="Budget approvals"
                  description={`${count(operations.pendingCount)} awaiting approval, ${peso(operations.pendingTotal)}`}
                  actions={<PanelLink href="/budget">Open budget</PanelLink>}
                  footer={
                    <p className="flex justify-between text-sm text-muted-foreground">
                      Paid this month
                      <span className="text-foreground tabular-nums">{peso(operations.paidThisMonth)}</span>
                    </p>
                  }
                >
                  {operations.pendingBills.length === 0 ? (
                    <p className="px-5 py-6 text-sm text-muted-foreground">Nothing is waiting for approval.</p>
                  ) : (
                    <ul className="divide-y">
                      {operations.pendingBills.map((bill) => (
                        <li key={bill.id}>
                          <Link
                            href={`/budget/${bill.id}`}
                            className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm">{bill.vendor}</p>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {bill.referenceNo}, requested {shortDate(bill.requestDate)}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <Badge size="sm" tone={PRIORITY_TONE[bill.priority as keyof typeof PRIORITY_TONE] ?? "neutral"}>
                                {bill.priority.charAt(0).toUpperCase() + bill.priority.slice(1)}
                              </Badge>
                              <span className="text-sm whitespace-nowrap tabular-nums">{peso(bill.amount)}</span>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </DataPanel>

                <DataPanel title="Petty cash" description="Fund balance" actions={<PanelLink href="/pcf">Open PCF</PanelLink>}>
                  <div className="space-y-3 px-5 py-5">
                    <AnimatedCounter
                      value={operations.pcfBalance}
                      prefix="₱"
                      decimals={2}
                      locale="en-PH"
                      label="Petty cash balance"
                      animateOnView
                    />
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {count(operations.pcfUnliquidatedCount)} expenses waiting for liquidation,{" "}
                      {peso(operations.pcfUnliquidatedTotal)}
                    </p>
                  </div>
                </DataPanel>
              </div>
            </section>
          ) : null}
        </>
      )}
    </PageShell>
  );
}
