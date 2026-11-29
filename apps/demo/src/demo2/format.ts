// The app's formats (formatOddsParts, formatPayoutMultiplier, date-format.ts),
// on Eastern time like its sports cards.

const zone = "America/New_York";
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone });
const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: zone });
const usdFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const countFormat = new Intl.NumberFormat("en-US");
const compactFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: zone });

/** "3:00 PM". */
export const time = (iso: string) => timeFormat.format(new Date(iso));
/** "Sun, Nov 29". */
export const day = (iso: string) => dayFormat.format(new Date(iso));
/** "Dec 31". */
export const date = (iso: string) => dateFormat.format(new Date(iso));

/** 0.69 → "69%"; the ends are "<1%" and ">99%", and no price is "–". */
export function percent(price: number | null) {
  if (price === null) return "–";
  if (price < 0.01) return "<1%";
  if (price > 0.99) return ">99%";
  return `${Math.round(price * 100)}%`;
}

/** What a share pays for each dollar: 1 / price, "1.45x". */
export const multiplier = (price: number) => `${Number((1 / price).toFixed(2))}x`;
/** 0.26 → "26¢"; with digits, "25.0¢". */
export const cents = (price: number, digits = 0) => `${(price * 100).toFixed(digits)}¢`;
export const usd = (value: number) => usdFormat.format(value);
/** "+$40.00", "−$93.00". */
export const signedUsd = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${usdFormat.format(Math.abs(value))}`;
export const count = (value: number) => countFormat.format(value);
/** A volume: "$12.4M". */
export const volume = (value: number) => compactFormat.format(value);

const NOW = Date.parse("2026-11-29T19:00:00Z");

/** compactTimeAgo, against the demo's fixed now: "18m ago", "3h ago", "1d ago". */
export function ago(iso: string) {
  const minutes = Math.round((NOW - Date.parse(iso)) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
}
