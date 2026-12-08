import { test } from "node:test";
import assert from "node:assert/strict";
import { compareVoucherExpiry, voucherExpiresSoon, voucherValidity, vouchersSoonText } from "./rider-format";

test("voucherValidity: Datum bei langer Laufzeit, Countdown kurz vor Ablauf", () => {
  const now = new Date("2026-11-21T12:00:00Z");
  assert.equal(voucherValidity(null, now), "ohne Ablauf");
  assert.match(voucherValidity(new Date("2027-11-21T12:00:00Z"), now), /^bis \d{2}\.\d{2}\.2027$/);
  assert.equal(voucherValidity(new Date("2026-12-01T12:00:00Z"), now), "noch 10 Tage");
});

test("voucherExpiresSoon: ab 14 Tagen vor dem Ablauf, nie ohne Ablauf", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  assert.equal(voucherExpiresSoon(null, now), false);
  assert.equal(voucherExpiresSoon(new Date("2026-12-22T12:00:00Z"), now), true);
  assert.equal(voucherExpiresSoon(new Date("2026-12-23T12:00:00Z"), now), false);
  assert.equal(voucherExpiresSoon(new Date("2026-12-08T18:00:00Z"), now), true);
});

test("compareVoucherExpiry: wer zuerst abläuft, steht vorn; ohne Ablauf am Ende", () => {
  const v = (id: number, day: string | null) => ({ id, expiresAt: day ? new Date(`${day}T12:00:00Z`) : null });
  const list = [v(1, null), v(2, "2027-03-01"), v(3, "2026-12-12"), v(4, null), v(5, "2026-12-20")];
  assert.deepEqual(list.sort(compareVoucherExpiry).map((x) => x.id), [3, 5, 2, 1, 4]);
});

test("vouchersSoonText: Hinweis für die Startseite", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const at = (day: string) => ({ expiresAt: new Date(`${day}T12:00:00Z`) });
  assert.equal(vouchersSoonText([], now), null);
  assert.equal(vouchersSoonText([{ expiresAt: null }, at("2027-03-01")], now), null);
  assert.equal(vouchersSoonText([at("2027-03-01"), at("2026-12-11")], now), "1 Gutschein läuft in 3 Tagen ab");
  assert.equal(vouchersSoonText([at("2026-12-20"), at("2026-12-11"), { expiresAt: null }], now), "2 Gutscheine laufen bald ab, der erste in 3 Tagen");
  assert.equal(vouchersSoonText([at("2026-12-08")], now), "1 Gutschein läuft heute ab");
});
