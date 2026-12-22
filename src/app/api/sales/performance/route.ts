import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { toNumber, toStringValue } from "@/lib/coerce";
import { SalesDataset } from "@/types/sales";
import { AgentPerformance } from "@/types/dashboard";

export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

type PerformanceRow = Record<string, unknown>;

function normalizeSalesDataset(rows: PerformanceRow[], trends: Map<string, { date: string; sales: number }[]>): SalesDataset {
  const agents: AgentPerformance[] = rows.map((row, index) => {
    const name = toStringValue(row.leader_name) ?? `Leader ${index + 1}`;
    const sales = toNumber(row.sales);
    const expenses = toNumber(row.expenses);
    const targetRatio = toNumber(row.target_ratio);
    return {
      id: name,
      name,
      sales,
      expenses,
      target: expenses * targetRatio,
      targetRatio,
      actualRatio: toNumber(row.actual_ratio),
      conversionRate: toNumber(row.perf_perc),
      status: sales > 0 ? "active" : "idle",
      rank: toNumber(row.rank_number) || index + 1,
      bottles: toNumber(row.bottle_count),
      newMembers: toNumber(row.new_members),
      activeMembers: toNumber(row.active_count),
      memberCount: toNumber(row.member_count),
      trend: trends.get(name.toUpperCase()) ?? [],
    };
  });

  const sum = (pick: (agent: AgentPerformance) => number) => agents.reduce((total, agent) => total + pick(agent), 0);
  const avgPerformance = agents.length > 0 ? sum((agent) => agent.conversionRate) / agents.length : 0;

  return {
    label: "Leader performance from GG sales and expenses",
    summary: [
      { id: "sales", label: "Total sales", value: sum((agent) => agent.sales), prefix: "₱", decimals: 2 },
      { id: "bottles", label: "Bottles", value: sum((agent) => agent.bottles ?? 0) },
      { id: "new-members", label: "New members", value: sum((agent) => agent.newMembers ?? 0) },
      { id: "active-members", label: "Active members", value: sum((agent) => agent.activeMembers ?? 0) },
      { id: "performance", label: "Avg performance", value: avgPerformance, suffix: "%", decimals: 1, context: "Against the target ratio" },
    ],
    agents,
  };
}

export async function GET(request: NextRequest) {
  const dateFrom = request.nextUrl.searchParams.get("dateFrom") ?? "";
  const dateTo = request.nextUrl.searchParams.get("dateTo") ?? "";

  if (!ISO_DATE.test(dateFrom) || !ISO_DATE.test(dateTo)) {
    return NextResponse.json(
      { success: false, message: "Pick a valid From and To date.", error: { code: "BAD_REQUEST" } },
      { status: 400 },
    );
  }

  try {
    const supabase = getSupabaseAdminClient();
    const [performance, leaders, metrics] = await Promise.all([
      supabase.rpc("rpc_sales_api_performance", { p_date_from: dateFrom, p_date_to: dateTo }),
      supabase.from("leader").select("leader_id, leader_name"),
      // ponytail: newest 1000 rows (6 leaders x ~166 days); older points drop off longer custom ranges.
      supabase
        .from("metrics")
        .select("leader_id, sales, sales_date")
        .gte("sales_date", dateFrom)
        .lte("sales_date", dateTo)
        .order("sales_date", { ascending: false }),
    ]);

    if (performance.error) {
      return NextResponse.json(
        {
          success: false,
          message: "Failed to fetch sales performance.",
          error: { code: performance.error.code ?? "SUPABASE_RPC_ERROR", details: performance.error.message },
        },
        { status: 500 },
      );
    }

    // The sparkline is extra: a failed trend query leaves the cards without one instead of failing the page.
    const leaderNames = new Map<string, string>();
    for (const leader of leaders.data ?? []) {
      const name = toStringValue(leader.leader_name);
      if (name) leaderNames.set(String(leader.leader_id), name.toUpperCase());
    }
    const trends = new Map<string, { date: string; sales: number }[]>();
    for (const metric of [...(metrics.data ?? [])].reverse()) {
      const name = leaderNames.get(String(metric.leader_id));
      if (!name) continue;
      const list = trends.get(name) ?? [];
      list.push({ date: String(metric.sales_date), sales: toNumber(metric.sales) });
      trends.set(name, list);
    }

    const rows = Array.isArray(performance.data) ? (performance.data as PerformanceRow[]) : [];
    // rawData stays for the Daily Sales metrics tab, which reads the RPC rows directly.
    return NextResponse.json({ success: true, data: normalizeSalesDataset(rows, trends), rawData: rows });
  } catch (error) {
    const safeMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      {
        success: false,
        message: "Unexpected server error while loading sales performance.",
        error: { code: "SERVER_ERROR", details: safeMessage },
      },
      { status: 500 },
    );
  }
}
