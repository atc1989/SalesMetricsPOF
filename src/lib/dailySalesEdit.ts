// Encoder form <-> daily_sales row, used when adding and when editing a saved sale line.
import type { EncoderFormModel } from '../types/dailySales';

export function formToSalePayload(form: EncoderFormModel, fulfilmentDate: string = form.date) {
  return {
    event_name: form.event,
    trans_date: form.date,
    pof_number: form.pofNumber,
    member_name: form.name,
    username: form.username,
    is_new_member: form.newMember === '1',
    member_type: form.memberType,
    package_type: form.packageType,
    original_price: form.originalPrice,
    quantity: form.quantity,
    is_to_blister: form.isToBlister === '1',
    blister_count: form.blisterCount,
    discount: form.discount,
    price_after_discount: form.price,
    one_time_discount: form.oneTimeDiscount,
    bottle_count: form.noOfBottles,
    released_count: form.released,
    released_blpk_count: form.releasedBlpk,
    to_follow_count: form.toFollow,
    to_follow_blpk_count: form.toFollowBlpk,
    sales: form.sales,
    mode_of_payment: form.paymentMode === 'N/A' ? null : form.paymentMode,
    payment_type: form.paymentType === 'N/A' ? null : form.paymentType,
    reference_number: form.referenceNo === 'N/A' ? null : form.referenceNo,
    sales_two: form.salesTwo,
    mode_of_payment_two: form.paymentModeTwo === 'N/A' ? null : form.paymentModeTwo,
    payment_type_two: form.paymentTypeTwo === 'N/A' ? null : form.paymentTypeTwo,
    reference_number_two: form.referenceNoTwo === 'N/A' ? null : form.referenceNoTwo,
    remarks: form.remarks,
    received_by: form.receivedBy,
    collected_by: form.collectedBy,
    fullfilment_date: fulfilmentDate,
    bag_type: form.bagType === 'N/A' ? null : form.bagType,
    bag_quantity: form.bagType === 'N/A' ? 0 : form.bagQuantity,
    marketing_tool: form.marketingTool === 'N/A' ? null : form.marketingTool,
    marketing_quantity: form.marketingTool === 'N/A' ? 0 : form.marketingQuantity,
  };
}

type SaleRow = Record<string, unknown>;

const text = (value: unknown, fallback: string) =>
  typeof value === 'string' && value.trim() ? value : fallback;
const num = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};
const flag = (value: unknown) => (value === true || value === 1 || value === '1' ? '1' : '0');

/** Saved row -> form. `base` supplies defaults for columns that are empty on old rows. */
export function saleRowToForm(row: SaleRow, base: EncoderFormModel): EncoderFormModel {
  const memberType = text(row.member_type, base.memberType).trim().toUpperCase();

  return {
    event: text(row.event_name, base.event),
    date: text(row.trans_date, base.date).slice(0, 10),
    pofNumber: text(row.pof_number, ''),
    name: text(row.member_name, ''),
    username: text(row.username, ''),
    newMember: flag(row.is_new_member),
    // The add route stores STOCKIST as MOBILE STOCKIST; the form only knows STOCKIST.
    memberType: (memberType === 'MOBILE STOCKIST' ? 'STOCKIST' : memberType) as EncoderFormModel['memberType'],
    packageType: text(row.package_type, base.packageType),
    isToBlister: flag(row.is_to_blister),
    originalPrice: num(row.original_price),
    quantity: num(row.quantity),
    blisterCount: num(row.blister_count),
    discount: num(row.discount),
    price: num(row.price_after_discount),
    oneTimeDiscount: num(row.one_time_discount),
    noOfBottles: num(row.bottle_count),
    sales: num(row.sales),
    bagType: text(row.bag_type, 'N/A') as EncoderFormModel['bagType'],
    bagQuantity: num(row.bag_quantity),
    marketingTool: text(row.marketing_tool, 'N/A') as EncoderFormModel['marketingTool'],
    marketingQuantity: num(row.marketing_quantity),
    paymentMode: text(row.mode_of_payment, 'N/A') as EncoderFormModel['paymentMode'],
    paymentType: text(row.payment_type, 'N/A'),
    referenceNo: text(row.reference_number, 'N/A'),
    paymentModeTwo: text(row.mode_of_payment_two, 'N/A') as EncoderFormModel['paymentModeTwo'],
    paymentTypeTwo: text(row.payment_type_two, 'N/A'),
    referenceNoTwo: text(row.reference_number_two, 'N/A'),
    salesTwo: num(row.sales_two),
    released: num(row.released_count),
    releasedBlpk: num(row.released_blpk_count),
    toFollow: num(row.to_follow_count),
    toFollowBlpk: num(row.to_follow_blpk_count),
    remarks: text(row.remarks, ''),
    receivedBy: text(row.received_by, ''),
    collectedBy: text(row.collected_by, ''),
  };
}
