export const peso = (value: number) =>
  `₱${value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const count = (value: number) => value.toLocaleString("en-PH");

export const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" });

export const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

/** Performance against the target ratio, as a status the label can carry without colour. */
export function performanceTone(percent: number) {
  if (percent >= 100) return { tone: "success", label: "On target" } as const;
  if (percent >= 75) return { tone: "warning", label: "Near target" } as const;
  return { tone: "danger", label: "Below target" } as const;
}
