import { z } from "zod";
import { landlordSignatureSchema, type SignatureSummary } from "./lodging-signature";

/**
 * Regeln für das Modul Übernachtung (Angebot › Übernachtung): Arten,
 * Zeiträume, Belegung, Preise und die Eingabeprüfung der Endpunkte.
 *
 * Bewusst ohne Datenbank-Import: die Client-Bausteine nutzen dieselben
 * Funktionen (siehe docs/projektwissen, Server/Client-Grenze).
 *
 * Tage sind Kalendertage als "YYYY-MM-DD". In der Datenbank liegen sie als
 * `@db.Date`, also 00:00 UTC.
 */

export const STAY_KINDS = ["SHORT", "LONG"] as const;
export type StayKind = (typeof STAY_KINDS)[number];

export const STAY_STATUSES = ["CONFIRMED", "CANCELLED"] as const;
export type StayStatus = (typeof STAY_STATUSES)[number];

export const STAY_KIND_LABEL: Record<StayKind, string> = {
  SHORT: "Einzelübernachtung",
  LONG: "Dauerübernachtung",
};

/** Kurzform für Badges und enge Spalten. */
export const STAY_KIND_SHORT: Record<StayKind, string> = {
  SHORT: "Einzel",
  LONG: "Dauer",
};

/** Wie die Person im Vertrag heißt. */
export const STAY_PARTY_LABEL: Record<StayKind, string> = {
  SHORT: "Gast",
  LONG: "Mieter",
};

export function isStayKind(v: unknown): v is StayKind {
  return v === "SHORT" || v === "LONG";
}

// ─── Zeilen für die Oberfläche (Server → Client) ─────────────────────────────

export interface RoomRow {
  id: number;
  name: string;
  address: string | null;
  equipment: string | null;
  beds: number;
  shared: boolean;
  sizeSqm: number | null;
  nightlyPriceCents: number | null;
  monthlyRentCents: number | null;
  utilitiesCents: number | null;
  depositCents: number | null;
  active: boolean;
  notes: string | null;
  sortOrder: number;
  stayCount: number;
}

export interface StayRow {
  id: number;
  roomId: number;
  roomName: string;
  kind: StayKind;
  status: StayStatus;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  street: string | null;
  zip: string | null;
  city: string | null;
  country: string | null;
  email: string | null;
  phone: string | null;
  persons: number;
  startDate: string;
  endDate: string | null;
  nightlyPriceCents: number | null;
  cleaningFeeCents: number | null;
  monthlyRentCents: number | null;
  utilitiesCents: number | null;
  depositCents: number | null;
  terms: string | null;
  notes: string | null;
  contractNumber: string;
  /** Unterschriften per Link, neueste zuerst (src/lib/lodging-signature.ts). */
  signatures?: SignatureSummary[];
}

// ─── Kalendertage ───────────────────────────────────────────────────────────

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isYmd(value: string): boolean {
  if (!YMD_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** "2026-12-03" → Date 00:00 UTC (wie `@db.Date`). */
export function ymdToDate(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

/** Date aus `@db.Date` (00:00 UTC) → "2026-12-03". */
export function dateToYmd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Nächte zwischen Anreise und Abreise (Abreisetag zählt nicht). */
export function nightsBetween(start: string, end: string): number {
  return Math.round((ymdToDate(end).getTime() - ymdToDate(start).getTime()) / 86_400_000);
}

const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/** "03.12.2026" bzw. mit Wochentag "Mi, 03.12.2026". */
export function formatYmd(ymd: string | null | undefined, opts: { weekday?: boolean; year?: boolean } = {}): string {
  if (!ymd || !isYmd(ymd)) return "–";
  const [y, m, d] = ymd.split("-").map(Number);
  const year = opts.year === false ? "" : String(y);
  const core = `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${year}`;
  if (!opts.weekday) return core;
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${core}`;
}

/** Zeitraum kompakt: "03.12.–05.12.2026", über den Jahreswechsel mit beiden Jahren. */
export function formatRange(start: string, end: string | null): string {
  if (!end) return `ab ${formatYmd(start)}`;
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatYmd(start, { year: !sameYear })}–${formatYmd(end)}`;
}

// ─── Belegung ───────────────────────────────────────────────────────────────

export interface StayTimes {
  kind: StayKind;
  startDate: string;
  endDate: string | null;
}

/**
 * Belegte Nächte als halboffenes Intervall [from, to): `to` ist der erste
 * freie Tag, `null` heißt offen (unbefristete Dauerübernachtung).
 * Einzel: der Abreisetag ist frei (am selben Tag kann der nächste Gast
 * anreisen). Dauer: das Mietende ist der letzte belegte Tag.
 */
export function occupiedRange(stay: StayTimes): { from: string; to: string | null } {
  if (stay.kind === "SHORT") return { from: stay.startDate, to: stay.endDate ?? addDays(stay.startDate, 1) };
  return { from: stay.startDate, to: stay.endDate ? addDays(stay.endDate, 1) : null };
}

export function rangesOverlap(
  a: { from: string; to: string | null },
  b: { from: string; to: string | null },
): boolean {
  const aBeforeBEnds = b.to === null || a.from < b.to;
  const bBeforeAEnds = a.to === null || b.from < a.to;
  return aBeforeBEnds && bBeforeAEnds;
}

export interface OccupyingStay extends StayTimes {
  id: number;
  persons: number;
}

/**
 * Höchste Zahl gleichzeitig untergebrachter Personen aus `others` innerhalb
 * von `range`. Die Belegung steigt nur an einem Anreisetag, also reicht es,
 * den Beginn von `range` und jede Anreise darin zu prüfen.
 */
export function peakPersons(range: { from: string; to: string | null }, others: OccupyingStay[]): number {
  const ranges = others.map((o) => ({ ...occupiedRange(o), persons: o.persons }));
  const inside = ranges.filter((r) => rangesOverlap(r, range));
  const points = new Set<string>([range.from]);
  for (const r of inside) {
    if (r.from > range.from && (range.to === null || r.from < range.to)) points.add(r.from);
  }
  let peak = 0;
  for (const p of points) {
    let sum = 0;
    for (const r of inside) {
      if (r.from <= p && (r.to === null || p < r.to)) sum += r.persons;
    }
    peak = Math.max(peak, sum);
  }
  return peak;
}

/**
 * Passt die Übernachtung ins Zimmer? Liefert die Übernachtungen, mit denen
 * sie zusammenstößt, oder eine leere Liste. Ein normales Zimmer geht immer
 * nur an eine Übernachtung zugleich; bei einem Mehrbettzimmer (`shared`)
 * zählen die Personen gegen die Betten.
 */
export function findConflicts(
  stay: OccupyingStay,
  room: { beds: number; shared: boolean },
  others: OccupyingStay[],
): OccupyingStay[] {
  const range = occupiedRange(stay);
  const overlapping = others.filter((o) => o.id !== stay.id && rangesOverlap(occupiedRange(o), range));
  if (overlapping.length === 0) return [];
  if (!room.shared) return overlapping;
  const peak = peakPersons(range, overlapping);
  return peak + stay.persons > room.beds ? overlapping : [];
}

export type StayPhase = "upcoming" | "current" | "past";

/**
 * Phase aus Sicht von `today`: Einzel läuft von Anreise bis einschließlich
 * Abreisetag (der Gast ist bis zum Auschecken da), Dauer bis einschließlich
 * Mietende.
 */
export function stayPhase(stay: StayTimes, today: string): StayPhase {
  if (today < stay.startDate) return "upcoming";
  if (stay.endDate && today > stay.endDate) return "past";
  return "current";
}

/** Belegt das Zimmer die Nacht von `day` auf den Folgetag? */
export function occupiesNight(stay: StayTimes, day: string): boolean {
  const r = occupiedRange(stay);
  return r.from <= day && (r.to === null || day < r.to);
}

// ─── Geld ───────────────────────────────────────────────────────────────────

/** "1.234,50 €" mit normalem Leerzeichen (druckt auch im PDF sauber). */
export function formatCents(cents: number | null | undefined): string {
  if (cents == null) return "–";
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const euros = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const rest = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${euros},${rest} €`;
}

/**
 * Eingabe "45", "45,5", "1.234,50 €" → Cent. Leer → null.
 * Ungültig → undefined (das Formular zeigt dann einen Fehler).
 */
export function parseEuroInput(input: string): number | null | undefined {
  const s = input.trim().replace(/\s|€/g, "");
  if (s === "") return null;
  const normalized = /,/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return undefined;
  return Math.round(Number(normalized) * 100);
}

/** Cent → Feldwert "45,50" (leer bei null). */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

export interface StayMoney {
  kind: StayKind;
  startDate: string;
  endDate: string | null;
  nightlyPriceCents: number | null;
  cleaningFeeCents: number | null;
  monthlyRentCents: number | null;
  utilitiesCents: number | null;
}

/** Einzel: Nächte × Preis je Nacht + Endreinigung. Null, wenn kein Preis je Nacht. */
export function shortStayTotal(stay: StayMoney): number | null {
  if (stay.kind !== "SHORT" || !stay.endDate || stay.nightlyPriceCents == null) return null;
  return nightsBetween(stay.startDate, stay.endDate) * stay.nightlyPriceCents + (stay.cleaningFeeCents ?? 0);
}

/** Dauer: Miete + Nebenkosten-Pauschale je Monat. Null, wenn keine Miete. */
export function longStayMonthly(stay: StayMoney): number | null {
  if (stay.kind !== "LONG" || stay.monthlyRentCents == null) return null;
  return stay.monthlyRentCents + (stay.utilitiesCents ?? 0);
}

/** Betrag für Listen: "90,00 €" bzw. "480,00 € mtl.". */
export function stayAmountLabel(stay: StayMoney): string {
  if (stay.kind === "SHORT") {
    const total = shortStayTotal(stay);
    return total == null ? "–" : formatCents(total);
  }
  const monthly = longStayMonthly(stay);
  return monthly == null ? "–" : `${formatCents(monthly)} mtl.`;
}

/** Vertragsnummer: E-2026-0012 (Einzel) bzw. D-2026-0012 (Dauer). */
export function contractNumber(stay: { id: number; kind: StayKind; startDate: string }): string {
  return `${stay.kind === "SHORT" ? "E" : "D"}-${stay.startDate.slice(0, 4)}-${String(stay.id).padStart(4, "0")}`;
}

export function personsLabel(n: number): string {
  return n === 1 ? "1 Person" : `${n} Personen`;
}

export function nightsLabel(n: number): string {
  return n === 1 ? "1 Nacht" : `${n} Nächte`;
}

// ─── Eingabeprüfung ─────────────────────────────────────────────────────────

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Höchstens ${max} Zeichen`)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

const cents = z.number().int().min(0).max(100_000_000).nullable().optional().transform((v) => v ?? null);

const ymd = z.string().refine(isYmd, "Datum ungültig");

/** Einzelübernachtungen länger als ein Jahr sind ein Tippfehler. */
export const MAX_SHORT_NIGHTS = 366;

export const roomSchema = z.object({
  name: z.string().trim().min(1, "Name fehlt").max(80, "Höchstens 80 Zeichen"),
  address: optText(300),
  equipment: optText(1000),
  beds: z.number().int().min(1, "Mindestens ein Schlafplatz").max(50),
  shared: z.boolean().default(false),
  sizeSqm: z.number().min(0).max(10_000).nullable().optional().transform((v) => v ?? null),
  nightlyPriceCents: cents,
  monthlyRentCents: cents,
  utilitiesCents: cents,
  depositCents: cents,
  active: z.boolean().default(true),
  notes: optText(1000),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
});
export type RoomInput = z.infer<typeof roomSchema>;

export const staySchema = z
  .object({
    roomId: z.number().int().positive("Zimmer wählen"),
    kind: z.enum(STAY_KINDS),
    status: z.enum(STAY_STATUSES).default("CONFIRMED"),
    firstName: z.string().trim().min(1, "Vorname fehlt").max(80),
    lastName: z.string().trim().min(1, "Nachname fehlt").max(80),
    birthDate: ymd.nullable().optional().transform((v) => v ?? null),
    street: optText(120),
    zip: optText(12),
    city: optText(80),
    country: optText(60),
    email: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .optional()
      .transform((v) => (v ? v.toLowerCase() : null))
      .refine((v) => v === null || z.email().safeParse(v).success, "E-Mail ungültig"),
    phone: optText(40),
    persons: z.number().int().min(1, "Mindestens eine Person").max(50),
    startDate: ymd,
    endDate: ymd.nullable().optional().transform((v) => v ?? null),
    nightlyPriceCents: cents,
    cleaningFeeCents: cents,
    monthlyRentCents: cents,
    utilitiesCents: cents,
    depositCents: cents,
    terms: optText(4000),
    notes: optText(2000),
  })
  .superRefine((s, ctx) => {
    if (s.kind === "SHORT") {
      if (!s.endDate) {
        ctx.addIssue({ code: "custom", path: ["endDate"], message: "Abreise fehlt" });
        return;
      }
      if (s.endDate <= s.startDate) {
        ctx.addIssue({ code: "custom", path: ["endDate"], message: "Abreise muss nach der Anreise liegen" });
        return;
      }
      if (nightsBetween(s.startDate, s.endDate) > MAX_SHORT_NIGHTS) {
        ctx.addIssue({
          code: "custom",
          path: ["endDate"],
          message: "Mehr als ein Jahr: lege dafür eine Dauerübernachtung an",
        });
      }
    } else if (s.endDate && s.endDate < s.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "Mietende liegt vor dem Mietbeginn" });
    }
    if (s.birthDate && s.birthDate > s.startDate) {
      ctx.addIssue({ code: "custom", path: ["birthDate"], message: "Geburtsdatum liegt in der Zukunft" });
    }
  })
  .transform((s) =>
    // Beträge der anderen Art fallen weg, damit der Vertrag nichts Fremdes zeigt.
    s.kind === "SHORT"
      ? { ...s, monthlyRentCents: null, utilitiesCents: null }
      : { ...s, nightlyPriceCents: null, cleaningFeeCents: null },
  );
export type StayInput = z.infer<typeof staySchema>;

const hm = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Uhrzeit als HH:MM");

export const settingsSchema = z.object({
  landlordName: optText(160),
  landlordAddress: optText(400),
  landlordRepresentative: optText(200),
  landlordContact: optText(300),
  bankAccount: optText(300),
  checkInTime: hm,
  checkOutTime: hm,
  shortContractText: optText(30_000),
  longContractText: optText(30_000),
  houseRules: optText(20_000),
  landlordSignature: landlordSignatureSchema,
});
export type SettingsInput = z.infer<typeof settingsSchema>;

/** Erste Fehlermeldung eines Zod-Ergebnisses für die Antwort an das Formular. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Ungültige Eingabe";
}
