"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FileText } from "lucide-react";

import { fetchRecentPrints, type FormType, type RecentPrintRow } from "@/services/formPrintTracking.service";
import { Alert } from "@/components/arc/alert/alert";
import { Badge, type BadgeTone } from "@/components/arc/badge/badge";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { DataPanel } from "@/components/layout/DataPanel";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const FORM_META: Record<FormType, { name: string; path: string }> = {
  ER: { name: "Event request", path: "/forms/event-request" },
  SC: { name: "Special company event", path: "/forms/special-company-events" },
  PI: { name: "Prospect invitation", path: "/forms/prospect-invitation" },
};

type Payload = Record<string, unknown>;
type Row = { log: RecentPrintRow; payload: Payload; prints: number };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const getPayload = (row: RecentPrintRow): Payload => {
  const joined = row.form_submissions;
  if (Array.isArray(joined)) return joined[0]?.payload ?? {};
  return joined?.payload ?? {};
};

const formatDate = (value: string) => {
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(parsed.valueOf())) return value;
  return parsed.toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" });
};

const formatPrintedAt = (value: string | null) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return value;
  return parsed.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
};

const todayIso = () => new Date().toLocaleDateString("en-CA");

/** One line that tells the forms apart, plus a status badge read from the saved payload. */
const describe = (formType: FormType | null, payload: Payload): { details: string; status: string; tone: BadgeTone } => {
  if (formType === "PI") {
    const rows = Array.isArray(payload.rows) ? (payload.rows as Payload[]) : [];
    const guests = rows.filter((row) => text(row.guestName)).length;
    const leaders = new Set(rows.map((row) => text(row.leaderName)).filter(Boolean));
    return {
      details: leaders.size ? `Guests of ${[...leaders].slice(0, 2).join(", ")}${leaders.size > 2 ? ` +${leaders.size - 2}` : ""}` : "No guests listed",
      status: `${guests} ${guests === 1 ? "guest" : "guests"}`,
      tone: "neutral",
    };
  }

  if (formType === "SC") {
    const steps = Array.isArray(payload.steps) ? (payload.steps as Payload[]) : [];
    const done = steps.filter((step) => step.done === true).length;
    const date = text(payload.eventDate);
    return {
      details: [text(payload.eventDetails) || "Untitled event", date && formatDate(date)].filter(Boolean).join(" · "),
      status: steps.length && done === steps.length ? "Complete" : `${done} of ${steps.length || 17} steps`,
      tone: steps.length && done === steps.length ? "success" : "warning",
    };
  }

  const date = text(payload.eventDates) || text(payload.eventDate);
  const upcoming = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= todayIso();
  return {
    details: [text(payload.eventTitle) || "Untitled event", date && formatDate(date)].filter(Boolean).join(" · "),
    status: !date ? "No date" : upcoming ? "Upcoming" : "Held",
    tone: upcoming ? "info" : "neutral",
  };
};

/** Keeps the latest print of each submission and counts the reprints. */
const latestPerSubmission = (logs: RecentPrintRow[], max: number): Row[] => {
  const rows = new Map<string, Row>();
  for (const log of logs) {
    const key = log.submission_id ?? log.id;
    const seen = rows.get(key);
    if (seen) seen.prints += 1;
    else rows.set(key, { log, payload: getPayload(log), prints: 1 });
  }
  return [...rows.values()].slice(0, max);
};

type RecentPrintsTableProps = {
  /** Leave out to list every form type. */
  formType?: FormType;
  /** Change it to fetch again, e.g. after a print. */
  refreshKey?: number;
  max?: number;
};

export function RecentPrintsTable({ formType, refreshKey = 0, max = 10 }: RecentPrintsTableProps) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    // Refetches keep the old rows on screen; only the first load shows the skeleton.
    // ponytail: fetch 6x the rows shown so reprints collapse into one row; raise if reprints get heavy.
    fetchRecentPrints({ formType, limit: max * 6 }).then((result) => {
      if (!active) return;
      setError(result.error);
      setRows(latestPerSubmission(result.data, max));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [formType, max, refreshKey, attempt]);

  const showForm = !formType;

  return (
    <DataPanel
      className="no-print"
      title="Recent prints"
      description={formType ? "Open one to load it back into the form." : "Every printed form, newest first."}
    >
      {error ? (
        <div className="p-5">
          <Alert tone="danger" title="Couldn't load recent prints">
            <span>
              {error}{" "}
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            </span>
          </Alert>
        </div>
      ) : loading && rows.length === 0 ? (
        <div className="p-5">
          <Skeleton label="Loading recent prints" lines={4} />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<FileText width={24} height={24} strokeWidth={1.5} />}
          title="No prints yet"
          description="Printed forms show up here with their reference number."
          action={
            formType ? undefined : (
              <Button asChild variant="outline" size="sm">
                <Link href={FORM_META.ER.path}>Start an event request</Link>
              </Button>
            )
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Reference no.</TableHead>
              {showForm ? <TableHead>Form</TableHead> : null}
              <TableHead>Details</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last printed</TableHead>
              <TableHead className="pr-5 text-right">
                <span className="sr-only">Open</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ log, payload, prints }) => {
              const type = log.form_type ?? formType ?? "ER";
              const info = describe(type, payload);
              return (
                <TableRow key={log.id}>
                  <TableCell className="pl-5 font-medium tabular-nums whitespace-nowrap">{log.reference_no ?? "—"}</TableCell>
                  {showForm ? <TableCell className="whitespace-nowrap">{FORM_META[type].name}</TableCell> : null}
                  <TableCell className="max-w-80 truncate">{info.details}</TableCell>
                  <TableCell>
                    <Badge tone={info.tone} size="sm">
                      {info.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                    {formatPrintedAt(log.printed_at)}
                    {prints > 1 ? ` · ${prints} prints` : ""}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    {log.submission_id ? (
                      <Button asChild variant="ghost" size="sm">
                        <Link
                          href={`${FORM_META[type].path}?submission=${log.submission_id}`}
                          aria-label={`Open ${log.reference_no ?? "submission"}`}
                        >
                          Open
                        </Link>
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </DataPanel>
  );
}
