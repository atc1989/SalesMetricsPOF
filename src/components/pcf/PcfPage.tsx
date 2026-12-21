"use client";
import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  FileText,
  Plus,
  Scale,
  Wallet,
} from "lucide-react";
import { AlertCircle, Download, SearchX } from "lucide-react";
import { notify } from "@/lib/notify";
import {
  getPcfSummary,
  listPcfTransactions,
  listPcfTransactionsForExport,
} from "@/services/pcf.service";
import type {
  PcfSummary,
  PcfTransaction,
  PcfTransactionType,
} from "@/types/billing";
import {
  exportPcfToCSV,
  exportPcfToExcel,
  exportPcfToPDF,
  formatPeso as formatExportPeso,
  type PcfExportFilterSummary,
} from "@/utils/pcfExport";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type BadgeVariant, formatPeso, getDisplayValue } from "@/components/billingShared";
import {
  ExportButtons,
  ListFilterBar,
  ListTableCard,
  formatStatus,
  getStatusVariant,
  useListFilters,
  type ExportType,
} from "@/components/BillingListParts";

const formatTransactionType = (value: PcfTransactionType) => {
  switch (value) {
    case "beginning_balance":
      return "Beginning Balance";
    case "replenishment":
      return "Replenishment";
    case "expense":
      return "Expense";
    default:
      return value;
  }
};


const getTypeVariant = (value: PcfTransactionType): BadgeVariant => {
  switch (value) {
    case "beginning_balance":
      return "outline";
    case "replenishment":
      return "secondary";
    case "expense":
      return "warning";
    default:
      return "neutral";
  }
};

export function PcfPage() {
  const filters = useListFilters();
  const { activeTab, statusFilter, searchQuery, dateFrom, dateTo, page, pageSize } = filters;
  const [totalCount, setTotalCount] = useState(0);
  const [transactions, setTransactions] = useState<PcfTransaction[]>([]);
  const [summary, setSummary] = useState<PcfSummary>({
    beginningBalance: 0,
    totalIn: 0,
    totalOut: 0,
    endingBalance: 0,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportType | null>(null);
  const router = useRouter();


  useEffect(() => {
    document.title = "Petty Cash Fund | GuildLedger";
  }, []);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setErrorMessage(null);

    listPcfTransactions({
      status: statusFilter,
      search: searchQuery,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      page,
      pageSize,
    })
      .then((result) => {
        if (!isMounted) return;
        if (result.error) {
          setErrorMessage(result.error);
          setTransactions([]);
          setTotalCount(0);
        } else {
          setTransactions(result.data);
          setTotalCount(result.count);
        }
      })
      .catch((error) => {
        if (!isMounted) return;
        setErrorMessage(error.message || "Failed to load petty cash transactions.");
        setTransactions([]);
        setTotalCount(0);
      })
      .finally(() => {
        if (!isMounted) return;
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [statusFilter, searchQuery, dateFrom, dateTo, page, pageSize]);

  useEffect(() => {
    let isMounted = true;

    getPcfSummary({
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    })
      .then((result) => {
        if (!isMounted) return;
        if (result.error) {
          setSummary({ beginningBalance: 0, totalIn: 0, totalOut: 0, endingBalance: 0 });
          return;
        }
        setSummary(result.data);
      })
      .catch(() => {
        if (!isMounted) return;
        setSummary({ beginningBalance: 0, totalIn: 0, totalOut: 0, endingBalance: 0 });
      });

    return () => {
      isMounted = false;
    };
  }, [dateFrom, dateTo]);


  const fetchPcfForExport = async () => {
    const result = await listPcfTransactionsForExport({
      status: statusFilter,
      search: searchQuery,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    });

    if (result.error) {
      throw new Error(result.error);
    }

    return result.data;
  };

  const getFilterSummary = (
    exportTransactions: PcfTransaction[],
  ): PcfExportFilterSummary => {
    const totalIn = exportTransactions.reduce(
      (sum, t) => sum + Number(t.amount_in ?? 0),
      0,
    );
    const totalOut = exportTransactions.reduce(
      (sum, t) => sum + Number(t.amount_out ?? 0),
      0,
    );
    const endingBalance = Number(
      exportTransactions[0]?.balance ?? summary.endingBalance ?? 0,
    );

    return {
      status: activeTab === "All" ? "All" : activeTab,
      search: searchQuery.trim() || "All",
      from: dateFrom || "All",
      to: dateTo || "All",
      totalReplenishments: formatExportPeso(totalIn),
      totalExpenses: formatExportPeso(totalOut),
      endingBalance: formatExportPeso(endingBalance),
    };
  };

  const handleExport = async (type: ExportType) => {
    setExporting(type);
    try {
      const exportTransactions = await fetchPcfForExport();
      if (!exportTransactions.length) {
        notify(SearchX, "No rows to export");
        return;
      }

      if (type === "csv") exportPcfToCSV(exportTransactions);
      if (type === "xlsx") exportPcfToExcel(exportTransactions);
      if (type === "pdf") {
        exportPcfToPDF(exportTransactions, {
          filterSummary: getFilterSummary(exportTransactions),
        });
      }

      notify(Download, `Exported ${exportTransactions.length} rows`);
    } catch (error) {
      console.error(error);
      notify(AlertCircle, "Export failed");
    } finally {
      setExporting(null);
    }
  };

  const { beginningBalance, totalReplenishments, totalExpenses, currentBalance } =
    useMemo(() => {
      const beginningBalanceRow = transactions.find(
        (t) => t.transaction_type === "beginning_balance",
      );
      const totalIn = transactions.reduce(
        (sum, t) => sum + Number(t.amount_in ?? 0),
        0,
      );
      const totalOut = transactions.reduce(
        (sum, t) => sum + Number(t.amount_out ?? 0),
        0,
      );
      const latest = transactions[0];

      return {
        beginningBalance: Number(
          beginningBalanceRow?.balance ?? summary.beginningBalance ?? 0,
        ),
        totalReplenishments: totalIn,
        totalExpenses: totalOut,
        currentBalance: Number(latest?.balance ?? summary.endingBalance ?? 0),
      };
    }, [transactions, summary.beginningBalance, summary.endingBalance]);

  const summaryCards: {
    label: string;
    value: string;
    icon: React.ComponentType<{ className?: string }>;
    hint: string;
  }[] = [
    {
      label: "Beginning Balance",
      value: formatPeso(beginningBalance),
      icon: Wallet,
      hint: "Opening balance for the current window.",
    },
    {
      label: "Total Replenishments",
      value: formatPeso(totalReplenishments),
      icon: ArrowUpRight,
      hint: "Cash added during the period.",
    },
    {
      label: "Total Expenses",
      value: formatPeso(totalExpenses),
      icon: ArrowDownRight,
      hint: "Cash paid out during the period.",
    },
    {
      label: "Current Balance",
      value: formatPeso(currentBalance),
      icon: Scale,
      hint: "Latest running balance after expenses.",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Petty Cash Fund</h1>
          <p className="text-sm text-muted-foreground">
            View and manage petty cash transactions
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons exporting={exporting} onExport={handleExport} />
          <Button onClick={() => router.push("/pcf/new")}>
            <Plus data-icon="inline-start" />
            New PCV Entry
          </Button>
        </div>
      </div>

      {/* KPI summary cards (guild-vault pattern) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <CardHeader>
                <CardDescription className="flex items-center gap-2">
                  <Icon className="size-4" />
                  {card.label}
                </CardDescription>
                <CardTitle className="text-2xl tabular-nums">{card.value}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">{card.hint}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <ListFilterBar filters={filters} searchPlaceholder="Search by PCV No. or Payee" />

      {/* Transactions Table */}
      <ListTableCard
        isLoading={isLoading}
        errorMessage={errorMessage}
        filters={filters}
        totalCount={totalCount}
        rowCount={transactions.length}
        empty={
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileText />
              </EmptyMedia>
              <EmptyTitle>No petty cash transactions found</EmptyTitle>
              <EmptyDescription>
                Try adjusting your filters or create a new PCV entry.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={() => router.push("/pcf/new")}>
                <Plus data-icon="inline-start" />
                Create New PCV Entry
              </Button>
            </EmptyContent>
          </Empty>
        }
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>PCV No.</TableHead>
              <TableHead>Payee</TableHead>
              <TableHead>Invoice No.</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">In</TableHead>
              <TableHead className="text-right">Out</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((transaction) => (
              <TableRow key={transaction.id}>
                <TableCell className="whitespace-nowrap text-sm">
                  {getDisplayValue(transaction.date)}
                </TableCell>
                <TableCell className="font-medium">
                  {getDisplayValue(transaction.pcv_number)}
                </TableCell>
                <TableCell>{getDisplayValue(transaction.payee)}</TableCell>
                <TableCell className="text-sm">
                  {getDisplayValue(transaction.invoice_no)}
                </TableCell>
                <TableCell className="max-w-xs text-sm text-muted-foreground">
                  <span className="line-clamp-2">
                    {getDisplayValue(transaction.description)}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatPeso(Number(transaction.amount_in ?? 0))}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatPeso(Number(transaction.amount_out ?? 0))}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                  {formatPeso(Number(transaction.balance ?? 0))}
                </TableCell>
                <TableCell>
                  <Badge variant={getTypeVariant(transaction.transaction_type)}>
                    {formatTransactionType(transaction.transaction_type)}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col items-start gap-1">
                    <Badge variant={getStatusVariant(transaction.status)}>
                      {formatStatus(transaction.status)}
                    </Badge>
                    {transaction.status === "approved" &&
                      transaction.is_liquidated && (
                        <Badge variant="success">Liquidated</Badge>
                      )}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="link"
                    className="px-0"
                    onClick={() => router.push(`/pcf/${transaction.id}`)}
                  >
                    View
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListTableCard>
    </div>
  );
}
