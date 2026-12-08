/**
 * Gelesene News der Kunden-App: ein kleines Cookie mit den Nummern, damit der
 * Server die Startseite gleich richtig liefert (gelesene News eingeklappt) und
 * nichts nach dem Laden springt. Ohne Datenbank und ohne Bezug zur Person.
 */
export const NEWS_READ_COOKIE = "rd_news_read";

/** So viele Nummern merkt sich das Cookie höchstens (die neuesten). */
const NEWS_READ_MAX = 30;

/** "12.15.19" -> [12, 15, 19]; alles andere wird übergangen. */
export function parseNewsRead(raw: string | null | undefined): number[] {
  if (!raw) return [];
  const ids = raw
    .split(".")
    .map((part) => Number(part))
    .filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ids)].slice(-NEWS_READ_MAX);
}

/** Wert fürs Cookie: bisher gelesene plus neue Nummern, ohne Doppelte, höchstens 30. */
export function newsReadValue(read: number[], add: number[]): string {
  return [...new Set([...read, ...add])].slice(-NEWS_READ_MAX).join(".");
}
