import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDeliveryGatePush, deliveryGateActorLabel, parseDeliveryGateReport } from "./delivery-gate";
import { parseDeliveryBrands, serializeDeliveryBrands, deliveryBrandLabel } from "./delivery-brands";

const ok = {
  cameraId: 9,
  doorbirdId: 11,
  brand: "dhl",
  plate: "XX-AB 123",
  evidence: "plate",
  trigger: "klingel",
  ok: true,
  push: true,
};

test("Meldung des Hubs prüfen", () => {
  const parsed = parseDeliveryGateReport(ok);
  assert.ok("report" in parsed);
  if (!("report" in parsed)) return;
  const r = parsed.report;
  assert.equal(r.brand, "DHL");
  assert.equal(r.trigger, "klingel");
  assert.equal(r.evidence, "plate");
  assert.equal(r.error, null);
  assert.equal(r.push, true);
  assert.ok("problem" in parseDeliveryGateReport(null));
  assert.ok("problem" in parseDeliveryGateReport({ ...ok, cameraId: "x" }));
  assert.ok("problem" in parseDeliveryGateReport({ ...ok, doorbirdId: 0 }));
  assert.ok("problem" in parseDeliveryGateReport({ ...ok, brand: "D" }));
  assert.ok("problem" in parseDeliveryGateReport({ ...ok, ok: "ja" }));
  const fail = parseDeliveryGateReport({ ...ok, ok: false, error: "x".repeat(300), trigger: "?", evidence: "?" });
  assert.ok("report" in fail);
  if ("report" in fail) {
    assert.equal(fail.report.error?.length, 200);
    assert.equal(fail.report.trigger, "sofort");
    assert.equal(fail.report.evidence, "text");
  }
});

test("Protokoll-Kennung und Push", () => {
  const parsed = parseDeliveryGateReport(ok);
  if (!("report" in parsed)) throw new Error(parsed.problem);
  const r = parsed.report;
  assert.equal(deliveryGateActorLabel(r), "DHL · XX-AB 123 · am Kennzeichen, beim Klingeln");
  const push = buildDeliveryGatePush(r, { name: "Kamera Eingang" }, { id: 11, name: "DoorBird Eingang" });
  assert.equal(push.title, "DHL / Deutsche Post: Tor geöffnet");
  // Gleicher Tag wie „Es hat geklingelt“: ersetzt diese Meldung.
  assert.equal(push.tag, "doorbell-11");
  assert.equal(push.requireInteraction, undefined);
  const bad = buildDeliveryGatePush({ ...r, ok: false }, { name: "Kamera Eingang" }, { id: 11, name: "DoorBird Eingang" });
  assert.match(bad.title, /fehlgeschlagen/);
  assert.equal(bad.requireInteraction, true);
});

test("Marken-Auswahl speichern und lesen", () => {
  assert.equal(serializeDeliveryBrands(["DHL"]), "DHL");
  assert.equal(serializeDeliveryBrands(["ups", "DHL", "DHL"]), "DHL,UPS");
  assert.equal(serializeDeliveryBrands("gls,dpd"), "GLS,DPD");
  assert.equal(serializeDeliveryBrands(["DHL", "UPS", "GLS", "DPD", "HERMES", "AMAZON"]), null);
  assert.equal(serializeDeliveryBrands(null), null);
  assert.equal(serializeDeliveryBrands([]), "invalid");
  assert.equal(serializeDeliveryBrands(["FEDEX"]), "invalid");
  assert.equal(serializeDeliveryBrands(5), "invalid");
  assert.deepEqual(parseDeliveryBrands("DHL"), ["DHL"]);
  assert.equal(parseDeliveryBrands(null).length, 6);
  assert.equal(parseDeliveryBrands("FEDEX").length, 6);
  assert.equal(deliveryBrandLabel("dhl"), "DHL / Deutsche Post");
  assert.equal(deliveryBrandLabel("XYZ"), "XYZ");
});
