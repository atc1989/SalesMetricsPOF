"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PackagePlus, TriangleAlert } from "lucide-react";
import * as XLSX from "xlsx";

import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { LineChart } from "@/components/arc/line-chart/line-chart";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { DataPanel } from "@/components/layout/DataPanel";
import { FilterBar, FilterField } from "@/components/layout/FilterBar";
import { KpiCard } from "@/components/layout/KpiCard";
import { PageShell } from "@/components/layout/PageShell";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { type InventoryMovementDayRow, type InventoryStockInRow } from "@/lib/inventoryMovement";
import { notifySuccess } from "@/lib/notify";

type Totals = { bottleIn: number; bottleOut: number; blisterIn: number; blisterOut: number };

type InventoryMovementResponse = {
  success: boolean;
  message?: string;
  stockInSetupRequired?: boolean;
  rows?: InventoryMovementDayRow[];
  stockIns?: InventoryStockInRow[];
  totals?: Totals;
};

type Movement = {
  rows: InventoryMovementDayRow[];
  stockIns: InventoryStockInRow[];
  totals: Totals;
  setupMessage: string;
};

// A day is low when its closing stock covers fewer than this many days of the range's average release.
// ponytail: no reorder point is stored anywhere; swap for a per-item reorder level if one is added.
const LOW_COVER_DAYS = 7;
// Cells line up with the DataPanel title padding.
const flush = "[&_td:first-child]:pl-5 [&_th:first-child]:pl-5 [&_td:last-child]:pr-5 [&_th:last-child]:pr-5";

function toIsoDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function getDefaultDateRange() {
  const today = new Date();
  const from = new Date(today);
  from.setDate(today.getDate() - 29);
  return { dateFrom: toIsoDate(from), dateTo: toIsoDate(today) };
}

const parseDate = (value: string) => new Date(`${value}T00:00:00`);

function formatDateLabel(value: string) {
  const parsed = parseDate(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

const formatNumber = (value: number) => value.toLocaleString("en-PH");

function formatExcelDateLabel(value: string) {
  const parsed = parseDate(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const day = String(parsed.getDate()).padStart(2, "0");
  const month = parsed.toLocaleString("en-US", { month: "short" });
  return `${day}-${month}-${String(parsed.getFullYear()).slice(-2)}`;
}

async function fetchMovement(dateFrom: string, dateTo: string, signal?: AbortSignal): Promise<Movement> {
  const response = await fetch(`/api/inventory-movement?${new URLSearchParams({ dateFrom, dateTo }).toString()}`, {
    signal,
  });
  const payload = (await response.json()) as InventoryMovementResponse;
  if (!response.ok || !payload.success) throw new Error(payload.message ?? "Failed to load inventory movement.");
  return {
    rows: payload.rows ?? [],
    stockIns: payload.stockIns ?? [],
    totals: payload.totals ?? { bottleIn: 0, bottleOut: 0, blisterIn: 0, blisterOut: 0 },
    setupMessage: payload.stockInSetupRequired ? payload.message ?? "Stock-in history is not set up yet." : "",
  };
}

export default function InventoryMovementPage() {
  const defaults = useMemo(() => getDefaultDateRange(), []);
  const [dateFrom, setDateFrom] = useState(defaults.dateFrom);
  const [dateTo, setDateTo] = useState(defaults.dateTo);
  const [movement, setMovement] = useState<Movement | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  // Loading is derived: the request for the current key has not answered yet.
  const requestKey = `${dateFrom}|${dateTo}|${reloadKey}`;
  const [answeredKey, setAnsweredKey] = useState("");
  const [isStockInModalOpen, setIsStockInModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [movementDate, setMovementDate] = useState(defaults.dateTo);
  const [bottleIn, setBottleIn] = useState("");
  const [blisterIn, setBlisterIn] = useState("");
  const [note, setNote] = useState("");
  const rangeInvalid = dateFrom > dateTo;
  const isLoading = answeredKey !== requestKey && !rangeInvalid;

  useEffect(() => {
    if (rangeInvalid) return;
    const controller = new AbortController();
    fetchMovement(dateFrom, dateTo, controller.signal)
      .then((next) => {
        setMovement(next);
        setErrorMessage("");
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setMovement(null);
        setErrorMessage(error instanceof Error ? error.message : "Failed to load inventory movement.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setAnsweredKey(requestKey);
      });
    return () => controller.abort();
  }, [dateFrom, dateTo, rangeInvalid, requestKey]);

  const rows = useMemo(() => movement?.rows ?? [], [movement]);
  const stockIns = movement?.stockIns ?? [];
  const totals = movement?.totals ?? { bottleIn: 0, bottleOut: 0, blisterIn: 0, blisterOut: 0 };
  const stockInSetupRequired = Boolean(movement?.setupMessage);
  const firstRow = rows[0];
  const lastRow = rows[rows.length - 1];
  const days = Math.max(rows.length, 1);
  const avgBottleOut = totals.bottleOut / days;
  const avgBlisterOut = totals.blisterOut / days;
  const coverDays = (closing: number, avgOut: number) => (avgOut > 0 ? closing / avgOut : Infinity);
  const isLow = (row: InventoryMovementDayRow) =>
    coverDays(row.bottleClosing, avgBottleOut) < LOW_COVER_DAYS || coverDays(row.blisterClosing, avgBlisterOut) < LOW_COVER_DAYS;

  const chartData = useMemo(() => {
    const step = Math.max(1, Math.ceil(rows.length / 6));
    return rows.map((row, index) => {
      const date = parseDate(row.date);
      return {
        key: row.date,
        label: date.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" }),
        axisLabel: index % step === 0 ? date.toLocaleDateString("en-PH", { month: "short", day: "numeric" }) : undefined,
        values: { bottles: row.bottleClosing, blisters: row.blisterClosing },
      };
    });
  }, [rows]);

  const lowestBottle = rows.reduce<InventoryMovementDayRow | null>(
    (low, row) => (!low || row.bottleClosing < low.bottleClosing ? row : low),
    null,
  );

  const handleSaveStockIn = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setSaveError("");
    try {
      const response = await fetch("/api/inventory-movement/stock-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movementDate, bottleIn, blisterIn, note }),
      });
      const payload = (await response.json()) as { success: boolean; message?: string };
      if (!response.ok || !payload.success) throw new Error(payload.message ?? "Failed to save stock-in record.");

      setIsStockInModalOpen(false);
      setBottleIn("");
      setBlisterIn("");
      setNote("");
      notifySuccess(PackagePlus, "Stock in saved");
      setReloadKey((key) => key + 1);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Failed to save stock-in record.");
    } finally {
      setIsSaving(false);
    }
  };

  const disableSave =
    isSaving ||
    !movementDate ||
    ((bottleIn.trim() === "" || Number(bottleIn) === 0) && (blisterIn.trim() === "" || Number(blisterIn) === 0));

  const handleExportExcel = () => {
    const worksheetData: Array<Array<string | number>> = [
      ["", "", "Inventory Movement", "", "", "", "", "", ""],
      ["Date", "Bottles", "", "", "", "Blister", "", "", ""],
      ["", "Opening", "In", "Out", "Closing", "Opening", "In", "Out", "Closing"],
      ...rows.map((row) => [
        formatExcelDateLabel(row.date),
        row.bottleOpening,
        row.bottleIn,
        row.bottleOut,
        row.bottleClosing,
        row.blisterOpening,
        row.blisterIn,
        row.blisterOut,
        row.blisterClosing,
      ]),
    ];

    if (rows.length === 0) worksheetData.push(["No rows found", 0, 0, 0, 0, 0, 0, 0, 0]);

    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    worksheet["!merges"] = [
      { s: { r: 0, c: 2 }, e: { r: 0, c: 7 } },
      { s: { r: 1, c: 1 }, e: { r: 1, c: 4 } },
      { s: { r: 1, c: 5 }, e: { r: 1, c: 8 } },
      { s: { r: 1, c: 0 }, e: { r: 2, c: 0 } },
    ];
    worksheet["!cols"] = [
      { wch: 14 },
      { wch: 12 },
      { wch: 9 },
      { wch: 9 },
      { wch: 12 },
      { wch: 12 },
      { wch: 9 },
      { wch: 9 },
      { wch: 12 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Inventory Movement");
    XLSX.writeFile(workbook, `inventory-movement-${dateFrom}-to-${dateTo}.xlsx`);
  };

  const rangeLabel = `${formatDateLabel(dateFrom)} to ${formatDateLabel(dateTo)}`;
  const firstLoad = isLoading && !movement;

  return (
    <PageShell
      title="Inventory movement"
      subtitle="Bottle and blister stock by day: opening, stocked in, released by sales, and closing."
      actions={
        <>
          <Button variant="outline" onClick={handleExportExcel} disabled={isLoading || rows.length === 0}>
            Export Excel
          </Button>
          <Button onClick={() => setIsStockInModalOpen(true)} disabled={stockInSetupRequired}>
            Add stock in
          </Button>
        </>
      }
    >
      <FilterBar>
        <FilterField label="From" htmlFor="inventory-from" className="max-w-56">
          <DatePicker id="inventory-from" value={dateFrom} onChange={setDateFrom} placeholder="From" />
        </FilterField>
        <FilterField label="To" htmlFor="inventory-to" className="max-w-56">
          <DatePicker id="inventory-to" value={dateTo} onChange={setDateTo} placeholder="To" />
        </FilterField>
      </FilterBar>

      {rangeInvalid ? (
        <Alert tone="warning" title="Check the dates">
          From must be on or before To.
        </Alert>
      ) : null}
      {errorMessage ? (
        <Alert tone="danger" title="Inventory movement did not load">
          {errorMessage}
        </Alert>
      ) : null}
      {movement?.setupMessage ? (
        <Alert tone="warning" title="Stock in is turned off">
          {movement.setupMessage}
        </Alert>
      ) : null}

      {firstLoad ? (
        <Skeleton label="Loading inventory totals" lines={3} />
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard
            label="Bottles on hand"
            value={lastRow?.bottleClosing ?? 0}
            context={
              Number.isFinite(coverDays(lastRow?.bottleClosing ?? 0, avgBottleOut))
                ? `About ${Math.floor(coverDays(lastRow?.bottleClosing ?? 0, avgBottleOut))} days of release`
                : `Opened at ${formatNumber(firstRow?.bottleOpening ?? 0)}`
            }
          />
          <KpiCard
            label="Blisters on hand"
            value={lastRow?.blisterClosing ?? 0}
            context={
              Number.isFinite(coverDays(lastRow?.blisterClosing ?? 0, avgBlisterOut))
                ? `About ${Math.floor(coverDays(lastRow?.blisterClosing ?? 0, avgBlisterOut))} days of release`
                : `Opened at ${formatNumber(firstRow?.blisterOpening ?? 0)}`
            }
          />
          <Link
            href="/daily-sales"
            className="rounded-(--radius-panel) outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <KpiCard
              className="h-full transition-colors hover:bg-muted/40"
              label="Bottles released"
              value={totals.bottleOut}
              context={`${formatNumber(Math.round(avgBottleOut))} a day, from daily sales`}
            />
          </Link>
          <KpiCard
            label="Stocked in"
            value={totals.bottleIn}
            suffix=" bottles"
            context={`${formatNumber(totals.blisterIn)} blisters, ${stockIns.length} deliveries`}
          />
        </div>
      )}

      <DataPanel
        title="Closing stock"
        description={
          lowestBottle && lastRow
            ? `Bottles lowest at ${formatNumber(lowestBottle.bottleClosing)} on ${formatDateLabel(lowestBottle.date)}, latest ${formatNumber(lastRow.bottleClosing)}. Blisters latest ${formatNumber(lastRow.blisterClosing)}.`
            : rangeLabel
        }
      >
        <div className="p-5">
          <LineChart
            data={chartData}
            series={[
              { key: "bottles", label: "Bottles" },
              { key: "blisters", label: "Blisters" },
            ]}
            label="Closing stock"
            height={240}
            loading={isLoading}
            formatValue={(value) => formatNumber(value)}
            emptyLabel="No stock movement in this range"
          />
        </div>
      </DataPanel>

      <DataPanel
        title="Daily movement"
        description={`${rangeLabel}. Rows marked low have under ${LOW_COVER_DAYS} days of stock at the average release rate.`}
      >
        {firstLoad ? (
          <Skeleton className="p-5" label="Loading daily movement" lines={8} />
        ) : rows.length === 0 ? (
          <EmptyState
            className="py-10"
            title="No movement in this range"
            description="Pick a wider date range, or add a stock in for these dates."
            action={
              <Button variant="outline" onClick={() => setIsStockInModalOpen(true)} disabled={stockInSetupRequired}>
                Add stock in
              </Button>
            }
          />
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <Table className={flush}>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Bottle opening</TableHead>
                  <TableHead className="text-right">Bottle in</TableHead>
                  <TableHead className="text-right">Bottle out</TableHead>
                  <TableHead className="text-right">Bottle closing</TableHead>
                  <TableHead className="text-right">Blister opening</TableHead>
                  <TableHead className="text-right">Blister in</TableHead>
                  <TableHead className="text-right">Blister out</TableHead>
                  <TableHead className="text-right">Blister closing</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="tabular-nums">
                {[...rows].reverse().map((row) => (
                  <TableRow key={row.date}>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        {formatDateLabel(row.date)}
                        {isLow(row) ? (
                          <Badge tone="warning" size="sm" icon={<TriangleAlert className="size-3" aria-hidden="true" />}>
                            Low
                          </Badge>
                        ) : null}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">{formatNumber(row.bottleOpening)}</TableCell>
                    <TableCell className="text-right">{row.bottleIn ? `+${formatNumber(row.bottleIn)}` : "0"}</TableCell>
                    <TableCell className="text-right">{row.bottleOut ? `−${formatNumber(row.bottleOut)}` : "0"}</TableCell>
                    <TableCell className="text-right font-medium">{formatNumber(row.bottleClosing)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{formatNumber(row.blisterOpening)}</TableCell>
                    <TableCell className="text-right">{row.blisterIn ? `+${formatNumber(row.blisterIn)}` : "0"}</TableCell>
                    <TableCell className="text-right">{row.blisterOut ? `−${formatNumber(row.blisterOut)}` : "0"}</TableCell>
                    <TableCell className="text-right font-medium">{formatNumber(row.blisterClosing)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </DataPanel>

      <DataPanel title="Stock-in entries" description={`Deliveries received, ${rangeLabel}.`}>
        {firstLoad ? (
          <Skeleton className="p-5" label="Loading stock-in entries" lines={4} />
        ) : stockIns.length === 0 ? (
          <EmptyState
            className="py-10"
            title="No deliveries in this range"
            description="Stock-in entries you add show up here and raise the closing stock."
          />
        ) : (
          <div className="max-h-80 overflow-auto">
            <Table className={flush}>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Bottle in</TableHead>
                  <TableHead className="text-right">Blister in</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead>Recorded</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stockIns.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDateLabel(row.movement_date)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(row.bottle_in)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(row.blister_in)}</TableCell>
                    <TableCell className="whitespace-normal">{row.note || "None"}</TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {row.created_at
                        ? new Date(row.created_at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
                        : "Not recorded"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </DataPanel>

      <Dialog open={isStockInModalOpen} onOpenChange={setIsStockInModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add stock in</DialogTitle>
            <DialogDescription>Record a delivery. Closing stock from this date onward updates.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <FilterField label="Date" htmlFor="stock-in-date">
              <DatePicker id="stock-in-date" value={movementDate} onChange={setMovementDate} placeholder="Pick a date" />
            </FilterField>
            <div className="grid grid-cols-2 gap-3">
              <FilterField label="Bottles in" htmlFor="stock-in-bottles" className="min-w-0">
                <Input
                  id="stock-in-bottles"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  className="text-right tabular-nums"
                  value={bottleIn}
                  onChange={(event) => setBottleIn(event.target.value)}
                  placeholder="0"
                />
              </FilterField>
              <FilterField label="Blisters in" htmlFor="stock-in-blisters" className="min-w-0">
                <Input
                  id="stock-in-blisters"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  className="text-right tabular-nums"
                  value={blisterIn}
                  onChange={(event) => setBlisterIn(event.target.value)}
                  placeholder="0"
                />
              </FilterField>
            </div>
            <FilterField label="Note" htmlFor="stock-in-note">
              <Textarea
                id="stock-in-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Optional, such as the delivery receipt number"
              />
            </FilterField>
            {saveError ? (
              <Alert tone="danger" title="Stock in not saved">
                {saveError}
              </Alert>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsStockInModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveStockIn} disabled={disableSave}>
              <TextMorph>{isSaving ? "Saving…" : "Save stock in"}</TextMorph>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
