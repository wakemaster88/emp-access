/**
 * Lieferdienste am Tor: DHL/Deutsche Post, UPS, GLS, Amazon, DPD, Hermes an
 * der Aufschrift des Fahrzeugs oder am gemerkten Kennzeichen erkennen und –
 * je nach Kamera-Einstellung – nur melden oder das Tor (DoorBird) öffnen.
 *
 * Wann geöffnet wird, steht in delivery-gate-rules.ts. Kurz:
 * - Belege: Aufschrift auf mindestens HUB_DELIVERY_MIN_FRAMES (2) Bildern,
 *   jeweils mit einem Fahrzeug in Einfahrtszone und Mindestgröße (YOLO);
 *   oder Aufschrift auf einem Bild und das Kennzeichen ist als dieselbe
 *   Marke gemerkt; oder nur das gemerkte Kennzeichen (mindestens zweimal
 *   gesehen, öffnet nur mit Klingel).
 * - Nur Marken, die in der Kamera-Einstellung ausgewählt sind.
 * - Einstellung „Erst beim Klingeln öffnen“ (ab Werk an): Der Hub merkt sich
 *   den Treffer und öffnet, wenn an der DoorBird des Tors binnen
 *   HUB_DELIVERY_BELL_WAIT_S (180 s) geklingelt wird.
 * - Nur im Zeitfenster der Kamera (Standard 07:00–20:00, Mo–Sa), danach
 *   Sperrzeit HUB_DELIVERY_COOLDOWN_MIN (5 min) je Kamera.
 * - Jede Öffnung und jeder Fehlversuch steht im Hub-Log, geht an die Cloud
 *   (Protokoll der Geräte-Schaltungen, Sichtung „Tor geöffnet“) und kommt
 *   als Push.
 *
 * Grenze: Wer „DHL“ groß auf ein Auto schreibt und klingelt, kommt rein.
 * Deshalb Zeitfenster, Markenauswahl, Klingel und der Push bei jeder Öffnung.
 *
 * Am Kennzeichen: Steht die Marke auf mindestens einem Bild und ist das
 * Kennzeichen sicher gelesen, merkt sich der Hub beides
 * (delivery-plates-rules.ts). Beim nächsten Besuch erkennt er den
 * Lieferdienst schon am Kennzeichen.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { api, CONFIG, log } from "./config.js";
import { listDoorbirdIds, openDoorbirdDoor } from "./doorbird.js";
import { readTextFromJpeg } from "./plate.js";
import { jpegContainsVehicle } from "./vision.js";
import { recordHubEvent } from "./state.js";
import { improve } from "./improve-log.js";
import { inDeliveryWindow, matchDeliveryBrand } from "./delivery-match.js";
import { PLATE_MIN_CONF, plateEntry, rememberPlate, type PlateMemory } from "./delivery-plates-rules.js";
import {
  BELL_WAIT_MS_DEFAULT,
  bellOpens,
  brandAllowed,
  cooldownLeft,
  decideDeliveryGate,
  deliveryEvidence,
  type ArmedDelivery,
  type DeliveryEvidence,
} from "./delivery-gate-rules.js";
import { lastDoorbellAt, onDoorbell, trackDeliveryOpen } from "./doorbell-bus.js";
import { normalizePlate } from "./agent/repeat-vehicles.js";

const MIN_FRAMES = Math.max(1, Number(process.env.HUB_DELIVERY_MIN_FRAMES) || 2);
/** Höchstens so viele Bilder lesen (je ~1,5 s Texterkennung). */
const MAX_FRAMES = Math.max(MIN_FRAMES, Number(process.env.HUB_DELIVERY_MAX_FRAMES) || 4);
const COOLDOWN_MS = (Number(process.env.HUB_DELIVERY_COOLDOWN_MIN) || 5) * 60_000;
/** Klingeln bis so lange nach dem Treffer öffnet das Tor. */
const BELL_WAIT_MS = (() => {
  const s = Number(process.env.HUB_DELIVERY_BELL_WAIT_S);
  return Number.isFinite(s) && s >= 10 && s <= 900 ? s * 1000 : BELL_WAIT_MS_DEFAULT;
})();
/** Schnelle Wiederholung, wenn der Öffnen-Befehl sicher nicht angekommen ist. */
const OPEN_RETRY_MS = 3_000;
/** Protokoll an die Cloud: Wiederholungen nach einem Fehler. */
const REPORT_RETRY_MS = [5_000, 30_000, 120_000];

export type DeliveryMode = "NOTIFY" | "OPEN";

export interface DeliveryConfig {
  id: number;
  name: string;
  deliveryMode?: string | null;
  deliveryFrom?: string | null;
  deliveryTo?: string | null;
  /** Marken, für die das Tor öffnet ("DHL,UPS"); null = alle. */
  deliveryBrands?: string | null;
  /** Erst beim Klingeln öffnen (null/undefined = an). */
  deliveryBell?: boolean | null;
  vehicleMinArea?: number | null;
  vehicleZone?: [number, number][] | null;
}

export interface DeliveryResult {
  brand: string;
  /** Bilder mit Marke (Index im Burst). */
  frames: number[];
  /** Bestes Bild fürs Foto. */
  frameIndex: number;
  opened: boolean;
  /** Treffer gemerkt: Das Tor öffnet, sobald am Tor geklingelt wird. */
  armed: boolean;
  /** Warum (noch) nicht geöffnet (nur melden, Zeitfenster, Sperrzeit, Klingel, Fehler). */
  reason: string | null;
}

/** Kennzeichen aus dem Burst (Plate-OCR) fuer das Wiedererkennen am Kennzeichen. */
export interface DeliveryPlate {
  plate: string | null;
  confidence: number;
  /** Bild mit dem Kennzeichen (fuers Foto). */
  frameIndex: number;
}

/** Letzte Öffnung je Kamera (Sperrzeit). */
const lastOpenAt = new Map<number, number>();
/** Treffer, die beim Klingeln öffnen, je DoorBird. */
const armed = new Map<number, ArmedDelivery>();
/** Letzte Öffnung je Kennzeichen (normalisiert): derselbe Wagen fährt auch wieder raus. */
const plateOpenedAt = new Map<string, number>();

const PLATES_FILE = path.join(CONFIG.hubDir, ".cache", "delivery-plates.json");
let plates: PlateMemory | null = null;

async function plateMemory(): Promise<PlateMemory> {
  if (plates) return plates;
  try {
    const raw = JSON.parse(await fs.readFile(PLATES_FILE, "utf8")) as unknown;
    plates = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as PlateMemory) : {};
  } catch {
    plates = {};
  }
  return plates;
}

async function savePlates(mem: PlateMemory): Promise<void> {
  try {
    await fs.mkdir(path.dirname(PLATES_FILE), { recursive: true });
    await fs.writeFile(PLATES_FILE, JSON.stringify(mem));
  } catch (e) {
    log(`Lieferdienst: Kennzeichen speichern fehlgeschlagen: ${e instanceof Error ? e.message : e}`);
  }
}

function resolveDoorbirdId(): number | null {
  const env = Number(process.env.HUB_DELIVERY_DOORBIRD_ID);
  if (Number.isInteger(env) && env > 0) return env;
  const ids = listDoorbirdIds();
  return ids.length === 1 ? ids[0] : null;
}

function evidenceLabel(evidence: DeliveryEvidence, frames: number, plate: string | null): string {
  if (evidence === "text") return `auf ${frames} Bildern`;
  if (evidence === "text_plate") return `auf 1 Bild und am Kennzeichen ${plate ?? "?"}`;
  return `am Kennzeichen ${plate ?? "?"}`;
}

function evidenceShort(evidence: DeliveryEvidence, plate: string | null): string {
  if (evidence === "text") return "Aufschrift";
  if (evidence === "text_plate") return `Aufschrift und Kennzeichen ${plate ?? "?"}`;
  return `Kennzeichen ${plate ?? "?"}`;
}

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

interface OpenInfo {
  cameraId: number;
  cameraName: string;
  brand: string;
  plate: string | null;
  evidence: DeliveryEvidence;
}

/**
 * Protokoll an die Cloud (Geräte-Protokoll, Sichtung „Tor geöffnet“, Push).
 * `push`: nur bei der Öffnung durchs Klingeln – bei der Öffnung direkt nach
 * der Erkennung pusht schon die Sichtung.
 */
async function reportDeliveryOpen(
  doorbirdId: number,
  info: OpenInfo,
  trigger: "sofort" | "klingel",
  r: { ok: boolean; error?: string },
  push: boolean,
  attempt = 0
): Promise<void> {
  try {
    const res = await api("/api/hub/delivery-gate", {
      method: "POST",
      body: JSON.stringify({
        cameraId: info.cameraId,
        doorbirdId,
        brand: info.brand,
        plate: info.plate,
        evidence: info.evidence,
        trigger,
        ok: r.ok,
        error: r.ok ? null : (r.error ?? "unbekannt").slice(0, 200),
        push,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (e) {
    const retryIn = REPORT_RETRY_MS[attempt];
    log(
      `Lieferdienst ${info.cameraName}: Protokoll an die Cloud fehlgeschlagen: ${e instanceof Error ? e.message : e}` +
        (retryIn ? ` – neuer Versuch in ${Math.round(retryIn / 1000)} s` : " – aufgegeben (steht nur im Hub-Log)")
    );
    if (retryIn) setTimeout(() => void reportDeliveryOpen(doorbirdId, info, trigger, r, push, attempt + 1), retryIn);
  }
}

/** Tor für einen Lieferdienst öffnen, protokollieren, melden. */
async function openForDelivery(
  doorbirdId: number,
  info: OpenInfo,
  trigger: "sofort" | "klingel",
  push: boolean
): Promise<{ ok: boolean; error?: string }> {
  let r = await openDoorbirdDoor(doorbirdId);
  if (!r.ok && r.retrySafe) {
    await new Promise((res) => setTimeout(res, OPEN_RETRY_MS));
    r = await openDoorbirdDoor(doorbirdId);
  }
  if (r.ok) {
    lastOpenAt.set(info.cameraId, Date.now());
    if (info.plate) plateOpenedAt.set(normalizePlate(info.plate), Date.now());
  }
  const how = trigger === "klingel" ? "beim Klingeln" : "sofort";
  log(
    `Lieferdienst ${info.cameraName}: ${info.brand} (${evidenceShort(info.evidence, info.plate)}) – ` +
      (r.ok ? `Tor geöffnet ${how}` : `Tor öffnen ${how} fehlgeschlagen: ${r.error ?? "unbekannt"}`)
  );
  improve("delivery", r.ok ? "opened" : "open_failed", {
    cam: info.cameraName,
    brand: info.brand,
    evidence: info.evidence,
    trigger,
  });
  void reportDeliveryOpen(doorbirdId, info, trigger, r, push);
  return r;
}

/**
 * Klingel am Tor: Wartet ein Lieferdienst-Treffer, öffnet der Hub jetzt.
 * Die Öffnung wird angemeldet, bevor die Klingel-Meldung weiterläuft: Das
 * Telegram-Foto zur Klingel nennt dann die Öffnung (doorbird.ts).
 */
onDoorbell((doorbirdId, at) => {
  const a = armed.get(doorbirdId);
  if (!a) return;
  const check = bellOpens(a, at, BELL_WAIT_MS, cooldownLeft(lastOpenAt.get(a.cameraId), at, COOLDOWN_MS));
  armed.delete(doorbirdId);
  if (!check.open) {
    if (check.reason) log(`Lieferdienst ${a.cameraName}: Klingel, ${a.brand} von ${clock(a.at)} – nicht geöffnet (${check.reason})`);
    return;
  }
  const opening = openForDelivery(doorbirdId, a, "klingel", true).then((r) => {
    recordHubEvent({
      kind: "vehicle",
      severity: "alert",
      where: a.cameraName,
      title: r.ok ? `${a.brand}: Tor geöffnet` : `${a.brand}: Tor öffnen fehlgeschlagen`,
      detail: `beim Klingeln${a.plate ? ` · ${a.plate}` : ""}`,
    });
    return r.ok;
  });
  trackDeliveryOpen(doorbirdId, a.brand, opening);
});

/**
 * Burst-Bilder auf Lieferdienst prüfen und ggf. das Tor öffnen oder den
 * Treffer fürs Klingeln merken. `null` = Funktion aus oder kein Lieferdienst.
 */
export async function checkDelivery(
  cam: DeliveryConfig,
  snaps: Buffer[],
  seen: DeliveryPlate | null = null
): Promise<DeliveryResult | null> {
  const mode = cam.deliveryMode === "OPEN" || cam.deliveryMode === "NOTIFY" ? cam.deliveryMode : null;
  if (!mode || snaps.length === 0) return null;

  // Späte Bilder zuerst: das Fahrzeug steht dann näher und größer im Bild.
  const counts = new Map<string, number[]>();
  let read = 0;
  for (let i = snaps.length - 1; i >= 0 && read < MAX_FRAMES; i--) {
    const vehicle = await jpegContainsVehicle(snaps[i], {
      quick: true,
      cameraId: cam.id,
      label: `${cam.name} Lieferdienst`,
      minArea: cam.vehicleMinArea ?? undefined,
      zone: cam.vehicleZone ?? undefined,
    });
    // Tracker nicht erreichbar (null): Text trotzdem lesen, nur ein klares Nein überspringt.
    if (vehicle === false) continue;
    read++;
    const brand = matchDeliveryBrand(await readTextFromJpeg(snaps[i]));
    if (!brand) continue;
    const list = counts.get(brand) ?? [];
    list.push(i);
    counts.set(brand, list);
    if (list.length >= MIN_FRAMES) break;
  }

  const best = [...counts.entries()].sort((a, b) => b[1].length - a[1].length)[0];

  // Erst nachschlagen, dann lernen: Eine einzelne Aufschrift zaehlt so erst
  // beim naechsten Besuch desselben Fahrzeugs.
  const plate = seen?.plate && seen.confidence >= PLATE_MIN_CONF ? seen.plate : null;
  const mem = plate ? await plateMemory() : null;
  const entry = plate && mem ? plateEntry(mem, plate, Date.now()) : null;
  if (plate && mem && (best || entry)) {
    const brandNow = best?.[0] ?? entry!.brand;
    if (rememberPlate(mem, plate, brandNow, Date.now())) log(`Lieferdienst ${cam.name}: ${plate} als ${brandNow} gemerkt`);
    await savePlates(mem);
  }

  if (best && best[1].length < MIN_FRAMES) {
    log(`Lieferdienst ${cam.name}: ${best[0]} nur auf ${best[1].length}/${MIN_FRAMES} Bildern`);
    improve("delivery", "weak", { cam: cam.name, brand: best[0], frames: best[1].length });
  }
  const found = deliveryEvidence({
    textBrand: best?.[0] ?? null,
    textFrames: best?.[1].length ?? 0,
    minFrames: MIN_FRAMES,
    plateBrand: entry?.brand ?? null,
    plateSeen: entry?.seen ?? 0,
  });
  if (!found) {
    if (!best && read > 0) improve("delivery", "none", { cam: cam.name, frames: read });
    else if (best) log(`Lieferdienst ${cam.name}: ${best[0]} – kein Treffer`);
    return null;
  }

  const textFrames = found.evidence === "plate" ? [] : (counts.get(found.brand) ?? []);
  const frameIndex = textFrames[0] ?? seen?.frameIndex ?? snaps.length - 1;
  const what = evidenceLabel(found.evidence, textFrames.length, plate);
  const doorId = resolveDoorbirdId();
  const now = Date.now();
  const bellAt = doorId != null ? lastDoorbellAt(doorId) : null;
  const decision = decideDeliveryGate({
    mode,
    found,
    brandAllowed: brandAllowed(cam.deliveryBrands, found.brand),
    inWindow: inDeliveryWindow(cam.deliveryFrom, cam.deliveryTo),
    cooldownLeftMs: cooldownLeft(lastOpenAt.get(cam.id), now, COOLDOWN_MS),
    samePlateOpenedAgoMs: (() => {
      const at = plate ? plateOpenedAt.get(normalizePlate(plate)) : undefined;
      return at != null ? now - at : null;
    })(),
    bell: cam.deliveryBell,
    bellAgoMs: bellAt != null ? now - bellAt : null,
    hasDoor: doorId != null,
  });

  const info: OpenInfo = { cameraId: cam.id, cameraName: cam.name, brand: found.brand, plate, evidence: found.evidence };
  let opened = false;
  let reason: string | null = decision.reason;
  if (decision.action === "open" && doorId != null) {
    const opening = openForDelivery(doorId, info, decision.trigger, false);
    trackDeliveryOpen(doorId, found.brand, opening.then((r) => r.ok));
    const r = await opening;
    opened = r.ok;
    reason = r.ok ? null : (r.error ?? "Tor öffnen fehlgeschlagen");
  } else if (decision.action === "arm" && doorId != null) {
    armed.set(doorId, { ...info, at: now });
    reason = `öffnet beim Klingeln bis ${clock(now + BELL_WAIT_MS)}`;
  }

  if (decision.action !== "open") log(`Lieferdienst ${cam.name}: ${found.brand} ${what} – ${reason}`);
  improve("delivery", opened ? "opened_direct" : decision.action === "arm" ? "armed" : "detected", {
    cam: cam.name,
    brand: found.brand,
    evidence: found.evidence,
    reason,
  });
  recordHubEvent({
    kind: "vehicle",
    severity: "alert",
    where: cam.name,
    title: opened ? `${found.brand}: Tor geöffnet` : `${found.brand} erkannt`,
    detail: opened ? what : `${what}${reason ? ` · ${reason}` : ""}`,
  });
  return { brand: found.brand, frames: textFrames, frameIndex, opened, armed: decision.action === "arm", reason };
}
