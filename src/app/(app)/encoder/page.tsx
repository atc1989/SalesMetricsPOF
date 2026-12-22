"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";

import { Alert } from "@/components/arc/alert/alert";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { AddExpenseDialog, ExpensesPanel } from "@/components/encoder/ExpensesPanel";
import { LeaderPerformance, leaderRatio } from "@/components/encoder/LeaderPerformance";
import { TargetRatioForm } from "@/components/encoder/TargetRatioForm";
import { FilterBar, FilterField } from "@/components/layout/FilterBar";
import { KpiCard } from "@/components/layout/KpiCard";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { notifySuccess } from "@/lib/notify";
import { EncoderData, Leader } from "@/types/encoder";

function toIsoDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function defaultRange() {
  const today = new Date();
  const from = new Date(today);
  from.setDate(today.getDate() - 29);
  return { dateFrom: toIsoDate(from), dateTo: toIsoDate(today) };
}

const formatDate = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" });

export default function EncoderPage() {
  const [range, setRange] = useState(defaultRange);
  const [data, setData] = useState<EncoderData | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  // Loading is derived: the request for the current key has not answered yet.
  const requestKey = `${range.dateFrom}|${range.dateTo}|${reloadKey}`;
  const [answeredKey, setAnsweredKey] = useState("");
  const loading = answeredKey !== requestKey && range.dateFrom <= range.dateTo;
  const [addOpen, setAddOpen] = useState(false);
  const [pendingLeader, setPendingLeader] = useState<number | null>(null);

  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    if (range.dateFrom > range.dateTo) return;
    const controller = new AbortController();
    fetch(`/api/encoder?${new URLSearchParams(range).toString()}`, { signal: controller.signal })
      .then(async (response) => {
        const json = (await response.json()) as Partial<EncoderData> & { success?: boolean; message?: string };
        if (!response.ok || !json.success) throw new Error(json.message ?? "Failed to load encoder data.");
        setData({ targetRatio: json.targetRatio ?? 0, leaders: json.leaders ?? [], expenses: json.expenses ?? [] });
        setError("");
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : "Failed to load encoder data.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setAnsweredKey(requestKey);
      });
    return () => controller.abort();
  }, [range, requestKey]);

  const onToggleLeader = async (leader: Leader, isActive: boolean) => {
    setPendingLeader(leader.id);
    setError("");
    try {
      const response = await fetch("/api/encoder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaderId: leader.id, isActive }),
      });
      const json = (await response.json()) as { success?: boolean; message?: string };
      if (!response.ok || !json.success) throw new Error(json.message ?? "Failed to update leader.");
      setData((prev) =>
        prev ? { ...prev, leaders: prev.leaders.map((item) => (item.id === leader.id ? { ...item, isActive } : item)) } : prev,
      );
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Failed to update leader.");
    } finally {
      setPendingLeader(null);
    }
  };

  const leaders = data?.leaders ?? [];
  const activeLeaders = leaders.filter((leader) => leader.isActive);
  const targetRatio = data?.targetRatio ?? 0;
  const teamSales = activeLeaders.reduce((sum, leader) => sum + leader.sales, 0);
  const teamExpense = activeLeaders.reduce((sum, leader) => sum + leader.expense, 0);
  const onTarget = activeLeaders.filter((leader) => targetRatio > 0 && leaderRatio(leader) >= targetRatio).length;
  const expenses = data?.expenses ?? [];
  const expenseTotal = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const rangeLabel = `${formatDate(range.dateFrom)} to ${formatDate(range.dateTo)}`;
  const firstLoad = loading && !data;

  return (
    <PageShell
      title="Encoder"
      subtitle="Target ratio, leader performance and expenses that feed the sales metrics report."
      actions={
        <Button onClick={() => setAddOpen(true)} disabled={!data || leaders.length === 0}>
          Add expense
        </Button>
      }
    >
      <FilterBar>
        <FilterField label="From" htmlFor="encoder-from" className="max-w-56">
          <DatePicker id="encoder-from" value={range.dateFrom} onChange={(dateFrom) => setRange((prev) => ({ ...prev, dateFrom }))} />
        </FilterField>
        <FilterField label="To" htmlFor="encoder-to" className="max-w-56">
          <DatePicker id="encoder-to" value={range.dateTo} onChange={(dateTo) => setRange((prev) => ({ ...prev, dateTo }))} />
        </FilterField>
      </FilterBar>

      {range.dateFrom > range.dateTo ? (
        <Alert tone="warning" title="Check the dates">
          From must be on or before To.
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="danger" title="Something went wrong">
          {error}
        </Alert>
      ) : null}

      {firstLoad ? (
        <Skeleton label="Loading encoder data" lines={4} />
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard label="Target ratio" value={targetRatio} decimals={2} suffix="x" context="Sales per ₱1 of expense" />
          <KpiCard
            label="Team ratio"
            value={teamExpense > 0 ? teamSales / teamExpense : 0}
            decimals={2}
            suffix="x"
            context={`Active leaders, ${rangeLabel}`}
          />
          <KpiCard
            label="Leaders on target"
            value={onTarget}
            suffix={` of ${activeLeaders.length}`}
            context="At or above the target ratio"
          />
          <KpiCard
            label="Expenses logged"
            value={expenseTotal}
            prefix="₱"
            decimals={2}
            context={`${expenses.length.toLocaleString("en-PH")} entries`}
          />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <LeaderPerformance
            leaders={leaders}
            targetRatio={targetRatio}
            rangeLabel={rangeLabel}
            pendingId={pendingLeader}
            loading={loading}
            onToggle={onToggleLeader}
          />
        </div>
        <TargetRatioForm
          value={targetRatio}
          onSaved={() => {
            notifySuccess(Save, "Target ratio saved");
            reload();
          }}
        />
      </div>

      <ExpensesPanel expenses={expenses} leaders={leaders} loading={loading} onAdd={() => setAddOpen(true)} />

      <AddExpenseDialog
        key={range.dateTo}
        open={addOpen}
        onOpenChange={setAddOpen}
        leaders={leaders}
        defaultDate={range.dateTo}
        onSaved={() => {
          notifySuccess(Save, "Expense added");
          reload();
        }}
      />
    </PageShell>
  );
}
