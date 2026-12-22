"use client";

import { Avatar } from "@/components/arc/avatar/avatar";
import { Badge } from "@/components/arc/badge/badge";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { Progress } from "@/components/arc/progress/progress";
import { Sparkline } from "@/components/arc/sparkline/sparkline";
import { AgentPerformance } from "@/types/dashboard";
import { count, peso, performanceTone, shortDate } from "./format";

type AgentDetailsModalProps = {
  agent: AgentPerformance | null;
  rank?: number | null;
  onClose: () => void;
};

const ratio = (value?: number) => `${(value ?? 0).toLocaleString("en-PH", { maximumFractionDigits: 2 })}:1`;

// Leader details in a side drawer. Keeps the last leader on screen while the panel slides out.
export function AgentDetailsModal({ agent, rank, onClose }: AgentDetailsModalProps) {
  const shown = useDrawerItem(agent);
  const status = performanceTone(shown?.conversionRate ?? 0);
  const trend = shown?.trend ?? [];
  const facts: [string, string][] = shown
    ? [
        ["Sales", peso(shown.sales)],
        ["Expenses", peso(shown.expenses ?? 0)],
        ["Target ratio", ratio(shown.targetRatio)],
        ["Actual ratio", ratio(shown.actualRatio)],
        ["Sales needed for target", peso(shown.target)],
        ["Bottles", count(shown.bottles ?? 0)],
        ["Members", count(shown.memberCount ?? 0)],
        ["Active members", count(shown.activeMembers ?? 0)],
        ["New members", count(shown.newMembers ?? 0)],
      ]
    : [];

  return (
    <Drawer open={Boolean(agent)} onOpenChange={(open) => (open ? null : onClose())}>
      <DrawerContent
        side="right"
        title={shown?.name ?? "Leader"}
        description={`Rank ${rank ?? shown?.rank ?? "-"} by performance against the target ratio`}
      >
        {shown ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={shown.name} size="lg" />
                <div>
                  <p className="font-medium">{shown.name}</p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {shown.conversionRate.toLocaleString("en-PH", { maximumFractionDigits: 1 })}% performance
                  </p>
                </div>
              </div>
              <Badge tone={status.tone} dot>
                {status.label}
              </Badge>
            </div>

            {trend.length >= 2 ? (
              <Sparkline
                label="Daily sales"
                value={peso(shown.sales)}
                data={trend.map((day) => day.sales)}
                labels={trend.map((day) => shortDate(day.date))}
                formatValue={(value) => peso(value)}
                tone={status.tone === "success" ? "success" : "accent"}
                width={400}
                height={72}
              />
            ) : null}

            <Progress value={shown.conversionRate} label="Toward target ratio" showValue />

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {facts.map(([label, value]) => (
                <div key={label} className="space-y-0.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
