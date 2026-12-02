/**
 * Protokoll der Tor-Öffnungen für Lieferdienste (Hub → POST /api/hub/delivery-gate).
 *
 * Der Hub öffnet das Tor selbst (hub/src/delivery.ts) und meldet danach jede
 * Öffnung und jeden Fehlversuch. Die Cloud schreibt das Geräte-Protokoll
 * (DeviceActionLog, Quelle „lieferdienst“), setzt an der Sichtung „Tor
 * geöffnet“ und schickt bei der Öffnung durchs Klingeln den Push. Bei der
 * Öffnung direkt nach der Erkennung pusht schon die Sichtung.
 *
 * Reine Hilfen ohne Datenbank (Prüfung der Meldung, Texte), damit sie sich
 * ohne Server testen lassen.
 */
import type { PushPayload } from "./web-push";
import { deliveryBrandLabel } from "./delivery-brands";

export type DeliveryGateTrigger = "sofort" | "klingel";
export type DeliveryGateEvidence = "text" | "text_plate" | "plate";

export interface DeliveryGateReport {
  /** Kamera, die den Lieferdienst erkannt hat. */
  cameraId: number;
  /** DoorBird, die geöffnet hat. */
  doorbirdId: number;
  brand: string;
  plate: string | null;
  evidence: DeliveryGateEvidence;
  trigger: DeliveryGateTrigger;
  ok: boolean;
  error: string | null;
  /** Push schicken (nur bei der Öffnung durchs Klingeln). */
  push: boolean;
}

const EVIDENCES: DeliveryGateEvidence[] = ["text", "text_plate", "plate"];

/** Meldung des Hubs prüfen: `{ report }` oder `{ problem }` mit dem Grund. */
export function parseDeliveryGateReport(body: unknown): { report: DeliveryGateReport } | { problem: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { problem: "JSON-Objekt erwartet" };
  const b = body as Record<string, unknown>;
  const cameraId = Number(b.cameraId);
  const doorbirdId = Number(b.doorbirdId);
  if (!Number.isInteger(cameraId) || cameraId <= 0) return { problem: "cameraId fehlt" };
  if (!Number.isInteger(doorbirdId) || doorbirdId <= 0) return { problem: "doorbirdId fehlt" };
  const brand = typeof b.brand === "string" ? b.brand.trim().toUpperCase() : "";
  if (!/^[A-Z]{2,12}$/.test(brand)) return { problem: "Marke fehlt" };
  const plate = typeof b.plate === "string" && b.plate.trim() ? b.plate.trim().slice(0, 20) : null;
  const evidence = EVIDENCES.includes(b.evidence as DeliveryGateEvidence) ? (b.evidence as DeliveryGateEvidence) : "text";
  const trigger: DeliveryGateTrigger = b.trigger === "klingel" ? "klingel" : "sofort";
  if (typeof b.ok !== "boolean") return { problem: "ok fehlt" };
  const error = !b.ok && typeof b.error === "string" && b.error.trim() ? b.error.trim().slice(0, 200) : null;
  return { report: { cameraId, doorbirdId, brand, plate, evidence, trigger, ok: b.ok, error, push: b.push === true } };
}

/** Kennung im Geräte-Protokoll: Marke, Kennzeichen, Anlass (höchstens 120 Zeichen). */
export function deliveryGateActorLabel(r: DeliveryGateReport): string {
  const how = r.trigger === "klingel" ? "beim Klingeln" : "sofort";
  const what = r.evidence === "plate" ? "am Kennzeichen" : r.evidence === "text_plate" ? "Aufschrift und Kennzeichen" : "Aufschrift";
  return [r.brand, r.plate, `${what}, ${how}`].filter(Boolean).join(" · ").slice(0, 120);
}

/**
 * Push zur Öffnung durchs Klingeln. Gleicher Tag wie die Klingel-Push
 * („Es hat geklingelt“, doorbell-push.ts): Sie wird ersetzt, damit niemand
 * mehr zum Tor läuft. Ein Fehlversuch bleibt sichtbar, bis jemand reagiert.
 */
export function buildDeliveryGatePush(
  r: DeliveryGateReport,
  camera: { name: string },
  doorbird: { id: number; name: string },
): PushPayload {
  const label = deliveryBrandLabel(r.brand);
  const extra = r.plate ? ` · ${r.plate}` : "";
  if (r.ok) {
    return {
      title: `${label}: Tor geöffnet`,
      body: `${doorbird.name} · beim Klingeln automatisch geöffnet${extra}`,
      url: "/fahrzeuge",
      tag: `doorbell-${doorbird.id}`,
    };
  }
  return {
    title: `${label} am Tor: Öffnen fehlgeschlagen`,
    body: `${camera.name}${extra} · Bitte von Hand öffnen`,
    url: `/?doorbird=${doorbird.id}`,
    tag: `doorbell-${doorbird.id}`,
    requireInteraction: true,
  };
}

/** So weit zurück sucht die Cloud die Sichtung, die zur Öffnung gehört. */
export const DELIVERY_SIGHTING_LOOKBACK_MS = 10 * 60_000;
