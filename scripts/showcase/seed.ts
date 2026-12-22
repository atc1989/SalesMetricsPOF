// Fake data for the showcase branch. Every name, username, reference and address here is invented.
// Usage: npx tsx scripts/showcase/seed.ts <out.sql>   (setup-db.mjs calls it and writes supabase/seed.sql)
//
// Demo login (local stack only): demo@showcase.test / showcase-demo  (role super_admin)
//
// Deterministic: fixed PRNG seed and a fixed end date. To film on a later day, set SHOWCASE_END_DATE=YYYY-MM-DD
// so the "today" views stay full.
import { writeFileSync } from "node:fs";

const END = process.env.SHOWCASE_END_DATE ?? "2026-12-22";
const DAYS = 120;
const DEMO_USER_ID = "5e0c0a5e-0000-4000-8000-00000000d3e0";

// ---------- PRNG + helpers ----------
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261222);
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const chance = (p: number) => rnd() < p;
const digits = (n: number) => Array.from({ length: n }, () => int(0, 9)).join("");
const alnum = (n: number) => Array.from({ length: n }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[int(0, 31)]).join("");
const money = (n: number) => Math.round(n * 100) / 100;
function wpick<T>(entries: ReadonlyArray<readonly [T, number]>): T {
  let r = rnd() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of entries) if ((r -= w) <= 0) return v;
  return entries[entries.length - 1][0];
}
// Deterministic UUID v4-shaped ids.
const uuid = () => {
  const h = Array.from({ length: 32 }, () => int(0, 15).toString(16));
  h[12] = "4";
  h[16] = "89ab"[int(0, 3)];
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
};

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
// Manila wall-clock time; 08:00+ keeps the UTC date equal to the local date (the RPCs cast to date in UTC).
const ts = (date: string, minutes: number, sec = 0) =>
  `${date} ${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:${pad(sec)}+08`;
const START = addDays(END, -(DAYS - 1));
const dates = Array.from({ length: DAYS }, (_, i) => addDays(START, i));

// ---------- SQL emit ----------
type V = string | number | boolean | null | object;
const lit = (v: V): string => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NULL";
  if (typeof v === "boolean") return v ? "true" : "false";
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return `'${s.replace(/'/g, "''")}'`;
};
const out: string[] = [];
function insert(table: string, cols: string[], rows: V[][]) {
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map((r) => `(${r.map(lit).join(",")})`);
    out.push(`insert into ${table} (${cols.map((c) => `"${c}"`).join(",")}) values\n${chunk.join(",\n")};`);
  }
}
const counts: Record<string, number> = {};
const count = (t: string, n: number) => (counts[t] = (counts[t] ?? 0) + n);

// ---------- Name pools (invented combinations) ----------
const FIRST = ["Maricel","Jomar","Rowena","Arnel","Liezel","Ronaldo","Kristine","Dennis","Mylene","Jerome","Analyn","Ramil","Cherry","Noel","Joanna","Rhea","Edgar","Lovely","Marvin","Grace","Rodel","Jennifer","Allan","Michelle","Jayson","Charmaine","Rommel","Aileen","Gilbert","Shiela","Danilo","Rosalie","Reynaldo","Janine","Bryan","Marites","Wilfredo","Kimberly","Arvin","Lorna","Ferdinand","Hazel","Raymond","Divina","Junrey","Precious","Elmer","Camille","Rogelio","Ivy","Christian","Nenita","Mark Anthony","Jasmine","Leonardo","Princess","Teodoro","Abegail","Emmanuel","Rubylyn"] as const;
const LAST = ["Dizon","Villanueva","Pagdanganan","Macaraeg","Buenaventura","Lacson","Tumulak","Sabado","Cabansag","Dimaculangan","Espiritu","Manalastas","Pacquing","Salonga","Ocampo","Bautista","Magbanua","Navarro","Panganiban","Quiambao","Lumibao","Gatchalian","Bacani","Tolentino","Ilagan","Mercado","Cayabyab","Del Rosario","Fajardo","Gonzaga","Herrera","Jimenez","Labrador","Macapagal","Nepomuceno","Oliveros","Pascual","Quijano","Robles","Samonte","Tabora","Umali","Valdez","Yap","Zamora","Abellana","Baclig","Catacutan","Dumalagan","Estrella","Ferrer","Galang","Hilario","Ignacio","Javier","Kalaw","Lagman","Mangubat","Natividad","Obien"] as const;
const usedNames = new Set<string>();
function freshName() {
  for (;;) {
    const n = `${pick(FIRST)} ${pick(LAST)}`;
    const key = n.replace(/\s+/g, "").toLowerCase();
    if (!usedNames.has(key)) {
      usedNames.add(key);
      return n;
    }
  }
}
const PLACES = [
  ["Davao City", "Davao del Sur", "Region XI", ["Buhangin", "Talomo", "Matina Crossing", "Bajada", "Lanang", "Toril", "Mintal", "Catalunan Grande"]],
  ["Tagum City", "Davao del Norte", "Region XI", ["Apokon", "Visayan Village", "Magugpo East", "Mankilam"]],
  ["Panabo City", "Davao del Norte", "Region XI", ["Gredu", "San Francisco", "New Visayas"]],
  ["Digos City", "Davao del Sur", "Region XI", ["Zone III", "Aplaya", "Tres de Mayo"]],
  ["Mati City", "Davao Oriental", "Region XI", ["Central", "Dahican", "Badas"]],
  ["General Santos City", "South Cotabato", "Region XII", ["Lagao", "Calumpang", "Fatima", "City Heights"]],
  ["Koronadal City", "South Cotabato", "Region XII", ["Zone IV", "Morales", "Carpenter Hill"]],
  ["Cagayan de Oro City", "Misamis Oriental", "Region X", ["Carmen", "Lapasan", "Bulua", "Gusa"]],
  ["Butuan City", "Agusan del Norte", "Caraga", ["Libertad", "Ampayon", "Doongan"]],
] as const;

// ---------- SKU catalog (mirrors sku_prices after the migrations) ----------
// [price, distributor, mobile stockist, city stockist, center, bottles, blisters]
const SKU: Record<string, [number, number, number, number, number, number, number]> = {
  SILVER: [4500, 0, 50, 180, 240, 1, 0],
  GOLD: [13500, 0, 150, 540, 720, 3, 0],
  PLATINUM: [45000, 0, 500, 1800, 2400, 11, 0],
  OLD_SILVER: [1000, 0, 0, 0, 0, 0, 1],
  USILVERGOLD: [9000, 0, 100, 360, 480, 2, 0],
  UGOLDPLATINUM: [31500, 0, 350, 1260, 1680, 8, 0],
  USILVERPLATINUM: [40500, 0, 450, 1620, 2160, 9, 0],
  RETAIL: [4300, 1720, 1935, 2042, 2150, 1, 0],
  RETAIL_MM: [4300, 1720, 2210, 2305, 2400, 1, 0],
  BLISTER: [1499, 599.6, 674, 712, 749, 0, 1],
  SILVER_RETAIL_BOTTLE: [4300, 430, 570, 665, 760, 1, 0],
  SILVER_RETAIL_BLISTER: [1499, 599.6, 674, 712, 749, 0, 1],
  START: [4500, 0, 0, 0, 0, 1, 0],
  GROW: [13500, 0, 0, 0, 0, 3, 0],
  PEAK: [45000, 0, 0, 0, 0, 11, 0],
  TRIAL_BLISTER: [1499, 0, 0, 0, 0, 0, 1],
  TRIAL_BOTTLE: [4200, 0, 0, 0, 0, 1, 0],
};
const MEMBER_TYPE_COL: Record<string, number> = { DISTRIBUTOR: 1, "MOBILE STOCKIST": 2, "CITY STOCKIST": 3, CENTER: 4 };
const REPEAT_PACKAGES = [
  ["RETAIL", 18], ["BLISTER", 12], ["SILVER", 9], ["GOLD", 7], ["PLATINUM", 3], ["RETAIL_MM", 6],
  ["USILVERGOLD", 3], ["UGOLDPLATINUM", 2], ["USILVERPLATINUM", 1], ["START", 6], ["GROW", 4], ["PEAK", 1],
  ["TRIAL_BLISTER", 4], ["TRIAL_BOTTLE", 3], ["SILVER_RETAIL_BOTTLE", 2], ["SILVER_RETAIL_BLISTER", 2], ["OLD_SILVER", 1],
] as const;
const WALKIN_PACKAGES = [["RETAIL", 5], ["BLISTER", 5], ["TRIAL_BLISTER", 3], ["TRIAL_BOTTLE", 2]] as const;
const isPackage = (p: string) => /^(SILVER|GOLD|PLATINUM|U\w+|START|GROW|PEAK)$/.test(p);
// sales_api code_sku: rpc_sales_api_performance counts PLATINUM x10, GOLD x3, everything else x1.
const apiSku = (p: string, fs: boolean) => {
  const base = /PLATINUM|PEAK/.test(p) && !p.includes("RETAIL") ? "PLATINUM"
    : /GOLD|GROW/.test(p) && !p.includes("RETAIL") ? "GOLD"
    : p === "SILVER" || p === "START" ? "SILVER"
    : p.includes("BLISTER") || p === "OLD_SILVER" ? "BLISTER" : "RETAIL";
  return fs && ["PLATINUM", "GOLD", "SILVER"].includes(base) ? `FS${base}` : base;
};

// ---------- Members ----------
type Member = {
  id: number; name: string; username: string; zeroOne: string | null; leader: boolean; memberType: string;
  accountType: string; codePayment: "PD" | "FS"; join: string; isNew: boolean; weight: number;
  brgy: string; city: string; province: string; region: string; sponsor: string | null; placement: string | null; side: string;
};
const GROUPS = [
  ["AGILA01", 60], ["TALA01", 55], ["BAGWIS01", 50], ["HABAGAT01", 45], ["DALISAY01", 40], ["LIWANAG01", 38],
] as const;
const members: Member[] = [];
const usernames = new Set<string>();
function makeMember(zeroOne: string | null, leader: boolean, join: string, isNew: boolean): Member {
  const name = freshName();
  const parts = name.toLowerCase().split(" ");
  let username = "";
  do username = `${parts[0][0]}${parts[parts.length - 1].replace(/[^a-z]/g, "")}${pad(int(1, 99))}`;
  while (usernames.has(username));
  usernames.add(username);
  const [city, province, region, brgys] = pick(PLACES);
  const memberType = leader
    ? pick(["CENTER", "CITY STOCKIST", "MOBILE STOCKIST"])
    : wpick([["DISTRIBUTOR", 85], ["MOBILE STOCKIST", 9], ["CITY STOCKIST", 4], ["CENTER", 2]] as const);
  const m: Member = {
    id: members.length + 1, name, username, zeroOne, leader, memberType,
    accountType: leader ? "PLATINUM" : wpick([["SILVER", 50], ["GOLD", 32], ["PLATINUM", 18]] as const),
    codePayment: leader || chance(0.82) ? "PD" : "FS", join, isNew,
    weight: leader ? 3 : 0.15 + rnd() * rnd() * 3,
    brgy: pick(brgys), city, province, region, sponsor: null, placement: null, side: chance(0.5) ? "LEFT" : "RIGHT",
  };
  members.push(m);
  return m;
}
const leaders = GROUPS.map(([code]) => makeMember(code, true, addDays(START, -int(500, 900)), false));
for (const [code, size] of GROUPS) {
  const leader = leaders.find((l) => l.zeroOne === code)!;
  for (let i = 1; i < size; i++) {
    const isNew = chance(0.24);
    // New sign-ups skew recent so the growth trend shows.
    const join = isNew ? addDays(START, Math.floor((DAYS - 1) * Math.sqrt(rnd()))) : addDays(START, -int(1, 700));
    const m = makeMember(code, false, join, isNew);
    const uplines = members.filter((x) => x.zeroOne === code && x.join < m.join && x.id !== m.id);
    m.sponsor = (chance(0.4) ? leader : pick(uplines.length ? uplines : [leader])).username;
    m.placement = pick(uplines.length ? uplines : [leader]).username;
  }
}
// A few recent sign-ups not yet assigned a 01 (the Users tab's "no zero one" workflow).
for (let i = 0; i < 12; i++) {
  const m = makeMember(null, false, addDays(END, -int(0, 20)), true);
  m.sponsor = pick(leaders).username;
  m.placement = m.sponsor;
}

// ---------- Daily sales ----------
type Line = {
  id: number; date: string; pof: string; gg: string | null; event: string; member: Member | null; walkin: string | null;
  isNew: boolean; memberType: string; pkg: string; qty: number; price: number; discount: number; otd: number;
  bottles: number; blisters: number; sales: number; rel: number; relB: number; tf: number; tfB: number;
  pay: Array<[string, string | null, string | null, number]>; remarks: string | null; time: string; fulfil: string;
  bag: string | null; bagQty: number; tool: string | null; toolQty: number; staff: [string, string];
};
const lines: Line[] = [];
const STAFF = ["Joy Pantaleon", "Marlon Sagun", "Kaye Lumbres", "Ritchie Amparo"];
const MODES = [
  ["CASH", 38], ["BANK", 18], ["MAYA(IGI)", 8], ["MAYA(ATC)", 5], ["SBCOLLECT(IGI)", 4], ["SBCOLLECT(ATC)", 3],
  ["MAYALINK(IGI)", 3], ["MAYALINK(ATC)", 2], ["EWALLET", 6], ["CHEQUE", 2], ["EPOINTS", 3], ["CONSIGNMENT", 2],
  ["AR(CSA)", 2], ["AR(LEADERSUPPORT)", 2],
] as const;
const payType = (mode: string) => (mode === "BANK" ? pick(["MAYABANK", "BPI", "BDO", "GOTYME"]) : mode === "EWALLET" ? "PAYOUT" : null);
const payRef = (mode: string) =>
  mode === "CASH" ? null
  : mode === "CHEQUE" ? `CHK-${digits(7)}`
  : mode === "CONSIGNMENT" ? `CS-${digits(5)}`
  : mode.startsWith("AR(") ? `AR-${digits(5)}`
  : mode === "EPOINTS" ? `EP${digits(9)}`
  : digits(int(10, 13));
const REMARKS = [
  "Pick up by sponsor", "For J&T delivery", "Paid with screenshot, verified", "Walk-in buyer",
  "Reserved for seminar", "Promo bundle", "Bulk order for stockist", "Requested official receipt", "Repeat buyer",
];
const SPIKES: Record<number, string> = { 44: "DAVAO GRAND RALLY", 101: "GENSAN ROADSHOW" };
const EVENTS = [["DAVAO", 85], ["TAGUM SEMINAR", 5], ["CDO ROADSHOW", 4], ["GENSAN BRANCH", 6]] as const;
let ggSeq = 884210;
let lineId = 0;

dates.forEach((date, di) => {
  const daysAgo = DAYS - 1 - di;
  const growth = 0.65 + 0.6 * (di / (DAYS - 1));
  const dow = weekday(date);
  const dayFactor = dow === 0 ? 0.45 : dow === 6 ? 0.75 : 1;
  const spike = SPIKES[di] ? 2.3 : 1;
  const newToday = members.filter((m) => m.isNew && m.join === date && m.zeroOne);
  const pofCount = Math.max(5, Math.round(18 * growth * dayFactor * spike * (0.8 + rnd() * 0.4)), newToday.length);
  const event = SPIKES[di] ?? wpick(EVENTS);
  const eligible = members.filter((m) => m.join < date);
  const totalW = eligible.reduce((s, m) => s + m.weight, 0);
  const pickBuyer = () => {
    let r = rnd() * totalW;
    for (const m of eligible) if ((r -= m.weight) <= 0) return m;
    return eligible[eligible.length - 1];
  };
  const pofBase = `${date.slice(5, 7)}${date.slice(8, 10)}${date.slice(2, 4)} - `;
  const blankGg = daysAgo === 0 ? 0.6 : daysAgo <= 3 ? 0.35 : 0.05;
  const tfRate = daysAgo <= 14 ? 0.12 : 0.04;

  for (let p = 0; p < pofCount; p++) {
    const newMember = p < newToday.length ? newToday[p] : null;
    const walkin = !newMember && chance(0.06) ? freshName() : null;
    const member = newMember ?? (walkin ? null : pickBuyer());
    const memberType = member ? member.memberType : "NON-MEMBER";
    const pkgs: string[] = [];
    if (newMember) {
      pkgs.push(newMember.accountType);
      if (chance(0.3)) pkgs.push(wpick(WALKIN_PACKAGES));
    } else {
      const n = wpick([[1, 60], [2, 30], [3, 10]] as const);
      while (pkgs.length < n) {
        const pk = walkin ? wpick(WALKIN_PACKAGES) : wpick(REPEAT_PACKAGES);
        if (!pkgs.includes(pk)) pkgs.push(pk);
      }
    }
    const pof = `${pofBase}${p + 1}`;
    const gg = chance(blankGg) ? null : String(ggSeq++);
    const minute = 8 * 60 + 30 + Math.floor((p / pofCount) * 600) + int(0, 8);
    const staff: [string, string] = [pick(STAFF), pick(STAFF)];
    const pofMode = wpick(MODES);

    pkgs.forEach((pkg, li) => {
      const [price0, ...rest] = SKU[pkg];
      const disc = memberType === "NON-MEMBER" ? 0 : rest[MEMBER_TYPE_COL[memberType] - 1];
      const qty = /RETAIL|BLISTER|TRIAL/.test(pkg) ? wpick([[1, 55], [2, 25], [3, 10], [5, 6], [10, 4]] as const) : chance(0.08) ? 2 : 1;
      const price = money(price0 - disc);
      const otd = chance(0.05) ? pick([100, 200, 300, 500]) : 0;
      const sales = money(Math.max(price * qty - otd, 0));
      const bottles = SKU[pkg][5] * qty;
      const blisters = SKU[pkg][6] * qty;
      let tf = 0, tfB = 0;
      if (chance(tfRate)) {
        if (bottles > 0) tf = int(1, bottles);
        else if (blisters > 0) tfB = int(1, blisters);
      }
      const mode = li === 0 ? pofMode : chance(0.8) ? pofMode : wpick(MODES);
      const pay: Line["pay"] = [];
      if (sales >= 4000 && chance(0.1)) {
        const two = money(Math.round((sales * (0.25 + rnd() * 0.4)) / 100) * 100);
        let mode2 = wpick(MODES);
        while (mode2 === mode) mode2 = wpick(MODES);
        if (sales >= 13000 && chance(0.25)) {
          const three = money(Math.round((sales * 0.15) / 100) * 100);
          let mode3 = wpick(MODES);
          while (mode3 === mode || mode3 === mode2) mode3 = wpick(MODES);
          pay.push([mode, payType(mode), payRef(mode), sales], [mode2, payType(mode2), payRef(mode2), two], [mode3, payType(mode3), payRef(mode3), three]);
        } else pay.push([mode, payType(mode), payRef(mode), sales], [mode2, payType(mode2), payRef(mode2), two]);
      } else pay.push([mode, payType(mode), payRef(mode), sales]);
      const remarks = tf ? `To follow: ${tf} btl, release next delivery`
        : tfB ? `To follow: ${tfB} blister pack(s)`
        : chance(0.12) ? pick(REMARKS) : null;
      lines.push({
        id: ++lineId, date, pof, gg, event, member, walkin, isNew: Boolean(newMember), memberType, pkg, qty,
        price: price0, discount: disc, otd, bottles, blisters, sales,
        rel: bottles - tf, relB: blisters - tfB, tf, tfB, pay, remarks, time: ts(date, minute, li),
        fulfil: tf || tfB ? addDays(date, int(3, 10)) : date,
        bag: isPackage(pkg) && chance(0.5) ? pick(["SILVER_BAG", "BLUE_BAG"]) : null, bagQty: 1,
        tool: chance(0.2) ? pick(["BROCHURE", "TRIFOLD", "FLYERS", "TUMBLER"]) : null, toolQty: int(1, 5),
        staff,
      });
    });
  }
});

insert("public.daily_sales", [
  "daily_sales_id", "event_name", "trans_date", "gg_trans_no", "pof_number", "member_name", "username", "is_new_member",
  "member_type", "package_type", "original_price", "quantity", "is_to_blister", "blister_count", "discount",
  "price_after_discount", "one_time_discount", "bottle_count", "released_count", "released_blpk_count", "to_follow_count",
  "to_follow_blpk_count", "sales", "mode_of_payment", "payment_type", "reference_number", "sales_two", "mode_of_payment_two",
  "payment_type_two", "reference_number_two", "sales_three", "mode_of_payment_three", "payment_type_three",
  "reference_number_three", "remarks", "received_by", "collected_by", "fullfilment_date", "bag_type", "bag_quantity",
  "marketing_tool", "marketing_quantity",
], lines.map((l) => {
  // App convention (encoder + sales-report route): `sales` is the line total; sales_two/three are split portions of it.
  const [p1, p2, p3] = l.pay;
  return [
    l.id, l.event, l.date, l.gg, l.pof, l.member?.name ?? l.walkin, l.member?.username ?? null, l.isNew,
    l.memberType, l.pkg, l.price, l.qty, l.blisters > 0, l.blisters, l.discount,
    money(l.price - l.discount), l.otd, l.bottles, l.rel, l.relB, l.tf,
    l.tfB, l.sales, p1[0], p1[1], p1[2], p2?.[3] ?? 0, p2?.[0] ?? null,
    p2?.[1] ?? null, p2?.[2] ?? null, p3?.[3] ?? 0, p3?.[0] ?? null, p3?.[1] ?? null,
    p3?.[2] ?? null, l.remarks, l.staff[0], l.staff[1], l.fulfil, l.bag, l.bag ? l.bagQty : 0,
    l.tool, l.tool ? l.toolQty : 0,
  ];
}));
count("daily_sales", lines.length);

// ---------- Members tables ----------
const lastBuy = new Map<string, string>();
for (const l of lines) if (l.member) lastBuy.set(l.member.username, l.date);
insert("public.user_account", [
  "user_account_id", "user_name", "full_name", "sponsor", "placement", "group", "account_type", "zero_one", "code_payment",
  "is_leader", "is_new_member", "brgy", "city", "province", "region", "country", "date_created", "date_updated",
], members.map((m) => [
  m.id, m.username, m.name, m.sponsor, m.placement, m.side, m.accountType, m.zeroOne, m.codePayment,
  m.leader, m.isNew, m.brgy, m.city, m.province, m.region, "Philippines", ts(m.join, 9 * 60 + int(0, 500)),
  ts(lastBuy.get(m.username) ?? m.join, 18 * 60 + int(0, 200)),
]));
insert("public.users", ["user_id", "name", "zero_one", "zero_one_avatar", "code_payment", "username"],
  members.map((m) => [m.id, m.name, m.zeroOne, null, m.codePayment, m.username]));
count("user_account", members.length);
count("users", members.length);

// ---------- Cash on hand (matches each day's CASH collections) ----------
const cashByDay = new Map<string, number>();
for (const l of lines) {
  const [p1, p2, p3] = l.pay;
  const slots: Array<[string, number]> = [[p1[0], l.sales - (p2?.[3] ?? 0) - (p3?.[3] ?? 0)]];
  if (p2) slots.push([p2[0], p2[3]]);
  if (p3) slots.push([p3[0], p3[3]]);
  for (const [mode, amt] of slots) if (mode === "CASH") cashByDay.set(l.date, (cashByDay.get(l.date) ?? 0) + amt);
}
const DENOMS = [1000, 500, 200, 100, 50, 20, 10, 5, 1];
const coh = dates.filter((d) => cashByDay.has(d)).map((d, i) => {
  let rest = Math.round(cashByDay.get(d)!);
  const pcs = DENOMS.map((den, k) => {
    // Hold back some of the large bills so the count looks like a real drawer, not a greedy split.
    const n = k < 2 ? Math.floor((rest * (k === 0 ? 0.8 : 0.7)) / den) : Math.floor(rest / den);
    rest -= n * den;
    return n;
  });
  return [i + 1, d, ...pcs, 0];
});
insert("public.cash_on_hand", ["coh_id", "trans_date", "pcs_one_thousand", "pcs_five_hundred", "pcs_two_hundred", "pcs_one_hundred",
  "pcs_fifty", "pcs_twenty", "pcs_ten", "pcs_five", "pcs_one", "pcs_cents"], coh);
count("cash_on_hand", coh.length);

// ---------- Sales API (GG system mirror of member purchases) + SGGUARD actives ----------
const api: V[][] = [];
const groupSales = new Map<string, number>(); // `${zeroOne}|${date}` -> sales
const addGroupSales = (z: string, d: string, amt: number) => groupSales.set(`${z}|${d}`, (groupSales.get(`${z}|${d}`) ?? 0) + amt);
for (const l of lines) {
  const m = l.member;
  if (!m?.zeroOne) continue;
  api.push([api.length + 1, "GG Davao Hub", "HUB", m.name, m.username, apiSku(l.pkg, m.codePayment === "FS"), l.sales, l.qty, l.time]);
  addGroupSales(m.zeroOne, l.date, l.sales);
}
for (const m of members) {
  if (!m.zeroOne) continue;
  const recentFrom = m.join > addDays(END, -29) ? m.join : addDays(END, -29);
  const buys: string[] = [];
  if (chance(0.6) && recentFrom <= END) buys.push(addDays(recentFrom, int(0, Math.max(0, (Date.parse(END) - Date.parse(recentFrom)) / 864e5))));
  if (chance(0.3) && m.join < addDays(END, -40)) buys.push(addDays(END, -int(31, DAYS - 1)));
  for (const d of buys) {
    if (d < m.join) continue;
    const sku = chance(0.7) ? "SGGUARD" : "Synbiotic+ MM";
    const amt = sku === "SGGUARD" ? 1499 : 4300;
    api.push([api.length + 1, "GG Online Store", "ONLINE", m.name, m.username, sku, amt, 1, ts(d, 9 * 60 + int(0, 600), int(0, 59))]);
    addGroupSales(m.zeroOne, d, amt);
  }
}
insert("public.sales_api", ["id", "store_name", "store_type", "user", "user_name", "code_sku", "amount", "qty", "transdate"], api);
count("sales_api", api.length);

// ---------- Codes: sales (new-member code use), codes, gg_codes ----------
const leaderOf = (m: Member) => leaders.find((l) => l.zeroOne === m.zeroOne) ?? leaders[0];
const salesRows: V[][] = [];
const codesRows: V[][] = [];
const ggRows: V[][] = [];
for (const l of lines) {
  const m = l.member;
  if (!m || !isPackage(l.pkg)) continue;
  const owner = leaderOf(m);
  const sku = apiSku(l.pkg, m.codePayment === "FS");
  const pin = digits(6);
  const created = `${l.date} ${l.time.slice(11, 19)}`;
  const used = l.date < addDays(END, -2) || chance(0.6);
  if (l.isNew) {
    salesRows.push([salesRows.length + 1, owner.username, owner.name, m.username, m.name, "USED", sku, m.codePayment, l.sales, pin, created, l.time, l.time]);
  }
  codesRows.push([codesRows.length + 1, m.username, m.name, `GG${alnum(10)}`, pin, sku, m.codePayment, l.sales, used ? "USED" : "UNUSED", l.time, used ? l.time : null]);
  ggRows.push([ggRows.length + 1, owner.username, owner.name, used ? "USED" : "UNUSED", used ? m.username : null, used ? m.name : null, sku, m.codePayment, `GG${alnum(10)}`, l.sales, pin, created]);
}
insert("public.sales", ["sales_id", "owner_user_name", "owner_name", "used_by_user_name", "used_by_name", "code_status", "code_sku",
  "code_payment", "code_amount", "code_pin", "code_date_created", "date_created", "date_updated"], salesRows);
insert("public.codes", ["code_id", "username", "full_name", "code_value", "code_pin", "code_sku", "code_payment", "code_amount",
  "code_status", "code_date_created", "code_date_used"], codesRows);
insert("public.gg_codes", ["id", "owner_user_name", "owner_name", "code_status", "used_by_user_name", "used_by_name", "code_sku",
  "code_payment", "code", "code_amount", "code_pin", "code_date_created"], ggRows);
count("sales", salesRows.length);
count("codes", codesRows.length);
count("gg_codes", ggRows.length);

// ---------- Leaders: expenses, target ratio, leader, metrics ----------
const TARGET_RATIO = 4;
const EXPENSE_NAMES = ["Venue rental", "Snacks for prospects", "Transportation", "Load allowance", "Printing", "Fuel", "Seminar kit"];
const expRows: V[][] = [];
const leaderRows: V[][] = [];
const metricRows: V[][] = [];
leaders.forEach((ld, i) => {
  const groupSize = members.filter((m) => m.zeroOne === ld.zeroOne).length;
  const ratio = [5.2, 4.6, 4.1, 3.7, 3.3, 2.9][i];
  leaderRows.push([i + 1, ld.zeroOne, true, null, ts(addDays(START, -200), 600), ts(END, 600)]);
  for (const d of dates) {
    const s = groupSales.get(`${ld.zeroOne}|${d}`) ?? 0;
    const target = Math.max(500, (s / ratio) * (0.8 + rnd() * 0.4));
    metricRows.push([metricRows.length + 1, i + 1, money(s), d, money(target), d, ts(d, 20 * 60), ts(d, 20 * 60)]);
    const n = target > 15000 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      // rpc_sales_api_performance joins each expense to every member row of the 01 (multiplies by group size)
      // and reads expense_date as Manila midnight cast to a UTC date (one day early). Compensate for both
      // so the Sales Metrics ratios read sensibly.
      expRows.push([expRows.length + 1, ld.zeroOne, `${EXPENSE_NAMES[(k + d.charCodeAt(9)) % EXPENSE_NAMES.length]}`,
        money(target / n / groupSize), pick(["", "With OR", "Reimbursed", "Cash advance"]) || null, addDays(d, 1), ts(d, 19 * 60), ts(d, 19 * 60)]);
    }
  }
});
insert("public.expenses", ["expense_id", "zero_one", "expense_name", "amount", "remarks", "expense_date", "date_created", "date_updated"], expRows);
insert("public.target_ratio", ["id", "target_ratio"], [[1, TARGET_RATIO]]);
insert("public.leader", ["leader_id", "leader_name", "is_active", "avatar", "date_created", "date_updated"], leaderRows);
insert("public.metrics", ["metrics_id", "leader_id", "sales", "sales_date", "expense", "expense_date", "date_created", "date_updated"], metricRows);
count("expenses", expRows.length);
count("target_ratio", 1);
count("leader", leaderRows.length);
count("metrics", metricRows.length);

// ---------- Request forms ----------
const reqRows = Array.from({ length: 34 }, (_, i) => {
  const m = pick(members);
  const type = chance(0.55) ? "PIN RESET" : "NAME CORRECTION";
  const d = addDays(START, Math.floor(rnd() * DAYS));
  return [i + 1, `RF-${d.slice(0, 4)}-${pad(i + 1, 4)}`, type, m.username, `09${digits(9)}`,
    type === "NAME CORRECTION" ? m.name.replace(/(\w+)$/, (s) => `${s}-${pick(LAST)}`) : null,
    type === "PIN RESET" ? "Forgot PIN, verified with valid ID" : "Married name update", ts(d, 9 * 60 + int(0, 480))];
});
insert("public.request_forms", ["request_id", "control_no", "request_type", "username", "contact_no", "change_into", "remarks", "date_created"], reqRows);
count("request_forms", reqRows.length);

// ---------- Inventory restocks (closing stock derives from released counts via the rebuild below) ----------
const stockRows: V[][] = [];
for (let di = 3; di < DAYS; di += int(10, 16)) {
  const d = dates[di];
  stockRows.push([stockRows.length + 1, d, int(6, 12) * 100, int(2, 5) * 100, `Delivery from Manila warehouse, DR #${digits(6)}`, ts(d, 10 * 60 + int(0, 300))]);
}
insert("public.inventory_stock_movements", ["inventory_stock_movement_id", "movement_date", "bottle_in", "blister_in", "note", "created_at"], stockRows);
count("inventory_stock_movements", stockRows.length);

// ---------- Auth: demo admin ----------
out.push(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data,
  raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '${DEMO_USER_ID}', 'authenticated', 'authenticated', 'demo@showcase.test',
  extensions.crypt('showcase-demo', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
  '{"full_name":"Demo Admin","role":"super_admin"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('${DEMO_USER_ID}', '${DEMO_USER_ID}', '${DEMO_USER_ID}',
  '{"sub":"${DEMO_USER_ID}","email":"demo@showcase.test","email_verified":true}', 'email', now(), now(), now());
insert into public.app_user_profiles (user_id, email, full_name, role)
values ('${DEMO_USER_ID}', 'demo@showcase.test', 'Demo Admin', 'super_admin')
on conflict (user_id) do update set role = excluded.role, full_name = excluded.full_name;`);
count("auth.users", 1);

// ---------- Budget: vendors, bills, breakdowns ----------
const VENDORS = [
  ["Bayanihan Events Place", "Km. 7 Lanang, Davao City"], ["Kusina ni Aling Nena Catering", "Bajada, Davao City"],
  ["PrintHub Davao", "J.P. Laurel Ave, Davao City"], ["Lakbay Van Rentals", "Buhangin, Davao City"],
  ["Sinag Sound & Lights", "Matina, Davao City"], ["Mabuhay Office Supplies", "Ponciano St, Davao City"],
  ["Tagum Convention Hall", "Apokon Rd, Tagum City"], ["Silangan Courier Services", "Toril, Davao City"],
  ["Kalye Tarpaulin & Signage", "Agdao, Davao City"], ["Bulaklak Florist", "Obrero, Davao City"],
  ["Dagat Resort & Function Rooms", "Samal Island, Davao del Norte"], ["Himig Audio Rentals", "Lagao, General Santos City"],
  ["Pagsikat Water Refilling", "Catalunan Grande, Davao City"], ["Liwayway Hotel Davao", "C.M. Recto St, Davao City"],
  ["Tanglaw IT Solutions", "Lanang, Davao City"], ["Kapihan sa Kanto", "Mintal, Davao City"],
] as const;
const vendors = VENDORS.map(([name, address]) => ({ id: uuid(), name, address }));
insert("public.vendors", ["id", "name", "address", "created_at"], vendors.map((v) => [v.id, v.name, v.address, ts(addDays(START, -60), 600)]));
count("vendors", vendors.length);
const CATEGORIES: Record<string, string[]> = {
  "Bayanihan Events Place": ["Venue"], "Kusina ni Aling Nena Catering": ["Food"], "PrintHub Davao": ["Printing", "Marketing"],
  "Lakbay Van Rentals": ["Transportation"], "Sinag Sound & Lights": ["Sound & Lights"], "Mabuhay Office Supplies": ["Office Supplies"],
  "Tagum Convention Hall": ["Venue"], "Silangan Courier Services": ["Delivery"], "Kalye Tarpaulin & Signage": ["Marketing", "Printing"],
  "Bulaklak Florist": ["Decorations"], "Dagat Resort & Function Rooms": ["Venue", "Accommodation", "Food"],
  "Himig Audio Rentals": ["Sound & Lights"], "Pagsikat Water Refilling": ["Utilities"], "Liwayway Hotel Davao": ["Accommodation", "Food"],
  "Tanglaw IT Solutions": ["Utilities", "Office Supplies"], "Kapihan sa Kanto": ["Food"],
};
const DESCRIPTIONS: Record<string, string[]> = {
  Venue: ["Function hall, half day", "Seminar room rental", "Grand rally venue deposit"],
  Food: ["Packed lunch for attendees", "Snacks and coffee", "Dinner for speakers"],
  Printing: ["POF forms, 10 pads", "Certificates", "Product flyers"],
  Marketing: ["Tarpaulin 4x8", "Standee banners", "Social media boost"],
  Transportation: ["Van rental, Tagum trip", "Airport pick-up", "Delivery run"],
  "Sound & Lights": ["Sound system package", "Wireless mics and speakers"],
  "Office Supplies": ["Bond paper and ink", "Receipt booklets", "Folders and envelopes"],
  Delivery: ["Product shipment to Gensan", "Courier for stockist orders"],
  Decorations: ["Stage flowers", "Backdrop styling"],
  Accommodation: ["Speaker hotel, 2 nights", "Team rooms"],
  Utilities: ["Water refill, monthly", "Internet subscription"],
};
const billRows: V[][] = [];
const breakdownRows: V[][] = [];
const refSeq = new Map<string, number>();
for (let i = 0; i < 150; i++) {
  const d = addDays(START, Math.floor((DAYS - 1) * Math.sqrt(rnd())));
  const daysAgo = (Date.parse(END) - Date.parse(d)) / 864e5;
  const status = daysAgo < 7
    ? wpick([["draft", 25], ["awaiting_approval", 45], ["approved", 20], ["rejected", 5], ["paid", 5]] as const)
    : daysAgo < 21
      ? wpick([["awaiting_approval", 20], ["approved", 35], ["paid", 35], ["rejected", 6], ["void", 4]] as const)
      : wpick([["paid", 72], ["approved", 10], ["rejected", 9], ["void", 9]] as const);
  const v = pick(vendors);
  const method = wpick([["bank_transfer", 50], ["cash", 30], ["check", 15], ["other", 5]] as const);
  const ym = d.slice(0, 7).replace("-", "");
  const seq = (refSeq.get(ym) ?? 0) + 1;
  refSeq.set(ym, seq);
  const id = uuid();
  const bank = method === "bank_transfer";
  const bankName = bank ? pick(["BDO", "BPI", "Metrobank", "UnionBank", "Landbank"]) : null;
  const bankAcct = bank ? `${v.name} Inc.` : null;
  const bankNo = bank ? `000${digits(7)}` : null;
  let total = 0;
  const nLines = wpick([[1, 45], [2, 35], [3, 15], [4, 5]] as const);
  for (let k = 0; k < nLines; k++) {
    const cat = pick(CATEGORIES[v.name]);
    const amt = money(int(8, 400) * 50);
    total += amt;
    breakdownRows.push([uuid(), id, method, cat, pick(DESCRIPTIONS[cat]), amt, bankName, bankAcct, bankNo, ts(d, 9 * 60 + k)]);
  }
  const created = ts(d, 9 * 60);
  const later = (n: number, h: number) => ts(addDays(d, Math.min(n, Math.max(0, Math.floor(daysAgo)))), h * 60);
  const submitted = status !== "draft";
  const approved = status === "approved" || status === "paid";
  billRows.push([
    id, v.id, `BL-${ym}-${pad(seq, 4)}`, d, wpick([["urgent", 10], ["high", 25], ["standard", 55], ["low", 10]] as const), method,
    bankName, bankAcct, bankNo, status,
    pick(["For the weekly seminar", "Monthly operations", "Grand rally preparations", "Stockist support", null]),
    status === "rejected" ? pick(["Over budget, please re-quote", "Missing official quotation", "Duplicate request"]) : null,
    money(total), DEMO_USER_ID, created, later(4, 17),
    submitted ? later(0, 11) : null, submitted ? DEMO_USER_ID : null,
    approved ? later(1, 15) : null, approved ? DEMO_USER_ID : null, approved ? pick(["Approved", "Go signal", null]) : null,
    status === "rejected" ? later(1, 15) : null, status === "rejected" ? DEMO_USER_ID : null,
    status === "paid" ? later(3, 14) : null, status === "paid" ? DEMO_USER_ID : null, status === "paid" ? `PAY-${digits(8)}` : null,
    status === "void" ? later(2, 16) : null, status === "void" ? DEMO_USER_ID : null,
    status === "void" ? pick(["Event cancelled", "Vendor changed", "Encoded twice"]) : null,
  ]);
}
insert("public.bills", ["id", "vendor_id", "reference_no", "request_date", "priority_level", "payment_method", "bank_name",
  "bank_account_name", "bank_account_no", "status", "remarks", "rejection_reason", "total_amount", "created_by", "created_at",
  "updated_at", "submitted_at", "submitted_by", "approved_at", "approved_by", "approval_notes", "rejected_at", "rejected_by",
  "paid_at", "paid_by", "payment_reference", "voided_at", "voided_by", "void_reason"], billRows);
insert("public.bill_breakdowns", ["id", "bill_id", "payment_method", "category", "description", "amount", "bank_name",
  "bank_account_name", "bank_account_no", "created_at"], breakdownRows);
count("bills", billRows.length);
count("bill_breakdowns", breakdownRows.length);

// ---------- Petty cash: running balance exactly as pcf.service rebalances it ----------
const PAYEES = [
  ["Mercury Drug Bajada", "First aid kit refill"], ["7-Eleven Lanang", "Bottled water for walk-ins"], ["Grab", "Rider for urgent delivery"],
  ["LBC Express", "Documents to head office"], ["J&T Express", "Shipping, stockist order"], ["National Book Store", "Logbooks and pens"],
  ["Shell Lanang", "Fuel, company van"], ["Ace Hardware", "Extension cords"], ["Davao Light", "Electric bill share"],
  ["Jollibee Bajada", "Team meal after inventory"], ["Kapihan sa Kanto", "Coffee for leaders meeting"], ["Pagsikat Water Refilling", "Water refill, 10 gallons"],
] as const;
const PCF_FUND = 20000;
const pcfRows: V[][] = [];
let bal = PCF_FUND;
let pcv = 0;
pcfRows.push([uuid(), START, null, "Finance Department", null, "Beginning petty cash fund", 0, 0, bal, "beginning_balance", "approved", false, null, null, ts(START, 8 * 60), ts(START, 8 * 60)]);
dates.forEach((d) => {
  const daysAgo = (Date.parse(END) - Date.parse(d)) / 864e5;
  if (bal < 6000) {
    const amt = PCF_FUND - bal;
    bal = PCF_FUND;
    pcfRows.push([uuid(), d, `RPL-${pad(++pcv, 4)}`, "Finance Department", null, "Petty cash replenishment", amt, 0, bal, "replenishment",
      daysAgo < 3 ? "approved" : "paid", false, null, "Check released", ts(d, 8 * 60 + 15), ts(d, 8 * 60 + 15)]);
  }
  if (weekday(d) === 0) return;
  for (let k = int(1, 3); k > 0; k--) {
    const [payee, desc] = pick(PAYEES);
    const amt = money(int(3, 250) * 10);
    bal = money(bal - amt);
    const status = daysAgo < 5 ? wpick([["draft", 20], ["awaiting_approval", 45], ["approved", 35]] as const)
      : daysAgo < 15 ? wpick([["awaiting_approval", 15], ["approved", 45], ["paid", 40]] as const)
      : wpick([["paid", 78], ["approved", 17], ["void", 5]] as const);
    const liquidated = (status === "approved" || status === "paid") && daysAgo > 7 && chance(0.8);
    const at = ts(d, 9 * 60 + k * 47);
    pcfRows.push([uuid(), d, `PCV-${pad(++pcv, 4)}`, payee, chance(0.85) ? `OR-${digits(6)}` : null, desc, 0, amt, bal, "expense",
      status, liquidated, liquidated ? ts(addDays(d, 2), 15 * 60) : null, null, at, at]);
  }
});
insert("public.pcf_transactions", ["id", "date", "pcv_number", "payee", "invoice_no", "description", "amount_in", "amount_out",
  "balance", "transaction_type", "status", "is_liquidated", "liquidated_at", "notes", "created_at", "updated_at"], pcfRows);
count("pcf_transactions", pcfRows.length);

// ---------- Event forms + print logs ----------
const STEP_KEYS = ["event_request", "review", "approval", "assign_event_master", "confirm_itinerary", "adjustments", "draft_banner",
  "banner_approval_posting", "fund_allocation_request", "fund_approval", "inform_feedback_final_itinerary", "assigned_point_person",
  "monitor_arrival", "submit_after_event_report", "collect_event_photos", "post_event_fb", "speaker"];
const VENUES = ["Bayanihan Events Place, Hall A", "Tagum Convention Hall", "Liwayway Hotel Davao, Function Room 2", "Office training room"];
const TITLES = ["Product Orientation", "Leaders Planning Session", "Wellness Seminar", "Stockist Training", "Monthly Recognition Night",
  "Business Opportunity Presentation", "Grand Rally", "New Members Welcome"];
const formRows: V[][] = [];
const printRows: V[][] = [];
const formSeq = new Map<string, number>();
const addForm = (type: "ER" | "SC" | "PI", d: string, payload: Record<string, unknown>) => {
  const ym = d.slice(0, 7).replace("-", "");
  const key = `${type}${ym}`;
  const seq = (formSeq.get(key) ?? 0) + 1;
  formSeq.set(key, seq);
  const id = uuid();
  const ref = `${type}-${ym}-${pad(seq, 4)}`;
  const created = ts(d, 10 * 60 + int(0, 300));
  formRows.push([id, type, ref, payload, created, created, DEMO_USER_ID]);
  for (let k = int(1, 3); k > 0; k--) printRows.push([uuid(), id, type, ref, ts(addDays(d, Math.min(k - 1, 1)), 11 * 60 + k * 13), DEMO_USER_ID]);
};
for (let i = 0; i < 26; i++) {
  const d = addDays(START, Math.floor((DAYS - 1) * Math.sqrt(rnd())));
  const eventDate = addDays(d, int(5, 21));
  const who = pick(members);
  const title = pick(TITLES);
  addForm("ER", d, {
    name: who.name, organizationDepartment: `${who.zeroOne ?? "AGILA01"} team`, phoneNo: `09${digits(9)}`,
    emailAddress: `${who.username}@showcase.test`, eventTitle: title, eventDescription: `${title} for ${who.city} members and guests`,
    eventType: chance(0.6) ? "meeting" : "workshop", eventDates: eventDate, eventDate, timeFrom: "13:00", timeTo: pick(["16:00", "17:00", "18:00"]),
    recurringEvent: "no", recurrenceDetails: "", preferredVenueRoom: pick(VENUES), expectedAttendance: String(int(3, 25) * 10),
    roomSetupClassroomStyle: chance(0.5), avProjector: true, avMicrophone: true, avSpeakers: chance(0.7), avLaptopComputer: chance(0.5),
    avZoomStreamingSupport: chance(0.3), avOthersChecked: false, avOthersText: "", cateringNeeded: chance(0.6) ? "yes" : "no",
    cateringSpecify: "Snacks and coffee", securityNeeded: chance(0.3) ? "yes" : "no", requestedBy: who.name, dateOfRequest: d,
    signature: "", organizer: pick(leaders).name, prayerTechnical: pick(members).name, host: pick(members).name,
    speaker: pick(leaders).name, testimony1: pick(members).name, testimony2: pick(members).name,
  });
}
for (let i = 0; i < 12; i++) {
  const d = addDays(START, Math.floor((DAYS - 1) * Math.sqrt(rnd())));
  const doneUpTo = int(3, STEP_KEYS.length);
  addForm("SC", d, {
    eventDetails: `${pick(TITLES)} with guest speakers`, eventDate: addDays(d, int(10, 30)), locationAddress: pick(VENUES),
    steps: STEP_KEYS.map((key, k) => ({ key, done: k < doneUpTo })),
    preparedByName: pick(STAFF), preparedByTitle: "Events Coordinator", checkedByName: pick(leaders).name, checkedByTitle: "Team Leader",
  });
}
for (let i = 0; i < 18; i++) {
  const d = addDays(START, Math.floor((DAYS - 1) * Math.sqrt(rnd())));
  addForm("PI", d, {
    rows: Array.from({ length: int(4, 9) }, () => ({
      leaderName: pick(leaders).name, guestName: freshName(), date1: addDays(d, int(1, 7)), date2: addDays(d, int(8, 14)),
      remarks: pick(["Confirmed", "Will bring a friend", "Follow up by text", "Interested in stockist", ""]),
    })),
    checkedBy: pick(STAFF), approvedBy: [pick(leaders).name],
  });
}
insert("public.form_submissions", ["id", "form_type", "reference_no", "payload", "created_at", "updated_at", "created_by"], formRows);
insert("public.print_logs", ["id", "submission_id", "form_type", "reference_no", "printed_at", "printed_by"], printRows);
count("form_submissions", formRows.length);
count("print_logs", printRows.length);

// ---------- Sequences + derived inventory ----------
const seqs: Array<[string, string, string]> = [
  ["public.daily_sales", "daily_sales_id", "daily_sales_daily_sales_id_seq"], ["public.user_account", "user_account_id", "user_account_user_account_id_seq"],
  ["public.users", "user_id", "users_user_id_seq"], ["public.cash_on_hand", "coh_id", "cash_on_hand_coh_id_seq"],
  ["public.sales_api", "id", "sales_api_id_seq"], ["public.sales", "sales_id", "sales_sales_id_seq"], ["public.codes", "code_id", "codes_code_id_seq"],
  ["public.gg_codes", "id", "gg_codes_id_seq"], ["public.expenses", "expense_id", "expenses_expense_id_seq"],
  ["public.leader", "leader_id", "leader_leader_id_seq"], ["public.metrics", "metrics_id", "metrics_metrics_id_seq"],
  ["public.request_forms", "request_id", "request_forms_request_id_seq"],
  ["public.inventory_stock_movements", "inventory_stock_movement_id", "inventory_stock_movements_inventory_stock_movement_id_seq"],
];
for (const [t, c, s] of seqs) out.push(`select setval('public.${s}', (select coalesce(max(${c}), 0) + 1 from ${t}), false);`);
out.push("select public.rebuild_inventory_movement_daily();");

const header = `-- Generated by scripts/showcase/seed.ts. Fake showcase data, ${START} .. ${END}.\n-- ${Object.entries(counts).map(([t, n]) => `${t}=${n}`).join(", ")}\n`;
writeFileSync(process.argv[2], `${header}begin;\n\n${out.join("\n\n")}\n\ncommit;\n`);
console.log(`seed.sql: ${Object.entries(counts).map(([t, n]) => `${t}=${n}`).join(", ")}`);
