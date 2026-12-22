"use client";

import { KeyboardEvent, useRef } from "react";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/Modal";

type ModifyRow = {
  id: string;
  pofNumber: string;
  ggTransNo: string;
};

type ModifyGgTransNoModalProps = {
  isOpen: boolean;
  row: ModifyRow | null;
  onSave: (newValue: string) => void;
  onClose: () => void;
  isSaving?: boolean;
};

export function ModifyGgTransNoModal({
  isOpen,
  row,
  onSave,
  onClose,
  isSaving = false,
}: ModifyGgTransNoModalProps) {
  const ggTransNoRef = useRef<HTMLInputElement | null>(null);

  const onSubmit = () => {
    const trimmed = ggTransNoRef.current?.value.trim() ?? "";
    if (!trimmed || isSaving) {
      return;
    }

    onSave(trimmed);
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onSubmit();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Modify GG transaction number"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={isSaving}>
            <TextMorph>{isSaving ? "Saving" : "Save"}</TextMorph>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="modify-gg-pof" className="text-[13px] text-muted-foreground">
            POF number
          </label>
          <Input id="modify-gg-pof" value={row?.pofNumber ?? ""} readOnly />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="modify-gg-trans-no" className="text-[13px] text-muted-foreground">
            GG transaction number
          </label>
          <Input
            id="modify-gg-trans-no"
            key={row?.id ?? "empty"}
            ref={ggTransNoRef}
            defaultValue={row?.ggTransNo ?? ""}
            required
            onKeyDown={onInputKeyDown}
            disabled={isSaving}
          />
        </div>
      </div>
    </Modal>
  );
}
