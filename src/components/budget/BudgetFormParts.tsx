"use client";
// Pieces shared by CreateBudgetPage and EditBudgetPage. Each page keeps its own layout, loading and save flow.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Trash2, Upload, X } from "lucide-react";

import type { ServiceError } from "@/services/budget.service";
import { listVendors } from "@/services/vendors.service";
import type { PaymentMethod, PriorityLevel, Vendor } from "@/types/billing";

import { InViewTitle } from "@/components/arc/in-view-title/in-view-title";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { roundMoney } from "@/lib/coerce";
import { type PaymentBreakdown, PRIORITY_OPTIONS, PAYMENT_METHOD_LABEL } from "@/components/billingShared";

export const PRF_TAKEN_MESSAGE =
  "PRF already exists. Choose another or leave blank to auto-generate.";

export const PRIORITY_MAP: Record<string, PriorityLevel> = {
  Urgent: "urgent",
  High: "high",
  Standard: "standard",
  Low: "low",
};

export const isDuplicatePrfError = (error: string | ServiceError | null | undefined) =>
  typeof error === "object" && error?.code === "DUPLICATE_PRF";

export const emptyBreakdownLine = (id: string): PaymentBreakdown => ({
  id,
  payment_method: "bank_transfer",
  category: "",
  description: "",
  amount: "",
  bank_name: "",
  bank_account_name: "",
  bank_account_no: "",
});

/** Returns the first problem with the breakdown lines, or null when they can be saved. */
export function validateBreakdownLines(breakdowns: PaymentBreakdown[]): string | null {
  if (breakdowns.length === 0) {
    return "At least one breakdown line is required.";
  }
  const missingBankDetails = breakdowns.some(
    (b) =>
      b.payment_method === "bank_transfer" &&
      (!b.bank_name.trim() || !b.bank_account_name.trim() || !b.bank_account_no.trim()),
  );
  if (missingBankDetails) {
    return "Bank name, account holder, and account number are required for Bank Transfer lines.";
  }
  const hasInvalidAmount = breakdowns.some((b) => {
    const parsed = parseFloat(b.amount);
    return !Number.isFinite(parsed) || parsed <= 0;
  });
  if (hasInvalidAmount) {
    return "All breakdown amounts must be greater than 0.";
  }
  return null;
}

export const toBreakdownPayload = (breakdowns: PaymentBreakdown[]) =>
  breakdowns.map((b) => ({
    payment_method: b.payment_method,
    category: b.category.trim() || null,
    description: b.description ? b.description : "",
    amount: roundMoney(b.amount),
    bank_name: b.payment_method === "bank_transfer" ? b.bank_name || null : null,
    bank_account_name:
      b.payment_method === "bank_transfer" ? b.bank_account_name || null : null,
    bank_account_no:
      b.payment_method === "bank_transfer" ? b.bank_account_no || null : null,
  }));

export function useVendorPicker() {
  const [vendorInput, setVendorInput] = useState("");
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
  // Matches tagged with the query they answer; loading until they match what is typed.
  const [matches, setMatches] = useState<{ query: string; vendors: Vendor[] }>({ query: "", vendors: [] });
  const [showVendorMenu, setShowVendorMenu] = useState(false);
  const vendorBoxRef = useRef<HTMLDivElement | null>(null);
  const query = vendorInput.trim();
  const vendorOptions = query ? matches.vendors : [];
  const isVendorLoading = query !== "" && matches.query !== query;

  useEffect(() => {
    if (!query) return;
    let isMounted = true;
    listVendors(query).then((result) => {
      if (isMounted) setMatches({ query, vendors: result.error ? [] : result.data });
    });
    return () => {
      isMounted = false;
    };
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (vendorBoxRef.current && !vendorBoxRef.current.contains(e.target as Node)) {
        setShowVendorMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return {
    vendorInput,
    setVendorInput,
    selectedVendor,
    setSelectedVendor,
    vendorOptions,
    isVendorLoading,
    showVendorMenu,
    setShowVendorMenu,
    vendorBoxRef,
  };
}

export function VendorField({
  picker,
  idleHint,
}: {
  picker: ReturnType<typeof useVendorPicker>;
  idleHint: string;
}) {
  const {
    vendorInput,
    setVendorInput,
    selectedVendor,
    setSelectedVendor,
    vendorOptions,
    isVendorLoading,
    showVendorMenu,
    setShowVendorMenu,
    vendorBoxRef,
  } = picker;

  return (
    <Field>
      <FieldLabel htmlFor="vendor">
        Vendor<span className="text-destructive"> *</span>
      </FieldLabel>
      <div ref={vendorBoxRef} className="relative">
        <Input
          id="vendor"
          value={vendorInput}
          onChange={(e) => {
            setVendorInput(e.target.value);
            setSelectedVendor(null);
            setShowVendorMenu(true);
          }}
          onFocus={() => setShowVendorMenu(true)}
          placeholder="Select or type vendor name"
          autoComplete="off"
          required
        />
        {showVendorMenu && !selectedVendor && vendorOptions.length > 0 && (
          <div className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-md border bg-popover p-1 shadow-md">
            {vendorOptions.map((vendor) => (
              <button
                type="button"
                key={vendor.id}
                onClick={() => {
                  setSelectedVendor(vendor);
                  setVendorInput(vendor.name);
                  setShowVendorMenu(false);
                }}
                className="w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
              >
                {vendor.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <FieldDescription>
        {isVendorLoading ? "Searching vendors…" : idleHint}
      </FieldDescription>
    </Field>
  );
}

export function PriorityField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field>
      <FieldLabel>Priority</FieldLabel>
      <ToggleGroup
        type="single"
        variant="outline"
        value={value}
        onValueChange={(next) => next && onChange(next)}
        className="justify-start"
      >
        {PRIORITY_OPTIONS.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  );
}

export function useBreakdowns(initial: PaymentBreakdown[]) {
  const [breakdowns, setBreakdowns] = useState<PaymentBreakdown[]>(initial);

  const addBreakdownLine = () => {
    setBreakdowns([...breakdowns, emptyBreakdownLine(Date.now().toString())]);
  };

  const removeBreakdownLine = (id: string) => {
    if (breakdowns.length > 1) setBreakdowns(breakdowns.filter((b) => b.id !== id));
  };

  const updateBreakdown = (
    id: string,
    field: keyof PaymentBreakdown,
    value: string,
  ) => {
    setBreakdowns(
      breakdowns.map((b) => {
        if (b.id !== id) return b;
        if (field === "payment_method" && value !== "bank_transfer") {
          return {
            ...b,
            payment_method: value as PaymentMethod,
            bank_name: "",
            bank_account_name: "",
            bank_account_no: "",
          };
        }
        return { ...b, [field]: value };
      }),
    );
  };

  const totalAmount = roundMoney(
    breakdowns.reduce((sum, b) => sum + roundMoney(b.amount), 0),
  );

  return {
    breakdowns,
    setBreakdowns,
    addBreakdownLine,
    removeBreakdownLine,
    updateBreakdown,
    totalAmount,
  };
}

interface CategorySuggestionInputProps {
  value: string;
  options: string[];
  onChange: (value: string) => void;
}

function CategorySuggestionInput({
  value,
  options,
  onChange,
}: CategorySuggestionInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{
    left: number;
    top: number;
    minWidth: number;
  } | null>(null);
  const normalizedValue = value.trim().toLowerCase();
  const filteredOptions = options.filter((option) =>
    normalizedValue ? option.toLowerCase().includes(normalizedValue) : true,
  );
  const updateMenuPosition = useCallback(() => {
    const rect = inputRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMenuPosition({
      left: Math.max(rect.left, 16),
      top: rect.bottom + 4,
      minWidth: rect.width,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const animationFrame = window.requestAnimationFrame(updateMenuPosition);
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [isOpen, updateMenuPosition]);

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
          window.requestAnimationFrame(updateMenuPosition);
        }}
        onFocus={() => {
          setIsOpen(true);
          updateMenuPosition();
        }}
        onBlur={() => window.setTimeout(() => setIsOpen(false), 100)}
        placeholder="e.g., Food"
        autoComplete="off"
      />
      {isOpen && menuPosition && filteredOptions.length > 0 && (
        <div
          className="fixed z-50 max-h-48 w-max overflow-x-hidden overflow-y-auto rounded-md border bg-popover p-1 shadow-md"
          style={{
            left: menuPosition.left,
            top: menuPosition.top,
            minWidth: menuPosition.minWidth,
            maxWidth: `calc(100vw - ${menuPosition.left + 16}px)`,
          }}
        >
          {filteredOptions.map((category) => (
            <button
              type="button"
              key={category}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(category);
                setIsOpen(false);
              }}
              className="block w-full whitespace-nowrap rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
              title={category}
            >
              {category}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The breakdown table, "add line" button and total. Renders as siblings so each page keeps its own wrapper.
 * Pass `categoryOptions` to get the suggestion dropdown (create); omit it for a plain input (edit).
 */
export function BreakdownEditor({
  lines,
  categoryOptions,
}: {
  lines: ReturnType<typeof useBreakdowns>;
  categoryOptions?: string[];
}) {
  const { breakdowns, addBreakdownLine, removeBreakdownLine, updateBreakdown, totalAmount } = lines;

  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-48">Method</TableHead>
              <TableHead className="w-40">Category</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="w-40 text-right">Amount (₱)</TableHead>
              <TableHead className="w-12"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {breakdowns.map((breakdown) => (
              <React.Fragment key={breakdown.id}>
                <TableRow>
                  <TableCell>
                    <Select
                      value={breakdown.payment_method}
                      onValueChange={(value) =>
                        updateBreakdown(breakdown.id, "payment_method", value)
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map(
                          (method) => (
                            <SelectItem key={method} value={method}>
                              {PAYMENT_METHOD_LABEL[method]}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    {categoryOptions ? (
                      <CategorySuggestionInput
                        value={breakdown.category}
                        options={categoryOptions}
                        onChange={(value) =>
                          updateBreakdown(breakdown.id, "category", value)
                        }
                      />
                    ) : (
                      <Input
                        value={breakdown.category}
                        onChange={(e) =>
                          updateBreakdown(breakdown.id, "category", e.target.value)
                        }
                        placeholder="e.g., Food"
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <Input
                      value={breakdown.description}
                      onChange={(e) =>
                        updateBreakdown(breakdown.id, "description", e.target.value)
                      }
                      placeholder="Brief description"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      step="0.01"
                      value={breakdown.amount}
                      onChange={(e) =>
                        updateBreakdown(breakdown.id, "amount", e.target.value)
                      }
                      placeholder="0.00"
                      className="text-right tabular-nums"
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeBreakdownLine(breakdown.id)}
                      disabled={breakdowns.length === 1}
                      aria-label="Remove line"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
                {breakdown.payment_method === "bank_transfer" && (
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableCell colSpan={5}>
                      <FieldGroup>
                        <div className="grid grid-cols-1 gap-4 px-2 py-2 md:grid-cols-3">
                          <Field>
                            <FieldLabel>Bank</FieldLabel>
                            <Input
                              value={breakdown.bank_name}
                              onChange={(e) =>
                                updateBreakdown(
                                  breakdown.id,
                                  "bank_name",
                                  e.target.value,
                                )
                              }
                              placeholder="BDO / BPI / Metrobank…"
                            />
                          </Field>
                          <Field>
                            <FieldLabel>Account holder</FieldLabel>
                            <Input
                              value={breakdown.bank_account_name}
                              onChange={(e) =>
                                updateBreakdown(
                                  breakdown.id,
                                  "bank_account_name",
                                  e.target.value,
                                )
                              }
                              placeholder="Full name as registered"
                            />
                          </Field>
                          <Field>
                            <FieldLabel>Account number</FieldLabel>
                            <Input
                              value={breakdown.bank_account_no}
                              onChange={(e) =>
                                updateBreakdown(
                                  breakdown.id,
                                  "bank_account_no",
                                  e.target.value,
                                )
                              }
                              placeholder="Account number"
                            />
                          </Field>
                        </div>
                      </FieldGroup>
                    </TableCell>
                  </TableRow>
                )}
              </React.Fragment>
            ))}
          </TableBody>
        </Table>
      </div>

      <Button type="button" variant="outline" size="sm" onClick={addBreakdownLine}>
        <Plus data-icon="inline-start" />
        Add line
      </Button>

      <Separator />

      <div className="flex items-baseline justify-end gap-3">
        <span className="text-sm text-muted-foreground">Total</span>
        {/* The total morphs digit by digit as lines change. */}
        <TextMorph className="text-2xl font-medium tabular-nums">
          {`₱${totalAmount.toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
        </TextMorph>
      </div>
    </>
  );
}

export function ReasonField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="reason">Reason for payment</FieldLabel>
        <Textarea
          id="reason"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={5}
          placeholder="Brief explanation or supporting details…"
        />
        <FieldDescription>Optional. Visible on the printed receipt.</FieldDescription>
      </Field>
    </FieldGroup>
  );
}

/** One titled block of the create and edit forms. The heading reveals as it scrolls into view. */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-5 p-5">
      <div className="space-y-1">
        <InViewTitle text={title} as="h2" className="text-base font-medium" />
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </Card>
  );
}

/** Click-or-drop upload area. Calls `onFiles` with the picked files (never an empty list). */
export function AttachmentDropzone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const [isDragActive, setIsDragActive] = useState(false);

  const addFiles = (files: FileList | File[]) => {
    const nextFiles = Array.from(files);
    if (nextFiles.length === 0) return;
    onFiles(nextFiles);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    addFiles(e.target.files);
    e.target.value = "";
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(true);
  };
  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(false);
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(false);
    if (!e.dataTransfer.files) return;
    addFiles(e.dataTransfer.files);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8 text-center transition-colors",
        isDragActive ? "border-primary bg-primary/5" : "bg-muted/30",
      )}
    >
      <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
        <Upload className="size-4" />
      </div>
      <div className="text-sm">
        <label
          htmlFor="file-upload"
          className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline"
        >
          Click to upload
        </label>{" "}
        <span className="text-muted-foreground">or drag and drop</span>
      </div>
      <p className="text-xs text-muted-foreground">PDF, JPG, PNG (max 10MB each)</p>
      <input
        id="file-upload"
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png"
        onChange={handleFileUpload}
        className="hidden"
      />
    </div>
  );
}

export function AttachmentRow({
  name,
  onRemove,
  removeLabel,
  isNew,
}: {
  name: string;
  onRemove: () => void;
  removeLabel: string;
  isNew?: boolean;
}) {
  return (
    <li
      className={`flex items-center justify-between rounded-md border ${isNew ? "bg-primary/5" : "bg-muted/30"} px-3 py-2 text-sm`}
    >
      <span className="truncate">{name}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onRemove}
        aria-label={removeLabel}
        className="text-muted-foreground hover:text-destructive"
      >
        <X />
      </Button>
    </li>
  );
}
