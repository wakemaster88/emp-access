import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deliveryOpenNear,
  lastDoorbellAt,
  noteDeliveryOpen,
  noteDoorbell,
  onDoorbell,
  recentDeliveryOpen,
  trackDeliveryOpen,
} from "./doorbell-bus.js";

test("Klingel wird gemerkt und an Empfänger gegeben, ein Fehler stört die anderen nicht", () => {
  const seen: Array<[number, number]> = [];
  onDoorbell(() => {
    throw new Error("kaputt");
  });
  onDoorbell((id, at) => seen.push([id, at]));
  noteDoorbell(101, 5_000);
  assert.equal(lastDoorbellAt(101), 5_000);
  assert.equal(lastDoorbellAt(102), null);
  assert.deepEqual(seen, [[101, 5_000]]);
});

test("Lieferdienst-Öffnung: letzte im Zeitfenster", () => {
  noteDeliveryOpen(201, "DHL", true, 10_000);
  assert.deepEqual(recentDeliveryOpen(201, 60_000, 30_000), { brand: "DHL", ok: true });
  assert.equal(recentDeliveryOpen(201, 60_000, 80_001), null);
  assert.equal(recentDeliveryOpen(202, 60_000, 30_000), null);
});

test("Laufende Öffnung wird abgewartet", async () => {
  let finish: (ok: boolean) => void = () => undefined;
  trackDeliveryOpen(301, "DHL", new Promise<boolean>((res) => (finish = res)));
  const asked = deliveryOpenNear(301, 60_000, 2_000);
  finish(false);
  assert.deepEqual(await asked, { brand: "DHL", ok: false });
  // Danach aus dem gemerkten Ergebnis.
  assert.deepEqual(await deliveryOpenNear(301, 60_000), { brand: "DHL", ok: false });
});

test("Abgelehnte Öffnung zählt als nicht offen", async () => {
  trackDeliveryOpen(401, "UPS", Promise.reject(new Error("Netz")));
  assert.deepEqual(await deliveryOpenNear(401, 60_000, 2_000), { brand: "UPS", ok: false });
});
