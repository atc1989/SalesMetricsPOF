"use client";

import { FormEvent, useState } from "react";

import { Alert } from "@/components/arc/alert/alert";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { DataPanel } from "@/components/layout/DataPanel";
import { FilterField } from "@/components/layout/FilterBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type TargetRatioFormProps = {
  value: number;
  onSaved: () => void;
};

export function TargetRatioForm({ value, onSaved }: TargetRatioFormProps) {
  // Untouched, the field follows the loaded value; the first keystroke takes over.
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const shown = draft ?? (value ? String(value) : "");
  const parsed = Number(shown);
  const invalid = shown.trim() === "" || !Number.isFinite(parsed) || parsed <= 0;

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (invalid || status === "saving") return;
    setStatus("saving");
    setError("");
    try {
      const response = await fetch("/api/encoder", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetRatio: parsed }),
      });
      const json = (await response.json()) as { success?: boolean; message?: string };
      if (!response.ok || !json.success) throw new Error(json.message ?? "Failed to save target ratio.");
      setDraft(null);
      setStatus("saved");
      onSaved();
    } catch (saveError) {
      setStatus("idle");
      setError(saveError instanceof Error ? saveError.message : "Failed to save target ratio.");
    }
  };

  return (
    <DataPanel title="Target ratio" description="Sales each leader should bring in for every ₱1 of expense.">
      <form className="space-y-4 p-5" onSubmit={onSubmit}>
        <div className="flex flex-wrap items-end gap-3">
          <FilterField label="Target (sales per ₱1)" htmlFor="target-ratio">
            <Input
              id="target-ratio"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              className="text-right tabular-nums"
              value={shown}
              aria-invalid={(draft !== null && invalid) || undefined}
              onChange={(event) => {
                setDraft(event.target.value);
                setStatus("idle");
              }}
            />
          </FilterField>
          <Button type="submit" disabled={invalid || draft === null || status === "saving"}>
            <TextMorph>{status === "saving" ? "Saving…" : status === "saved" ? "Saved" : "Save target"}</TextMorph>
          </Button>
        </div>
        {draft !== null && invalid ? <p className="text-sm text-(--danger)">Enter a ratio above 0, such as 4.</p> : null}
        {error ? (
          <Alert tone="danger" title="Target ratio not saved">
            {error}
          </Alert>
        ) : null}
      </form>
    </DataPanel>
  );
}
