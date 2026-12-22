"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Users } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { InViewTitle } from "@/components/arc/in-view-title/in-view-title";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { AgentCardGrid } from "@/components/dashboard/AgentCardGrid";
import { AgentDetailsModal } from "@/components/dashboard/AgentDetailsModal";
import { SummaryCardGrid } from "@/components/dashboard/SummaryCardGrid";
import { TimeRangeSelector } from "@/components/dashboard/TimeRangeSelector";
import { shortDate } from "@/components/dashboard/format";
import { addDays, reportToday } from "@/components/daily-sales/tabs/reportToday";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AgentPerformance, TimeRange } from "@/types/dashboard";
import { SalesDataset, type SalesPerformanceResponse, emptyDataset } from "@/types/sales";

type SalesSyncResponse = {
  success: boolean;
  message?: string;
  ggFetched?: number;
  upsertRangeCount?: number | null;
};

type SyncResult = { tone: "success" | "danger"; title: string; detail: string };

function resolveDateRange(range: TimeRange, customStartDate: string, customEndDate: string) {
  if (range === "custom" && customStartDate && customEndDate) {
    return { dateFrom: customStartDate, dateTo: customEndDate };
  }
  if (range === "weekly") return { dateFrom: addDays(reportToday, -6), dateTo: reportToday };
  if (range === "monthly") return { dateFrom: `${reportToday.slice(0, 8)}01`, dateTo: reportToday };
  return { dateFrom: reportToday, dateTo: reportToday };
}

export default function SalesPage() {
  const [range, setRange] = useState<TimeRange>("monthly");
  const [customStartDate, setCustomStartDate] = useState(addDays(reportToday, -29));
  const [customEndDate, setCustomEndDate] = useState(reportToday);
  const [selectedAgent, setSelectedAgent] = useState<AgentPerformance | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dataset, setDataset] = useState<SalesDataset | null>(null);

  const { dateFrom, dateTo } = useMemo(
    () => resolveDateRange(range, customStartDate, customEndDate),
    [range, customStartDate, customEndDate],
  );

  useEffect(() => {
    const controller = new AbortController();

    async function loadSalesPerformance() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const params = new URLSearchParams({ dateFrom, dateTo });
        const response = await fetch(`/api/sales/performance?${params.toString()}`, {
          signal: controller.signal,
        });
        const payload = (await response.json()) as SalesPerformanceResponse;

        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(payload.message ?? "Failed to load sales performance.");
        }

        setDataset(payload.data);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setErrorMessage(error instanceof Error ? error.message : "Unable to load live sales data.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void loadSalesPerformance();
    return () => controller.abort();
  }, [dateFrom, dateTo, refreshTick]);

  const shownDataset = dataset ?? emptyDataset;
  const rankedAgents = [...shownDataset.agents].sort(
    (a, b) => b.conversionRate - a.conversionRate || b.sales - a.sales,
  );
  const selectedAgentRank = selectedAgent
    ? rankedAgents.findIndex((agent) => agent.id === selectedAgent.id) + 1
    : null;
  const period = dateFrom === dateTo ? shortDate(dateTo) : `${shortDate(dateFrom)} to ${shortDate(dateTo)}`;

  const handleSyncSales = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncResult(null);

    try {
      const response = await fetch("/api/sales/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dateFrom, dateTo }),
      });
      const payload = (await response.json()) as SalesSyncResponse;

      if (!response.ok || !payload.success) {
        throw new Error(payload.message ?? "Sales sync failed.");
      }

      const fetched = (payload.ggFetched ?? 0).toLocaleString("en-PH");
      const rangeCount =
        typeof payload.upsertRangeCount === "number"
          ? ` ${payload.upsertRangeCount.toLocaleString("en-PH")} rows now in range.`
          : "";
      setSyncResult({ tone: "success", title: "Sales synced", detail: `GG returned ${fetched} rows for ${period}.${rangeCount}` });
      setRefreshTick((value) => value + 1);
    } catch (error) {
      setSyncResult({
        tone: "danger",
        title: "Sync failed",
        detail: error instanceof Error ? error.message : "Sales sync failed. Try again.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <>
      <PageShell
        title="Sales API"
        subtitle={`Leader performance from GG sales and expenses, ${period}`}
        headerCenter={
          <TimeRangeSelector
            value={range}
            onChange={setRange}
            customStartDate={customStartDate}
            customEndDate={customEndDate}
            onCustomStartDateChange={setCustomStartDate}
            onCustomEndDateChange={setCustomEndDate}
            maxDate={reportToday}
          />
        }
        actions={
          <>
            <Button
              variant="ghost"
              onClick={() => setRefreshTick((value) => value + 1)}
              disabled={isLoading}
            >
              <RefreshCw aria-hidden="true" />
              Refresh
            </Button>
            <Button onClick={handleSyncSales} disabled={isLoading || isSyncing}>
              <TextMorph>{isSyncing ? "Syncing" : "Sync sales"}</TextMorph>
            </Button>
          </>
        }
      >
        {syncResult ? (
          <Alert tone={syncResult.tone} title={syncResult.title} onDismiss={() => setSyncResult(null)}>
            {syncResult.detail}
          </Alert>
        ) : null}

        {errorMessage ? (
          <Alert tone="danger" title="Could not load sales performance">
            <span className="flex flex-wrap items-center gap-3">
              {errorMessage}
              <Button variant="outline" size="sm" onClick={() => setRefreshTick((value) => value + 1)}>
                Try again
              </Button>
            </span>
          </Alert>
        ) : null}

        <SummaryCardGrid stats={shownDataset.summary} />

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <InViewTitle text="Leaders" as="h2" className="text-lg font-medium" />
            <TextShimmer active={isLoading} className="text-sm text-muted-foreground">
              {isLoading ? "Loading leader performance" : `${shownDataset.agents.length} leaders, sorted by performance`}
            </TextShimmer>
          </div>

          {isLoading && !dataset ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((key) => (
                <Card key={key} className="p-5">
                  <Skeleton avatar lines={3} label="Loading leader" />
                </Card>
              ))}
            </div>
          ) : !errorMessage && shownDataset.agents.length === 0 ? (
            <Card className="py-0">
              <EmptyState
                icon={<Users size={24} />}
                title="No leader sales in this range"
                description="Pick a longer range, or sync sales from GG for these dates."
                action={
                  <Button variant="outline" onClick={handleSyncSales} disabled={isSyncing}>
                    Sync these dates
                  </Button>
                }
              />
            </Card>
          ) : (
            <AgentCardGrid agents={shownDataset.agents} onAgentSelect={setSelectedAgent} />
          )}
        </section>
      </PageShell>

      <AgentDetailsModal agent={selectedAgent} rank={selectedAgentRank} onClose={() => setSelectedAgent(null)} />
    </>
  );
}
