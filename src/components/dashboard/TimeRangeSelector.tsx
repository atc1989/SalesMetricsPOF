"use client";

import { DateRangePicker, type DateRange } from "@/components/arc/date-range-picker/date-range-picker";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { TimeRange } from "@/types/dashboard";

type TimeRangeSelectorProps = {
  value: TimeRange;
  onChange: (value: TimeRange) => void;
  customStartDate: string;
  customEndDate: string;
  onCustomStartDateChange: (value: string) => void;
  onCustomEndDateChange: (value: string) => void;
  /** Latest selectable day, ISO. */
  maxDate?: string;
};

export const ranges: { label: string; value: TimeRange }[] = [
  { label: "Today", value: "daily" },
  { label: "7 days", value: "weekly" },
  { label: "This month", value: "monthly" },
  { label: "Custom", value: "custom" },
];

const toDate = (iso: string) => new Date(`${iso}T00:00:00`);
const toIso = (date: Date) => date.toLocaleDateString("en-CA");

export function TimeRangeSelector({
  value,
  onChange,
  customStartDate,
  customEndDate,
  onCustomStartDateChange,
  onCustomEndDateChange,
  maxDate,
}: TimeRangeSelectorProps) {
  const range: DateRange | null =
    customStartDate && customEndDate ? { start: toDate(customStartDate), end: toDate(customEndDate) } : null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl
        label="Time range"
        value={value}
        onValueChange={(next) => onChange(next as TimeRange)}
        options={ranges}
      />
      {value === "custom" ? (
        <DateRangePicker
          label="Custom range"
          value={range}
          onChange={(next) => {
            onCustomStartDateChange(toIso(next.start));
            onCustomEndDateChange(toIso(next.end));
          }}
          maxDate={maxDate ? toDate(maxDate) : undefined}
          locale="en-PH"
        />
      ) : null}
    </div>
  );
}
