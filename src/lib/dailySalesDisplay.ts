export function formatPofNumber(value: string | null | undefined) {
  if (!value) {
    return "";
  }

  return value.trim().replace(/\s*-\s*/g, "-");
}

export function formatZeroOne(value: string | null | undefined) {
  return value?.trim() ?? "";
}

export function formatMemberName(value: string | null | undefined) {
  return value?.trim() ?? "";
}

// Display name for a saved mode_of_payment. The stored value is never changed:
// EWALLET is shown as BPI, and SBCOLLECT(IGI)/SBCOLLECT(ATC) are shown as MAYA LINK(IGI)/MAYA LINK(ATC).
export function formatPaymentMode(value: string | null | undefined) {
  const mode = value?.trim() ?? "";
  if (/^E-?WALLET$/i.test(mode)) {
    return "BPI";
  }

  const sbCollect = /^SB\s*COLLECT\s*\((IGI|ATC)\)$/i.exec(mode);
  return sbCollect ? `MAYA LINK(${sbCollect[1].toUpperCase()})` : mode;
}
