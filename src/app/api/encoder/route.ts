import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { isIsoDateString } from "@/lib/inventoryMovement";

export const dynamic = "force-dynamic";

const failure = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

type JsonObject = Record<string, unknown>;

async function readBody(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as unknown;
  return body && typeof body === "object" && !Array.isArray(body) ? (body as JsonObject) : null;
}

// Target ratio, leaders with their sales-to-expense ratio, and logged expenses for one date range.
export async function GET(request: NextRequest) {
  const dateFrom = request.nextUrl.searchParams.get("dateFrom")?.trim() ?? "";
  const dateTo = request.nextUrl.searchParams.get("dateTo")?.trim() ?? "";
  if (!isIsoDateString(dateFrom) || !isIsoDateString(dateTo) || dateFrom > dateTo) {
    return failure("Pick a valid From and To date.");
  }

  const supabase = getSupabaseAdminClient();
  const [ratio, leaders, metrics, expenses] = await Promise.all([
    supabase.rpc("rpc_get_target_ratio"),
    supabase.from("leader").select("leader_id, leader_name, is_active").order("leader_id"),
    supabase
      .from("metrics")
      .select("leader_id, sales, expense")
      .gte("sales_date", dateFrom)
      .lte("sales_date", dateTo)
      // ponytail: one row per leader per day, so 5000 covers ~2 years of 6 leaders; aggregate in SQL if it grows.
      .limit(5000),
    supabase
      .from("expenses")
      .select("expense_id, zero_one, expense_name, amount, remarks, expense_date")
      .gte("expense_date", dateFrom)
      .lte("expense_date", dateTo)
      .order("expense_date", { ascending: false })
      .order("expense_id", { ascending: false })
      .limit(2000),
  ]);

  const error = ratio.error ?? leaders.error ?? metrics.error ?? expenses.error;
  if (error) return failure(`Failed to load encoder data: ${error.message}`, 500);

  const totals = new Map<number, { sales: number; expense: number }>();
  for (const row of metrics.data ?? []) {
    const id = num(row.leader_id);
    const entry = totals.get(id) ?? { sales: 0, expense: 0 };
    entry.sales += num(row.sales);
    entry.expense += num(row.expense);
    totals.set(id, entry);
  }

  const ratioRows = (ratio.data ?? []) as Array<{ target_ratio: unknown }>;

  return NextResponse.json({
    success: true,
    targetRatio: num(ratioRows[0]?.target_ratio),
    leaders: (leaders.data ?? []).map((row) => {
      const id = num(row.leader_id);
      const total = totals.get(id) ?? { sales: 0, expense: 0 };
      return { id, name: String(row.leader_name ?? ""), isActive: row.is_active !== false, ...total };
    }),
    expenses: (expenses.data ?? []).map((row) => ({
      id: num(row.expense_id),
      zeroOne: String(row.zero_one ?? ""),
      expenseName: String(row.expense_name ?? ""),
      amount: num(row.amount),
      expenseDate: String(row.expense_date ?? ""),
      remarks: String(row.remarks ?? ""),
    })),
  });
}

// Saves the global target ratio (sales per peso of expense).
export async function PUT(request: NextRequest) {
  const body = await readBody(request);
  const targetRatio = Number(body?.targetRatio);
  if (!Number.isFinite(targetRatio) || targetRatio <= 0 || targetRatio > 1000) {
    return failure("Target ratio must be a number above 0.");
  }

  const { error } = await getSupabaseAdminClient()
    .from("target_ratio")
    .upsert({ id: 1, target_ratio: Math.round(targetRatio * 100) / 100 }, { onConflict: "id" });
  if (error) return failure(`Failed to save target ratio: ${error.message}`, 500);

  return NextResponse.json({ success: true });
}

// Logs one expense against a leader's group through rpc_add_expenses.
export async function POST(request: NextRequest) {
  const body = await readBody(request);
  if (!body) return failure("Invalid payload. Expected a JSON object.");

  const zeroOne = typeof body.zeroOne === "string" ? body.zeroOne.trim() : "";
  const expenseName = typeof body.expenseName === "string" ? body.expenseName.trim() : "";
  const remarks = typeof body.remarks === "string" ? body.remarks.trim() : "";
  const expenseDate = typeof body.expenseDate === "string" ? body.expenseDate.trim() : "";
  const amount = Number(body.amount);

  if (!zeroOne) return failure("Pick a leader.");
  if (!expenseName) return failure("Enter what the expense was for.");
  if (!Number.isFinite(amount) || amount <= 0) return failure("Amount must be more than 0.");
  if (!isIsoDateString(expenseDate)) return failure("Pick the expense date.");

  const { error } = await getSupabaseAdminClient().rpc("rpc_add_expenses", {
    i_zero_one: zeroOne,
    i_expense_name: expenseName,
    i_amount: Math.round(amount * 100) / 100,
    i_remarks: remarks,
    i_expense_date: expenseDate,
  });
  if (error) return failure(`Failed to add expense: ${error.message}`, 500);

  return NextResponse.json({ success: true });
}

// Turns a leader on or off for the sales metrics report.
export async function PATCH(request: NextRequest) {
  const body = await readBody(request);
  const leaderId = Number(body?.leaderId);
  if (!Number.isInteger(leaderId) || leaderId <= 0 || typeof body?.isActive !== "boolean") {
    return failure("Missing leaderId or isActive.");
  }

  const { error } = await getSupabaseAdminClient()
    .from("leader")
    .update({ is_active: body.isActive, date_updated: new Date().toISOString() })
    .eq("leader_id", leaderId);
  if (error) return failure(`Failed to update leader: ${error.message}`, 500);

  return NextResponse.json({ success: true });
}
