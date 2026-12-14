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
// EWALLET is shown as BPI, and MAYALINK(IGI)/MAYALINK(ATC) are shown as MAYA LINK(IGI)/MAYA LINK(ATC).
// SBCOLLECT(IGI)/SBCOLLECT(ATC) are their own modes and are shown as stored.
export function formatPaymentMode(value: string | null | undefined) {
  const mode = value?.trim() ?? "";
  if (/^E-?WALLET$/i.test(mode)) {
    return "BPI";
  }

  const mayaLink = /^MAYA\s*LINK\s*\((IGI|ATC)\)$/i.exec(mode);
  return mayaLink ? `MAYA LINK(${mayaLink[1].toUpperCase()})` : mode;
}
