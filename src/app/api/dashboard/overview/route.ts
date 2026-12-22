import { NextResponse } from "next/server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";
import { isPathAllowedForRole, normalizeAppRole } from "@/lib/auth/roles";
import { toNumber, toStringValue } from "@/lib/coerce";
import type {
  DashboardDay,
  DashboardOperations,
  DashboardOverview,
  DashboardRangeBreakdown,
  DashboardRecentPof,
} from "@/types/dashboard";

export const dynamic = "force-dynamic";

type Admin = ReturnType<typeof getSupabaseAdminClient>;
type Line = Record<string, unknown>;

const PAGE = 1000; // PostgREST max_rows
const LINE_COLUMNS =
  "daily_sales_id, trans_date, pof_number, gg_trans_no, member_name, is_new_member, package_type, bottle_count, sales, mode_of_payment, sales_two, mode_of_payment_two, sales_three, mode_of_payment_three";
const DENOMINATIONS: [string, number][] = [
  ["pcs_one_thousand", 1000], ["pcs_five_hundred", 500], ["pcs_two_hundred", 200], ["pcs_one_hundred", 100],
  ["pcs_fifty", 50], ["pcs_twenty", 20], ["pcs_ten", 10], ["pcs_five", 5], ["pcs_one", 1], ["pcs_cents", 0.01],
];
const PRIORITY = ["urgent", "high", "standard", "low"];

const addDays = (iso: string, days: number) => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

async function canSeeOperations() {
  if (process.env.NEXT_PUBLIC_DEV_BYPASS_AUTH === "true") return true;
  const server = await getSupabaseServerClient();
  const { data: { user } } = await server.auth.getUser();
  if (!user) return false;
  const { data: profile } = await getSupabaseAdminClient()
    .from("app_user_profiles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  return isPathAllowedForRole(normalizeAppRole(profile?.role), "/budget");
}

async function fetchLines(supabase: Admin, from: string, to: string) {
  const lines: Line[] = [];
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await supabase
      .from("daily_sales")
      .select(LINE_COLUMNS)
      .gte("trans_date", from)
      .lte("trans_date", to)
      .order("daily_sales_id", { ascending: true })
      .range(start, start + PAGE - 1);
    if (error) throw new Error(error.message);
    lines.push(...((data ?? []) as Line[]));
    if (!data || data.length < PAGE) return lines;
  }
}

// `sales` is the line total; sales_two and sales_three are the parts paid another way.
function payments(line: Line): [string, number][] {
  const two = toNumber(line.sales_two);
  const three = toNumber(line.sales_three);
  const slots: [string, number][] = [[toStringValue(line.mode_of_payment) ?? "Other", toNumber(line.sales) - two - three]];
  if (two > 0) slots.push([toStringValue(line.mode_of_payment_two) ?? "Other", two]);
  if (three > 0) slots.push([toStringValue(line.mode_of_payment_three) ?? "Other", three]);
  return slots;
}

function summarizeDays(lines: Line[], from: string, to: string): DashboardDay[] {
  const days = new Map<string, { sales: number; pofs: Set<string>; bottles: number; members: Set<string> }>();
  for (let date = from; date <= to; date = addDays(date, 1)) {
    days.set(date, { sales: 0, pofs: new Set(), bottles: 0, members: new Set() });
  }
  for (const line of lines) {
    const day = days.get(String(line.trans_date));
    if (!day) continue;
    day.sales += toNumber(line.sales);
    day.bottles += toNumber(line.bottle_count);
    day.pofs.add(String(line.pof_number));
    if (line.is_new_member === true) day.members.add(String(line.member_name));
  }
  return [...days].map(([date, day]) => ({
    date,
    sales: Math.round(day.sales * 100) / 100,
    orders: day.pofs.size,
    bottles: day.bottles,
    newMembers: day.members.size,
  }));
}

function summarizeRange(lines: Line[], from: string): DashboardRangeBreakdown {
  const byMode = new Map<string, number>();
  const members = new Map<string, { pofs: Set<string>; sales: number }>();
  for (const line of lines) {
    if (String(line.trans_date) < from) continue;
    for (const [mode, amount] of payments(line)) byMode.set(mode, (byMode.get(mode) ?? 0) + amount);
    const name = toStringValue(line.member_name);
    if (!name) continue;
    const member = members.get(name) ?? { pofs: new Set<string>(), sales: 0 };
    member.pofs.add(String(line.pof_number));
    member.sales += toNumber(line.sales);
    members.set(name, member);
  }
  return {
    byMode: [...byMode]
      .map(([mode, amount]) => ({ mode, amount: Math.round(amount * 100) / 100 }))
      .sort((a, b) => b.amount - a.amount),
    topMembers: [...members]
      .map(([name, member]) => ({ name, orders: member.pofs.size, sales: Math.round(member.sales * 100) / 100 }))
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 5),
  };
}

function recentPofs(lines: Line[], date: string): DashboardRecentPof[] {
  const pofs = new Map<string, { lastId: number; member: string; packages: string[]; sales: number; mode: string; synced: boolean }>();
  for (const line of lines) {
    if (String(line.trans_date) !== date) continue;
    const key = String(line.pof_number);
    const pof = pofs.get(key) ?? {
      lastId: 0,
      member: toStringValue(line.member_name) ?? "Walk-in",
      packages: [],
      sales: 0,
      mode: toStringValue(line.mode_of_payment) ?? "",
      synced: Boolean(toStringValue(line.gg_trans_no)),
    };
    pof.lastId = Math.max(pof.lastId, toNumber(line.daily_sales_id));
    pof.sales += toNumber(line.sales);
    const pkg = toStringValue(line.package_type);
    if (pkg) pof.packages.push(pkg);
    pofs.set(key, pof);
  }
  return [...pofs]
    .sort(([, a], [, b]) => b.lastId - a.lastId)
    .slice(0, 6)
    .map(([pofNumber, pof]) => ({
      pofNumber,
      member: pof.member,
      packages: pof.packages.length > 1 ? `${pof.packages[0]} +${pof.packages.length - 1}` : (pof.packages[0] ?? ""),
      sales: Math.round(pof.sales * 100) / 100,
      mode: pof.mode,
      synced: pof.synced,
    }));
}

async function cashOnHand(supabase: Admin, date: string) {
  const { data, error } = await supabase
    .from("cash_on_hand")
    .select("*")
    .lte("trans_date", date)
    .order("trans_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as Line;
  const amount = DENOMINATIONS.reduce((total, [column, value]) => total + toNumber(row[column]) * value, 0);
  return { date: String(row.trans_date), amount: Math.round(amount * 100) / 100 };
}

async function operations(supabase: Admin, monthStart: string): Promise<DashboardOperations> {
  const [bills, pcfLatest, pcfOpen] = await Promise.all([
    supabase
      .from("bills")
      .select("id, reference_no, request_date, status, total_amount, priority_level, vendors(name)")
      .in("status", ["awaiting_approval", "paid"]),
    supabase
      .from("pcf_transactions")
      .select("balance")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("pcf_transactions")
      .select("amount_out")
      .eq("transaction_type", "expense")
      .eq("is_liquidated", false)
      .in("status", ["approved", "paid"]),
  ]);
  const failed = bills.error ?? pcfLatest.error ?? pcfOpen.error;
  if (failed) throw new Error(failed.message);

  const rows = (bills.data ?? []) as Line[];
  const pending = rows
    .filter((bill) => bill.status === "awaiting_approval")
    .sort(
      (a, b) =>
        PRIORITY.indexOf(String(a.priority_level)) - PRIORITY.indexOf(String(b.priority_level)) ||
        String(b.request_date).localeCompare(String(a.request_date)),
    );
  const vendorName = (bill: Line) => {
    const vendor = bill.vendors as { name?: unknown } | { name?: unknown }[] | null;
    return toStringValue(Array.isArray(vendor) ? vendor[0]?.name : vendor?.name) ?? "Unknown vendor";
  };

  return {
    pendingBills: pending.slice(0, 4).map((bill) => ({
      id: String(bill.id),
      referenceNo: String(bill.reference_no),
      vendor: vendorName(bill),
      amount: toNumber(bill.total_amount),
      priority: String(bill.priority_level),
      requestDate: String(bill.request_date),
    })),
    pendingCount: pending.length,
    pendingTotal: pending.reduce((total, bill) => total + toNumber(bill.total_amount), 0),
    paidThisMonth: rows
      .filter((bill) => bill.status === "paid" && String(bill.request_date) >= monthStart)
      .reduce((total, bill) => total + toNumber(bill.total_amount), 0),
    pcfBalance: toNumber((pcfLatest.data as Line | null)?.balance),
    pcfUnliquidatedCount: pcfOpen.data?.length ?? 0,
    pcfUnliquidatedTotal: (pcfOpen.data ?? []).reduce((total, row) => total + toNumber(row.amount_out), 0),
  };
}

export async function GET() {
  try {
    const supabase = getSupabaseAdminClient();
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

    // Open on the latest day with sales, so a quiet morning (or an old seed) never shows a blank board.
    const latest = await supabase
      .from("daily_sales")
      .select("trans_date")
      .lte("trans_date", today)
      .order("trans_date", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latest.error) throw new Error(latest.error.message);
    const anchorDate = toStringValue(latest.data?.trans_date) ?? today;
    const from = addDays(anchorDate, -89);

    const [lines, cash, showOperations] = await Promise.all([
      fetchLines(supabase, from, anchorDate),
      cashOnHand(supabase, anchorDate),
      canSeeOperations(),
    ]);

    const overview: DashboardOverview = {
      anchorDate,
      isToday: anchorDate === today,
      days: summarizeDays(lines, from, anchorDate),
      ranges: { "30": summarizeRange(lines, addDays(anchorDate, -29)), "90": summarizeRange(lines, from) },
      recentPofs: recentPofs(lines, anchorDate),
      cashOnHand: cash,
      operations: showOperations ? await operations(supabase, `${anchorDate.slice(0, 8)}01`) : null,
    };

    return NextResponse.json({ success: true, data: overview });
  } catch (error) {
    const details = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { success: false, message: "Failed to load the dashboard.", error: { code: "SERVER_ERROR", details } },
      { status: 500 },
    );
  }
}
