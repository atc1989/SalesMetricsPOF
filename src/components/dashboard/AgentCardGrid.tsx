"use client";

import { Avatar } from "@/components/arc/avatar/avatar";
import { Badge } from "@/components/arc/badge/badge";
import { Progress } from "@/components/arc/progress/progress";
import { Sparkline } from "@/components/arc/sparkline/sparkline";
import { Card } from "@/components/ui/card";
import { AgentPerformance } from "@/types/dashboard";
import { peso, performanceTone, shortDate } from "./format";

type AgentCardGridProps = {
  agents: AgentPerformance[];
  onAgentSelect: (agent: AgentPerformance) => void;
};

export function AgentCardGrid({ agents, onAgentSelect }: AgentCardGridProps) {
  const sortedAgents = [...agents].sort(
    (a, b) => b.conversionRate - a.conversionRate || b.sales - a.sales,
  );

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {sortedAgents.map((agent, index) => {
        const rank = agent.rank ?? index + 1;
        const status = performanceTone(agent.conversionRate);
        const trend = agent.trend ?? [];

        return (
          <button
            key={agent.id}
            type="button"
            onClick={() => onAgentSelect(agent)}
            className="rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Card className="h-full gap-4 p-5 transition-colors hover:bg-accent/40">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={agent.name} size="md" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{agent.name}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {rank <= 3 ? `Rank ${rank} · ` : ""}
                      {(agent.memberCount ?? 0).toLocaleString("en-PH")} members
                    </p>
                  </div>
                </div>
                <Badge tone={status.tone} dot>
                  {status.label}
                </Badge>
              </div>

              {trend.length >= 2 ? (
                <Sparkline
                  label="Sales"
                  value={peso(agent.sales)}
                  data={trend.map((day) => day.sales)}
                  labels={trend.map((day) => shortDate(day.date))}
                  formatValue={(value) => peso(value)}
                  tone={status.tone === "success" ? "success" : "accent"}
                  width={320}
                  height={48}
                  interactive={false}
                />
              ) : (
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-muted-foreground">Sales</span>
                  <span className="text-lg font-medium tabular-nums">{peso(agent.sales)}</span>
                </div>
              )}

              <Progress value={agent.conversionRate} label="Toward target ratio" showValue />
            </Card>
          </button>
        );
      })}
    </div>
  );
}
