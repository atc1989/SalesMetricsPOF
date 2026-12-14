'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { notifySuccess } from '@/lib/notify';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  defaultSkuCatalog,
  getDailySalesDiscount,
  getDailySalesPackageBlisterCount,
  getDailySalesPackageBottleCount,
  getDailySalesPackageConfig,
  getDailySalesPackagePrice,
  getEncoderPackageOptions,
  hasBundledPackageBlisters,
  type SkuCatalog,
} from '@/lib/dailySalesPackages';
import { useSkuCatalog } from '@/lib/useSkuPricing';
import { formToSalePayload, saleRowToForm } from '@/lib/dailySalesEdit';
import { formatPaymentMode } from '@/lib/dailySalesDisplay';
import type {
  EncoderBagTypeOption,
  EncoderBlisterOption,
  EncoderFormModel,
  EncoderMarketingToolOption,
  EncoderMemberTypeOption,
  EncoderPackageTypeOption,
  EncoderPaymentModeOption,
} from '@/types/dailySales';

type PaymentTypeOption = {
  label: string;
  value: string;
};

const primaryPaymentModes: Exclude<EncoderPaymentModeOption, 'N/A'>[] = [
  'CASH',
  'BANK',
  'MAYA(IGI)',
  'MAYA(ATC)',
  'SBCOLLECT(IGI)',
  'SBCOLLECT(ATC)',
  'MAYALINK(IGI)',
  'MAYALINK(ATC)',
  'EWALLET',
  'CHEQUE',
  'EPOINTS',
  'CONSIGNMENT',
  'AR(CSA)',
  'AR(LEADERSUPPORT)',
];

const secondaryPaymentModes: EncoderPaymentModeOption[] = ['N/A', ...primaryPaymentModes];

const paymentTypeOptionsByMode: Partial<Record<Exclude<EncoderPaymentModeOption, 'N/A'>, PaymentTypeOption[]>> = {
  BANK: [
    { label: 'Maya Bank', value: 'MAYABANK' },
    { label: 'BPI', value: 'BPI' },
    { label: 'BDO', value: 'BDO' },
    { label: 'GoTyme', value: 'GOTYME' },
  ],
  EWALLET: [{ label: 'Payout', value: 'PAYOUT' }],
};

const defaultPaymentTypeOption: PaymentTypeOption = { label: 'N/A', value: 'N/A' };

const bagTypeOptions: Array<{ label: string; value: EncoderBagTypeOption }> = [
  { label: 'N/A', value: 'N/A' },
  { label: 'Silver bag', value: 'SILVER_BAG' },
  { label: 'Blue bag', value: 'BLUE_BAG' },
];

const marketingToolOptions: Array<{ label: string; value: EncoderMarketingToolOption }> = [
  { label: 'N/A', value: 'N/A' },
  { label: 'Brochure', value: 'BROCHURE' },
  { label: 'Trifold', value: 'TRIFOLD' },
  { label: 'Flyers', value: 'FLYERS' },
  { label: 'Tumbler', value: 'TUMBLER' },
];

const discountOptions: Array<{ label: string; value: number }> = [
  { label: 'No Discount', value: 0 },
  { label: 'P50', value: 50 },
  { label: 'P150', value: 150 },
  { label: 'P500', value: 500 },
  { label: 'P240', value: 240 },
  { label: 'P1748', value: 1748 },
  { label: '40% (P1,520)', value: 1520 },
  { label: '45% (P1,710)', value: 1710 },
  { label: '50% (P1,900)', value: 1900 },
  { label: '40% (P520)', value: 520 },
  { label: '45% (P585)', value: 585 },
  { label: '47.5% (P618)', value: 618 },
  { label: '50% (P650)', value: 650 },
];

const encoderDiscountOptions: Array<{ label: string; value: number }> = [
  { label: 'No Discount', value: 0 },
  { label: 'Mobile - P50', value: 50 },
  { label: 'Mobile - P100', value: 100 },
  { label: 'Mobile - P150', value: 150 },
  { label: 'City - P180', value: 180 },
  { label: 'Blister - P195', value: 195 },
  { label: 'Blister - P227', value: 227 },
  { label: 'Center - P240', value: 240 },
  { label: 'Blister - P260', value: 260 },
  { label: 'Blister - P325', value: 325 },
  { label: 'Mobile - P350', value: 350 },
  { label: 'Blister - P357', value: 357 },
  { label: 'City - P360', value: 360 },
  { label: 'Bottle - P380', value: 380 },
  { label: 'Blister - P390', value: 390 },
  { label: 'Mobile - P450', value: 450 },
  { label: 'Center - P480', value: 480 },
  { label: 'Mobile - P500', value: 500 },
  { label: 'Bottle - P760', value: 760 },
  { label: 'City - P540', value: 540 },
  { label: 'Bottle - P570', value: 570 },
  { label: 'Blister - P617', value: 617 },
  { label: 'Blister - P649', value: 649 },
  { label: 'Blister - P650', value: 650 },
  { label: 'Bottle - P665', value: 665 },
  { label: 'Center - P720', value: 720 },
  { label: 'Distributor - P1748', value: 1748 },
  { label: 'Bottle - P1045', value: 1045 },
  { label: 'Bottle - P1140', value: 1140 },
  { label: 'City - P1260', value: 1260 },
  { label: 'Bottle - P1520', value: 1520 },
  { label: 'City - P1620', value: 1620 },
  { label: 'Center - P1680', value: 1680 },
  { label: 'Bottle - P1710', value: 1710 },
  { label: 'Retail - P1720', value: 1720 },
  { label: 'City - P1800', value: 1800 },
  { label: 'Bottle - P1805', value: 1805 },
  { label: 'Bottle - P1900', value: 1900 },
  { label: 'Retail MM - P1935', value: 1935 },
  { label: 'Retail - P2042', value: 2042 },
  { label: 'Retail - P2150', value: 2150 },
  { label: 'Center - P2160', value: 2160 },
  { label: 'Retail MM - P2210', value: 2210 },
  { label: 'Retail MM - P2305', value: 2305 },
  { label: 'Center - P2400', value: 2400 },
  { label: 'Blister - P520', value: 520 },
  { label: 'Blister - P585', value: 585 },
  { label: 'Blister - P599.60', value: 599.6 },
  { label: 'Blister - P618', value: 618 },
  { label: 'Blister - P674', value: 674 },
  { label: 'Blister - P712', value: 712 },
  { label: 'Blister - P749', value: 749 },
];

void discountOptions;

const today = new Date().toISOString().slice(0, 10);

type UserSearchResult = {
  username: string;
  memberName: string;
};

type NextPofResponse = {
  success?: boolean;
  data?: {
    pofNumber?: string;
  };
  message?: string;
};

async function fetchNextPofNumber(date: string) {
  const response = await fetch(`/api/daily-sales/next-pof?date=${encodeURIComponent(date)}`);
  const payload = (await response.json()) as NextPofResponse;

  if (!response.ok || !payload.success || !payload.data?.pofNumber) {
    throw new Error(payload.message ?? 'Unable to generate next POF number.');
  }

  return payload.data.pofNumber;
}

function formatPofBaseFromDate(date: string): string {
  const parsed = /^\d{4}-(\d{2})-(\d{2})$/.exec(date);
  if (!parsed) {
    return '';
  }

  const [, month, day] = parsed;
  const year = date.slice(2, 4);
  return `${month}${day}${year} - `;
}

function getPaymentTypeOptions(mode: EncoderPaymentModeOption): PaymentTypeOption[] {
  if (mode === 'N/A') {
    return [defaultPaymentTypeOption];
  }

  return paymentTypeOptionsByMode[mode] ?? [defaultPaymentTypeOption];
}

function hasSecondaryPayment(mode: EncoderPaymentModeOption) {
  return mode !== 'N/A';
}

function applyMemberPackageRules(
  current: EncoderFormModel,
  memberType: EncoderMemberTypeOption,
  packageType: EncoderPackageTypeOption,
  catalog: SkuCatalog,
): EncoderFormModel {
  const packageConfig = getDailySalesPackageConfig(packageType, catalog);

  return {
    ...current,
    memberType,
    packageType,
    originalPrice: getDailySalesPackagePrice(packageType, catalog),
    discount: packageType.startsWith('OLD_') ? 0 : getDailySalesDiscount(memberType, packageType, catalog),
    isToBlister: packageConfig.defaultIsToBlister,
  };
}

const buildInitialForm = (catalog: SkuCatalog = defaultSkuCatalog): EncoderFormModel => {
  const base: EncoderFormModel = {
    event: 'DAVAO',
    date: today,
    pofNumber: formatPofBaseFromDate(today),
    name: '',
    username: '',
    newMember: '1',
    memberType: 'DISTRIBUTOR',
    packageType: 'SILVER',
    isToBlister: getDailySalesPackageConfig('SILVER').defaultIsToBlister,
    originalPrice: getDailySalesPackagePrice('SILVER'),
    quantity: 1,
    blisterCount: 0,
    discount: 0,
    price: getDailySalesPackagePrice('SILVER'),
    oneTimeDiscount: 0,
    noOfBottles: 1,
    sales: getDailySalesPackagePrice('SILVER'),
    bagType: 'N/A',
    bagQuantity: 0,
    marketingTool: 'N/A',
    marketingQuantity: 0,
    paymentMode: 'CASH',
    paymentType: 'N/A',
    referenceNo: 'N/A',
    paymentModeTwo: 'N/A',
    paymentTypeTwo: 'N/A',
    referenceNoTwo: 'N/A',
    salesTwo: 0,
    released: 1,
    releasedBlpk: 0,
    toFollow: 0,
    toFollowBlpk: 0,
    remarks: '',
    receivedBy: 'Hanna Jean Fernandez',
    collectedBy: 'Jake Roldan Laurente',
  };

  return applyMemberPackageRules(base, base.memberType, base.packageType, catalog);
};

type ManualOverrideKey =
  | 'blisterCount'
  | 'oneTimeDiscount'
  | 'price'
  | 'sales'
  | 'released'
  | 'releasedBlpk'
  | 'toFollow'
  | 'toFollowBlpk'
  | 'salesTwo';

type ManualOverrides = Record<ManualOverrideKey, boolean>;

const initialManualOverrides: ManualOverrides = {
  blisterCount: false,
  oneTimeDiscount: false,
  price: false,
  sales: false,
  released: false,
  releasedBlpk: false,
  toFollow: false,
  toFollowBlpk: false,
  salesTwo: false,
};

function resetDerivedOverrides(overrides: ManualOverrides): ManualOverrides {
  return {
    ...overrides,
    blisterCount: false,
    price: false,
    sales: false,
    released: false,
    releasedBlpk: false,
  };
}

const applyComputedFields = (
  input: EncoderFormModel,
  manualOverrides: ManualOverrides,
  catalog: SkuCatalog = defaultSkuCatalog,
): EncoderFormModel => {
  const quantity = Math.max(input.quantity, 0);
  const discount = Math.max(input.discount, 0);
  const oneTimeDiscount = manualOverrides.oneTimeDiscount ? input.oneTimeDiscount : Math.max(input.oneTimeDiscount, 0);
  const price = manualOverrides.price ? input.price : Math.max(input.originalPrice - discount, 0);
  const blisterCount = manualOverrides.blisterCount
    ? Math.max(input.blisterCount, 0)
    : getDailySalesPackageBlisterCount(input.packageType, quantity, input.isToBlister, catalog);
  const noOfBottles = getDailySalesPackageBottleCount(input.packageType, quantity, catalog);
  const sales = manualOverrides.sales ? input.sales : Math.max(price * quantity - oneTimeDiscount, 0);
  const released = manualOverrides.released ? input.released : noOfBottles;
  const releasedBlpk = manualOverrides.releasedBlpk ? input.releasedBlpk : blisterCount;
  const normalizedSalesTwo = hasSecondaryPayment(input.paymentModeTwo)
    ? Math.min(Math.max(input.salesTwo, 0), sales)
    : 0;

  return {
    ...input,
    quantity,
    discount,
    oneTimeDiscount,
    blisterCount,
    noOfBottles,
    price,
    sales,
    released,
    releasedBlpk,
    salesTwo: normalizedSalesTwo,
  };
};

type NumericField =
  | 'quantity'
  | 'blisterCount'
  | 'discount'
  | 'price'
  | 'oneTimeDiscount'
  | 'sales'
  | 'bagQuantity'
  | 'marketingQuantity'
  | 'released'
  | 'releasedBlpk'
  | 'toFollow'
  | 'toFollowBlpk'
  | 'salesTwo';

type EncoderTabProps = {
  /** daily_sales_id of a saved line to edit; omit to encode a new sale. */
  editId?: string | null;
  /** Called after an edit is saved (true) or cancelled (false). */
  onEditDone?: (saved: boolean) => void;
};

export function EncoderTab({ editId = null, onEditDone }: EncoderTabProps = {}) {
  const isEditing = Boolean(editId);
  const [isEditLoading, setIsEditLoading] = useState(isEditing);
  const [editLoadError, setEditLoadError] = useState<string | null>(null);
  // Saved fulfilment date of the line being edited; kept as-is on save.
  const [editFulfilmentDate, setEditFulfilmentDate] = useState<string | undefined>(undefined);
  const [form, setForm] = useState<EncoderFormModel>(() => applyComputedFields(buildInitialForm(), initialManualOverrides));
  const [manualOverrides, setManualOverrides] = useState<ManualOverrides>(initialManualOverrides);
  const [isPofManuallyEdited, setIsPofManuallyEdited] = useState(false);
  const [userSearchResults, setUserSearchResults] = useState<UserSearchResult[]>([]);
  const [isUserSearchLoading, setIsUserSearchLoading] = useState(false);
  const [userSearchError, setUserSearchError] = useState<string | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [paymentModeTwoError, setPaymentModeTwoError] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isZeroDiscountPackage = form.packageType.startsWith('OLD_');
  const { catalog, loaded: isCatalogLoaded } = useSkuCatalog();
  const isBundledPackage = hasBundledPackageBlisters(form.packageType, catalog);
  const packageOptions = getEncoderPackageOptions(catalog, form.packageType);
  // SKU Management can set discounts that aren't in the preset list; show them instead of a blank select.
  const discountSelectOptions = encoderDiscountOptions.some((option) => option.value === form.discount)
    ? encoderDiscountOptions
    : [...encoderDiscountOptions, { label: `SKU price - P${form.discount}`, value: form.discount }];

  const primaryPaymentTypeOptions = useMemo(() => getPaymentTypeOptions(form.paymentMode), [form.paymentMode]);
  const secondaryPaymentTypeOptions = useMemo(() => getPaymentTypeOptions(form.paymentModeTwo), [form.paymentModeTwo]);
  const primaryTypeIsReadOnly = primaryPaymentTypeOptions.length === 1 && primaryPaymentTypeOptions[0].value === 'N/A';
  const secondaryTypeIsReadOnly = secondaryPaymentTypeOptions.length === 1 && secondaryPaymentTypeOptions[0].value === 'N/A';

  const resetForm = () => {
    setForm(applyComputedFields(buildInitialForm(catalog), initialManualOverrides, catalog));
    setManualOverrides(initialManualOverrides);
    setIsPofManuallyEdited(false);
    setUserSearchResults([]);
    setUserSearchError(null);
    setPaymentModeTwoError('');
  };

  // Edit mode: load the saved line once the SKU catalog is in, so we can tell which
  // saved values were typed by hand (they differ from what the pricing rules give).
  useEffect(() => {
    if (!editId || !isCatalogLoaded) return;
    let isCancelled = false;

    const loadSale = async () => {
      try {
        const response = await fetch(`/api/daily-sales/modify?id=${encodeURIComponent(editId)}`);
        const payload = (await response.json()) as {
          success?: boolean;
          message?: string;
          row?: Record<string, unknown>;
        };

        if (!response.ok || !payload.success || !payload.row) {
          throw new Error(payload.message ?? 'Failed to load sale.');
        }
        if (isCancelled) return;

        const saved = saleRowToForm(payload.row, buildInitialForm(catalog));
        const computed = applyComputedFields(saved, initialManualOverrides, catalog);
        const overrides = { ...initialManualOverrides };
        for (const key of Object.keys(overrides) as ManualOverrideKey[]) {
          overrides[key] = saved[key] !== computed[key];
        }

        // Show exactly what was saved; nothing is re-priced until the user changes a field.
        setForm(saved);
        setManualOverrides(overrides);
        setIsPofManuallyEdited(true);
        setEditFulfilmentDate(
          typeof payload.row.fullfilment_date === 'string' ? payload.row.fullfilment_date : undefined,
        );
      } catch (error) {
        if (!isCancelled) {
          setEditLoadError(error instanceof Error ? error.message : 'Failed to load sale.');
        }
      } finally {
        if (!isCancelled) setIsEditLoading(false);
      }
    };

    void loadSale();

    return () => {
      isCancelled = true;
    };
    // The catalog is stable once loaded; re-running on its identity would discard the user's edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, isCatalogLoaded]);

  useEffect(() => {
    if (editId) return; // an edited line keeps its POF number
    let isCancelled = false;

    const syncInitialPof = async () => {
      try {
        const nextPofNumber = await fetchNextPofNumber(today);

        if (!isCancelled) {
          // POF number doesn't feed any computed field, so no recompute (and no stale catalog) here.
          setForm((prev) => ({ ...prev, pofNumber: nextPofNumber }));
        }
      } catch {
        // Keep the date-based fallback if next POF lookup fails.
      }
    };

    void syncInitialPof();

    return () => {
      isCancelled = true;
    };
  }, [editId]);

  // Re-price the current form once SKU Management prices arrive (initial render used code defaults).
  const [formPricing, setFormPricing] = useState(catalog);
  if (formPricing !== catalog) {
    setFormPricing(catalog);
    // An edited line keeps its saved prices.
    if (!isEditing) setForm((prev) =>
      applyComputedFields(
        {
          ...applyMemberPackageRules(prev, prev.memberType, prev.packageType, catalog),
          isToBlister: prev.isToBlister,
        },
        manualOverrides,
        catalog,
      ),
    );
  }

  useEffect(() => {
    const query = form.username.trim();
    if (query.length < 2) {
      setUserSearchResults([]);
      setUserSearchError(null);
      setIsUserSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setIsUserSearchLoading(true);
      setUserSearchError(null);

      try {
        const response = await fetch(`/api/daily-sales/users/search?q=${encodeURIComponent(query)}&limit=10`, {
          signal: controller.signal,
        });
        const payload = (await response.json()) as {
          success?: boolean;
          rows?: UserSearchResult[];
          message?: string;
        };

        if (!response.ok || !payload.success) {
          throw new Error(payload.message ?? 'Unable to search users.');
        }

        setUserSearchResults(payload.rows ?? []);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }

        setUserSearchResults([]);
        setUserSearchError(error instanceof Error ? error.message : 'Unable to search users.');
      } finally {
        setIsUserSearchLoading(false);
      }
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [form.username]);

  const updateField = <K extends keyof EncoderFormModel>(key: K, value: EncoderFormModel[K]) => {
    setForm((prev) => applyComputedFields({ ...prev, [key]: value }, manualOverrides, catalog));
  };

  const onDateChange = (value: string) => {
    setForm((prev) => {
      const nextPof = isPofManuallyEdited ? prev.pofNumber : formatPofBaseFromDate(value);
      return applyComputedFields({ ...prev, date: value, pofNumber: nextPof }, manualOverrides, catalog);
    });

    if (!isPofManuallyEdited) {
      const pendingAutoPof = formatPofBaseFromDate(value);

      void fetchNextPofNumber(value)
        .then((nextPofNumber) => {
          setForm((prev) => {
            if (prev.date !== value || prev.pofNumber !== pendingAutoPof) {
              return prev;
            }

            return applyComputedFields({ ...prev, pofNumber: nextPofNumber }, manualOverrides, catalog);
          });
        })
        .catch(() => {
          // Leave the date-based fallback in place if lookup fails.
        });
    }
  };

  const onPofChange = (value: string) => {
    const autoPof = formatPofBaseFromDate(form.date);
    setIsPofManuallyEdited(value.trim() !== '' && value !== autoPof);
    updateField('pofNumber', value);
  };

  const onUsernameChange = (value: string) => {
    updateField('username', value);
    const match = userSearchResults.find((entry) => entry.username.toLowerCase() === value.toLowerCase());
    if (match) {
      updateField('name', match.memberName);
    }
  };

  const updateNumericField = (key: NumericField, value: string, manualKey?: ManualOverrideKey) => {
    const parsed = Number(value || 0);
    const numericValue = Number.isFinite(parsed) ? parsed : 0;
    const nextOverrides = manualKey
      ? { ...manualOverrides, [manualKey]: true }
      : manualOverrides;

    if (manualKey) {
      setManualOverrides(nextOverrides);
    }

    setForm((prev) => applyComputedFields({ ...prev, [key]: numericValue }, nextOverrides, catalog));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);

    if (editId) {
      try {
        const response = await fetch('/api/daily-sales/modify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...formToSalePayload(form, editFulfilmentDate ?? form.date),
            daily_sales_id: editId,
          }),
        });
        const data = (await response.json()) as { success?: boolean; message?: string };

        if (!response.ok || !data.success) {
          throw new Error(data.message ?? 'Failed to save changes.');
        }

        notifySuccess(Check, `Changes saved for POF ${form.pofNumber}`);
        onEditDone?.(true);
      } catch (error) {
        setSubmitError(error instanceof Error ? error.message : 'Failed to save changes.');
      }
      return;
    }

    const payload = formToSalePayload(form);

    try {
      const response = await fetch('/api/daily-sales/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { success?: boolean; message?: string };

      if (!response.ok || !data.success) {
        throw new Error(data.message ?? 'Failed to save daily sales entry.');
      }

      const nextPofNumber = await fetchNextPofNumber(form.date).catch(() => null);
      notifySuccess(Check, `Sale saved for POF ${payload.pof_number}`);
      resetForm();
      if (nextPofNumber) {
        setForm((prev) => applyComputedFields({ ...prev, pofNumber: nextPofNumber }, initialManualOverrides, catalog));
      }
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Failed to save daily sales entry.');
    }
  };

  // Clearing throws away everything typed, so ask first.
  const onReset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsClearConfirmOpen(true);
  };

  const onMemberTypeChange = (value: EncoderMemberTypeOption) => {
    const nextOverrides = resetDerivedOverrides(manualOverrides);
    setManualOverrides(nextOverrides);
    setForm((prev) => applyComputedFields(applyMemberPackageRules(prev, value, prev.packageType, catalog), nextOverrides, catalog));
  };

  const onPackageTypeChange = (value: EncoderPackageTypeOption) => {
    const nextOverrides = resetDerivedOverrides(manualOverrides);
    setManualOverrides(nextOverrides);
    setForm((prev) =>
      applyComputedFields(applyMemberPackageRules(prev, prev.memberType, value, catalog), nextOverrides, catalog),
    );
  };

  const onPaymentModeChange = (value: Exclude<EncoderPaymentModeOption, 'N/A'>) => {
    setForm((prev) => {
      const primaryOptions = getPaymentTypeOptions(value);
      const nextPaymentType = primaryOptions[0]?.value ?? 'N/A';
      const nextReferenceNo = nextPaymentType === 'N/A' ? 'N/A' : '';
      const nextSalesTwo = manualOverrides.salesTwo
        ? prev.salesTwo
        : hasSecondaryPayment(prev.paymentModeTwo)
          ? prev.salesTwo
          : 0;

      if (prev.paymentModeTwo !== 'N/A' && prev.paymentModeTwo === value) {
        setPaymentModeTwoError('Secondary payment mode cannot match primary mode.');
        return applyComputedFields({
          ...prev,
          paymentMode: value,
          paymentType: nextPaymentType,
          referenceNo: nextReferenceNo,
          salesTwo: nextSalesTwo,
          paymentModeTwo: 'N/A',
          paymentTypeTwo: 'N/A',
          referenceNoTwo: 'N/A',
        }, manualOverrides, catalog);
      }

      return applyComputedFields({
        ...prev,
        paymentMode: value,
        paymentType: nextPaymentType,
        referenceNo: nextReferenceNo,
        salesTwo: nextSalesTwo,
      }, manualOverrides, catalog);
    });
  };

  const onPaymentModeTwoChange = (value: EncoderPaymentModeOption) => {
    if (value !== 'N/A' && value === form.paymentMode) {
      setPaymentModeTwoError('Secondary payment mode cannot match primary mode.');
      setForm((prev) =>
        applyComputedFields({
          ...prev,
          paymentModeTwo: 'N/A',
          paymentTypeTwo: 'N/A',
          referenceNoTwo: 'N/A',
        }, manualOverrides, catalog)
      );
      return;
    }

    setPaymentModeTwoError('');
    const secondaryOptions = getPaymentTypeOptions(value);
    const nextPaymentTypeTwo = secondaryOptions[0]?.value ?? 'N/A';
    const nextReferenceNoTwo = nextPaymentTypeTwo === 'N/A' ? 'N/A' : '';

    setForm((prev) =>
      applyComputedFields({
        ...prev,
        paymentModeTwo: value,
        paymentTypeTwo: nextPaymentTypeTwo,
        referenceNoTwo: nextReferenceNoTwo,
      }, manualOverrides, catalog)
    );
  };

  const onBagTypeChange = (value: EncoderBagTypeOption) => {
    setForm((prev) =>
      applyComputedFields(
        {
          ...prev,
          bagType: value,
          bagQuantity: value === 'N/A' ? 0 : prev.bagQuantity,
        },
        manualOverrides,
        catalog,
      ),
    );
  };

  const onMarketingToolChange = (value: EncoderMarketingToolOption) => {
    setForm((prev) =>
      applyComputedFields(
        {
          ...prev,
          marketingTool: value,
          marketingQuantity: value === 'N/A' ? 0 : prev.marketingQuantity,
        },
        manualOverrides,
        catalog,
      ),
    );
  };

  return (
    <>
      <section id="encoder" className="mt-4">
        <Card>
          <CardHeader>
            {isEditing ? (
              // Same as Cancel at the bottom: a way out without scrolling the whole form.
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-2.5 w-fit"
                onClick={() => onEditDone?.(false)}
              >
                <ArrowLeft />
                Back to Dashboard
              </Button>
            ) : null}
            <CardTitle className="text-lg">{isEditing ? `Editing POF ${form.pofNumber}` : 'Encoder'}</CardTitle>
            <CardDescription>
              {isEditing
                ? 'Correct this saved sale line. Other lines on the same POF are not changed.'
                : 'Capture a new sale or member entry.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {submitError ? (
              <p className="mb-3 text-sm text-destructive">{submitError}</p>
            ) : null}
            {isEditing && isEditLoading ? (
              <p className="mb-3 text-sm text-muted-foreground">Loading sale...</p>
            ) : null}
            {editLoadError ? (
              <div className="mb-3 flex items-center gap-3">
                <p className="text-sm text-destructive">{editLoadError}</p>
                <Button type="button" variant="outline" size="sm" onClick={() => onEditDone?.(false)}>
                  Back to Dashboard
                </Button>
              </div>
            ) : null}
            <form id="salesForm" onSubmit={onSubmit} onReset={onReset}>
            <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
              <div className="space-y-1">
                <h2 className="font-semibold">Sale Info</h2>
                <p className="text-muted-foreground text-sm">
                  Identification, member, and event for this entry.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:col-span-2">
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Event
                <input
                  id="event"
                  value={form.event}
                  onChange={(event) => updateField('event', event.target.value)}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="date">Date</label>
                <DatePicker
                  id="date"
                  value={form.date}
                  onChange={onDateChange}
                  placeholder="Pick a date"
                />
              </div>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                POF Number
                <input
                  id="pofNumber"
                  value={form.pofNumber}
                  onChange={(event) => onPofChange(event.target.value)}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Member Name
                <input
                  id="name"
                  value={form.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Username
                <input
                  id="username"
                  list="encoder-usernames"
                  value={form.username}
                  onChange={(event) => onUsernameChange(event.target.value)}
                  className="h-10 rounded-md border border-input px-3"
                />
                <datalist id="encoder-usernames">
                  {userSearchResults.map((entry) => (
                    <option key={entry.username} value={entry.username}>
                      {entry.memberName}
                    </option>
                  ))}
                </datalist>
                {isUserSearchLoading ? <span className="text-xs text-muted-foreground">Searching users...</span> : null}
                {userSearchError ? <span className="text-xs text-red-600">{userSearchError}</span> : null}
              </label>
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="newMember">New Member?</label>
                <Select
                  value={form.newMember}
                  onValueChange={(value) => updateField('newMember', value as '1' | '0')}
                >
                  <SelectTrigger id="newMember" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Yes</SelectItem>
                    <SelectItem value="0">No</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              </div>
            </div>

            <Separator className="my-10" />

            <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
              <div className="space-y-1">
                <h2 className="font-semibold">Package & Pricing</h2>
                <p className="text-muted-foreground text-sm">
                  Member tier, package selection, pricing, and computed totals.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:col-span-2">
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="memberType">Member Type</label>
                <Select
                  value={form.memberType}
                  onValueChange={(value) => onMemberTypeChange(value as EncoderMemberTypeOption)}
                >
                  <SelectTrigger id="memberType" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DISTRIBUTOR">Distributor</SelectItem>
                    <SelectItem value="STOCKIST">Mobile Stockist</SelectItem>
                    <SelectItem value="CITY STOCKIST">City Stockist</SelectItem>
                    <SelectItem value="CENTER">Center</SelectItem>
                    <SelectItem value="NON-MEMBER">Non-member</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="packageType">Package Type</label>
                <Select
                  value={form.packageType}
                  onValueChange={(value) => onPackageTypeChange(value as EncoderPackageTypeOption)}
                >
                  <SelectTrigger id="packageType" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {packageOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="isToBlister">To Blister?</label>
                <Select
                  value={form.isToBlister}
                  onValueChange={(value) => updateField('isToBlister', value as EncoderBlisterOption)}
                  disabled={isBundledPackage}
                >
                  <SelectTrigger id="isToBlister" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">No</SelectItem>
                    <SelectItem value="1">Yes</SelectItem>
                  </SelectContent>
                </Select>
                {isBundledPackage ? (
                  <span className="text-xs text-muted-foreground">Package bundles already include blister counts.</span>
                ) : null}
              </div>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Original Price
                <input
                  id="originalPrice"
                  type="number"
                  value={form.originalPrice}
                  readOnly
                  className="h-10 rounded-md border border-input bg-muted/50 px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Quantity
                <input
                  id="quantity"
                  type="number"
                  min="0"
                  value={form.quantity}
                  onChange={(event) => updateNumericField('quantity', event.target.value)}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Blister Count
                <input
                  id="blisterCount"
                  type="number"
                  min="0"
                  value={form.blisterCount}
                  onChange={(event) => updateNumericField('blisterCount', event.target.value, 'blisterCount')}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="discount">Discount</label>
                <Select
                  value={String(form.discount)}
                  onValueChange={(value) => updateNumericField('discount', value)}
                  disabled={isZeroDiscountPackage}
                >
                  <SelectTrigger id="discount" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {discountSelectOptions.map((option) => (
                      <SelectItem key={`discount-${option.value}`} value={String(option.value)}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {isZeroDiscountPackage ? (
                  <span className="text-xs text-muted-foreground">Old package types do not allow discounts.</span>
                ) : null}
              </div>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Price
                <input
                  id="price"
                  type="number"
                  value={form.price}
                  onChange={(event) => updateNumericField('price', event.target.value, 'price')}
                  className="h-10 rounded-md border border-input bg-muted/50 px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                One-time / Voucher Discount
                <input
                  id="oneTimeDiscount"
                  type="number"
                  min="0"
                  value={form.oneTimeDiscount}
                  onChange={(event) => updateNumericField('oneTimeDiscount', event.target.value, 'oneTimeDiscount')}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Number of Bottles
                <input
                  id="noOfBottles"
                  type="number"
                  value={form.noOfBottles}
                  readOnly
                  className="h-10 rounded-md border border-input bg-muted/50 px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Total Sales
                <input
                  id="sales"
                  type="number"
                  value={form.sales}
                  onChange={(event) => updateNumericField('sales', event.target.value, 'sales')}
                  className="h-10 rounded-md border border-input bg-muted/50 px-3"
                />
              </label>
              </div>
            </div>

            <Separator className="my-10" />

            <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
              <div className="space-y-1">
                <h2 className="font-semibold">Marketing Items</h2>
                <p className="text-muted-foreground text-sm">
                  Bags and marketing tools attached to this sale.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:col-span-2">
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="bagType">Bag Type</label>
                <Select
                  value={form.bagType}
                  onValueChange={(value) => onBagTypeChange(value as EncoderBagTypeOption)}
                >
                  <SelectTrigger id="bagType" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {bagTypeOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Bag Quantity
                <input
                  id="bagQuantity"
                  type="number"
                  min="0"
                  value={form.bagQuantity}
                  onChange={(event) => updateNumericField('bagQuantity', event.target.value)}
                  disabled={form.bagType === 'N/A'}
                  className="h-10 rounded-md border border-input px-3 disabled:bg-muted/50"
                />
              </label>
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="marketingTool">Marketing Tool</label>
                <Select
                  value={form.marketingTool}
                  onValueChange={(value) => onMarketingToolChange(value as EncoderMarketingToolOption)}
                >
                  <SelectTrigger id="marketingTool" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {marketingToolOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Marketing Quantity
                <input
                  id="marketingQuantity"
                  type="number"
                  min="0"
                  value={form.marketingQuantity}
                  onChange={(event) => updateNumericField('marketingQuantity', event.target.value)}
                  disabled={form.marketingTool === 'N/A'}
                  className="h-10 rounded-md border border-input px-3 disabled:bg-muted/50"
                />
              </label>
              </div>
            </div>

            <Separator className="my-10" />

            <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
              <div className="space-y-1">
                <h2 className="font-semibold">Payment</h2>
                <p className="text-muted-foreground text-sm">
                  Primary and optional secondary payment mode with references.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:col-span-2">
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="paymentMode">Mode of Payment</label>
                <Select
                  value={form.paymentMode}
                  onValueChange={(value) => onPaymentModeChange(value as Exclude<EncoderPaymentModeOption, 'N/A'>)}
                >
                  <SelectTrigger id="paymentMode" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {primaryPaymentModes.map((mode) => (
                      <SelectItem key={mode} value={mode}>
                        {mode === 'AR(LEADERSUPPORT)' ? 'AR (LEADER SUPPORT)' : formatPaymentMode(mode)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="paymentType">Payment Mode Type</label>
                <Select
                  value={form.paymentType}
                  onValueChange={(value) => updateField('paymentType', value)}
                  disabled={primaryTypeIsReadOnly}
                >
                  <SelectTrigger id="paymentType" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {primaryPaymentTypeOptions.map((option) => (
                      <SelectItem key={`payment-type-${option.value}`} value={String(option.value)}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Reference Number
                <input
                  id="referenceNo"
                  value={form.referenceNo}
                  onChange={(event) => updateField('referenceNo', event.target.value)}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <div />

              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="paymentModeTwo">Mode of Payment (2)</label>
                <Select
                  value={form.paymentModeTwo}
                  onValueChange={(value) => onPaymentModeTwoChange(value as EncoderPaymentModeOption)}
                >
                  <SelectTrigger id="paymentModeTwo" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {secondaryPaymentModes.map((mode) => (
                      <SelectItem key={`mode-two-${mode}`} value={mode}>
                        {mode === 'AR(LEADERSUPPORT)' ? 'AR (LEADER SUPPORT)' : formatPaymentMode(mode)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {paymentModeTwoError ? <span className="text-xs text-destructive">{paymentModeTwoError}</span> : null}
              </div>
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <label htmlFor="paymentTypeTwo">Payment Mode Type (2)</label>
                <Select
                  value={form.paymentTypeTwo}
                  onValueChange={(value) => updateField('paymentTypeTwo', value)}
                  disabled={secondaryTypeIsReadOnly}
                >
                  <SelectTrigger id="paymentTypeTwo" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {secondaryPaymentTypeOptions.map((option) => (
                      <SelectItem key={`payment-type-two-${option.value}`} value={String(option.value)}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Reference Number (2)
                <input
                  id="referenceNoTwo"
                  value={form.referenceNoTwo}
                  onChange={(event) => updateField('referenceNoTwo', event.target.value)}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Amount (2)
                <input
                  id="salesTwo"
                  type="number"
                  min="0"
                  value={form.salesTwo}
                  onChange={(event) => updateNumericField('salesTwo', event.target.value, 'salesTwo')}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              </div>
            </div>

            <Separator className="my-10" />

            <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
              <div className="space-y-1">
                <h2 className="font-semibold">Release Tracking</h2>
                <p className="text-muted-foreground text-sm">
                  Released vs. to-follow quantities for bottle and blister stock.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:col-span-2">
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Released (Bottle)
                <input
                  id="released"
                  type="number"
                  min="0"
                  value={form.released}
                  onChange={(event) => updateNumericField('released', event.target.value, 'released')}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Released (Blister)
                <input
                  id="releasedBlpk"
                  type="number"
                  min="0"
                  value={form.releasedBlpk}
                  onChange={(event) => updateNumericField('releasedBlpk', event.target.value, 'releasedBlpk')}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                To Follow (Bottle)
                <input
                  id="toFollow"
                  type="number"
                  min="0"
                  value={form.toFollow}
                  onChange={(event) => updateNumericField('toFollow', event.target.value, 'toFollow')}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                To Follow (Blister)
                <input
                  id="toFollowBlpk"
                  type="number"
                  min="0"
                  value={form.toFollowBlpk}
                  onChange={(event) => updateNumericField('toFollowBlpk', event.target.value, 'toFollowBlpk')}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              </div>
            </div>

            <Separator className="my-10" />

            <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
              <div className="space-y-1">
                <h2 className="font-semibold">Remarks & Handoff</h2>
                <p className="text-muted-foreground text-sm">
                  Notes about this entry and who received / collected the items.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:col-span-2">
              <label className="flex flex-col gap-1 text-sm text-muted-foreground sm:col-span-2">
                Remarks
                <textarea
                  id="remarks"
                  rows={3}
                  value={form.remarks}
                  onChange={(event) => updateField('remarks', event.target.value)}
                  className="rounded-md border border-input px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Received By
                <input
                  id="receivedBy"
                  value={form.receivedBy}
                  onChange={(event) => updateField('receivedBy', event.target.value)}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-muted-foreground">
                Collected By
                <input
                  id="collectedBy"
                  value={form.collectedBy}
                  onChange={(event) => updateField('collectedBy', event.target.value)}
                  className="h-10 rounded-md border border-input px-3"
                />
              </label>
              </div>
            </div>

            <Separator className="my-10" />

            <div className="flex flex-wrap justify-end gap-2">
              {isEditing ? (
                <>
                  <Button type="button" variant="outline" onClick={() => onEditDone?.(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isEditLoading || editLoadError !== null}>
                    Save changes
                  </Button>
                </>
              ) : (
                <>
                  <Button type="reset" variant="outline">
                    Clear Form
                  </Button>
                  <Button type="submit">Save Entry</Button>
                </>
              )}
            </div>
          </form>
          </CardContent>
        </Card>
      </section>

      {/* Dev test payload example:
          {
            "event_name":"DAVAO",
            "trans_date":"2026-02-27",
            "pof_number":"POF-TEST-0002",
            "member_name":"Test Member",
            "username":"tester01",
            "is_new_member":true,
            "package_type":"SILVER",
            "sales":4500
          }
      */}

      <ConfirmDialog
        isOpen={isClearConfirmOpen}
        title="Clear the form?"
        description="Everything you typed for this sale is removed. Nothing saved is changed."
        confirmLabel="Clear form"
        destructive
        onClose={() => setIsClearConfirmOpen(false)}
        onConfirm={() => {
          resetForm();
          setIsClearConfirmOpen(false);
        }}
      />
    </>
  );
}
