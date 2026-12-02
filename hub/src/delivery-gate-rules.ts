/**
 * Lieferdienst am Tor: Wann darf der Hub öffnen? Reine Regeln ohne
 * Hub-Konfiguration (Ablauf in delivery.ts, Klingel in doorbell-bus.ts).
 *
 * Belege für eine Marke:
 * - "text": Aufschrift auf mindestens HUB_DELIVERY_MIN_FRAMES Bildern.
 * - "text_plate": Aufschrift auf einem Bild und das Kennzeichen ist als
 *   Fahrzeug derselben Marke gemerkt.
 * - "plate": nur das gemerkte Kennzeichen (Aufschrift diesmal nicht lesbar).
 *   Zum Öffnen muss es bei mindestens PLATE_OPEN_MIN_SEEN früheren Besuchen
 *   als diese Marke gesehen worden sein.
 *
 * Bestätigung durch die Klingel (Einstellung „Erst beim Klingeln öffnen“,
 * ab Werk an): Der Hub merkt sich den Treffer und öffnet, wenn an der
 * DoorBird des Tors binnen BELL_WAIT_MS geklingelt wird. Hat es kurz vor
 * dem Treffer geklingelt (BELL_BEFORE_MS), öffnet er gleich. Ohne die
 * Einstellung öffnet „text“ und „text_plate“ sofort; ein Treffer nur am
 * Kennzeichen wartet immer aufs Klingeln.
 */

export type DeliveryEvidence = "text" | "text_plate" | "plate";

/** So oft muss ein Kennzeichen schon als Lieferdienst gesehen sein, damit es allein (mit Klingel) öffnet. */
export const PLATE_OPEN_MIN_SEEN = 2;
/** Klingeln bis so lange nach dem Treffer öffnet das Tor. */
export const BELL_WAIT_MS_DEFAULT = 3 * 60_000;
/** Klingeln bis so lange vor dem Treffer zählt auch (Fahrer war schneller als die Erkennung). */
export const BELL_BEFORE_MS = 60_000;
/**
 * Dasselbe Kennzeichen so lange nach einer Öffnung nicht noch einmal: Die
 * Kamera sieht den Wagen auch beim Rausfahren, und wer danach klingelt,
 * soll nicht mit dessen Treffer hereinkommen.
 */
export const SAME_VEHICLE_MS = 60 * 60_000;

export interface EvidenceInput {
  /** Marke an der Aufschrift (meiste Bilder) und auf wie vielen Bildern. */
  textBrand: string | null;
  textFrames: number;
  minFrames: number;
  /** Marke des gemerkten Kennzeichens und wie oft es schon gesehen wurde (vor diesem Besuch). */
  plateBrand: string | null;
  plateSeen: number;
}

export interface Evidence {
  brand: string;
  evidence: DeliveryEvidence;
  /** false = nur melden (Kennzeichen zu selten gesehen). */
  canOpen: boolean;
}

/** Stärksten Beleg für eine Marke bestimmen; null = kein Lieferdienst. */
export function deliveryEvidence(i: EvidenceInput): Evidence | null {
  if (i.textBrand && i.textFrames >= i.minFrames) {
    return { brand: i.textBrand, evidence: "text", canOpen: true };
  }
  if (i.textBrand && i.textFrames >= 1 && i.plateBrand === i.textBrand) {
    return { brand: i.textBrand, evidence: "text_plate", canOpen: true };
  }
  if (i.plateBrand) {
    return { brand: i.plateBrand, evidence: "plate", canOpen: i.plateSeen >= PLATE_OPEN_MIN_SEEN };
  }
  return null;
}

/** Freigegebene Marken aus der Einstellung ("DHL,UPS"); leer/null = alle. */
export function brandAllowed(setting: string | null | undefined, brand: string): boolean {
  const list = (setting ?? "")
    .split(",")
    .map((b) => b.trim().toUpperCase())
    .filter(Boolean);
  return list.length === 0 || list.includes(brand.toUpperCase());
}

export interface GateInput {
  mode: string | null | undefined;
  found: Evidence;
  brandAllowed: boolean;
  inWindow: boolean;
  /** Restliche Sperrzeit nach der letzten Öffnung (0 = frei). */
  cooldownLeftMs: number;
  /** Seit wann dasselbe Kennzeichen zuletzt hereingelassen wurde; null = nie/unbekannt. */
  samePlateOpenedAgoMs?: number | null;
  /** Einstellung „Erst beim Klingeln öffnen“ (null/undefined = an). */
  bell: boolean | null | undefined;
  /** Seit wann die letzte Klingel am Tor her ist; null = keine bekannt. */
  bellAgoMs: number | null;
  /** DoorBird des Tors eindeutig bekannt. */
  hasDoor: boolean;
}

export type GateDecision =
  | { action: "open"; trigger: "sofort" | "klingel"; reason: null }
  | { action: "arm"; reason: string }
  | { action: "none"; reason: string };

/** Entscheidung direkt nach der Erkennung. */
export function decideDeliveryGate(g: GateInput): GateDecision {
  if (g.mode !== "OPEN") return { action: "none", reason: "nur melden" };
  if (!g.brandAllowed) return { action: "none", reason: `${g.found.brand} öffnet nicht (nicht ausgewählt)` };
  if (!g.found.canOpen) return { action: "none", reason: "am Kennzeichen, zu selten gesehen" };
  if (!g.inWindow) return { action: "none", reason: "außerhalb des Zeitfensters" };
  if (g.cooldownLeftMs > 0) return { action: "none", reason: "Sperrzeit nach letzter Öffnung" };
  if (g.samePlateOpenedAgoMs != null && g.samePlateOpenedAgoMs >= 0 && g.samePlateOpenedAgoMs < SAME_VEHICLE_MS) {
    return { action: "none", reason: "dasselbe Fahrzeug wurde schon hereingelassen (Ausfahrt?)" };
  }
  if (!g.hasDoor) return { action: "none", reason: "kein DoorBird eindeutig (HUB_DELIVERY_DOORBIRD_ID setzen)" };
  if (g.bellAgoMs != null && g.bellAgoMs >= 0 && g.bellAgoMs <= BELL_BEFORE_MS) {
    return { action: "open", trigger: "klingel", reason: null };
  }
  const waitForBell = g.bell !== false || g.found.evidence === "plate";
  if (!waitForBell) return { action: "open", trigger: "sofort", reason: null };
  return { action: "arm", reason: "wartet aufs Klingeln" };
}

/** Gemerkter Treffer, der beim Klingeln öffnet. */
export interface ArmedDelivery {
  cameraId: number;
  cameraName: string;
  brand: string;
  plate: string | null;
  evidence: DeliveryEvidence;
  at: number;
}

/**
 * Klingel am Tor: Öffnet der gemerkte Treffer? Abgelaufen oder in der
 * Sperrzeit nach einer Öffnung: nein, mit Grund für die Log-Zeile.
 */
export function bellOpens(
  armed: ArmedDelivery | null | undefined,
  now: number,
  waitMs: number,
  cooldownLeftMs: number
): { open: true } | { open: false; reason: string | null } {
  if (!armed) return { open: false, reason: null };
  const age = now - armed.at;
  if (age < 0 || age > waitMs) return { open: false, reason: "Treffer zu alt" };
  if (cooldownLeftMs > 0) return { open: false, reason: "Sperrzeit nach letzter Öffnung" };
  return { open: true };
}

/** Sperrzeit: noch so viele ms bis zur nächsten erlaubten Öffnung. */
export function cooldownLeft(lastOpenAt: number | undefined, now: number, cooldownMs: number): number {
  if (!lastOpenAt) return 0;
  return Math.max(0, lastOpenAt + cooldownMs - now);
}
