import { formatUbDateTime, formatDateTime } from "./time";

/** Dollars with cents, minus sign only: $1,234.50, −$4.00. */
export const usd = (v: number) => `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Money with its sign always written out: +$12.30, −$4.00, $0.00. */
export const signedUsd = (v: number) => `${v > 0 ? "+" : ""}${usd(v)}`;
/** Up, down or flat: the colour that travels with a sign or arrow. */
export const toneOf = (v: number | null | undefined) => (v === null || v === undefined || v === 0 ? "text-zinc-200" : v > 0 ? "text-emerald-400" : "text-red-400");
/** UTC instant -> value for <input type="datetime-local"> in UB time. */
export const toUbInput = (d: Date | null) => (d ? formatUbDateTime(d).replace(" ", "T") : "");
/** A datetime-local value on the viewer's own clock. */
export const toZoneInput = (d: Date | null, timeZone: string) => (d ? formatDateTime(d, timeZone).replace(" ", "T") : "");
