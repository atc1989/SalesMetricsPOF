"use client";

import { useState } from "react";
import { PackagePlus, Save } from "lucide-react";

import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { SearchField } from "@/components/arc/search-field/search-field";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { Switch } from "@/components/arc/switch/switch";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { DataPanel } from "@/components/layout/DataPanel";
import { FilterField } from "@/components/layout/FilterBar";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  skuCategories,
  skuDiscountColumns,
  toSkuId,
  type SkuCatalog,
  type SkuDiscountMemberType,
  type SkuProduct,
} from "@/lib/dailySalesPackages";
import { notifySuccess } from "@/lib/notify";
import { useSkuCatalog } from "@/lib/useSkuPricing";

type DiscountColumn = (typeof skuDiscountColumns)[SkuDiscountMemberType];
type TextField = "label" | "original_price" | "bottle_count" | "bundled_blister_count" | DiscountColumn;
type DraftRow = Record<TextField, string> & {
  package_type: string;
  category: string;
  sort_order: number;
  is_active: boolean;
  is_builtin: boolean;
};
type Draft = Record<string, DraftRow>;

const memberColumns = Object.entries(skuDiscountColumns) as Array<[SkuDiscountMemberType, DiscountColumn]>;

const peso = (value: number) =>
  `₱${value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// "CITY STOCKIST" -> "City stockist"
const memberLabel = (member: string) => member.charAt(0) + member.slice(1).toLowerCase();

// Cells line up with the DataPanel title padding.
const flush = "[&_td:first-child]:pl-5 [&_th:first-child]:pl-5 [&_td:last-child]:pr-5 [&_th:last-child]:pr-5";

function toDraftRow(product: SkuProduct): DraftRow {
  return {
    package_type: product.type,
    label: product.label,
    category: product.category,
    original_price: String(product.price),
    bottle_count: String(product.bottleCount),
    bundled_blister_count: String(product.bundledBlisterCount),
    sort_order: product.sortOrder,
    is_active: product.isActive,
    is_builtin: product.isBuiltin,
    ...(Object.fromEntries(
      memberColumns.map(([member, column]) => [column, String(product.discounts[member])]),
    ) as Record<DiscountColumn, string>),
  };
}

const toDraft = (catalog: SkuCatalog): Draft =>
  Object.fromEntries(catalog.products.map((product) => [product.type, toDraftRow(product)]));

const emptyNewProduct = () => ({
  package_type: "",
  label: "",
  category: "protocol",
  original_price: "",
  bottle_count: "0",
  bundled_blister_count: "0",
  ...(Object.fromEntries(memberColumns.map(([, column]) => [column, "0"])) as Record<DiscountColumn, string>),
});

type NewProduct = ReturnType<typeof emptyNewProduct>;

export default function SkuManagementPage() {
  const { catalog, loaded, reload } = useSkuCatalog();
  // Untouched rows show the loaded catalog; the first edit copies it into local state.
  const [edits, setEdits] = useState<Draft | null>(null);
  const draft = edits ?? (loaded ? toDraft(catalog) : null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newProduct, setNewProduct] = useState<NewProduct>(emptyNewProduct);
  const [addError, setAddError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const updateRow = (type: string, patch: Partial<DraftRow>) => {
    setSaveError(null);
    setEdits((prev) => {
      const base = prev ?? toDraft(catalog);
      return { ...base, [type]: { ...base[type], ...patch } };
    });
  };

  const setTextField = (type: string, field: TextField, value: string) =>
    updateRow(type, { [field]: value } as Partial<DraftRow>);

  const onSave = async () => {
    if (!draft) return;
    setIsSaving(true);
    setSaveError(null);

    try {
      // is_builtin is recomputed server-side.
      const rows = Object.values(draft);
      const response = await fetch("/api/sku-management", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      const json = (await response.json()) as { success?: boolean; message?: string };
      if (response.ok && json.success) {
        setEdits(null);
        await reload();
        notifySuccess(Save, "Changes saved");
      } else {
        setSaveError(json.message ?? "Failed to save.");
      }
    } catch {
      setSaveError("Failed to save.");
    } finally {
      setIsSaving(false);
    }
  };

  const onAdd = async () => {
    setIsAdding(true);
    setAddError(null);
    const maxSort = Math.max(0, ...catalog.products.map((product) => product.sortOrder));

    try {
      const response = await fetch("/api/sku-management", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          row: { ...newProduct, package_type: toSkuId(newProduct.package_type), sort_order: maxSort + 10 },
        }),
      });
      const json = (await response.json()) as { success?: boolean; message?: string };
      if (!response.ok || !json.success) {
        setAddError(json.message ?? "Failed to add product.");
        return;
      }

      const nextCatalog = await reload();
      const added = nextCatalog.byType[toSkuId(newProduct.package_type)];
      // Keep unsaved edits on other rows.
      if (added) setEdits((prev) => (prev ? { ...prev, [added.type]: toDraftRow(added) } : prev));
      notifySuccess(PackagePlus, `Added ${added?.label ?? "product"}`);
      setAddOpen(false);
      setNewProduct(emptyNewProduct());
    } catch {
      setAddError("Failed to add product.");
    } finally {
      setIsAdding(false);
    }
  };

  const rows = draft ? Object.values(draft).sort((a, b) => a.sort_order - b.sort_order) : [];
  const archivedCount = rows.filter((row) => !row.is_active).length;
  const term = search.trim().toLowerCase();
  const shownRows = rows
    .filter((row) => showArchived || row.is_active)
    .filter((row) => !term || `${row.package_type} ${row.label} ${row.category}`.toLowerCase().includes(term));
  const changedCount =
    edits && loaded
      ? Object.values(edits).filter((row) => {
          const original = catalog.byType[row.package_type];
          return !original || JSON.stringify(toDraftRow(original)) !== JSON.stringify(row);
        }).length
      : 0;

  const setNewField = (field: keyof NewProduct, value: string) =>
    setNewProduct((prev) => ({ ...prev, [field]: value }));

  return (
    <PageShell
      title="SKU management"
      subtitle="Products, prices and member discounts used by the POF encoder. Archived products leave the encoder; past sales keep their price."
      actions={
        <>
          <Button variant="outline" onClick={() => setAddOpen(true)} disabled={!loaded}>
            Add product
          </Button>
          <Button onClick={onSave} disabled={!draft || !edits || isSaving}>
            <TextMorph>{isSaving ? "Saving…" : "Save changes"}</TextMorph>
          </Button>
        </>
      }
    >
      {saveError ? (
        <Alert tone="danger" title="Changes not saved" onDismiss={() => setSaveError(null)}>
          {saveError}
        </Alert>
      ) : null}

      <DataPanel
        title="Products"
        description={
          draft
            ? `${rows.length - archivedCount} active, ${archivedCount} archived. Net price is price minus the member discount.`
            : undefined
        }
        actions={
          <span className="text-sm text-muted-foreground" aria-live="polite">
            <TextMorph>
              {changedCount > 0
                ? `${changedCount} unsaved ${changedCount === 1 ? "change" : "changes"}`
                : edits
                  ? "Unsaved changes"
                  : "All changes saved"}
            </TextMorph>
          </span>
        }
        toolbar={
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-full max-w-80">
              <SearchField
                label="Search"
                placeholder="SKU, name or type"
                value={search}
                onValueChange={setSearch}
              />
            </div>
            <Switch
              label={`Show archived (${archivedCount})`}
              checked={showArchived}
              onCheckedChange={setShowArchived}
              className="mb-2"
            />
          </div>
        }
      >
        {!draft ? (
          <Skeleton className="p-5" label="Loading products" lines={8} />
        ) : shownRows.length === 0 ? (
          <EmptyState
            className="py-10"
            title={term ? "No products match" : "No products yet"}
            description={term ? `Nothing matches "${search.trim()}". Try a SKU ID or clear the search.` : "Add the first product to use it in the encoder."}
            action={
              term ? (
                <Button variant="outline" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setAddOpen(true)}>
                  Add product
                </Button>
              )
            }
          />
        ) : (
          <Table className={flush}>
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Bottles</TableHead>
                <TableHead className="text-right">Blisters</TableHead>
                <TableHead className="text-right">Price (₱)</TableHead>
                {memberColumns.map(([member]) => (
                  <TableHead key={member} className="text-right">
                    {memberLabel(member)} discount
                  </TableHead>
                ))}
                <TableHead>Active</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shownRows.map((row) => {
                const type = row.package_type;
                const price = Number(row.original_price) || 0;
                return (
                  <TableRow key={type} className={row.is_active ? undefined : "opacity-60"}>
                    <TableCell className="align-top">
                      <span className="block font-mono text-xs">{type}</span>
                      <Badge size="sm" outline className="mt-1">
                        {row.category}
                      </Badge>
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        className="w-48"
                        aria-label={`${type} name`}
                        value={row.label}
                        onChange={(event) => updateRow(type, { label: event.target.value })}
                      />
                    </TableCell>
                    {(["bottle_count", "bundled_blister_count"] as const).map((field) => (
                      <TableCell key={field} className="align-top">
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          className="ml-auto w-20 text-right tabular-nums"
                          aria-label={`${row.label} ${field === "bottle_count" ? "bottles" : "blisters"}`}
                          value={row[field]}
                          onChange={(event) => setTextField(type, field, event.target.value)}
                        />
                      </TableCell>
                    ))}
                    <TableCell className="align-top">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        className="ml-auto w-28 text-right tabular-nums"
                        aria-label={`${row.label} price`}
                        value={row.original_price}
                        onChange={(event) => updateRow(type, { original_price: event.target.value })}
                      />
                    </TableCell>
                    {memberColumns.map(([member, column]) => {
                      const discount = Number(row[column]) || 0;
                      return (
                        <TableCell key={column} className="align-top text-right">
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            className="ml-auto w-24 text-right tabular-nums"
                            aria-label={`${row.label} ${memberLabel(member)} discount`}
                            value={row[column]}
                            onChange={(event) => setTextField(type, column, event.target.value)}
                          />
                          <span className="mt-1 block text-xs text-muted-foreground tabular-nums">
                            Net {peso(Math.max(price - discount, 0))}
                          </span>
                        </TableCell>
                      );
                    })}
                    <TableCell className="align-top">
                      <Switch
                        aria-label={`${row.label} active in the encoder`}
                        checked={row.is_active}
                        onCheckedChange={(checked) => updateRow(type, { is_active: checked })}
                        className="mt-2"
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </DataPanel>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add product</DialogTitle>
            <DialogDescription>
              Bottles and blisters are what the encoder releases per unit sold (30 capsules = 1 bottle, 10 capsules = 1
              blister).
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3">
            <FilterField label="SKU ID" htmlFor="new-sku" className="min-w-0">
              <Input
                id="new-sku"
                placeholder="TRIAL_BOTTLE"
                value={newProduct.package_type}
                onChange={(event) => setNewField("package_type", event.target.value)}
              />
              {newProduct.package_type ? (
                <span className="text-xs text-muted-foreground">Saved as {toSkuId(newProduct.package_type)}</span>
              ) : null}
            </FilterField>
            <FilterField label="Name" htmlFor="new-label" className="min-w-0">
              <Input
                id="new-label"
                value={newProduct.label}
                onChange={(event) => setNewField("label", event.target.value)}
              />
            </FilterField>
            <FilterField label="Type" htmlFor="new-category" className="min-w-0">
              <Select value={newProduct.category} onValueChange={(value) => setNewField("category", value)}>
                <SelectTrigger id="new-category" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {skuCategories.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
            <FilterField label="Price (₱)" htmlFor="new-price" className="min-w-0">
              <Input
                id="new-price"
                type="number"
                min="0"
                step="0.01"
                value={newProduct.original_price}
                onChange={(event) => setNewField("original_price", event.target.value)}
              />
            </FilterField>
            <FilterField label="Bottles per unit" htmlFor="new-bottles" className="min-w-0">
              <Input
                id="new-bottles"
                type="number"
                min="0"
                step="1"
                value={newProduct.bottle_count}
                onChange={(event) => setNewField("bottle_count", event.target.value)}
              />
            </FilterField>
            <FilterField label="Blisters per unit" htmlFor="new-blisters" className="min-w-0">
              <Input
                id="new-blisters"
                type="number"
                min="0"
                step="1"
                value={newProduct.bundled_blister_count}
                onChange={(event) => setNewField("bundled_blister_count", event.target.value)}
              />
            </FilterField>
            {memberColumns.map(([member, column]) => (
              <FilterField key={column} label={`${memberLabel(member)} discount (₱)`} htmlFor={`new-${column}`} className="min-w-0">
                <Input
                  id={`new-${column}`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={newProduct[column]}
                  onChange={(event) => setNewField(column, event.target.value)}
                />
              </FilterField>
            ))}
          </div>

          {addError ? (
            <Alert tone="danger" title="Product not added">
              {addError}
            </Alert>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={onAdd} disabled={isAdding}>
              <TextMorph>{isAdding ? "Adding…" : "Add product"}</TextMorph>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
