import { BalanceReportTab } from "@/components/daily-sales/tabs/BalanceReportTab";
import { PageShell } from "@/components/layout/PageShell";

export default function CashFlowPage() {
  return (
    <PageShell
      title="Balance report"
      subtitle="Daily sales against budget spent, with payment method exemptions."
    >
      <BalanceReportTab />
    </PageShell>
  );
}
