import { KpiCard } from "@/components/layout/KpiCard";
import { cn } from "@/lib/utils";
import { SummaryStat } from "@/types/dashboard";

type SummaryCardGridProps = {
  stats: SummaryStat[];
};

// Two per row on phones (an odd last tile spans the row), one row from lg.
export function SummaryCardGrid({ stats }: SummaryCardGridProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-4 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1",
        stats.length === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4",
      )}
    >
      {stats.map((stat) => (
        <KpiCard
          key={stat.id}
          label={stat.label}
          value={stat.value}
          prefix={stat.prefix}
          suffix={stat.suffix}
          decimals={stat.decimals}
          context={stat.context}
        />
      ))}
    </div>
  );
}
