import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MAX_REFERENCE_LENGTH = 200;
const MAX_BOTTLES = 100000;

const REFERENCE_COLUMNS = {
  1: "reference_number",
  2: "reference_number_two",
  3: "reference_number_three",
} as const;

const RETURN_COLUMNS =
  "daily_sales_id,bottle_count,released_count,to_follow_count,reference_number,reference_number_two,reference_number_three";

function fail(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

// Corrects the bottle count or one payment reference of a single daily_sales row (one POF line)
// without re-encoding the POF. Allowed for sales + super_admin via the /api/daily-sales prefix.
//   { dailySalesId, field: "bottles", value: number }
//   { dailySalesId, field: "reference", slot: 1 | 2 | 3, value: string }
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const dailySalesId = Number(body?.dailySalesId);

  if (!Number.isInteger(dailySalesId) || dailySalesId <= 0) {
    return fail("Missing dailySalesId.", 400);
  }

  const supabase = getSupabaseAdminClient();
  let update: Record<string, number | string | null>;

  if (body?.field === "bottles") {
    const bottles = Number(body.value);
    if (body.value === "" || body.value == null || !Number.isInteger(bottles) || bottles < 0 || bottles > MAX_BOTTLES) {
      return fail("Bottles must be a whole number, 0 or more.", 400);
    }

    const { data: current, error: readError } = await supabase
      .from("daily_sales")
      .select("to_follow_count")
      .eq("daily_sales_id", dailySalesId)
      .maybeSingle();

    if (readError) {
      return fail("Failed to load sale.", 500);
    }
    if (!current) {
      return fail("Sale not found.", 404);
    }

    // Released follows the new total; bottles still to follow stay as encoded (capped at the total).
    const toFollow = Math.min(Math.max(Number(current.to_follow_count) || 0, 0), bottles);
    update = { bottle_count: bottles, to_follow_count: toFollow, released_count: bottles - toFollow };
  } else if (body?.field === "reference") {
    const column = REFERENCE_COLUMNS[Number(body.slot) as keyof typeof REFERENCE_COLUMNS];
    const reference = typeof body.value === "string" ? body.value.trim() : null;

    if (!column) {
      return fail("Invalid payment slot.", 400);
    }
    if (reference === null) {
      return fail("Missing reference.", 400);
    }
    if (reference.length > MAX_REFERENCE_LENGTH) {
      return fail(`Reference must be ${MAX_REFERENCE_LENGTH} characters or less.`, 400);
    }

    update = { [column]: reference || null };
  } else {
    return fail("Unknown field.", 400);
  }

  const { data, error } = await supabase
    .from("daily_sales")
    .update(update)
    .eq("daily_sales_id", dailySalesId)
    .select(RETURN_COLUMNS)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      {
        success: false,
        message: "Failed to update sale",
        error: { code: error.code, details: error.details, message: error.message },
      },
      { status: 500 },
    );
  }

  if (!data) {
    return fail("Sale not found.", 404);
  }

  return NextResponse.json({ success: true, row: data });
}
