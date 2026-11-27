import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { rebuildInventoryMovementDaily } from "@/lib/rebuildInventoryMovementDaily";
import {
  buildDirectInsertPayload,
  normalizeDailySalesPayload,
  validatePaymentAmounts,
  type JsonObject,
} from "@/lib/dailySalesPayload";

export const dynamic = "force-dynamic";

function readId(value: unknown) {
  const id = typeof value === "string" ? Number(value) : value;
  return typeof id === "number" && Number.isInteger(id) && id > 0 ? id : null;
}

// Load one sale line for the Encoder's edit mode.
export async function GET(request: NextRequest) {
  const id = readId(request.nextUrl.searchParams.get("id"));

  if (!id) {
    return NextResponse.json({ success: false, message: "Missing or invalid id." }, { status: 400 });
  }

  const { data, error } = await getSupabaseAdminClient()
    .from("daily_sales")
    .select("*")
    .eq("daily_sales_id", id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ success: false, message: "Failed to load sale." }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ success: false, message: "Sale not found." }, { status: 404 });
  }

  return NextResponse.json({ success: true, row: data });
}

// Update one sale line. Only the columns the Encoder form owns are written;
// the rest (third payment, GG Trans No.) keep their saved values.
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as unknown;

  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { success: false, message: "Invalid payload. Expected a JSON object." },
      { status: 400 },
    );
  }

  const id = readId((body as JsonObject).daily_sales_id);

  if (!id) {
    return NextResponse.json(
      { success: false, message: "Missing or invalid daily_sales_id." },
      { status: 400 },
    );
  }

  const payload = normalizeDailySalesPayload(body as JsonObject);
  const paymentValidationError = validatePaymentAmounts(payload);

  if (paymentValidationError) {
    return NextResponse.json({ success: false, message: paymentValidationError }, { status: 400 });
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("daily_sales")
    .update(buildDirectInsertPayload(payload))
    .eq("daily_sales_id", id)
    .select("daily_sales_id")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      {
        success: false,
        message: error.message || "Failed to save changes.",
        error: { code: error.code, details: error.details },
      },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json(
      { success: false, message: "Sale not found. It may have been deleted." },
      { status: 404 },
    );
  }

  const inventoryMovementRebuildWarning = await rebuildInventoryMovementDaily(supabase);

  return NextResponse.json({ success: true, data, inventoryMovementRebuildWarning });
}
