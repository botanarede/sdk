/** Value formatting shared by collection components; money formatting stays in one place. */
export interface ValueFormat {
  readonly kind: "currency" | "number" | "text";
  readonly locale?: string;
  readonly currency?: string;
}

/**
 * Format one mapped value. Currency uses `Intl.NumberFormat` exactly as the original list did: without a currency
 * code the raw value stays visible, and an invalid code or non-numeric value falls back instead of throwing.
 */
export function formatItemValue(value: unknown, format: ValueFormat | undefined): string {
  if (value === undefined || value === null) return "";
  const kind = format?.kind ?? "text";
  if (kind === "text") return String(value);
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  if (kind === "number") {
    try {
      return new Intl.NumberFormat(format?.locale ?? "en").format(numeric);
    } catch {
      return String(value);
    }
  }
  const currency = format?.currency;
  if (!currency) return String(value);
  try {
    // A fixed default locale keeps the server and browser text equal when the document names none.
    return new Intl.NumberFormat(format?.locale ?? "en", { style: "currency", currency }).format(numeric);
  } catch {
    return String(value);
  }
}
