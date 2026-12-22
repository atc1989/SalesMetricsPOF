"use client";

import Link from "next/link";

import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Gauge } from "@/components/arc/gauge/gauge";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { Switch } from "@/components/arc/switch/switch";
import { DataPanel } from "@/components/layout/DataPanel";
import { Button } from "@/components/ui/button";
import { peso } from "@/components/encoder/ExpensesPanel";
import { Leader } from "@/types/encoder";

type LeaderPerformanceProps = {
  leaders: Leader[];
  targetRatio: number;
  rangeLabel: string;
  pendingId: number | null;
  loading: boolean;
  onToggle: (leader: Leader, isActive: boolean) => void;
};

export const leaderRatio = (leader: Leader) => (leader.expense > 0 ? leader.sales / leader.expense : 0);

// Each leader's sales-to-expense ratio as a share of the target; the band names the state so it never rests on colour.
export function LeaderPerformance({ leaders, targetRatio, rangeLabel, pendingId, loading, onToggle }: LeaderPerformanceProps) {
  return (
    <DataPanel
      title="Leader performance"
      description={`Sales per ₱1 of expense against the ${targetRatio.toFixed(2)}x target, ${rangeLabel}.`}
      actions={
        <Button asChild variant="outline" size="sm">
          <Link href="/sales">Open Sales API</Link>
        </Button>
      }
    >
      {loading && leaders.length === 0 ? (
        <Skeleton className="p-5" label="Loading leaders" lines={5} />
      ) : leaders.length === 0 ? (
        <EmptyState
          className="py-10"
          title="No leaders yet"
          description="Leaders appear here once they are added to the leader table."
        />
      ) : (
        <ul className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-3">
          {leaders.map((leader) => {
            const ratio = leaderRatio(leader);
            const attainment = targetRatio > 0 ? Math.min(100, (ratio / targetRatio) * 100) : 0;
            return (
              <li key={leader.id} className="flex flex-col items-center gap-3 bg-card p-5">
                <div className={leader.isActive ? undefined : "opacity-50"}>
                  <Gauge
                    value={attainment}
                    label={leader.name}
                    detail={`${ratio.toFixed(2)}x on ${peso(leader.sales)} sales`}
                    thresholds={[
                      { from: 0, tone: "danger", label: "Below target" },
                      { from: 85, tone: "warning", label: "Near target" },
                      { from: 100, tone: "success", label: "On target" },
                    ]}
                  />
                </div>
                <Switch
                  label="In sales report"
                  checked={leader.isActive}
                  disabled={pendingId === leader.id}
                  onCheckedChange={(checked) => onToggle(leader, checked)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </DataPanel>
  );
}
