import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { toNumber } from "@/lib/coerce";

export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = 1000;

const nextDay = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

// Sales API amount per day, the same rows and day boundary (UTC cast) rpc_sales_api_performance totals.
// ponytail: sums every sales_api row; matches the RPC while every API buyer belongs to a leader's group (true for the seed).
export async function GET(request: NextRequest) {
  const dateFrom = request.nextUrl.searchParams.get("dateFrom") ?? "";
  const dateTo = request.nextUrl.searchParams.get("dateTo") ?? "";

  if (!ISO_DATE.test(dateFrom) || !ISO_DATE.test(dateTo) || dateFrom > dateTo) {
    return NextResponse.json({ success: false, message: "Pick a valid From and To date." }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const totals = new Map<string, number>();

    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("sales_api")
        .select("transdate, amount")
        .gte("transdate", `${dateFrom}T00:00:00Z`)
        .lt("transdate", `${nextDay(dateTo)}T00:00:00Z`)
        .order("id")
        .range(from, from + PAGE - 1);

      if (error) throw error;

      for (const row of data ?? []) {
        const day = new Date(String(row.transdate)).toISOString().slice(0, 10);
        totals.set(day, (totals.get(day) ?? 0) + toNumber(row.amount));
      }

      if (!data || data.length < PAGE) break;
    }

    const days: Array<{ date: string; sales: number }> = [];
    for (let day = dateFrom; day <= dateTo; day = nextDay(day)) {
      days.push({ date: day, sales: Math.round((totals.get(day) ?? 0) * 100) / 100 });
    }

    return NextResponse.json({ success: true, days });
  } catch {
    return NextResponse.json({ success: false, message: "Failed to load the sales trend." }, { status: 500 });
  }
}
