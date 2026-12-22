"use client";

import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type KpiCardProps = {
  label: string;
  value: number;
  /** "₱" for money. */
  prefix?: string;
  suffix?: string;
  decimals?: number;
  /** Muted line under the number, such as "vs yesterday". */
  context?: string;
  /** Write the direction in: "+12%" or "-3%". */
  change?: string;
  className?: string;
};

// The one KPI tile: Arc rolling digits in a panel. Arc's MetricCard has no prefix, so money needs this.
export function KpiCard({ label, value, prefix, suffix, decimals = 0, context, change, className }: KpiCardProps) {
  const down = change?.trim().startsWith("-");
  return (
    <Card className={cn("gap-3 p-5", className)}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm text-muted-foreground">{label}</span>
        {change ? (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs tabular-nums",
              down ? "bg-[color-mix(in_oklab,var(--danger)_16%,transparent)] text-(--danger)" : "bg-[color-mix(in_oklab,var(--success)_16%,transparent)] text-(--success)",
            )}
          >
            {change}
          </span>
        ) : null}
      </div>
      <AnimatedCounter value={value} prefix={prefix} suffix={suffix} decimals={decimals} locale="en-PH" animateOnView />
      {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
    </Card>
  );
}
