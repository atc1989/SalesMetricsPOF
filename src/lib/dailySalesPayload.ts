// Shared by the add and modify routes so both write the same daily_sales columns.
export type JsonObject = Record<string, unknown>;
type DailySalesInsertRow = {
  event_name?: string;
  trans_date?: string;
  pof_number?: string;
  member_name?: string;
  username?: string;
  is_new_member?: boolean;
  member_type?: string;
  package_type?: string;
  original_price?: number;
  quantity?: number;
  is_to_blister?: boolean;
  blister_count?: number;
  discount?: number;
  price_after_discount?: number;
  one_time_discount?: number;
  bottle_count?: number;
  released_count?: number;
  released_blpk_count?: number;
  to_follow_count?: number;
  to_follow_blpk_count?: number;
  sales?: number;
  mode_of_payment?: string | null;
  payment_type?: string | null;
  reference_number?: string | null;
  sales_two?: number;
  mode_of_payment_two?: string | null;
  payment_type_two?: string | null;
  reference_number_two?: string | null;
  remarks?: string;
  received_by?: string;
  collected_by?: string;
  fullfilment_date?: string;
  bag_type?: string | null;
  bag_quantity?: number;
  marketing_tool?: string | null;
  marketing_quantity?: number;
};

export function normalizeDailySalesPayload(payload: JsonObject): JsonObject {
  const normalized = { ...payload };

  if (typeof normalized.member_type === "string") {
    const memberType = normalized.member_type.trim().toUpperCase();

    if (memberType === "STOCKIST") {
      normalized.member_type = "MOBILE STOCKIST";
    } else {
      normalized.member_type = memberType;
    }
  }

  if (typeof normalized.pof_number === "string") {
    normalized.pof_number = normalized.pof_number.trim().replace(/\s*-\s*/g, " - ");
  }

  return normalized;
}

function readString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function readNullableString(value: unknown) {
  if (value == null) {
    return null;
  }

  return typeof value === "string" ? value : null;
}

function readNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function readBoolean(value: unknown) {
  return typeof value === "boolean" ? value : undefined;
}

export function buildDirectInsertPayload(payload: JsonObject): DailySalesInsertRow {
  return {
    event_name: readString(payload.event_name),
    trans_date: readString(payload.trans_date),
    pof_number: readString(payload.pof_number),
    member_name: readString(payload.member_name),
    username: readString(payload.username),
    is_new_member: readBoolean(payload.is_new_member),
    member_type: readString(payload.member_type),
    package_type: readString(payload.package_type),
    original_price: readNumber(payload.original_price),
    quantity: readNumber(payload.quantity),
    is_to_blister: readBoolean(payload.is_to_blister),
    blister_count: readNumber(payload.blister_count),
    discount: readNumber(payload.discount),
    price_after_discount: readNumber(payload.price_after_discount),
    one_time_discount: readNumber(payload.one_time_discount),
    bottle_count: readNumber(payload.bottle_count),
    released_count: readNumber(payload.released_count),
    released_blpk_count: readNumber(payload.released_blpk_count),
    to_follow_count: readNumber(payload.to_follow_count),
    to_follow_blpk_count: readNumber(payload.to_follow_blpk_count),
    sales: readNumber(payload.sales),
    mode_of_payment: readNullableString(payload.mode_of_payment),
    payment_type: readNullableString(payload.payment_type),
    reference_number: readNullableString(payload.reference_number),
    sales_two: readNumber(payload.sales_two),
    mode_of_payment_two: readNullableString(payload.mode_of_payment_two),
    payment_type_two: readNullableString(payload.payment_type_two),
    reference_number_two: readNullableString(payload.reference_number_two),
    remarks: readString(payload.remarks),
    received_by: readString(payload.received_by),
    collected_by: readString(payload.collected_by),
    fullfilment_date: readString(payload.fullfilment_date),
    bag_type: readNullableString(payload.bag_type),
    bag_quantity: readNumber(payload.bag_quantity),
    marketing_tool: readNullableString(payload.marketing_tool),
    marketing_quantity: readNumber(payload.marketing_quantity),
  };
}

function hasPaymentMode(value: unknown) {
  if (typeof value !== "string") {
    return false;
  }

  const normalized = value.trim().toUpperCase();
  return normalized.length > 0 && normalized !== "N/A";
}

export function validatePaymentAmounts(payload: JsonObject) {
  const sales = readNumber(payload.sales) ?? 0;
  const salesTwo = hasPaymentMode(payload.mode_of_payment_two)
    ? readNumber(payload.sales_two) ?? 0
    : 0;

  if (salesTwo > sales) {
    return "Amount (2) cannot be greater than the net payable amount.";
  }

  return null;
}
