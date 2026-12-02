import { z } from "zod";
import type { ContractLandlord, ContractRoom, ContractStay } from "./lodging-contract-text";

/**
 * Mietvertrag per Link unterschreiben: reine Regeln ohne Datenbank, nutzbar
 * im Server und in der Oberfläche.
 *
 * Ablauf: Das Team erzeugt in der Übernachtung einen Link. Dabei wird der
 * Vertragsinhalt eingefroren (Snapshot). Der Gast öffnet den Link auf dem
 * eigenen Gerät, liest den Vertrag, bestätigt und unterschreibt mit dem
 * Finger. Der Server erzeugt daraus das unterschriebene PDF mit
 * Unterschriftsprotokoll und legt es ab.
 */

/** So lange gilt ein Link zum Unterschreiben. */
export const SIGN_LINK_DAYS = 14;
/** So lange kann der Gast das unterschriebene PDF über den Link noch laden. */
export const GUEST_PDF_DAYS = 30;

export function signPath(token: string): string {
  return `/mietvertrag/${token}`;
}

/** Was unterschrieben wird. Die Prüfsumme läuft über genau diese Felder. */
export interface SignatureContent {
  stay: ContractStay;
  room: ContractRoom;
  /** Vertragstext bereits aufgelöst: Standardtext steht wörtlich drin. */
  landlord: ContractLandlord;
  /** Unterschrift des Vermieters (PNG-Data-URL) aus den Einstellungen. */
  landlordSignature: string | null;
}

export interface SignatureSnapshot extends SignatureContent {
  version: 1;
  /** Stand des Vertrags (YYYY-MM-DD, Berlin), steht in der Fußzeile. */
  preparedOn: string;
  preparedAt: string;
  preparedBy: string | null;
}

export type SignState = "OPEN" | "SIGNED" | "EXPIRED" | "REVOKED";

type DateLike = Date | string | null;
const ms = (d: DateLike) => (d == null ? null : new Date(d).getTime());

export function signState(sig: { signedAt: DateLike; revokedAt: DateLike; expiresAt: Date | string }, now: Date): SignState {
  if (sig.signedAt) return "SIGNED";
  if (sig.revokedAt) return "REVOKED";
  return (ms(sig.expiresAt) ?? 0) < now.getTime() ? "EXPIRED" : "OPEN";
}

/** Darf der Gast das unterschriebene PDF über seinen Link noch laden? */
export function guestPdfAvailable(sig: { signedAt: DateLike; expiresAt: Date | string }, now: Date): boolean {
  const signed = ms(sig.signedAt);
  if (signed == null) return false;
  const until = Math.max(ms(sig.expiresAt) ?? 0, signed + GUEST_PDF_DAYS * 86_400_000);
  return now.getTime() <= until;
}

/** Für die Oberfläche des Teams. Den Link gibt es nur, solange er offen ist. */
export interface SignatureSummary {
  id: number;
  state: SignState;
  token: string | null;
  createdAt: string;
  createdBy: string | null;
  expiresAt: string;
  viewedAt: string | null;
  signedAt: string | null;
  signedName: string | null;
  /** Übernachtung, Zimmer oder Vertragstexte haben sich seit dem Link geändert. */
  stale: boolean;
}

/**
 * Der Vorgang, der in der Übernachtung oben steht: ein offener Link, sonst
 * die jüngste Unterschrift, sonst der jüngste Link. Zurückgezogene zählen
 * nicht. Die Liste kommt neueste zuerst.
 */
export function currentSignature(list: SignatureSummary[] | undefined): SignatureSummary | null {
  if (!list?.length) return null;
  return (
    list.find((s) => s.state === "OPEN") ??
    list.find((s) => s.state === "SIGNED") ??
    list.find((s) => s.state !== "REVOKED") ??
    null
  );
}

/** Kurzer Status für die Liste der Übernachtungen. */
export function signatureBadge(list: SignatureSummary[] | undefined): { label: string; tone: "success" | "warning" } | null {
  const sig = currentSignature(list);
  if (!sig) return null;
  if (sig.state === "SIGNED") return { label: "Unterschrieben", tone: "success" };
  if (sig.state === "OPEN") return { label: "Zur Unterschrift", tone: "warning" };
  return null;
}

/** JSON mit sortierten Schlüsseln: gleiche Inhalte geben die gleiche Prüfsumme. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

const BERLIN = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "02.12.2026, 11:58 Uhr" in Berliner Zeit. */
export function formatDateTime(value: Date | string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "–";
  return `${BERLIN.format(d)} Uhr`;
}

/** Der Satz, den der Gast vor dem Unterschreiben bestätigt. Steht auch im Protokoll. */
export function consentText(hasHouseRules: boolean): string {
  return hasHouseRules
    ? "Ich habe den Mietvertrag und die Hausordnung gelesen und bin mit beiden einverstanden."
    : "Ich habe den Mietvertrag gelesen und bin mit ihm einverstanden.";
}

const PNG_PREFIX = "data:image/png;base64,";

/** PNG als Data-URL, nicht größer als `max` Zeichen. */
export function pngDataUrl(max: number) {
  return z
    .string()
    .max(max, "Die Unterschrift ist zu groß.")
    .refine((s) => s.startsWith(PNG_PREFIX) && /^[A-Za-z0-9+/]+={0,2}$/.test(s.slice(PNG_PREFIX.length)), "Ungültige Unterschrift.");
}

export const signSubmitSchema = z.object({
  signedName: z
    .string()
    .trim()
    .min(3, "Bitte gib deinen Vor- und Nachnamen ein.")
    .max(120, "Der Name ist zu lang."),
  signatureImage: pngDataUrl(1_500_000),
  accepted: z.literal(true, { message: "Bitte bestätige, dass du den Vertrag gelesen hast." }),
});
export type SignSubmit = z.infer<typeof signSubmitSchema>;

/** Unterschrift des Vermieters in den Einstellungen: weglassen = unverändert, null = entfernen. */
export const landlordSignatureSchema = pngDataUrl(800_000).nullable().optional();
