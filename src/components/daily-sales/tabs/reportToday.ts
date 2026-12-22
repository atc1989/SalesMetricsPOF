// Default report date: today in the browser's own time zone (toISOString would give the UTC day).
// ponytail: the showcase seed ends on 2026-12-22, so later recordings still open on a day with data.
const SEED_LAST_DAY = "2026-12-22";
const localToday = new Date().toLocaleDateString("en-CA");

export const reportToday = localToday > SEED_LAST_DAY ? SEED_LAST_DAY : localToday;

export const addDays = (isoDate: string, days: number) => {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-CA");
};

export const formatPeso = (value: number) =>
  `₱${value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
