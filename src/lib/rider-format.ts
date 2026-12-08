/** Datums- und Fristtexte der Kunden-App (Europe/Berlin). */
export function fmtDay(d: Date | null): string {
  if (!d) return "";
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
}

/** Ganze Tage bis zu einem Zeitpunkt, mindestens 0. */
export function daysUntil(d: Date, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((d.getTime() - now.getTime()) / 86_400_000));
}

/** "noch 12 Tage", "noch 1 Tag", "nur noch heute" oder "ohne Ablauf". */
export function validityText(expiresAt: Date | null, now: Date = new Date()): string {
  if (!expiresAt) return "ohne Ablauf";
  const days = daysUntil(expiresAt, now);
  if (days <= 1) return "nur noch heute";
  return `noch ${days} Tage`;
}

/** Ab so vielen Tagen vor dem Ablauf gilt ein Gutschein als „läuft bald ab“ und wird hervorgehoben. */
export const VOUCHER_SOON_DAYS = 14;

export function voucherExpiresSoon(expiresAt: Date | null, now: Date = new Date()): boolean {
  return expiresAt != null && daysUntil(expiresAt, now) <= VOUCHER_SOON_DAYS;
}

/** Offene Gutscheine: wer zuerst abläuft, steht vorn; ohne Ablauf am Ende (sonst bleibt die Reihenfolge). */
export function compareVoucherExpiry(a: { expiresAt: Date | null }, b: { expiresAt: Date | null }): number {
  return (a.expiresAt?.getTime() ?? Infinity) - (b.expiresAt?.getTime() ?? Infinity) || 0;
}

/**
 * Hinweis für die Startseite, wenn offene Gutscheine bald ablaufen:
 * „1 Gutschein läuft in 3 Tagen ab“, sonst null.
 */
export function vouchersSoonText(open: { expiresAt: Date | null }[], now: Date = new Date()): string | null {
  const soon = open.filter((v) => voucherExpiresSoon(v.expiresAt, now)).sort(compareVoucherExpiry);
  if (soon.length === 0) return null;
  const days = daysUntil(soon[0].expiresAt as Date, now);
  const when = days <= 1 ? "heute" : `in ${days} Tagen`;
  return soon.length === 1
    ? `1 Gutschein läuft ${when} ab`
    : `${soon.length} Gutscheine laufen bald ab, der erste ${when}`;
}

/** Gültigkeit eines Gutscheins kurz: bald ablaufend als Countdown, sonst das Datum. */
export function voucherValidity(expiresAt: Date | null, now: Date = new Date()): string {
  if (!expiresAt) return "ohne Ablauf";
  return daysUntil(expiresAt, now) <= 30 ? validityText(expiresAt, now) : `bis ${fmtDay(expiresAt)}`;
}
