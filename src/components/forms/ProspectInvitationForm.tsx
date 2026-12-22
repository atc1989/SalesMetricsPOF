"use client";
import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Trash2 } from "lucide-react";

import { DataPanel } from "@/components/layout/DataPanel";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RecentPrintsTable } from "./RecentPrintsTable";
import {
  FormActions,
  FormSection,
  FormStatus,
  PrintHint,
  PrintMeta,
  TextField,
  loadSavedForm,
  usePrintTracking,
} from "./EventFormParts";
import "./ProspectInvitationForm.css";

type ProspectRow = {
  leaderName: string;
  guestName: string;
  date1: string;
  date2: string;
  remarks: string;
};

const storageKey = "eventForms.prospectInvitation";
const defaultRowCount = 5;
const PRINT_EMPTY_ROWS = 14;
const MAX_ROWS_FOR_ONE_PAGE = 15;
const DEFAULT_APPROVED_BY = [""];

const createEmptyRow = (): ProspectRow => ({
  leaderName: "",
  guestName: "",
  date1: "",
  date2: "",
  remarks: "",
});

const createInitialRows = (): ProspectRow[] =>
  Array.from({ length: defaultRowCount }, () => createEmptyRow());

const normalizeProspectRows = (value: unknown): ProspectRow[] => {
  if (!Array.isArray(value)) return createInitialRows();

  const loadedRows = value.map((row) => {
    const parsed = row && typeof row === "object" ? (row as Partial<ProspectRow>) : {};
    return {
      leaderName: typeof parsed.leaderName === "string" ? parsed.leaderName : "",
      guestName: typeof parsed.guestName === "string" ? parsed.guestName : "",
      date1: typeof parsed.date1 === "string" ? parsed.date1 : "",
      date2: typeof parsed.date2 === "string" ? parsed.date2 : "",
      remarks: typeof parsed.remarks === "string" ? parsed.remarks : "",
    };
  });

  if (loadedRows.length < defaultRowCount) {
    loadedRows.push(...Array.from({ length: defaultRowCount - loadedRows.length }, createEmptyRow));
  }

  return loadedRows;
};

const normalizeApprovedBy = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [...DEFAULT_APPROVED_BY];
  const sanitized = value.map((entry) => (typeof entry === "string" ? entry : ""));
  return sanitized.length > 0 ? sanitized : [...DEFAULT_APPROVED_BY];
};

const normalizeProspectPayload = (value: unknown) => {
  if (Array.isArray(value)) {
    return { rows: normalizeProspectRows(value), checkedBy: "", approvedBy: [...DEFAULT_APPROVED_BY] };
  }

  if (!value || typeof value !== "object") {
    return { rows: createInitialRows(), checkedBy: "", approvedBy: [...DEFAULT_APPROVED_BY] };
  }

  const parsed = value as Record<string, unknown>;
  return {
    rows: normalizeProspectRows(parsed.rows),
    checkedBy: typeof parsed.checkedBy === "string" ? parsed.checkedBy : "",
    approvedBy: normalizeApprovedBy(parsed.approvedBy),
  };
};

const hasRowContent = (row: ProspectRow) =>
  row.leaderName.trim() || row.guestName.trim() || row.date1.trim() || row.date2.trim() || row.remarks.trim();

export function ProspectInvitationForm() {
  const [rows, setRows] = useState<ProspectRow[]>(createInitialRows);
  const [checkedBy, setCheckedBy] = useState("");
  const [approvedBy, setApprovedBy] = useState<string[]>(DEFAULT_APPROVED_BY);

  const printableRows = useMemo(() => {
    const filled = rows.filter(hasRowContent);
    if (filled.length > 0) return filled.slice(0, MAX_ROWS_FOR_ONE_PAGE);
    return Array.from({ length: PRINT_EMPTY_ROWS }, () => createEmptyRow());
  }, [rows]);

  const updateRow = (index: number, key: keyof ProspectRow, value: string) => {
    setRows((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [key]: value };
      return next;
    });
  };

  const handleAddRow = () => {
    setRows((prev) => [...prev, createEmptyRow()]);
  };

  const updateApprovedBy = (index: number, value: string) => {
    setApprovedBy((prev) => prev.map((entry, idx) => (idx === index ? value : entry)));
  };

  const addApprovedByRow = () => {
    setApprovedBy((prev) => [...prev, ""]);
  };

  const removeApprovedByRow = (index: number) => {
    setApprovedBy((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const applyPayload = (value: unknown) => {
    const normalized = normalizeProspectPayload(value);
    setRows(normalized.rows);
    setCheckedBy(normalized.checkedBy);
    setApprovedBy(normalized.approvedBy);
  };
  const tracking = usePrintTracking("PI", applyPayload);
  const guestCount = rows.filter((row) => row.guestName.trim()).length;

  const handleSave = () => {
    localStorage.setItem(storageKey, JSON.stringify({ rows, checkedBy, approvedBy }));
    return true;
  };

  const handleLoad = () => loadSavedForm(storageKey, (saved) => applyPayload(JSON.parse(saved)));

  const handleClear = () => {
    setRows(createInitialRows());
    setCheckedBy("");
    setApprovedBy([...DEFAULT_APPROVED_BY]);
    localStorage.removeItem(storageKey);
    tracking.reset();
  };

  const handlePrint = () => tracking.print({ rows, checkedBy, approvedBy });

  const printRoot =
    typeof document !== "undefined"
      ? createPortal(
          <div id="print-root" className="print-only prospect-print-only">
            <PrintMeta referenceNo={tracking.referenceNo} printedAt={tracking.printedAt} />
            <header className="prospect-print-head print-section">
              <h1 className="print-title">PROSPECT INVITATION GUIDE</h1>
            </header>

            <table className="prospect-print-table print-table form-section">
              <thead>
                <tr>
                  <th>Leader&apos;s Name</th>
                  <th>Name of Guest</th>
                  <th>Call/P2P: Date 1</th>
                  <th>Call/P2P: Date 2 (Follow-Up)</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {printableRows.map((row, index) => (
                  <tr key={index}>
                    <td>{row.leaderName || "\u00A0"}</td>
                    <td>{row.guestName || "\u00A0"}</td>
                    <td>{row.date1 || "\u00A0"}</td>
                    <td>{row.date2 || "\u00A0"}</td>
                    <td>{row.remarks || "\u00A0"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="print-section">
              <div className="print-line">
                <span className="print-label">Checked By:</span>
                <span className="print-value">{checkedBy.trim() || "\u00A0"}</span>
              </div>
              {(approvedBy.length > 0 ? approvedBy : DEFAULT_APPROVED_BY).map((name, index) => (
                <div className="print-line" key={`approved-by-${index}`}>
                  <span className="print-label">{index === 0 ? "Approved By:" : "\u00A0"}</span>
                  <span className="print-value">{name.trim() || "\u00A0"}</span>
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )
      : null;

  const columns: { key: keyof ProspectRow; label: string; type?: string }[] = [
    { key: "leaderName", label: "Leader" },
    { key: "guestName", label: "Guest" },
    { key: "date1", label: "First call or P2P", type: "date" },
    { key: "date2", label: "Follow-up", type: "date" },
    { key: "remarks", label: "Remarks" },
  ];

  return (
    <PageShell
      title="Prospect invitation"
      subtitle="Guests each leader invites, with two follow-up dates."
      actions={
        <FormActions
          onSave={handleSave}
          onLoad={handleLoad}
          onClear={handleClear}
          onPrint={handlePrint}
          isPrinting={tracking.isPrinting}
        />
      }
    >
      <div className="no-print space-y-6">
        <FormStatus tracking={tracking} />

        <DataPanel
          title="Guests"
          description={`${guestCount} ${guestCount === 1 ? "guest" : "guests"} listed. The first ${MAX_ROWS_FOR_ONE_PAGE} filled rows fit on the printed page.`}
          actions={
            <Button type="button" variant="outline" size="sm" onClick={handleAddRow}>
              <Plus />
              Add row
            </Button>
          }
        >
          <Table className="min-w-[860px]">
            <TableHeader>
              <TableRow>
                {columns.map((column, index) => (
                  <TableHead key={column.key} className={index === 0 ? "pl-5" : index === columns.length - 1 ? "pr-5" : undefined}>
                    {column.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, rowIndex) => (
                <TableRow key={rowIndex} className="hover:bg-transparent">
                  {columns.map((column, index) => (
                    <TableCell
                      key={column.key}
                      className={index === 0 ? "pl-5" : index === columns.length - 1 ? "pr-5" : undefined}
                    >
                      <Input
                        type={column.type}
                        aria-label={`${column.label}, row ${rowIndex + 1}`}
                        className={column.type === "date" ? "tabular-nums" : undefined}
                        value={row[column.key]}
                        onChange={(e) => updateRow(rowIndex, column.key, e.target.value)}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataPanel>

        <FormSection title="Sign-off">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label="Checked by" value={checkedBy} onChange={(event) => setCheckedBy(event.target.value)} />
            <fieldset className="flex min-w-0 flex-col gap-1.5">
              <legend className="mb-1.5 text-[13px] text-muted-foreground">Approved by</legend>
              {approvedBy.map((name, index) => (
                <div className="flex items-center gap-2" key={`approved-${index}`}>
                  <Input
                    aria-label={`Approver ${index + 1}`}
                    value={name}
                    onChange={(event) => updateApprovedBy(index, event.target.value)}
                  />
                  {approvedBy.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeApprovedByRow(index)}
                      aria-label={`Remove approver ${index + 1}`}
                    >
                      <Trash2 />
                    </Button>
                  ) : null}
                </div>
              ))}
              <div>
                <Button type="button" variant="ghost" size="sm" onClick={addApprovedByRow}>
                  <Plus />
                  Add approver
                </Button>
              </div>
            </fieldset>
          </div>
        </FormSection>

        <PrintHint />
        <RecentPrintsTable formType="PI" refreshKey={tracking.printCount} />
      </div>

      {printRoot}
    </PageShell>
  );
}
