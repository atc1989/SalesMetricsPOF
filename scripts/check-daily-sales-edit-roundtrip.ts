// Run: npx tsx scripts/check-daily-sales-edit-roundtrip.ts
// A saved sale line loaded into the Encoder form and saved untouched must write back the same values.
import assert from 'node:assert/strict';
import { formToSalePayload, saleRowToForm } from '../src/lib/dailySalesEdit';
import { normalizeDailySalesPayload } from '../src/lib/dailySalesPayload';
import type { EncoderFormModel } from '../src/types/dailySales';

const form: EncoderFormModel = {
  event: 'DAVAO',
  date: '2026-11-20',
  pofNumber: '112026 - 007',
  name: 'Test Member',
  username: 'tester01',
  newMember: '0',
  memberType: 'STOCKIST',
  packageType: 'GOLD',
  isToBlister: '1',
  originalPrice: 10500,
  quantity: 2,
  blisterCount: 6,
  discount: 150,
  price: 10000, // hand-typed: not originalPrice - discount
  oneTimeDiscount: 500,
  noOfBottles: 14,
  sales: 19500,
  bagType: 'SILVER_BAG',
  bagQuantity: 1,
  marketingTool: 'N/A',
  marketingQuantity: 0,
  paymentMode: 'CASH',
  paymentType: 'N/A',
  referenceNo: 'N/A',
  paymentModeTwo: 'BANK',
  paymentTypeTwo: 'BPI',
  referenceNoTwo: 'REF-123',
  salesTwo: 4500,
  released: 10,
  releasedBlpk: 6,
  toFollow: 4,
  toFollowBlpk: 0,
  remarks: 'balance to follow',
  receivedBy: 'A',
  collectedBy: 'B',
};

const base: EncoderFormModel = { ...form, memberType: 'DISTRIBUTOR', packageType: 'SILVER', event: 'X' };

// What the add route stores (STOCKIST becomes MOBILE STOCKIST, N/A becomes null).
const savedRow = normalizeDailySalesPayload(formToSalePayload(form, '2026-11-25'));
assert.equal(savedRow.member_type, 'MOBILE STOCKIST');
assert.equal(savedRow.payment_type, null);

const reloaded = saleRowToForm(savedRow, base);
assert.deepEqual(reloaded, form);
assert.deepEqual(normalizeDailySalesPayload(formToSalePayload(reloaded, '2026-11-25')), savedRow);

// Old rows with empty columns fall back to safe defaults instead of crashing the form.
const sparse = saleRowToForm({ pof_number: '1', sales: '250.5', is_new_member: null }, base);
assert.equal(sparse.sales, 250.5);
assert.equal(sparse.paymentMode, 'N/A');
assert.equal(sparse.newMember, '0');
assert.equal(sparse.memberType, 'DISTRIBUTOR');

console.log('daily sales edit round-trip: ok');
