"use client";

import { FormEvent, useState } from "react";

import { Alert } from "@/components/arc/alert/alert";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { DataPanel } from "@/components/layout/DataPanel";
import { FilterField } from "@/components/layout/FilterBar";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Expense, Leader } from "@/types/encoder";

const ALL = "all";
// Cells line up with the DataPanel title padding.
const flush = "[&_td:first-child]:pl-5 [&_th:first-child]:pl-5 [&_td:last-child]:pr-5 [&_th:last-child]:pr-5";

export const peso = (value: number) =>
  `₱${value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDate = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });

type ExpensesPanelProps = {
  expenses: Expense[];
  leaders: Leader[];
  loading: boolean;
  onAdd: () => void;
};

export function ExpensesPanel({ expenses, leaders, loading, onAdd }: ExpensesPanelProps) {
  const [leaderFilter, setLeaderFilter] = useState(ALL);
  const shown = leaderFilter === ALL ? expenses : expenses.filter((expense) => expense.zeroOne === leaderFilter);
  const total = shown.reduce((sum, expense) => sum + expense.amount, 0);

  return (
    <DataPanel
      title="Expenses"
      description={loading ? undefined : `${shown.length.toLocaleString("en-PH")} entries in this range`}
      toolbar={
        <div className="flex flex-wrap items-end gap-3">
          <FilterField label="Leader" htmlFor="expense-leader" className="max-w-64">
            <Select value={leaderFilter} onValueChange={setLeaderFilter}>
              <SelectTrigger id="expense-leader" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All leaders</SelectItem>
                {leaders.map((leader) => (
                  <SelectItem key={leader.id} value={leader.name}>
                    {leader.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterField>
        </div>
      }
      footer={
        shown.length > 0 ? (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Total</span>
            <span className="font-medium tabular-nums">{peso(total)}</span>
          </div>
        ) : undefined
      }
    >
      {loading ? (
        <Skeleton className="p-5" label="Loading expenses" lines={6} />
      ) : shown.length === 0 ? (
        <EmptyState
          className="py-10"
          title="No expenses in this range"
          description="Widen the date range, or log the first expense for this period."
          action={
            <Button variant="outline" onClick={onAdd}>
              Add expense
            </Button>
          }
        />
      ) : (
        <div className="max-h-[28rem] overflow-auto">
          <Table className={flush}>
            <TableHeader className="sticky top-0 bg-card">
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Leader</TableHead>
                <TableHead>Expense</TableHead>
                <TableHead>Remarks</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell className="tabular-nums">{formatDate(expense.expenseDate)}</TableCell>
                  <TableCell>{expense.zeroOne}</TableCell>
                  <TableCell>{expense.expenseName}</TableCell>
                  <TableCell className="text-muted-foreground">{expense.remarks || "None"}</TableCell>
                  <TableCell className="text-right tabular-nums">{peso(expense.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </DataPanel>
  );
}

type AddExpenseDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leaders: Leader[];
  defaultDate: string;
  onSaved: () => void;
};

export function AddExpenseDialog({ open, onOpenChange, leaders, defaultDate, onSaved }: AddExpenseDialogProps) {
  const [zeroOne, setZeroOne] = useState("");
  const [expenseName, setExpenseName] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(defaultDate);
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const leader = zeroOne || leaders[0]?.name || "";
  const canSave = !saving && leader && expenseName.trim() && Number(amount) > 0 && expenseDate;

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/encoder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zeroOne: leader, expenseName, amount: Number(amount), expenseDate, remarks }),
      });
      const json = (await response.json()) as { success?: boolean; message?: string };
      if (!response.ok || !json.success) throw new Error(json.message ?? "Failed to add expense.");
      setExpenseName("");
      setAmount("");
      setRemarks("");
      onSaved();
      onOpenChange(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to add expense.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={onSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Add expense</DialogTitle>
            <DialogDescription>Logged against the leader&apos;s group and counted in their ratio.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <FilterField label="Leader" htmlFor="new-expense-leader">
              <Select value={leader} onValueChange={setZeroOne}>
                <SelectTrigger id="new-expense-leader" className="w-full">
                  <SelectValue placeholder="Pick a leader" />
                </SelectTrigger>
                <SelectContent>
                  {leaders.map((item) => (
                    <SelectItem key={item.id} value={item.name}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
            <FilterField label="Date" htmlFor="new-expense-date">
              <DatePicker id="new-expense-date" value={expenseDate} onChange={setExpenseDate} />
            </FilterField>
            <FilterField label="Expense" htmlFor="new-expense-name">
              <Input
                id="new-expense-name"
                placeholder="Venue rental"
                value={expenseName}
                onChange={(event) => setExpenseName(event.target.value)}
              />
            </FilterField>
            <FilterField label="Amount (₱)" htmlFor="new-expense-amount">
              <Input
                id="new-expense-amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                className="text-right tabular-nums"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </FilterField>
            <FilterField label="Remarks" htmlFor="new-expense-remarks" className="sm:col-span-2">
              <Input
                id="new-expense-remarks"
                placeholder="Optional"
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
            </FilterField>
          </div>
          {error ? (
            <Alert tone="danger" title="Expense not added">
              {error}
            </Alert>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave}>
              <TextMorph>{saving ? "Adding…" : "Add expense"}</TextMorph>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
