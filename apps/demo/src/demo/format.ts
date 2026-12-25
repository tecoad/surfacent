// The app's formats (formatOddsParts, formatPayoutMultiplier, date-format.ts),
// on Eastern time like its sports cards.

const zone = "America/New_York";
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone });
const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: zone });
const usdFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const countFormat = new Intl.NumberFormat("en-US");
const compactFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
const compactCountFormat = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const monthDayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: zone });

/** "3:00 PM". */
export const time = (iso: string) => timeFormat.format(new Date(iso));
/** A chart's hour, as Polymarket writes it: "8:00pm", from seconds. */
export const clock = (seconds: number) => timeFormat.format(new Date(seconds * 1000)).replace(" ", "").toLowerCase();
/** "Sun, Nov 29". */
export const day = (iso: string) => dayFormat.format(new Date(iso));
/** "Nov 8". */
export const monthDay = (iso: string) => monthDayFormat.format(new Date(iso));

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
/** A count, short: "38.6K". */
export const compactCount = (value: number) => compactCountFormat.format(value);
/** A volume: "$12.4M". */
export const volume = (value: number) => compactFormat.format(value);
/** A signed volume, like a profile's return: "+$2.5K", "−$93". */
export const signedVolume = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${compactFormat.format(Math.abs(value))}`;
