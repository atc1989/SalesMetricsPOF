"use client";
// The fund at a glance: balance, this month's spending and replenishment, open requests, spending over time, top payees.
import { useMemo, useState } from "react";

import { BarChart, type BarChartDatum } from "@/components/arc/bar-chart/bar-chart";
import { InViewTitle } from "@/components/arc/in-view-title/in-view-title";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { KpiCard } from "@/components/layout/KpiCard";
import { Card } from "@/components/ui/card";
import { formatPeso } from "@/components/billingShared";
import type { PcfTransaction } from "@/types/billing";

import { formatPcfDate } from "./PcfStatusBadge";

const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const shortDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { day: "numeric", month: "short", timeZone: "UTC" });
const wholePeso = (value: number) => `₱${Math.round(value).toLocaleString("en-PH")}`;
const sum = (rows: PcfTransaction[], pick: (row: PcfTransaction) => number) => rows.reduce((total, row) => total + pick(row), 0);

type Range = "daily" | "weekly";

/** Rows come newest first, as listPcfTransactionsForExport returns them. */
export function PcfOverview({ rows, onPickPayee }: { rows: PcfTransaction[]; onPickPayee: (payee: string) => void }) {
  const [range, setRange] = useState<Range>("daily");

  const fund = useMemo(() => {
    // Anchor "this month" on the newest voucher, so the cards always land on data.
    const latest = rows[0]?.date ?? new Date().toISOString().slice(0, 10);
    const month = latest.slice(0, 7);
    const prev = new Date(`${month}-01T00:00:00Z`);
    prev.setUTCMonth(prev.getUTCMonth() - 1);
    const prevMonth = prev.toISOString().slice(0, 7);
    const live = rows.filter((row) => row.status !== "void");
    const spend = live.filter((row) => row.transaction_type === "expense");
    const refills = live.filter((row) => row.transaction_type === "replenishment" && row.date.startsWith(month));
    const open = spend.filter((row) => row.status === "draft" || row.status === "awaiting_approval");
    const waiting = open.filter((row) => row.status === "awaiting_approval").length;
    const fundSize = Number(rows.find((row) => row.transaction_type === "beginning_balance")?.balance ?? 0);
    const balance = Number(rows[0]?.balance ?? 0);

    const byDay = new Map<string, number>();
    for (const row of spend) byDay.set(row.date, (byDay.get(row.date) ?? 0) + Number(row.amount_out ?? 0));

    const payees = new Map<string, number>();
    for (const row of spend) {
      if (!row.payee || !row.date.startsWith(month)) continue;
      payees.set(row.payee, (payees.get(row.payee) ?? 0) + Number(row.amount_out ?? 0));
    }

    return {
      latest,
      monthName: new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" }),
      balance,
      fundLeft: fundSize > 0 ? `${Math.round((balance / fundSize) * 100)}% of the ${wholePeso(fundSize)} fund left` : `As of ${formatPcfDate(latest)}`,
      spent: sum(spend.filter((row) => row.date.startsWith(month)), (row) => Number(row.amount_out ?? 0)),
      spentBefore: sum(
        spend.filter((row) => row.date.startsWith(prevMonth) && row.date.slice(8) <= latest.slice(8)),
        (row) => Number(row.amount_out ?? 0),
      ),
      refilled: sum(refills, (row) => Number(row.amount_in ?? 0)),
      refillCount: refills.length,
      openAmount: sum(open, (row) => Number(row.amount_out ?? 0)),
      waiting,
      drafts: open.length - waiting,
      byDay,
      topPayees: [...payees.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  }, [rows]);

  const chart = useMemo(() => {
    const { latest, byDay } = fund;
    const data: BarChartDatum[] = [];
    if (range === "daily") {
      for (let i = 29; i >= 0; i--) {
        const day = shiftDay(latest, -i);
        data.push({ key: day, label: formatPcfDate(day), axisLabel: shortDay(day), value: byDay.get(day) ?? 0 });
      }
    } else {
      for (let w = 16; w >= 0; w--) {
        const end = shiftDay(latest, -7 * w);
        const start = shiftDay(end, -6);
        let value = 0;
        for (let i = 0; i < 7; i++) value += byDay.get(shiftDay(start, i)) ?? 0;
        data.push({ key: start, label: `${shortDay(start)} to ${shortDay(end)}`, axisLabel: shortDay(start), value });
      }
    }
    return { data, period: `${formatPcfDate(data[0]?.key)} to ${formatPcfDate(latest)}` };
  }, [fund, range]);

  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label="Fund balance" value={fund.balance} prefix="₱" decimals={2} context={fund.fundLeft} />
        <KpiCard
          label="Spent this month"
          value={fund.spent}
          prefix="₱"
          decimals={2}
          context={`${fund.monthName} · ${wholePeso(fund.spentBefore)} same days last month`}
        />
        <KpiCard
          label="Replenished this month"
          value={fund.refilled}
          prefix="₱"
          decimals={2}
          context={`${fund.refillCount} ${fund.refillCount === 1 ? "replenishment" : "replenishments"}`}
        />
        <KpiCard
          label="Open requests"
          value={fund.openAmount}
          prefix="₱"
          decimals={2}
          context={`${fund.waiting} awaiting approval · ${fund.drafts} ${fund.drafts === 1 ? "draft" : "drafts"}`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="gap-4 p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <InViewTitle text="Spending" as="h2" className="text-base font-medium" />
            <SegmentedControl
              label="Spending range"
              value={range}
              onValueChange={(value) => setRange(value as Range)}
              options={[
                { value: "daily", label: "30 days" },
                { value: "weekly", label: "By week" },
              ]}
            />
          </div>
          <BarChart
            data={chart.data}
            label="Spent from the fund"
            period={chart.period}
            averageLabel={range === "daily" ? "Daily average" : "Weekly average"}
            valueLabel="Spent"
            categoryLabel={range === "daily" ? "Day" : "Week"}
            formatValue={wholePeso}
          />
        </Card>

        <Card className="gap-4 p-5">
          <InViewTitle text="Top payees this month" as="h2" className="text-base font-medium" />
          {fund.topPayees.length ? (
            <ul className="divide-y">
              {fund.topPayees.map(([payee, amount]) => (
                <li key={payee}>
                  <button
                    type="button"
                    onClick={() => onPickPayee(payee)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md text-left text-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    aria-label={`Show vouchers for ${payee}`}
                  >
                    <span className="truncate underline-offset-4 hover:underline">{payee}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{formatPeso(amount)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No spending this month.</p>
          )}
        </Card>
      </div>
    </>
  );
}
