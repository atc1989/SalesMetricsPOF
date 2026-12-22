'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { formatPaymentMode } from '@/lib/dailySalesDisplay';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Card } from '@/components/ui/card';
import { DataPanel } from '@/components/layout/DataPanel';
import { FilterBar, FilterField } from '@/components/layout/FilterBar';
import { KpiCard } from '@/components/layout/KpiCard';
import { Alert } from '@/components/arc/alert/alert';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { InViewTitle } from '@/components/arc/in-view-title/in-view-title';
import { LineChart, type LineChartDatum } from '@/components/arc/line-chart/line-chart';
import { MultiSelect } from '@/components/arc/multi-select/multi-select';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import { TextMorph } from '@/components/arc/text-morph/text-morph';
import { TextShimmer } from '@/components/arc/text-shimmer/text-shimmer';

// ── constants ─────────────────────────────────────────────────────────────────

// Mirrors EncoderTab primaryPaymentModes
const SALES_PAYMENT_MODES = [
  'CASH', 'BANK', 'MAYA(IGI)', 'MAYA(ATC)', 'SBCOLLECT(IGI)', 'SBCOLLECT(ATC)', 'MAYALINK(IGI)', 'MAYALINK(ATC)',
  'EWALLET', 'CHEQUE', 'EPOINTS', 'CONSIGNMENT', 'AR(CSA)', 'AR(LEADERSUPPORT)',
] as const;

// Bill payment methods from billing schema
const BILL_PAYMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'check', label: 'Check' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
];

const RANGE_OPTIONS = [
  { value: 'daily', label: 'Day' },
  { value: 'weekly', label: 'Week' },
  { value: 'monthly', label: 'Month' },
  { value: 'custom', label: 'Custom' },
];

// ── helpers ───────────────────────────────────────────────────────────────────

type RangeType = 'daily' | 'weekly' | 'monthly' | 'custom';

const toIsoDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const today = toIsoDate(new Date());

function calcRange(type: RangeType, from: string, to: string): { from: string; to: string } {
  const anchor = new Date(`${to || today}T00:00:00`);
  if (type === 'custom') return { from, to };
  if (type === 'daily') { const d = toIsoDate(anchor); return { from: d, to: d }; }
  if (type === 'weekly') {
    const f = new Date(anchor); f.setDate(anchor.getDate() - anchor.getDay());
    const t = new Date(f); t.setDate(f.getDate() + 6);
    return { from: toIsoDate(f), to: toIsoDate(t) };
  }
  const f = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const t = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return { from: toIsoDate(f), to: toIsoDate(t) };
}

const peso = (v: number) =>
  `${v < 0 ? '-' : ''}₱${Math.abs(v).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const asDate = (iso: string) => new Date(`${iso}T00:00:00`);
const longDate = (iso: string) =>
  asDate(iso).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const shortDate = (iso: string) => asDate(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
const rangeLabel = (from: string, to: string) => (from === to ? longDate(from) : `${shortDate(from)} to ${longDate(to)}`);

// ── types ─────────────────────────────────────────────────────────────────────

type BalanceRow = {
  date: string;
  salesByMode: Record<string, number>;
  totalSales: number;
  expensesByPaymentMethod: Record<string, number>;
  expensesByCategory: Record<string, number>;
  totalExpenses: number;
  balance: number;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  rows: BalanceRow[];
  totals: { totalSales: number; totalExpenses: number; balance: number };
  allPaymentModes: string[];
  allBillPaymentMethods: string[];
};

const th = 'px-5 py-2.5 text-left text-[13px] font-normal text-muted-foreground';
const td = 'px-5 py-2.5';
const num = 'text-right tabular-nums';

// KPI tile that opens the page behind the number.
function KpiLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring [&>*]:h-full [&>*]:transition-colors hover:[&>*]:bg-muted/40"
    >
      {children}
    </Link>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function BalanceReportTab() {
  // ponytail: "this month" is the safe default and always lands on seeded data.
  const [rangeType, setRangeType] = useState<RangeType>('monthly');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);

  const [rawData, setRawData] = useState<ApiResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Key of the last request that finished; loading = the current request has not finished yet.
  const [settledKey, setSettledKey] = useState<string | null>(null);

  const [excludedPaymentModes, setExcludedPaymentModes] = useState<string[]>([]);
  const [excludedBillMethods, setExcludedBillMethods] = useState<string[]>([]);

  const activeRange = useMemo(
    () => calcRange(rangeType, fromDate, toDate),
    [rangeType, fromDate, toDate]
  );
  const isCustom = rangeType === 'custom';
  const rangeInvalid = !activeRange.from || !activeRange.to || activeRange.from > activeRange.to;
  const requestKey = `${activeRange.from}|${activeRange.to}|${reloadKey}`;
  const isLoading = !rangeInvalid && settledKey !== requestKey;

  // Refetch whenever the range changes; the previous report stays on screen, dimmed, until the next one lands.
  useEffect(() => {
    if (rangeInvalid) return;
    const controller = new AbortController();
    fetch(`/api/reports/balance-report?dateFrom=${activeRange.from}&dateTo=${activeRange.to}`, { signal: controller.signal })
      .then(async (res) => {
        const json: ApiResponse = await res.json();
        if (!res.ok || !json.success) throw new Error(json.message || 'The server did not return a report.');
        setRawData(json);
        setError(null);
        setSettledKey(requestKey);
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : 'Unknown error');
        setSettledKey(requestKey);
      });
    return () => controller.abort();
  }, [activeRange.from, activeRange.to, rangeInvalid, requestKey]);

  // ── Client-side exemption filtering ──────────────────────────────────────

  const filteredRows = useMemo<BalanceRow[]>(() => {
    if (!rawData) return [];
    return rawData.rows.map((row) => {
      let filteredSales = 0;
      const filteredSalesByMode: Record<string, number> = {};
      for (const [mode, amount] of Object.entries(row.salesByMode)) {
        if (!excludedPaymentModes.includes(mode)) {
          filteredSalesByMode[mode] = amount;
          filteredSales += amount;
        }
      }

      let filteredExpenses = 0;
      const filteredExpByMethod: Record<string, number> = {};
      const excludedMethodAmounts = Object.entries(row.expensesByPaymentMethod)
        .filter(([m]) => excludedBillMethods.includes(m))
        .reduce((sum, [, a]) => sum + a, 0);
      const totalBillAmount = Object.values(row.expensesByPaymentMethod).reduce((a, b) => a + b, 0);

      for (const [method, amount] of Object.entries(row.expensesByPaymentMethod)) {
        if (!excludedBillMethods.includes(method)) {
          filteredExpByMethod[method] = amount;
          filteredExpenses += amount;
        }
      }

      // Scale categories proportionally when methods are excluded
      const scale = totalBillAmount > 0
        ? (totalBillAmount - excludedMethodAmounts) / totalBillAmount
        : 1;
      const filteredExpByCategory: Record<string, number> = {};
      for (const [cat, amount] of Object.entries(row.expensesByCategory)) {
        const scaled = amount * scale;
        if (scaled > 0) filteredExpByCategory[cat] = scaled;
      }

      return {
        ...row,
        salesByMode: filteredSalesByMode,
        totalSales: filteredSales,
        expensesByPaymentMethod: filteredExpByMethod,
        expensesByCategory: filteredExpByCategory,
        totalExpenses: filteredExpenses,
        balance: filteredSales - filteredExpenses,
      };
    });
  }, [rawData, excludedPaymentModes, excludedBillMethods]);

  const grandTotals = useMemo(
    () =>
      filteredRows.reduce(
        (acc, r) => ({
          totalSales: acc.totalSales + r.totalSales,
          totalExpenses: acc.totalExpenses + r.totalExpenses,
          balance: acc.balance + r.balance,
        }),
        { totalSales: 0, totalExpenses: 0, balance: 0 }
      ),
    [filteredRows]
  );

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of filteredRows) {
      for (const [cat, amount] of Object.entries(row.expensesByCategory)) {
        map.set(cat, (map.get(cat) ?? 0) + amount);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filteredRows]);

  const salesModeOptions = useMemo(() => {
    const modes = new Set<string>([...SALES_PAYMENT_MODES, ...(rawData?.allPaymentModes ?? [])]);
    return Array.from(modes).map((m) => ({ value: m, label: formatPaymentMode(m) }));
  }, [rawData]);

  const chartData = useMemo<LineChartDatum[]>(() => {
    const step = Math.max(1, Math.ceil(filteredRows.length / 6));
    return filteredRows.map((row, i) => ({
      key: row.date,
      label: longDate(row.date),
      axisLabel: i % step === 0 || i === filteredRows.length - 1 ? shortDate(row.date) : undefined,
      values: { sales: row.totalSales, spent: row.totalExpenses },
    }));
  }, [filteredRows]);

  // Text summary under the chart, so no value lives only in a tooltip.
  const chartSummary = useMemo(() => {
    if (filteredRows.length < 2) return '';
    const best = filteredRows.reduce((a, b) => (b.totalSales > a.totalSales ? b : a));
    const low = filteredRows.reduce((a, b) => (b.balance < a.balance ? b : a));
    return `Best sales day ${peso(best.totalSales)} on ${shortDate(best.date)}. Lowest balance ${peso(low.balance)} on ${shortDate(low.date)}.`;
  }, [filteredRows]);

  const spendRatio = grandTotals.totalSales > 0 ? (grandTotals.totalExpenses / grandTotals.totalSales) * 100 : 0;
  const daysWithSales = filteredRows.filter((r) => r.totalSales > 0).length;
  const exemptionCount = excludedPaymentModes.length + excludedBillMethods.length;
  const firstLoad = isLoading && !rawData;
  const isEmpty = !!rawData && !isLoading && filteredRows.length === 0;

  const statusText = isLoading ? '' : `${filteredRows.length} ${filteredRows.length === 1 ? 'day' : 'days'}${exemptionCount ? `, ${exemptionCount} ${exemptionCount === 1 ? 'exemption' : 'exemptions'}` : ''}`;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <FilterBar>
        <FilterField label="Range" className="flex-none">
          <SegmentedControl
            label="Range"
            options={RANGE_OPTIONS}
            value={rangeType}
            onValueChange={(v) => setRangeType(v as RangeType)}
            className="[&_button]:min-h-7"
          />
        </FilterField>

        {isCustom ? (
          <>
            <FilterField label="From" className="flex-none">
              <DatePicker value={fromDate} onChange={setFromDate} />
            </FilterField>
            <FilterField label="To" className="flex-none">
              <DatePicker value={toDate} onChange={setToDate} />
            </FilterField>
          </>
        ) : (
          <FilterField label="Date" className="flex-none">
            <DatePicker
              value={toDate}
              onChange={(val) => { setToDate(val); setFromDate(val); }}
            />
          </FilterField>
        )}

        {/* Arc MultiSelect draws its own label; restyle it to match FilterField. */}
        <MultiSelect
          label="Exempt from sales"
          placeholder="All payment modes"
          options={salesModeOptions}
          value={excludedPaymentModes}
          onValueChange={setExcludedPaymentModes}
          className="min-w-52 flex-1 gap-1.5! [&>span:first-child]:text-[13px] [&>span:first-child]:font-normal [&>span:first-child]:text-muted-foreground"
        />
        <MultiSelect
          label="Exempt from budget"
          placeholder="All payment methods"
          options={BILL_PAYMENT_METHODS}
          value={excludedBillMethods}
          onValueChange={setExcludedBillMethods}
          className="min-w-52 flex-1 gap-1.5! [&>span:first-child]:text-[13px] [&>span:first-child]:font-normal [&>span:first-child]:text-muted-foreground"
        />
      </FilterBar>

      {rangeInvalid ? (
        <Alert tone="warning" title="Check the dates">
          From must be on or before To.
        </Alert>
      ) : null}

      {error && !isLoading ? (
        <Alert tone="danger" title="Could not load the balance report">
          <p>{error}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </Button>
        </Alert>
      ) : null}

      {/* ── KPIs ── */}
      {firstLoad ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} className="p-5"><Skeleton label="Loading figures" lines={2} /></Card>
          ))}
        </div>
      ) : rawData ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiLink href="/daily-sales">
            <KpiCard
              label="Sales"
              value={grandTotals.totalSales}
              prefix="₱"
              decimals={2}
              context={`${daysWithSales} ${daysWithSales === 1 ? 'day' : 'days'} with sales · open daily sales`}
            />
          </KpiLink>
          <KpiLink href="/budget">
            <KpiCard
              label="Budget spent"
              value={grandTotals.totalExpenses}
              prefix="₱"
              decimals={2}
              context="Bills except void and rejected · open budget"
            />
          </KpiLink>
          <KpiCard
            label="Balance"
            value={Math.abs(grandTotals.balance)}
            prefix={grandTotals.balance < 0 ? '-₱' : '₱'}
            decimals={2}
            context={grandTotals.balance < 0 ? 'Spending is ahead of sales' : 'Sales cover the budget spent'}
          />
          <KpiCard
            label="Spend ratio"
            value={spendRatio}
            suffix="%"
            decimals={1}
            context="Budget spent as a share of sales"
          />
        </div>
      ) : null}

      {isEmpty ? (
        <Card className="p-0">
          <EmptyState
            title="Nothing in this range"
            description="No sales or budget spending between these dates. Try this month."
            action={
              <Button variant="outline" onClick={() => { setRangeType('monthly'); setToDate(today); setFromDate(today); }}>
                Show this month
              </Button>
            }
          />
        </Card>
      ) : null}

      {/* ── Trend chart ── */}
      {(firstLoad || filteredRows.length >= 2) && !isEmpty ? (
        <Card className="gap-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <InViewTitle text="Sales against budget spent" variant="blur" as="h2" className="text-base font-medium" />
              <p className="text-sm text-muted-foreground">
                {isLoading ? <TextShimmer>Loading report…</TextShimmer> : chartSummary}
              </p>
            </div>
            <TextMorph className="text-sm text-muted-foreground tabular-nums">
              {rangeLabel(activeRange.from, activeRange.to)}
            </TextMorph>
          </div>
          <LineChart
            label="Sales and budget spent per day"
            data={chartData}
            series={[
              { key: 'sales', label: 'Sales' },
              { key: 'spent', label: 'Budget spent', dashed: true },
            ]}
            formatValue={(v) => peso(v)}
            formatTick={(v) => `₱${new Intl.NumberFormat('en-PH', { notation: 'compact' }).format(v)}`}
            loading={isLoading}
            height={240}
          />
        </Card>
      ) : null}

      {/* ── Daily balance table ── */}
      {!isEmpty && (firstLoad || filteredRows.length > 0) ? (
        <DataPanel
          title="Daily balance"
          description={statusText || undefined}
          actions={
            <>
              {isLoading ? <TextShimmer className="text-sm">Loading report…</TextShimmer> : null}
              <Button variant="ghost" size="sm" asChild>
                <Link href="/daily-sales">Daily sales <ArrowUpRight aria-hidden="true" /></Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/budget">Budget <ArrowUpRight aria-hidden="true" /></Link>
              </Button>
            </>
          }
        >
          {firstLoad ? (
            <div className="p-5"><Skeleton label="Loading daily balance" lines={6} /></div>
          ) : (
            <div className={`overflow-x-auto transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
              <table className="w-full text-sm">
                <thead className="bg-muted/40">
                  <tr>
                    <th className={th}>Date</th>
                    <th className={`${th} text-right`}>Sales</th>
                    <th className={`${th} text-right`}>Budget spent</th>
                    <th className={`${th} text-right`}>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => (
                    <tr key={row.date} className="border-t hover:bg-muted/30">
                      <td className={`${td} whitespace-nowrap`}>{longDate(row.date)}</td>
                      <td className={`${td} ${num}`}>{peso(row.totalSales)}</td>
                      <td className={`${td} ${num} ${row.totalExpenses === 0 ? 'text-muted-foreground' : ''}`}>
                        {peso(row.totalExpenses)}
                      </td>
                      <td className={`${td} ${num} font-medium ${row.balance < 0 ? 'text-(--danger)' : ''}`}>
                        {peso(row.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t bg-muted/40 font-medium">
                  <tr>
                    <td className={td}>Total</td>
                    <td className={`${td} ${num}`}>{peso(grandTotals.totalSales)}</td>
                    <td className={`${td} ${num}`}>{peso(grandTotals.totalExpenses)}</td>
                    <td className={`${td} ${num} ${grandTotals.balance < 0 ? 'text-(--danger)' : ''}`}>
                      {peso(grandTotals.balance)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </DataPanel>
      ) : null}

      {/* ── Budget spent by category ── */}
      {categoryTotals.length > 0 ? (
        <DataPanel
          title="Budget spent by category"
          description={`${categoryTotals.length} ${categoryTotals.length === 1 ? 'category' : 'categories'}`}
          actions={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/budget">Open budget <ArrowUpRight aria-hidden="true" /></Link>
            </Button>
          }
        >
          <div className={`overflow-x-auto transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-muted/40">
                <tr>
                  <th className={th}>Category</th>
                  <th className={`${th} text-right`}>Amount</th>
                  <th className={`${th} w-1/3 text-right`}>Share of budget</th>
                </tr>
              </thead>
              <tbody>
                {categoryTotals.map(([cat, amount]) => {
                  const share = grandTotals.totalExpenses > 0 ? (amount / grandTotals.totalExpenses) * 100 : 0;
                  return (
                    <tr key={cat} className="border-t hover:bg-muted/30">
                      <td className={td}>{cat}</td>
                      <td className={`${td} ${num}`}>{peso(amount)}</td>
                      <td className={td}>
                        <div className="flex items-center justify-end gap-3">
                          <div className="hidden h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-muted sm:block" aria-hidden="true">
                            <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                          </div>
                          <span className="w-14 text-right tabular-nums text-muted-foreground">{share.toFixed(1)}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t bg-muted/40 font-medium">
                <tr>
                  <td className={td}>Total</td>
                  <td className={`${td} ${num}`}>{peso(grandTotals.totalExpenses)}</td>
                  <td className={`${td} ${num}`}>100%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </DataPanel>
      ) : null}
    </div>
  );
}
