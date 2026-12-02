import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BELL_BEFORE_MS,
  PLATE_OPEN_MIN_SEEN,
  SAME_VEHICLE_MS,
  bellOpens,
  brandAllowed,
  cooldownLeft,
  decideDeliveryGate,
  deliveryEvidence,
  type Evidence,
  type GateInput,
} from "./delivery-gate-rules.js";

test("Belege: Aufschrift, Aufschrift mit Kennzeichen, nur Kennzeichen", () => {
  const base = { minFrames: 2, plateBrand: null, plateSeen: 0 };
  assert.deepEqual(deliveryEvidence({ ...base, textBrand: "DHL", textFrames: 2 }), {
    brand: "DHL",
    evidence: "text",
    canOpen: true,
  });
  // 02.12.2026: Aufschrift nur auf 1 von 2 Bildern, Kennzeichen als DHL gemerkt.
  assert.deepEqual(deliveryEvidence({ ...base, textBrand: "DHL", textFrames: 1, plateBrand: "DHL", plateSeen: 8 }), {
    brand: "DHL",
    evidence: "text_plate",
    canOpen: true,
  });
  assert.deepEqual(deliveryEvidence({ ...base, textBrand: null, textFrames: 0, plateBrand: "DHL", plateSeen: 8 }), {
    brand: "DHL",
    evidence: "plate",
    canOpen: true,
  });
  // Kennzeichen erst einmal gesehen: nur melden.
  assert.equal(
    deliveryEvidence({ ...base, textBrand: null, textFrames: 0, plateBrand: "DHL", plateSeen: PLATE_OPEN_MIN_SEEN - 1 })?.canOpen,
    false
  );
  // Eine Aufschrift ohne gemerktes Kennzeichen reicht nicht.
  assert.equal(deliveryEvidence({ ...base, textBrand: "DHL", textFrames: 1 }), null);
  // Andere Marke auf einem Bild als am Kennzeichen gemerkt: es zählt das Kennzeichen.
  assert.equal(deliveryEvidence({ ...base, textBrand: "UPS", textFrames: 1, plateBrand: "DHL", plateSeen: 3 })?.evidence, "plate");
  assert.equal(deliveryEvidence({ ...base, textBrand: null, textFrames: 0 }), null);
});

test("Marken-Auswahl: leer = alle, sonst nur die gewählten", () => {
  assert.equal(brandAllowed(null, "UPS"), true);
  assert.equal(brandAllowed("", "UPS"), true);
  assert.equal(brandAllowed("DHL", "DHL"), true);
  assert.equal(brandAllowed("DHL", "UPS"), false);
  assert.equal(brandAllowed("dhl, gls", "GLS"), true);
});

const text: Evidence = { brand: "DHL", evidence: "text", canOpen: true };
const plate: Evidence = { brand: "DHL", evidence: "plate", canOpen: true };
const gate = (over: Partial<GateInput> = {}): GateInput => ({
  mode: "OPEN",
  found: text,
  brandAllowed: true,
  inWindow: true,
  cooldownLeftMs: 0,
  bell: true,
  bellAgoMs: null,
  hasDoor: true,
  ...over,
});

test("Entscheidung: melden, sperren, warten, öffnen", () => {
  assert.deepEqual(decideDeliveryGate(gate({ mode: "NOTIFY" })), { action: "none", reason: "nur melden" });
  assert.equal(decideDeliveryGate(gate({ brandAllowed: false })).action, "none");
  assert.equal(decideDeliveryGate(gate({ found: { ...plate, canOpen: false } })).action, "none");
  assert.equal(decideDeliveryGate(gate({ inWindow: false })).reason, "außerhalb des Zeitfensters");
  assert.equal(decideDeliveryGate(gate({ cooldownLeftMs: 1 })).reason, "Sperrzeit nach letzter Öffnung");
  assert.equal(decideDeliveryGate(gate({ hasDoor: false })).action, "none");
  // Standard: auf die Klingel warten.
  assert.equal(decideDeliveryGate(gate()).action, "arm");
  assert.equal(decideDeliveryGate(gate({ bell: null })).action, "arm");
  // Ohne Klingel-Bestätigung: sichere Aufschrift öffnet sofort …
  assert.deepEqual(decideDeliveryGate(gate({ bell: false })), { action: "open", trigger: "sofort", reason: null });
  assert.equal(decideDeliveryGate(gate({ bell: false, found: { ...text, evidence: "text_plate" } })).action, "open");
  // … nur am Kennzeichen wartet es trotzdem aufs Klingeln.
  assert.equal(decideDeliveryGate(gate({ bell: false, found: plate })).action, "arm");
  // Schon geklingelt (Fahrer schneller als die Erkennung): gleich öffnen.
  assert.deepEqual(decideDeliveryGate(gate({ bellAgoMs: 20_000 })), { action: "open", trigger: "klingel", reason: null });
  assert.equal(decideDeliveryGate(gate({ found: plate, bellAgoMs: BELL_BEFORE_MS })).action, "open");
  assert.equal(decideDeliveryGate(gate({ bellAgoMs: BELL_BEFORE_MS + 1 })).action, "arm");
  // Derselbe Wagen fährt wieder raus: kein zweiter Treffer für die nächste Klingel.
  assert.equal(decideDeliveryGate(gate({ found: plate, samePlateOpenedAgoMs: 10 * 60_000 })).action, "none");
  assert.equal(decideDeliveryGate(gate({ found: plate, samePlateOpenedAgoMs: SAME_VEHICLE_MS })).action, "arm");
  assert.equal(decideDeliveryGate(gate({ found: plate, samePlateOpenedAgoMs: null })).action, "arm");
  // Sperren gehen vor der Klingel.
  assert.equal(decideDeliveryGate(gate({ bellAgoMs: 1_000, inWindow: false })).action, "none");
  assert.equal(decideDeliveryGate(gate({ bellAgoMs: 1_000, mode: "NOTIFY" })).action, "none");
});

test("Klingel öffnet nur einen frischen Treffer ohne Sperrzeit", () => {
  const armed = { cameraId: 9, cameraName: "Kamera Eingang", brand: "DHL", plate: "XX-AB 123", evidence: "plate" as const, at: 1_000_000 };
  const wait = 180_000;
  assert.deepEqual(bellOpens(null, 1_000_000, wait, 0), { open: false, reason: null });
  assert.deepEqual(bellOpens(armed, 1_000_000 + 7_000, wait, 0), { open: true });
  assert.deepEqual(bellOpens(armed, 1_000_000 + wait, wait, 0), { open: true });
  assert.deepEqual(bellOpens(armed, 1_000_000 + wait + 1, wait, 0), { open: false, reason: "Treffer zu alt" });
  assert.deepEqual(bellOpens(armed, 1_000_000 + 7_000, wait, 5), { open: false, reason: "Sperrzeit nach letzter Öffnung" });
});

test("Sperrzeit", () => {
  assert.equal(cooldownLeft(undefined, 10, 300_000), 0);
  assert.equal(cooldownLeft(0, 10, 300_000), 0);
  assert.equal(cooldownLeft(1_000, 1_000 + 299_000, 300_000), 1_000);
  assert.equal(cooldownLeft(1_000, 1_000 + 300_000, 300_000), 0);
});
