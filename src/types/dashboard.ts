export type TimeRange = "daily" | "weekly" | "monthly" | "custom";

/** One KPI tile. `value` is a number so the tile can roll its digits. */
export type SummaryStat = {
  id: string;
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  context?: string;
};

export type AgentPerformance = {
  id: string;
  name: string;
  sales: number;
  /** Sales the leader needs to hit the target ratio against their expenses. */
  target: number;
  /** Performance against the target ratio, in percent. */
  conversionRate: number;
  status: "active" | "idle";
  rank?: number;
  expenses?: number;
  targetRatio?: number;
  actualRatio?: number;
  bottles?: number;
  newMembers?: number;
  activeMembers?: number;
  memberCount?: number;
  /** Daily sales across the range, oldest first, for the sparkline. */
  trend?: { date: string; sales: number }[];
};

/** One calendar day of the home dashboard. */
export type DashboardDay = {
  date: string;
  sales: number;
  orders: number;
  bottles: number;
  newMembers: number;
};

export type DashboardRangeBreakdown = {
  byMode: { mode: string; amount: number }[];
  topMembers: { name: string; orders: number; sales: number }[];
};

export type DashboardRecentPof = {
  pofNumber: string;
  member: string;
  packages: string;
  sales: number;
  mode: string;
  synced: boolean;
};

export type DashboardOperations = {
  pendingBills: { id: string; referenceNo: string; vendor: string; amount: number; priority: string; requestDate: string }[];
  pendingCount: number;
  pendingTotal: number;
  paidThisMonth: number;
  pcfBalance: number;
  pcfUnliquidatedCount: number;
  pcfUnliquidatedTotal: number;
};

export type DashboardOverview = {
  /** Latest day with sales, on or before today (Manila). */
  anchorDate: string;
  isToday: boolean;
  days: DashboardDay[];
  ranges: Record<"30" | "90", DashboardRangeBreakdown>;
  recentPofs: DashboardRecentPof[];
  cashOnHand: { date: string; amount: number } | null;
  /** Null when the signed-in role cannot open Budget and PCF. */
  operations: DashboardOperations | null;
};
