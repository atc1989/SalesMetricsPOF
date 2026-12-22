"use client";
import React, { useState } from "react";
import { createPortal } from "react-dom";

import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { PageShell } from "@/components/layout/PageShell";
import { Input } from "@/components/ui/input";
import { RecentPrintsTable } from "./RecentPrintsTable";
import {
  FormActions,
  FormSection,
  FormStatus,
  PrintHint,
  PrintMeta,
  TextField,
  loadSavedForm,
  printText,
  usePrintTracking,
} from "./EventFormParts";
import "./SpecialCompanyEventsForm.css";

type StepDefinition = {
  key: string;
  label: string;
  assigned: string;
};

type StepState = StepDefinition & {
  done: boolean;
};

const stepDefinitions: StepDefinition[] = [
  { key: "event_request", label: "Event Request", assigned: "(by 01)" },
  { key: "review", label: "Review", assigned: "(Revs, Jake)" },
  { key: "approval", label: "Approval", assigned: "(CEO)" },
  { key: "assign_event_master", label: "Assign Event Master", assigned: "(Point man for Event)" },
  {
    key: "confirm_itinerary",
    label: "Confirmation of itinerary of speakers / Hosts",
    assigned: "(Jake, Event Master)",
  },
  { key: "adjustments", label: "Adjustments", assigned: "(if Any)(Jake)" },
  { key: "draft_banner", label: "Draft Banner", assigned: "(Kyle, Jake)" },
  {
    key: "banner_approval_posting",
    label: "Banner approval and posting",
    assigned: "(Revs). Feedback ug na post na",
  },
  {
    key: "fund_allocation_request",
    label: "Fund allocation request (Tickets, Hotel accommodation, Venue DP, PF, etc)",
    assigned: "from 01 or (Revs)",
  },
  { key: "fund_approval", label: "Fund approval", assigned: "CEO, Release finance" },
  {
    key: "inform_feedback_final_itinerary",
    label: "Inform/Feedback final itinerary to speakers/ host, event master, 01, Pres",
    assigned: "",
  },
  {
    key: "assigned_point_person",
    label: "Assigned Point Person (sundo, guide, check in, check out, until exit)",
    assigned: "",
  },
  { key: "monitor_arrival", label: "Monitor arrival of speaker", assigned: "(Revs, event master)" },
  {
    key: "submit_after_event_report",
    label: "Submit After Event Report",
    assigned: "(Event master, Jake / Revs)",
  },
  { key: "collect_event_photos", label: "Collect event photos", assigned: "(Jake)" },
  { key: "post_event_fb", label: "Post event in FB Page", assigned: "(CSA)" },
  { key: "speaker", label: "Speaker", assigned: "" },
];

const legacyIds = [
  "event-request",
  "review",
  "approval",
  "assign-event-master",
  "confirm-itinerary",
  "adjustments",
  "draft-banner",
  "banner-approval",
  "fund-allocation",
  "fund-approval",
  "inform-feedback",
  "assigned-point-person",
  "monitor-arrival",
  "after-event-report",
  "collect-photos",
  "post-event",
  "speaker",
];

const storageKey = "eventForms.specialCompanyEvents";

type FormState = {
  eventDetails: string;
  eventDate: string;
  locationAddress: string;
  steps: StepState[];
  preparedByName: string;
  preparedByTitle: string;
  checkedByName: string;
  checkedByTitle: string;
};

const createInitialSteps = (): StepState[] =>
  stepDefinitions.map((step) => ({
    ...step,
    done: false,
    assigned: step.assigned,
  }));

const initialState: FormState = {
  eventDetails: "",
  eventDate: "",
  locationAddress: "",
  steps: createInitialSteps(),
  preparedByName: "",
  preparedByTitle: "",
  checkedByName: "",
  checkedByTitle: "",
};

const normalizeSpecialCompanyEventsState = (value: unknown): FormState => {
  if (!value || typeof value !== "object") return initialState;

  const parsed = value as Partial<FormState> & {
    location?: unknown;
    checks?: Record<string, unknown>;
    speaker?: unknown;
    steps?: Partial<StepState>[];
  };

  const steps = createInitialSteps();
  if (Array.isArray(parsed.steps)) {
    for (const step of parsed.steps) {
      if (!step || typeof step !== "object") continue;
      const key = typeof step.key === "string" ? step.key : "";
      const index = steps.findIndex((item) => item.key === key);
      if (index === -1) continue;
      const assigned = typeof step.assigned === "string" ? step.assigned : steps[index].assigned;
      const label = typeof step.label === "string" ? step.label : steps[index].label;
      const done = typeof step.done === "boolean" ? step.done : steps[index].done;
      steps[index] = { ...steps[index], assigned, label, done };
    }
  } else if (parsed.checks && typeof parsed.checks === "object") {
    legacyIds.forEach((id, index) => {
      steps[index].done = Boolean((parsed.checks as Record<string, unknown>)[id]);
    });
    const speakerIndex = steps.findIndex((step) => step.key === "speaker");
    if (speakerIndex >= 0 && typeof parsed.speaker === "string") {
      steps[speakerIndex].assigned = parsed.speaker;
    }
  }

  const locationAddress =
    typeof parsed.locationAddress === "string"
      ? parsed.locationAddress
      : typeof parsed.location === "string"
        ? parsed.location
        : "";

  return {
    eventDetails: typeof parsed.eventDetails === "string" ? parsed.eventDetails : "",
    eventDate: typeof parsed.eventDate === "string" ? parsed.eventDate : "",
    locationAddress,
    steps,
    preparedByName: typeof parsed.preparedByName === "string" ? parsed.preparedByName : "",
    preparedByTitle: typeof parsed.preparedByTitle === "string" ? parsed.preparedByTitle : "",
    checkedByName: typeof parsed.checkedByName === "string" ? parsed.checkedByName : "",
    checkedByTitle: typeof parsed.checkedByTitle === "string" ? parsed.checkedByTitle : "",
  };
};

const mark = (done: boolean) => (done ? "x" : " ");

const formatPerson = (name: string, title: string) => {
  const cleanName = name.trim();
  const cleanTitle = title.trim();
  if (!cleanName && !cleanTitle) return "\u00A0";
  if (!cleanTitle) return cleanName || "\u00A0";
  if (!cleanName) return `(${cleanTitle})`;
  return `${cleanName} (${cleanTitle})`;
};

export function SpecialCompanyEventsForm() {
  const [formState, setFormState] = useState<FormState>(initialState);
  const tracking = usePrintTracking("SC", (payload) => setFormState(normalizeSpecialCompanyEventsState(payload)));

  const steps = formState.steps;
  const doneCount = steps.filter((step) => step.done).length;

  const updateStep = (index: number, updates: Partial<StepState>) => {
    setFormState((prev) => {
      const nextSteps = [...prev.steps];
      nextSteps[index] = { ...nextSteps[index], ...updates };
      return { ...prev, steps: nextSteps };
    });
  };

  const field = (key: Exclude<keyof FormState, "steps">) => ({
    value: formState[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      setFormState((prev) => ({ ...prev, [key]: event.target.value })),
  });

  const handleSave = () => {
    localStorage.setItem(storageKey, JSON.stringify(formState));
    return true;
  };

  const handleLoad = () =>
    loadSavedForm(storageKey, (saved) =>
      setFormState(normalizeSpecialCompanyEventsState(JSON.parse(saved))),
    );

  const handleClear = () => {
    setFormState(initialState);
    localStorage.removeItem(storageKey);
    tracking.reset();
  };

  const handlePrint = () => tracking.print(formState as Record<string, unknown>);

  const printRoot =
    typeof document !== "undefined"
      ? createPortal(
          <div id="print-root" className="print-only">
            <PrintMeta referenceNo={tracking.referenceNo} printedAt={tracking.printedAt} />
            <div className="sce-print">
              <div className="sce-print-title print-title">
                <div>SPECIAL COMPANY EVENTS</div>
                <div>(with speaker)</div>
                <div>FLOW CHECKLIST:</div>
              </div>

              <div className="sce-print-fields">
                <div className="sce-print-line print-line">
                  <span className="sce-print-label print-label">Event Details:</span>
                  <span className="sce-print-value print-value">{printText(formState.eventDetails)}</span>
                </div>
                <div className="sce-print-line print-line">
                  <span className="sce-print-label print-label">Event Date:</span>
                  <span className="sce-print-value print-value">{printText(formState.eventDate)}</span>
                </div>
                <div className="sce-print-line print-line">
                  <span className="sce-print-label print-label">Location/Address:</span>
                  <span className="sce-print-value print-value">{printText(formState.locationAddress)}</span>
                </div>
              </div>

              <table className="sce-print-table print-table">
                <thead>
                  <tr>
                    <th>Step</th>
                    <th>Assigned Personal</th>
                  </tr>
                </thead>
                <tbody>
                  {steps.map((step) => (
                    <tr key={step.key}>
                      <td>
                        <span className="sce-print-check">[{mark(step.done)}]</span> {step.label}
                      </td>
                      <td>{printText(step.assigned)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="sce-print-footer">
                <div className="sce-print-sign print-line">
                  <span className="sce-print-label print-label">Prepared By:</span>
                  <span className="sce-print-value print-value">
                    {formatPerson(formState.preparedByName, formState.preparedByTitle)}
                  </span>
                </div>
                <div className="sce-print-sign print-line">
                  <span className="sce-print-label print-label">Checked By:</span>
                  <span className="sce-print-value print-value">
                    {formatPerson(formState.checkedByName, formState.checkedByTitle)}
                  </span>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <PageShell
      title="Special company event"
      subtitle="Flow checklist for an event with a guest speaker."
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

        <FormSection title="Event">
          <div className="grid gap-4 md:grid-cols-[2fr_1fr_2fr]">
            <TextField label="Event details" {...field("eventDetails")} />
            <TextField label="Event date" type="date" {...field("eventDate")} />
            <TextField label="Location or address" {...field("locationAddress")} />
          </div>
        </FormSection>

        <FormSection
          title="Flow checklist"
          aside={
            <TextMorph className="text-sm text-muted-foreground tabular-nums">
              {`${doneCount} of ${steps.length} done`}
            </TextMorph>
          }
        >
          <div className="divide-y">
            <div className="hidden grid-cols-2 gap-4 pb-2 text-[13px] text-muted-foreground md:grid">
              <span>Step</span>
              <span>Assigned to</span>
            </div>
            {steps.map((step, index) => (
              <div key={step.key} className="grid items-center gap-x-4 gap-y-1 py-1.5 md:grid-cols-2">
                <Checkbox
                  label={step.label}
                  checked={step.done}
                  onCheckedChange={(checked) => updateStep(index, { done: checked === true })}
                />
                <Input
                  aria-label={`Assigned to: ${step.label}`}
                  value={step.assigned}
                  onChange={(event) => updateStep(index, { assigned: event.target.value })}
                />
              </div>
            ))}
          </div>
        </FormSection>

        <FormSection title="Sign-off">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Prepared by" {...field("preparedByName")} />
            <TextField label="Position (optional)" {...field("preparedByTitle")} />
            <TextField label="Checked by" {...field("checkedByName")} />
            <TextField label="Position (optional)" {...field("checkedByTitle")} />
          </div>
        </FormSection>

        <PrintHint />
        <RecentPrintsTable formType="SC" refreshKey={tracking.printCount} />
      </div>

      {printRoot}
    </PageShell>
  );
}
