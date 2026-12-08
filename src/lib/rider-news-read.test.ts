import { test } from "node:test";
import assert from "node:assert/strict";
import { newsReadValue, parseNewsRead } from "./rider-news-read";

test("parseNewsRead: nur ganze Nummern, ohne Doppelte", () => {
  assert.deepEqual(parseNewsRead(undefined), []);
  assert.deepEqual(parseNewsRead(""), []);
  assert.deepEqual(parseNewsRead("12.15.19"), [12, 15, 19]);
  assert.deepEqual(parseNewsRead("12.x.-3.0.7,5.12.<script>"), [12]);
});

test("newsReadValue: hängt Neues an und behält höchstens 30 Nummern", () => {
  assert.equal(newsReadValue([12, 15], [15, 19]), "12.15.19");
  const many = Array.from({ length: 40 }, (_, i) => i + 1);
  const kept = parseNewsRead(newsReadValue(many, [99]));
  assert.equal(kept.length, 30);
  assert.equal(kept.at(-1), 99);
  assert.equal(kept[0], 12);
});
