"use client";

import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface ConfirmDeleteDialogProps {
  isOpen: boolean;
  title: string;
  /** What is being deleted: the identifying details of the record. */
  children: ReactNode;
  isDeleting: boolean;
  error?: string | null;
  /** Disables the delete button, e.g. when nothing is selected. */
  confirmDisabled?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

// Stays open while deleting so a failure is shown next to the button that caused it.
export function ConfirmDeleteDialog({
  isOpen,
  title,
  children,
  isDeleting,
  error,
  confirmDisabled = false,
  onClose,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  return (
    <AlertDialog open={isOpen} onOpenChange={(open) => !open && !isDeleting && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-5" />
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes the record. It cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="rounded-md border bg-muted/40 p-4 text-sm">{children}</div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={onConfirm} disabled={isDeleting || confirmDisabled}>
            {isDeleting ? "Deleting..." : "Delete permanently"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
