import { AgentPerformance, SummaryStat } from "@/types/dashboard";

export type SalesDataset = {
  label: string;
  summary: SummaryStat[];
  agents: AgentPerformance[];
};

export type SalesPerformanceResponse = {
  success: boolean;
  data?: SalesDataset;
  message?: string;
};

export const emptyDataset: SalesDataset = {
  label: "Leader performance from GG sales and expenses",
  summary: [],
  agents: [],
};
