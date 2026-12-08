/**
 * Reine Regeln des Vereinsportals (ohne Datenbank), damit sie testbar sind:
 * Buchungsfenster, Storno-Frist, Slot-Zustand, Abrechnungs-Summen und CSV.
 */

import { addCalendarDays, berlinYmd } from "@/lib/berlin-day";
import { csvQuote, csvTextCell } from "@/lib/csv-cell";

/** Geraetetypen, die als Tuer/Tor oeffnen koennen (keine Lampen, Ventile, Maeher). */
export const PORTAL_OPENABLE_TYPES = ["SHELLY", "NUKI_SMARTLOCK", "LOQED_SMARTLOCK", "RASPBERRY_PI"] as const;

/**
 * Darf das Portal das Geraet als Tuer oder Tor anbieten? Der Typ muss oeffnen
 * koennen, und es darf kein reiner Sensor sein: Ein Tuerkontakt meldet nur,
 * ob die Tuer offen steht. Im Portal waere er ein Knopf, der nie oeffnet.
 */
export function portalOpenable(device: { type: string; category: string | null }): boolean {
  return (PORTAL_OPENABLE_TYPES as readonly string[]).includes(device.type) && device.category !== "SENSOR";
}

export type PortalSlotState = "free" | "taken" | "mine" | "past";

export interface PortalSlot {
  startTime: string;
  endTime: string;
  state: PortalSlotState;
}

/** Ab wann und bis wann darf der Verein buchen (Berlin-Tage, inklusive)? */
export function bookingWindow(horizonDays: number, now: Date = new Date()): { from: string; to: string } {
  const from = berlinYmd(now);
  return { from, to: addCalendarDays(from, Math.max(0, horizonDays)) };
}

/** Liegt der Tag im Buchungsfenster? */
export function isDateBookable(date: string, horizonDays: number, now: Date = new Date()): boolean {
  const { from, to } = bookingWindow(horizonDays, now);
  return date >= from && date <= to;
}

/** Darf der Verein selbst (kostenlos) stornieren? Bis `cancelHours` vor Beginn. */
export function canVereinCancel(startDate: Date, cancelHours: number, now: Date = new Date()): boolean {
  return startDate.getTime() - now.getTime() >= Math.max(0, cancelHours) * 3_600_000;
}

/**
 * Zustand der Slots fuer den Verein. Der Verein sieht keine Restplaetze,
 * nur frei, belegt, eigene Buchung oder vorbei.
 */
export function portalSlotStates(
  slots: { startTime: string; endTime: string; startIso?: string; available?: boolean }[],
  opts: { mine: Set<string>; blocked: Set<string>; now?: Date },
): PortalSlot[] {
  const now = opts.now ?? new Date();
  return slots
    .filter((s) => s.startTime)
    .map((s) => {
      const start = s.startIso ? new Date(s.startIso) : null;
      let state: PortalSlotState;
      if (opts.mine.has(s.startTime)) state = "mine";
      else if (start && start.getTime() <= now.getTime()) state = "past";
      else if (s.available === false || opts.blocked.has(s.startTime)) state = "taken";
      else state = "free";
      return { startTime: s.startTime, endTime: s.endTime, state };
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** "45,00 €" */
export function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
}

/** Euro-Eingabe ("45", "45,50", "45.5") in Cent; null bei Unsinn. */
export function parseEuroToCents(input: string): number | null {
  const s = input.trim().replace(/\s|€/g, "").replace(",", ".");
  if (s === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** Erster und letzter Tag eines Monats "YYYY-MM" als YYYY-MM-DD (fuer String-Vergleich). */
export function monthBounds(ym: string): { from: string; to: string } | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return null;
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
}

export interface BillingRow {
  id: number;
  vereinName: string;
  serviceName: string;
  date: string;
  slotStart: string;
  slotEnd: string;
  priceCents: number;
  status: "BOOKED" | "CANCELED";
  bookedBy: string | null;
  bookedFor?: string | null;
  inclusive?: boolean;
  billedAt: Date | string | null;
  invoiceRef: string | null;
}

/**
 * Preis einer Portal-Buchung: Miete laut Freigabe oder, wenn der Verein die
 * Inklusivmiete waehlt und sie fuer den Service freigeschaltet ist, 0 EUR.
 */
export function bookingPrice(
  bookable: { priceCents: number; inclusive: boolean },
  wantsInclusive: boolean | undefined,
): { ok: true; priceCents: number; inclusive: boolean } | { ok: false; error: string } {
  if (!wantsInclusive) return { ok: true, priceCents: bookable.priceCents, inclusive: false };
  if (!bookable.inclusive) return { ok: false, error: "Für dieses Angebot gibt es keine Inklusivmiete." };
  return { ok: true, priceCents: 0, inclusive: true };
}

/** Obergrenzen eines Vereins im Portal; `null` = unbegrenzt (wie bisher). */
export interface PortalLimits {
  maxOpenBookings: number | null;
  maxInclusivePerMonth: number | null;
}

const MONTHS = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

/**
 * Prueft die Obergrenzen vor einer neuen Buchung oder Anfrage. `counts`
 * sind die schon offenen Buchungen und Anfragen (noch nicht vorbei) und die
 * Inklusivmieten im Monat des Slots (`date`, YYYY-MM-DD). Liefert die Meldung
 * fuer den Verein oder null.
 */
export function portalLimitError(
  limits: PortalLimits,
  counts: { openBookings: number; inclusiveInMonth: number },
  booking: { date: string; inclusive: boolean },
): string | null {
  if (limits.maxOpenBookings != null && counts.openBookings >= limits.maxOpenBookings) {
    if (limits.maxOpenBookings === 0) {
      return "Über das Portal sind für euren Verein gerade keine Buchungen und Anfragen möglich. Bitte bei uns melden.";
    }
    const open = counts.openBookings === 1 ? "eine offene Buchung oder Anfrage" : `${counts.openBookings} offene Buchungen und Anfragen`;
    return `Euer Verein hat schon ${open} (höchstens ${limits.maxOpenBookings}). Neue gehen wieder, sobald eine vorbei ist oder storniert wurde.`;
  }
  if (booking.inclusive && limits.maxInclusivePerMonth != null && counts.inclusiveInMonth >= limits.maxInclusivePerMonth) {
    const month = MONTHS[Number(booking.date.slice(5, 7)) - 1] ?? booking.date.slice(0, 7);
    if (limits.maxInclusivePerMonth === 0) {
      return `Die Inklusivmiete ist im ${month} über das Portal nicht buchbar. Bitte ohne Inklusivmiete buchen oder bei uns melden.`;
    }
    const times = counts.inclusiveInMonth === 1 ? "einmal" : `${counts.inclusiveInMonth}-mal`;
    return `Die Inklusivmiete ist im ${month} schon ${times} gebucht (höchstens ${limits.maxInclusivePerMonth}). Bitte ohne Inklusivmiete buchen oder bei uns melden.`;
  }
  return null;
}

/** Summen fuer die Abrechnung: nur gebuchte (nicht stornierte) Slots zaehlen. */
export function billingTotals(rows: Pick<BillingRow, "priceCents" | "status" | "billedAt">[]) {
  let openCents = 0;
  let billedCents = 0;
  let openCount = 0;
  let billedCount = 0;
  for (const r of rows) {
    if (r.status !== "BOOKED") continue;
    if (r.billedAt) {
      billedCents += r.priceCents;
      billedCount += 1;
    } else {
      openCents += r.priceCents;
      openCount += 1;
    }
  }
  return { openCents, billedCents, openCount, billedCount };
}

/**
 * CSV fuer die Abrechnung (Semikolon, deutsches Komma, BOM fuer Excel).
 * Enthaelt nur gebuchte Slots; Stornos werden nicht abgerechnet. Textfelder
 * laufen durch csvTextCell (Hochkomma vor =, +, -, @ ...), der Betrag bleibt
 * eine Zahl, auch wenn er negativ ist.
 */
export function billingCsv(rows: BillingRow[]): string {
  const head = ["Verein", "Datum", "Von", "Bis", "Service", "Art", "Preis (EUR)", "Für wen", "Gebucht von", "Abgerechnet am", "Rechnung"];
  const lines = rows
    .filter((r) => r.status === "BOOKED")
    .map((r) => {
      const [y, m, d] = r.date.split("-");
      const billed = r.billedAt ? berlinYmd(new Date(r.billedAt)).split("-").reverse().join(".") : "";
      const price = csvQuote((r.priceCents / 100).toFixed(2).replace(".", ","));
      const text = [
        r.vereinName,
        `${d}.${m}.${y}`,
        r.slotStart,
        r.slotEnd,
        r.serviceName,
        r.inclusive ? "Inklusiv" : "Miete",
      ].map(csvTextCell);
      const rest = [r.bookedFor ?? "", r.bookedBy ?? "", billed, r.invoiceRef ?? ""].map(csvTextCell);
      return [...text, price, ...rest].join(";");
    });
  return "﻿" + [head.join(";"), ...lines].join("\r\n") + "\r\n";
}

/**
 * Zugangsfenster einer Buchung: Slot plus Vorbereitung davor und
 * Nachbereitung danach. In diesem Fenster duerfen Mitglieder durch die
 * Drehkreuze und der Verein die freigegebenen Tueren/Tore oeffnen.
 */
export function accessWindow(
  start: Date,
  end: Date,
  leadMinutes: number,
  trailMinutes: number,
): { from: Date; to: Date } {
  return {
    from: new Date(start.getTime() - Math.max(0, leadMinutes) * 60_000),
    to: new Date(end.getTime() + Math.max(0, trailMinutes) * 60_000),
  };
}

export function isInAccessWindow(
  booking: { startDate: Date; endDate: Date },
  leadMinutes: number,
  trailMinutes: number,
  now: Date = new Date(),
): boolean {
  const w = accessWindow(booking.startDate, booking.endDate, leadMinutes, trailMinutes);
  return now >= w.from && now <= w.to;
}

/** "HH:mm" in Berlin; ueber die Tagesgrenze hinaus auf 00:00 bzw. 23:59 gekappt. */
export function clampedBerlinHm(d: Date, day: string, edge: "start" | "end"): string {
  const ymd = berlinYmd(d);
  if (ymd < day) return "00:00";
  if (ymd > day) return "23:59";
  const hm = d.toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hour12: false });
  return hm === "24:00" ? (edge === "start" ? "00:00" : "23:59") : hm;
}
