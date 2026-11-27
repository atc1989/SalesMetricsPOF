"use client";

import { formatPaymentMode, formatPofNumber } from "@/lib/dailySalesDisplay";
import { SOA_LOGO_DATA_URI } from "@/lib/print/soaLogo";
import { collectPayments, escapeHtml, type DailySalesPrintDetail } from "@/lib/print/buildPofPrintHtml";

// Fixed text copied from the sample SOA. Edit here if the company details change.
const COMPANY = {
  name: "GUTGUARD CORP.",
  address: "Davao City, Philippines",
  mobile: "0921 873 6689",
  viber: "09369724896",
  bank: "Bank of the Philippine Islands (BPI)",
  accountName: "GUTGUARD OPC",
  accountNo: "2081 0638 37",
};

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
  "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const SCALES = ["", " Thousand", " Million", " Billion"];

function below1000(n: number) {
  const parts: string[] = [];
  if (n >= 100) parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
  const rest = n % 100;
  if (rest >= 20) parts.push(TENS[Math.floor(rest / 10)] + (rest % 10 ? `-${ONES[rest % 10]}` : ""));
  else if (rest > 0) parts.push(ONES[rest]);
  return parts.join(" ");
}

export function pesosInWords(amount: number) {
  const cents = Math.round(Math.abs(amount) * 100);
  let whole = Math.floor(cents / 100);
  const centavos = cents % 100;
  const groups: string[] = [];
  for (let i = 0; whole > 0; i += 1, whole = Math.floor(whole / 1000)) {
    if (whole % 1000) groups.unshift(below1000(whole % 1000) + SCALES[i]);
  }
  const words = groups.join(" ") || "Zero";
  return `${words} Pesos${centavos ? ` and ${String(centavos).padStart(2, "0")}/100` : ""} Only`;
}

if (process.env.NODE_ENV !== "production") {
  console.assert(pesosInWords(0) === "Zero Pesos Only");
  console.assert(pesosInWords(154800) === "One Hundred Fifty-Four Thousand Eight Hundred Pesos Only");
  console.assert(pesosInWords(1000013.5) === "One Million Thirteen Pesos and 50/100 Only");
}

const money = (value: number) =>
  "₱" + value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function formatLongDate(value: string) {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

const hasExtra = (name: string, quantity: number) => name.trim() !== "" && name !== "N/A" && quantity > 0;

// Colours and layout follow the SOA Word template (blue #1716A3, tint #E9EBF7).
export const SOA_PRINT_STYLES = `
  .soa-sheet { font-size: 12px; line-height: 1.45; color: #161616; max-width: 760px; margin: 0 auto;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .soa-sheet p { margin: 0; }
  .soa-sheet table th, .soa-sheet table td { border: 0; text-align: left; padding: 6px 8px; }
  .soa-sheet .num { text-align: right; }
  .soa-sheet .muted { color: #63676c; }
  .soa-sheet .soa-label { font-size: 10px; font-weight: bold; color: #63676c; letter-spacing: 0.4px; }
  .soa-sheet .soa-head { display: flex; justify-content: space-between; align-items: center;
    border-bottom: 3px solid #1716a3; padding-bottom: 10px; }
  .soa-sheet .soa-head img { height: 44px; }
  .soa-sheet .soa-company { text-align: right; }
  .soa-sheet h1 { font-size: 24px; font-weight: normal; color: #1715a1; margin: 14px 0 10px; letter-spacing: 1px; }
  .soa-sheet h2 { font-size: 13px; color: #1715a1; margin: 0 0 6px; }
  .soa-sheet .soa-cols { display: flex; justify-content: space-between; gap: 28px; margin: 14px 0; }
  .soa-sheet .soa-cols > div { flex: 1; }
  .soa-sheet .soa-tint td { background: #e9ebf7; }
  .soa-sheet .soa-bank td:first-child { border-left: 4px solid #1716a3; }
  .soa-sheet .soa-bank .soa-accno { color: #1715a1; font-weight: bold; font-size: 14px; }
  .soa-sheet .soa-items thead th { background: #1716a3; color: #fff; font-size: 10px; }
  .soa-sheet .soa-items tbody td { border-bottom: 1px solid #c8cadd; }
  .soa-sheet .soa-items tfoot td { padding: 4px 8px; }
  .soa-sheet .soa-less { color: #c30000; }
  .soa-sheet .soa-items .soa-total td { background: #1716a3; color: #fff; font-weight: bold; font-size: 14px; padding: 8px; }
  .soa-sheet .soa-items .soa-total td.soa-gap { background: none; }
  .soa-sheet .soa-pay th { font-size: 10px; color: #63676c; border-bottom: 1px solid #ccd0dc; }
  .soa-sheet .soa-pay td { border-bottom: 1px solid #ccd0dc; }
  .soa-sheet .soa-steps { margin: 0; padding-left: 18px; }
  .soa-sheet .soa-sign { margin-top: 44px; border-top: 1px solid #161616; padding-top: 4px; }
  .soa-sheet .soa-foot { text-align: center; margin-top: 22px; font-size: 11px; font-style: italic; color: #63676c; }
`;

export function buildSoaPrintHtml(rows: DailySalesPrintDetail[]) {
  const first = rows[0];
  if (!first) {
    return `<p style="text-align: center;">No print data found.</p>`;
  }

  const pofNumbers = Array.from(new Set(rows.map((row) => formatPofNumber(row.pof_number)).filter(Boolean)));
  const soaNumber = `GG-SOA-${pofNumbers.join(", ")}`;

  let gross = 0;
  let discount = 0;
  let oneTimeDiscount = 0;
  let total = 0;
  let lineNo = 0;

  const itemRows = rows
    .flatMap((row) => {
      const amount = row.quantity * row.original_price;
      gross += amount;
      discount += row.quantity * row.discount;
      oneTimeDiscount += row.one_time_discount;
      total += row.sales;
      lineNo += 1;

      const lines = [
        `<tr>
          <td>${lineNo}</td>
          <td>${escapeHtml(row.package_type)}</td>
          <td class="num">${row.quantity}</td>
          <td class="num">${money(row.original_price)}</td>
          <td class="num"><strong>${money(amount)}</strong></td>
        </tr>`,
      ];

      const extras: Array<[string, number]> = [
        [row.bag_type, row.bag_quantity],
        [row.marketing_tool, row.marketing_quantity],
      ];
      for (const [name, quantity] of extras) {
        if (hasExtra(name, quantity)) {
          lines.push(`<tr>
            <td></td>
            <td>${escapeHtml(name)}</td>
            <td class="num">${quantity}</td>
            <td class="num"></td>
            <td class="num"><strong>FREE</strong></td>
          </tr>`);
        }
      }

      return lines;
    })
    .join("");

  const paymentRows = collectPayments(rows)
    .map(
      (entry) => `<tr>
        <td>${escapeHtml(formatPaymentMode(entry.mode))}</td>
        <td>${escapeHtml(entry.reference)}</td>
        <td class="num">${money(entry.amount)}</td>
      </tr>`,
    )
    .join("");

  const summaryRow = (label: string, value: string, cls = "") =>
    `<tr class="${cls}"><td colspan="4" class="num">${label}</td><td class="num">${value}</td></tr>`;

  return `
    <div class="soa-sheet">
      <div class="soa-head">
        <img src="${SOA_LOGO_DATA_URI}" alt="Gutguard" />
        <div class="soa-company">
          <p><strong>${COMPANY.name}</strong></p>
          <p class="muted">${COMPANY.address}</p>
          <p class="muted">Mobile: ${COMPANY.mobile}</p>
        </div>
      </div>
      <h1>STATEMENT OF ACCOUNT</h1>

      <div class="soa-cols">
        <div>
          <p class="soa-label">BILLED TO</p>
          <p><strong>${escapeHtml(first.member_name)}</strong></p>
          <p>${escapeHtml(first.username)}</p>
        </div>
        <div>
          <table class="soa-tint">
            <tr><td class="soa-label">SOA NO.</td><td><strong>${escapeHtml(soaNumber)}</strong></td></tr>
            <tr><td class="soa-label">DATE ISSUED</td><td>${escapeHtml(formatLongDate(first.trans_date))}</td></tr>
            <tr><td class="soa-label">PAYMENT TERMS</td><td>Due upon receipt</td></tr>
          </table>
        </div>
      </div>

      <p style="margin-bottom: 10px;">This Statement of Account shows the items charged to your account as of the date above.</p>

      <table class="soa-items">
        <thead>
          <tr>
            <th>NO.</th>
            <th>ITEM DESCRIPTION</th>
            <th class="num">QTY</th>
            <th class="num">UNIT PRICE</th>
            <th class="num">AMOUNT</th>
          </tr>
        </thead>
        <tbody>${itemRows}</tbody>
        <tfoot>
          <tr><td colspan="5"></td></tr>
          ${summaryRow("Gross Amount", `<strong>${money(gross)}</strong>`)}
          ${discount > 0 ? summaryRow("Less: Discount", `<span class="soa-less">(${money(discount)})</span>`) : ""}
          ${oneTimeDiscount > 0 ? summaryRow("Less: One-time Discount", `<span class="soa-less">(${money(oneTimeDiscount)})</span>`) : ""}
          <tr class="soa-total"><td colspan="2" class="soa-gap"></td><td colspan="2">TOTAL AMOUNT DUE</td><td class="num">${money(total)}</td></tr>
        </tfoot>
      </table>
      <p class="num muted" style="margin-top: 6px;"><strong>Amount in words:</strong> ${pesosInWords(total)}</p>

      <div class="soa-cols">
        <div>
          <h2>PAYMENT INSTRUCTIONS</h2>
          <ol class="soa-steps">
            <li>Pay by bank transfer to the account on the right.</li>
            <li>Write the SOA number <strong>${escapeHtml(soaNumber)}</strong> in the transfer note.</li>
            <li>Send a photo of your transfer receipt to Viber <strong>${COMPANY.viber}</strong>.</li>
          </ol>
        </div>
        <div>
          <table class="soa-tint soa-bank">
            <tr><td class="soa-label">BANK</td><td>${COMPANY.bank}</td></tr>
            <tr><td class="soa-label">ACCOUNT NAME</td><td><strong>${COMPANY.accountName}</strong></td></tr>
            <tr><td class="soa-label">ACCOUNT NO.</td><td class="soa-accno">${COMPANY.accountNo}</td></tr>
          </table>
        </div>
      </div>

      <h2>MODE OF PAYMENT</h2>
      <table class="soa-pay">
        <thead><tr><th>MODE</th><th>REFERENCE NO.</th><th class="num">AMOUNT</th></tr></thead>
        <tbody>${paymentRows || `<tr><td colspan="3">N/A</td></tr>`}</tbody>
      </table>

      ${first.remarks.trim() ? `<p style="margin-top: 10px;">Remarks: <strong>${escapeHtml(first.remarks)}</strong></p>` : ""}

      <div class="soa-cols">
        <div>
          <p class="soa-label">PREPARED BY</p>
          <p class="soa-sign"><strong>${escapeHtml(first.received_by)}</strong></p>
          <p class="muted">${COMPANY.name}</p>
        </div>
        <div>
          <p class="soa-label">RECEIVED BY</p>
          <p class="soa-sign"><strong>${escapeHtml(first.member_name)}</strong></p>
          <p class="muted">Signature over printed name</p>
          <p class="muted">Date: __________________</p>
        </div>
      </div>

      <p class="soa-foot">Thank you for your business. For questions on this statement, please call or message ${COMPANY.mobile}.</p>
    </div>
  `;
}
