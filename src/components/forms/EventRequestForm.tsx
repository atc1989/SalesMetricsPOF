"use client";
import React, { useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { PageShell } from "@/components/layout/PageShell";
import { Textarea } from "@/components/ui/textarea";
import { RecentPrintsTable } from "./RecentPrintsTable";
import {
  FieldShell,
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
import "./EventRequestForm.css";

type EventType = "" | "meeting" | "workshop";
type YesNo = "" | "yes" | "no";

type EventRequestFormState = {
  name: string;
  organizationDepartment: string;
  phoneNo: string;
  emailAddress: string;
  eventTitle: string;
  eventDescription: string;
  eventType: EventType;
  eventDates: string;
  timeFrom: string;
  timeTo: string;
  recurringEvent: YesNo;
  recurrenceDetails: string;
  preferredVenueRoom: string;
  expectedAttendance: string;
  roomSetupClassroomStyle: boolean;
  avProjector: boolean;
  avMicrophone: boolean;
  avSpeakers: boolean;
  avLaptopComputer: boolean;
  avZoomStreamingSupport: boolean;
  avOthersChecked: boolean;
  avOthersText: string;
  cateringNeeded: YesNo;
  cateringSpecify: string;
  securityNeeded: YesNo;
  requestedBy: string;
  dateOfRequest: string;
  signature: string;
  organizer: string;
  prayerTechnical: string;
  host: string;
  speaker: string;
  testimony1: string;
  testimony2: string;
};

type EventRequestValidationErrors = Partial<Record<keyof EventRequestFormState, string>>;

const initialState: EventRequestFormState = {
  name: "",
  organizationDepartment: "",
  phoneNo: "",
  emailAddress: "",
  eventTitle: "",
  eventDescription: "",
  eventType: "",
  eventDates: "",
  timeFrom: "",
  timeTo: "",
  recurringEvent: "",
  recurrenceDetails: "",
  preferredVenueRoom: "",
  expectedAttendance: "",
  roomSetupClassroomStyle: false,
  avProjector: false,
  avMicrophone: false,
  avSpeakers: false,
  avLaptopComputer: false,
  avZoomStreamingSupport: false,
  avOthersChecked: false,
  avOthersText: "",
  cateringNeeded: "",
  cateringSpecify: "",
  securityNeeded: "",
  requestedBy: "",
  dateOfRequest: "",
  signature: "",
  organizer: "",
  prayerTechnical: "",
  host: "",
  speaker: "",
  testimony1: "",
  testimony2: "",
};

const storageKey = "eventForms.eventRequest";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEventRequestFormState = (value: unknown): EventRequestFormState => {
  if (!value || typeof value !== "object") return initialState;
  const parsed = value as Partial<EventRequestFormState>;

  return {
    ...initialState,
    ...parsed,
    roomSetupClassroomStyle: Boolean(parsed.roomSetupClassroomStyle),
    avProjector: Boolean(parsed.avProjector),
    avMicrophone: Boolean(parsed.avMicrophone),
    avSpeakers: Boolean(parsed.avSpeakers),
    avLaptopComputer: Boolean(parsed.avLaptopComputer),
    avZoomStreamingSupport: Boolean(parsed.avZoomStreamingSupport),
    avOthersChecked: Boolean(parsed.avOthersChecked),
  };
};

const getValidationErrors = (state: EventRequestFormState): EventRequestValidationErrors => {
  const errors: EventRequestValidationErrors = {};

  if (!state.name.trim()) errors.name = "Name is required.";
  if (!state.phoneNo.trim()) errors.phoneNo = "Phone No. is required.";
  if (!state.eventTitle.trim()) errors.eventTitle = "Event Title is required.";
  if (!state.eventDates.trim()) errors.eventDates = "Date(s) is required.";
  if (!state.timeFrom.trim()) errors.timeFrom = "From time is required.";
  if (!state.timeTo.trim()) errors.timeTo = "To time is required.";
  if (!state.requestedBy.trim()) errors.requestedBy = "Requested By is required.";
  if (!state.dateOfRequest.trim()) errors.dateOfRequest = "Date of Request is required.";

  if (state.emailAddress.trim() && !emailPattern.test(state.emailAddress.trim())) {
    errors.emailAddress = "Enter a valid email address.";
  }

  if (state.expectedAttendance.trim()) {
    const value = Number(state.expectedAttendance);
    if (!Number.isFinite(value) || value < 0) {
      errors.expectedAttendance = "Expected attendance must be 0 or greater.";
    }
  }

  if (state.avOthersChecked && !state.avOthersText.trim()) {
    errors.avOthersText = "Please specify others.";
  }

  return errors;
};

type ChoiceOption<T extends string> = { value: T; label: string };

/** One choice among a few visible options. */
function ChoiceGroup<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: ChoiceOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-[13px] text-muted-foreground">{legend}</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name={name}
              className="size-4 accent-(--foreground)"
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const yesNo: ChoiceOption<YesNo>[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

const avOptions: { key: keyof EventRequestFormState; label: string }[] = [
  { key: "avProjector", label: "Projector" },
  { key: "avMicrophone", label: "Microphone" },
  { key: "avSpeakers", label: "Speakers" },
  { key: "avLaptopComputer", label: "Laptop or computer" },
  { key: "avZoomStreamingSupport", label: "Zoom or streaming support" },
];

function mark(checked: boolean) {
  return checked ? "\u2611" : "\u2610";
}

type PrintFieldProps = {
  label: string;
  value: string;
  multiline?: boolean;
};

function PrintField({ label, value, multiline = false }: PrintFieldProps) {
  return (
    <div className={`print-field ${multiline ? "print-field-multiline" : ""}`}>
      <div className="print-label">{label}</div>
      <div className={`print-line ${multiline ? "print-line-multiline" : ""}`}>
        <span className="print-value">{printText(value)}</span>
      </div>
    </div>
  );
}

export function EventRequestForm() {
  const [formState, setFormState] = useState<EventRequestFormState>(initialState);
  const [showValidation, setShowValidation] = useState(false);
  const tracking = usePrintTracking("ER", (payload) => {
    setShowValidation(false);
    setFormState(normalizeEventRequestFormState(payload));
  });
  const descriptionId = useId();

  const validationErrors = useMemo(
    () => (showValidation ? getValidationErrors(formState) : {}),
    [showValidation, formState],
  );

  const updateField = <K extends keyof EventRequestFormState>(key: K, value: EventRequestFormState[K]) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
  };

  const field = (key: keyof EventRequestFormState) => ({
    value: formState[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => updateField(key, e.target.value as never),
    error: validationErrors[key],
  });

  const handleSave = () => {
    setShowValidation(true);
    if (Object.keys(getValidationErrors(formState)).length > 0) return false;
    localStorage.setItem(storageKey, JSON.stringify(formState));
    return true;
  };

  const handleLoad = () =>
    loadSavedForm(storageKey, (saved) => {
      setShowValidation(false);
      setFormState(normalizeEventRequestFormState(JSON.parse(saved)));
    });

  const handleClear = () => {
    setShowValidation(false);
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
              <header className="print-header print-section">
                <h1 className="print-title">EVENT REQUEST FORM</h1>
                <p className="print-note">
                IMPORTANT: ALL EVENT REQUEST SHOULD BE DONE 5 DAYS PRIOR AND ARE OPEN TO ALL GRINDERS GUILD
                DISTRIBUTORS.
              </p>
            </header>

            <div className="print-grid">
              <div className="print-col">
                <section className="print-section form-section">
                  <h2 className="print-section-title">1. CONTACT INFORMATION</h2>
                  <PrintField label="Name" value={formState.name} />
                  <PrintField label="Organization/Department" value={formState.organizationDepartment} />
                  <PrintField label="Phone No." value={formState.phoneNo} />
                  <PrintField label="Email Address" value={formState.emailAddress} />
                </section>

                <section className="print-section form-section">
                  <h2 className="print-section-title">2. EVENT DETAILS</h2>
                  <PrintField label="Event Title" value={formState.eventTitle} />
                  <PrintField label="Event Description" value={formState.eventDescription} multiline />
                  <div className="print-check-group checkbox-group">
                    <div className="print-check-title">Event Type (check one)</div>
                    <div>{mark(formState.eventType === "meeting")} Meeting - GBP Product Presentation</div>
                    <div>{mark(formState.eventType === "workshop")} Workshop - Grinders Distributors Orientation</div>
                  </div>
                  <PrintField label="Date(s)" value={formState.eventDates} />
                  <div className="print-inline-pair">
                    <PrintField label="Time: From" value={formState.timeFrom} />
                    <PrintField label="To" value={formState.timeTo} />
                  </div>
                  <div className="print-check-group radio-group">
                    <div className="print-check-title">Is this a recurring event?</div>
                    <div>{mark(formState.recurringEvent === "yes")} Yes</div>
                    <div>{mark(formState.recurringEvent === "no")} No</div>
                  </div>
                  <PrintField label="If Yes, please specify recurrence" value={formState.recurrenceDetails} />
                </section>

                <section className="print-section form-section">
                  <h2 className="print-section-title">3. LOCATION & SET-UP NEEDS</h2>
                  <PrintField label="Preferred Venue/Room" value={formState.preferredVenueRoom} />
                  <PrintField label="Expected attendance" value={formState.expectedAttendance} />
                  <div className="print-check-group checkbox-group">
                    <div className="print-check-title">Room Set-Up Required</div>
                    <div>{mark(formState.roomSetupClassroomStyle)} Classroom Style</div>
                  </div>
                  <div className="print-check-group checkbox-group">
                    <div className="print-check-title">Audio/Visual Requirements</div>
                    <div>{mark(formState.avProjector)} Projector</div>
                    <div>{mark(formState.avMicrophone)} Microphone</div>
                    <div>{mark(formState.avSpeakers)} Speakers</div>
                    <div>{mark(formState.avLaptopComputer)} Laptop/Computer</div>
                    <div>{mark(formState.avZoomStreamingSupport)} Zoom/Streaming Support</div>
                    <div>{mark(formState.avOthersChecked)} Others</div>
                  </div>
                  <PrintField label="Others (specify)" value={formState.avOthersText} multiline />
                </section>
              </div>

              <div className="print-col">
                <section className="print-section form-section">
                  <h2 className="print-section-title">4. ADDITIONAL SERVICES (IF Applicable)</h2>
                  <div className="print-check-group radio-group">
                    <div className="print-check-title">Catering Needed?</div>
                    <div>{mark(formState.cateringNeeded === "yes")} Yes</div>
                    <div>{mark(formState.cateringNeeded === "no")} No</div>
                  </div>
                  <PrintField label="If Yes, specify" value={formState.cateringSpecify} />
                  <div className="print-check-group radio-group">
                    <div className="print-check-title">Security</div>
                    <div>{mark(formState.securityNeeded === "yes")} Yes</div>
                    <div>{mark(formState.securityNeeded === "no")} No</div>
                  </div>
                </section>

                <section className="print-section form-section">
                  <h2 className="print-section-title">5. AUTHORIZATION & SUBMISSION</h2>
                  <PrintField label="Requested By" value={formState.requestedBy} />
                  <PrintField label="Date Of Request" value={formState.dateOfRequest} />
                  <PrintField label="Signature / Full Name" value={formState.signature} />
                  <PrintField label="Organizer" value={formState.organizer} />
                  <PrintField label="Prayer/Technical" value={formState.prayerTechnical} />
                  <PrintField label="Host" value={formState.host} />
                  <PrintField label="Speaker" value={formState.speaker} />
                  <PrintField label="Testimony 1)" value={formState.testimony1} />
                  <PrintField label="Testimony 2)" value={formState.testimony2} />
                </section>

                <section className="print-section note-block">
                  <h2 className="print-section-title">NOTE: For Speakers Attire:</h2>
                  <ol className="print-note-list">
                    <li>At least polo shirt</li>
                    <li>If T-Shirt w/ round neck, use blazer/coat</li>
                  </ol>
                </section>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <PageShell
      title="Event request"
      subtitle="Book a venue, equipment and people at least 5 days before the event."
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

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <FormSection title="1. Contact information">
              <TextField label="Name" requiredMark {...field("name")} />
              <TextField label="Organization or department" {...field("organizationDepartment")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Phone no." requiredMark type="tel" {...field("phoneNo")} />
                <TextField label="Email address" type="email" {...field("emailAddress")} />
              </div>
            </FormSection>

            <FormSection title="2. Event details">
              <TextField label="Event title" requiredMark {...field("eventTitle")} />
              <FieldShell label="Event description" htmlFor={descriptionId}>
                <Textarea
                  id={descriptionId}
                  rows={3}
                  value={formState.eventDescription}
                  onChange={(e) => updateField("eventDescription", e.target.value)}
                />
              </FieldShell>
              <ChoiceGroup
                legend="Event type"
                name="event-type"
                value={formState.eventType}
                onChange={(value) => updateField("eventType", value)}
                options={[
                  { value: "meeting", label: "Meeting: GBP product presentation" },
                  { value: "workshop", label: "Workshop: distributors orientation" },
                ]}
              />
              <TextField label="Date(s)" requiredMark {...field("eventDates")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="From" requiredMark type="time" {...field("timeFrom")} />
                <TextField label="To" requiredMark type="time" {...field("timeTo")} />
              </div>
              <ChoiceGroup
                legend="Recurring event?"
                name="recurring"
                value={formState.recurringEvent}
                onChange={(value) => updateField("recurringEvent", value)}
                options={yesNo}
              />
              {formState.recurringEvent === "yes" ? (
                <TextField label="How often?" {...field("recurrenceDetails")} />
              ) : null}
            </FormSection>

            <FormSection title="3. Location and set-up">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Preferred venue or room" {...field("preferredVenueRoom")} />
                <TextField
                  label="Expected attendance"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  className="[&_input]:tabular-nums"
                  {...field("expectedAttendance")}
                />
              </div>
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 text-[13px] text-muted-foreground">Room and audio/visual needs</legend>
                <div className="grid gap-x-6 sm:grid-cols-2">
                  <Checkbox
                    label="Classroom style set-up"
                    checked={formState.roomSetupClassroomStyle}
                    onCheckedChange={(checked) => updateField("roomSetupClassroomStyle", checked === true)}
                  />
                  {avOptions.map((option) => (
                    <Checkbox
                      key={option.key}
                      label={option.label}
                      checked={formState[option.key] as boolean}
                      onCheckedChange={(checked) => updateField(option.key, (checked === true) as never)}
                    />
                  ))}
                  <Checkbox
                    label="Others"
                    checked={formState.avOthersChecked}
                    onCheckedChange={(checked) => {
                      updateField("avOthersChecked", checked === true);
                      if (checked !== true) updateField("avOthersText", "");
                    }}
                  />
                </div>
              </fieldset>
              {formState.avOthersChecked ? <TextField label="Other needs" {...field("avOthersText")} /> : null}
            </FormSection>
          </div>

          <div className="space-y-6">
            <FormSection title="4. Additional services">
              <ChoiceGroup
                legend="Catering needed?"
                name="catering"
                value={formState.cateringNeeded}
                onChange={(value) => updateField("cateringNeeded", value)}
                options={yesNo}
              />
              {formState.cateringNeeded === "yes" ? (
                <TextField label="Catering details" {...field("cateringSpecify")} />
              ) : null}
              <ChoiceGroup
                legend="Security needed?"
                name="security"
                value={formState.securityNeeded}
                onChange={(value) => updateField("securityNeeded", value)}
                options={yesNo}
              />
            </FormSection>

            <FormSection title="5. Authorization">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Requested by" requiredMark {...field("requestedBy")} />
                <TextField label="Date of request" requiredMark type="date" {...field("dateOfRequest")} />
              </div>
              <TextField label="Signature (full name)" {...field("signature")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Organizer" {...field("organizer")} />
                <TextField label="Prayer or technical" {...field("prayerTechnical")} />
                <TextField label="Host" {...field("host")} />
                <TextField label="Speaker" {...field("speaker")} />
                <TextField label="Testimony 1" {...field("testimony1")} />
                <TextField label="Testimony 2" {...field("testimony2")} />
              </div>
              <div className="border-t pt-4 text-sm">
                <p className="font-medium">Speaker attire</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                  <li>At least a polo shirt</li>
                  <li>A round-neck T-shirt needs a blazer or coat</li>
                </ul>
              </div>
            </FormSection>
          </div>
        </div>

        <PrintHint />
        <RecentPrintsTable formType="ER" refreshKey={tracking.printCount} />
      </div>

      {printRoot}
    </PageShell>
  );
}
