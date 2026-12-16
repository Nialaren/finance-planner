import Decimal from "decimal.js";

export function money(
  value: string | null,
  currency: string,
  includeCurrency = true,
): string {
  if (value === null) return "Rate needed";
  const places = new Intl.NumberFormat("en", {
    style: "currency",
    currency,
  }).resolvedOptions().maximumFractionDigits;
  const [whole, fraction] = new Decimal(value).toFixed(places).split(".");
  const amount = `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${fraction ? `.${fraction}` : ""}`;
  return includeCurrency ? `${currency} ${amount}` : amount;
}

export function monthLabel(
  month: string,
  style: "short" | "long" = "short",
): string {
  return new Intl.DateTimeFormat("en", {
    month: style,
    year: style === "long" ? "numeric" : "2-digit",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}
