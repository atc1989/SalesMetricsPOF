"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Download, FileText, Plus, SearchX } from "lucide-react";
import { notify } from "@/lib/notify";
import { useAuth } from "@/lib/auth/AuthContext";
import { getUserDisplayName } from "@/lib/auth/userDisplayName";
import { listBudgets, listBudgetsForExport } from "@/services/budget.service";
import {
  exportBudgetsToCSV,
  exportBudgetsToExcel,
  exportBudgetsToPDF,
} from "@/utils/budgetExport";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { type BadgeVariant } from "@/components/billingShared";
import {
  ExportButtons,
  ListFilterBar,
  ListTableCard,
  formatStatus,
  getStatusVariant,
  useListFilters,
  type ExportType,
} from "@/components/BillingListParts";

type BudgetRow = {
  id: string;
  request_date: string;
  reference_no: string;
  vendor?: { id: string; name: string };
  payment_method?: string;
  payment_methods: string[];
  categories?: string[];
  priority_level: string;
  total_amount: number;
  status: string;
  created_by: string;
  remarks?: string | null;
};

export function BudgetPage() {
  const filters = useListFilters();
  const { activeTab, statusFilter, searchQuery, dateFrom, dateTo, page, pageSize } = filters;
  const [totalCount, setTotalCount] = useState(0);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportType | null>(null);
  const { user } = useAuth();
  const currentUserDisplayName = getUserDisplayName(user);
  const router = useRouter();


  const getPriorityVariant = (priority: string): BadgeVariant => {
    switch (priority) {
      case "urgent":
        return "destructive";
      case "high":
        return "warning";
      case "standard":
        return "secondary";
      case "low":
        return "neutral";
      default:
        return "neutral";
    }
  };


  const formatPriority = (priority: string) => {
    switch (priority) {
      case "urgent":
        return "Urgent";
      case "high":
        return "High";
      case "standard":
        return "Standard";
      case "low":
        return "Low";
      default:
        return priority;
    }
  };

  const formatPaymentMethod = (method: string) => {
    switch (method) {
      case "bank_transfer":
        return "Bank Transfer";
      case "check":
        return "Check";
      case "cash":
        return "Cash";
      case "other":
        return "Other";
      default:
        return method;
    }
  };

  const renderChips = (labels: string[]) => {
    const visible = labels.slice(0, 2);
    const extra = labels.length - visible.length;
    if (labels.length === 0) return <span className="text-sm text-muted-foreground">—</span>;
    return (
      <div className="flex flex-wrap gap-1.5" title={labels.join(", ")}>
        {visible.map((label) => (
          <Badge key={label} variant="neutral">
            {label}
          </Badge>
        ))}
        {extra > 0 && <Badge variant="outline">+{extra}</Badge>}
      </div>
    );
  };

  const renderPaymentMethods = (methods: string[]) => {
    const labels = Array.from(new Set(methods.filter(Boolean))).map(formatPaymentMethod);
    return renderChips(labels);
  };

  const renderCategories = (categories: string[] = []) => {
    const labels = Array.from(
      new Set(categories.map((value) => value.trim()).filter(Boolean)),
    );
    return renderChips(labels);
  };

  useEffect(() => {
    document.title = "Budget | GuildLedger";
  }, []);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setErrorMessage(null);

    listBudgets({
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
          setBudgets([]);
          setTotalCount(0);
        } else {
          setBudgets(result.data as BudgetRow[]);
          setTotalCount(result.count);
        }
      })
      .catch((error) => {
        if (!isMounted) return;
        setErrorMessage(error.message || "Failed to load budgets.");
        setBudgets([]);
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


  const fetchBudgetsForExport = async () => {
    const result = await listBudgetsForExport({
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

  const getFilterSummary = () => {
    const filters: string[] = [];
    if (activeTab !== "All") filters.push(`Status: ${activeTab}`);
    if (searchQuery.trim()) filters.push(`Search: ${searchQuery.trim()}`);
    if (dateFrom) filters.push(`From: ${dateFrom}`);
    if (dateTo) filters.push(`To: ${dateTo}`);
    return filters.length ? filters.join(" | ") : "All records";
  };

  const handleExport = async (type: ExportType) => {
    setExporting(type);
    try {
      const exportBudgets = await fetchBudgetsForExport();
      if (!exportBudgets.length) {
        notify(SearchX, "No rows to export");
        return;
      }

      if (type === "csv") exportBudgetsToCSV(exportBudgets);
      if (type === "xlsx") exportBudgetsToExcel(exportBudgets);
      if (type === "pdf") exportBudgetsToPDF(exportBudgets, { filters: getFilterSummary() });

      notify(Download, `Exported ${exportBudgets.length} rows`);
    } catch (error) {
      console.error(error);
      notify(AlertCircle, "Export failed");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Payment Requests</h1>
          <p className="text-sm text-muted-foreground">View and manage payment requests</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons exporting={exporting} onExport={handleExport} />
          <Button onClick={() => router.push("/budget/new")}>
            <Plus data-icon="inline-start" />
            New Budget
          </Button>
        </div>
      </div>

      <ListFilterBar
        filters={filters}
        searchPlaceholder="Search by vendor, reference, or purpose summary"
      />

      {/* Bills Table */}
      <ListTableCard
        isLoading={isLoading}
        errorMessage={errorMessage}
        filters={filters}
        totalCount={totalCount}
        rowCount={budgets.length}
        empty={
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileText />
              </EmptyMedia>
              <EmptyTitle>No payment requests found</EmptyTitle>
              <EmptyDescription>
                Try adjusting your filters or create a new budget request.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={() => router.push("/budget/new")}>
                <Plus data-icon="inline-start" />
                Create New Budget
              </Button>
            </EmptyContent>
          </Empty>
        }
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Reference No.</TableHead>
              <TableHead>Payee / Vendor</TableHead>
              <TableHead>Purpose Summary</TableHead>
              <TableHead>Payment Method</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead className="text-right">Total Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Requested By</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {budgets.map((budget) => (
              <TableRow key={budget.id}>
                <TableCell className="whitespace-nowrap text-sm">{budget.request_date}</TableCell>
                <TableCell className="font-medium">{budget.reference_no}</TableCell>
                <TableCell>{budget.vendor?.name || "—"}</TableCell>
                <TableCell className="max-w-xs text-sm text-muted-foreground">
                  <span className="line-clamp-2">{budget.remarks || "—"}</span>
                </TableCell>
                <TableCell>
                  {renderPaymentMethods(
                    budget.payment_methods?.length
                      ? budget.payment_methods
                      : budget.payment_method
                        ? [budget.payment_method]
                        : [],
                  )}
                </TableCell>
                <TableCell>{renderCategories(budget.categories)}</TableCell>
                <TableCell>
                  <Badge variant={getPriorityVariant(budget.priority_level)}>
                    {formatPriority(budget.priority_level)}
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-semibold">
                  ₱
                  {Number(budget.total_amount).toLocaleString("en-PH", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </TableCell>
                <TableCell>
                  <Badge variant={getStatusVariant(budget.status)}>
                    {formatStatus(budget.status)}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm">
                  {budget.created_by === user?.id
                    ? currentUserDisplayName
                    : budget.created_by}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="link"
                    className="px-0"
                    onClick={() => router.push(`/budget/${budget.id}`)}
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
