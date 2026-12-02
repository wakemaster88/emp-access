import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contractNumber,
  findConflicts,
  formatCents,
  formatRange,
  formatYmd,
  nightsBetween,
  occupiedRange,
  occupiesNight,
  parseEuroInput,
  peakPersons,
  shortStayTotal,
  longStayMonthly,
  stayPhase,
  staySchema,
  type OccupyingStay,
} from "./lodging-rules";

const short = (id: number, start: string, end: string, persons = 1): OccupyingStay => ({ id, kind: "SHORT", startDate: start, endDate: end, persons });
const long = (id: number, start: string, end: string | null, persons = 1): OccupyingStay => ({ id, kind: "LONG", startDate: start, endDate: end, persons });

test("Einzel: Abreisetag ist frei, Dauer: Mietende ist belegt", () => {
  assert.deepEqual(occupiedRange(short(1, "2026-12-03", "2026-12-05")), { from: "2026-12-03", to: "2026-12-05" });
  assert.deepEqual(occupiedRange(long(2, "2027-01-01", "2027-03-31")), { from: "2027-01-01", to: "2027-04-01" });
  assert.deepEqual(occupiedRange(long(3, "2027-01-01", null)), { from: "2027-01-01", to: null });
  assert.equal(occupiesNight(short(1, "2026-12-03", "2026-12-05"), "2026-12-05"), false);
  assert.equal(occupiesNight(long(2, "2027-01-01", "2027-03-31"), "2027-03-31"), true);
});

test("Wechsel am selben Tag ist erlaubt, Überschneidung nicht", () => {
  const room = { beds: 2, shared: false };
  const others = [short(1, "2026-12-03", "2026-12-05")];
  assert.deepEqual(findConflicts(short(0, "2026-12-05", "2026-12-07"), room, others), []);
  assert.deepEqual(findConflicts(short(0, "2026-12-01", "2026-12-03"), room, others), []);
  assert.equal(findConflicts(short(0, "2026-12-04", "2026-12-06"), room, others).length, 1);
  // Die eigene Übernachtung beim Bearbeiten zählt nicht.
  assert.deepEqual(findConflicts(short(1, "2026-12-03", "2026-12-06"), room, others), []);
});

test("Unbefristete Dauer blockiert alles danach", () => {
  const room = { beds: 1, shared: false };
  const others = [long(1, "2027-01-01", null)];
  assert.equal(findConflicts(short(0, "2030-06-01", "2030-06-02"), room, others).length, 1);
  assert.deepEqual(findConflicts(short(0, "2026-12-30", "2027-01-01"), room, others), []);
});

test("Mehrbettzimmer zählt Personen zur gleichen Zeit", () => {
  const room = { beds: 3, shared: true };
  // A 1.–5. (1 P.), B 5.–8. (2 P.): nie gleichzeitig, also höchstens 2.
  const others = [short(1, "2026-12-01", "2026-12-05", 1), short(2, "2026-12-05", "2026-12-08", 2)];
  assert.equal(peakPersons({ from: "2026-12-01", to: "2026-12-08" }, others), 2);
  assert.deepEqual(findConflicts(short(0, "2026-12-01", "2026-12-08", 1), room, others), []);
  assert.equal(findConflicts(short(0, "2026-12-06", "2026-12-07", 2), room, others).length, 1);
});

test("Phase: Abreisetag gehört noch zur laufenden Übernachtung", () => {
  const s = { kind: "SHORT" as const, startDate: "2026-12-03", endDate: "2026-12-05" };
  assert.equal(stayPhase(s, "2026-12-02"), "upcoming");
  assert.equal(stayPhase(s, "2026-12-05"), "current");
  assert.equal(stayPhase(s, "2026-12-06"), "past");
  assert.equal(stayPhase({ kind: "LONG", startDate: "2026-01-01", endDate: null }, "2030-01-01"), "current");
});

test("Preise: Nächte mal Preis plus Endreinigung, Monatsmiete plus Pauschale", () => {
  assert.equal(nightsBetween("2026-12-30", "2027-01-02"), 3);
  const base = { startDate: "2026-12-03", endDate: "2026-12-05", nightlyPriceCents: 4500, cleaningFeeCents: 2000, monthlyRentCents: 39000, utilitiesCents: 9000 };
  assert.equal(shortStayTotal({ ...base, kind: "SHORT" }), 11000);
  assert.equal(longStayMonthly({ ...base, kind: "LONG" }), 48000);
  assert.equal(shortStayTotal({ ...base, kind: "SHORT", nightlyPriceCents: null }), null);
});

test("Euro-Eingabe und Anzeige", () => {
  assert.equal(parseEuroInput("45"), 4500);
  assert.equal(parseEuroInput("45,5"), 4550);
  assert.equal(parseEuroInput("1.234,50 €"), 123450);
  assert.equal(parseEuroInput(""), null);
  assert.equal(parseEuroInput("abc"), undefined);
  assert.equal(formatCents(123450), "1.234,50 €");
  assert.equal(formatCents(null), "–");
});

test("Datum und Vertragsnummer", () => {
  assert.equal(formatYmd("2026-12-03", { weekday: true }), "Do, 03.12.2026");
  assert.equal(formatRange("2026-12-03", "2026-12-05"), "03.12.–05.12.2026");
  assert.equal(formatRange("2026-12-30", "2027-01-02"), "30.12.2026–02.01.2027");
  assert.equal(contractNumber({ id: 12, kind: "SHORT", startDate: "2026-12-03" }), "E-2026-0012");
  assert.equal(contractNumber({ id: 7, kind: "LONG", startDate: "2027-01-01" }), "D-2027-0007");
});

test("Eingabeprüfung: Einzel braucht Abreise nach Anreise, Beträge der anderen Art fallen weg", () => {
  const base = { roomId: 1, firstName: "Max", lastName: "Muster", persons: 1, startDate: "2026-12-03" };
  assert.equal(staySchema.safeParse({ ...base, kind: "SHORT", endDate: null }).success, false);
  assert.equal(staySchema.safeParse({ ...base, kind: "SHORT", endDate: "2026-12-03" }).success, false);
  assert.equal(staySchema.safeParse({ ...base, kind: "SHORT", endDate: "2028-12-03" }).success, false);
  const ok = staySchema.parse({ ...base, kind: "SHORT", endDate: "2026-12-04", monthlyRentCents: 39000, email: "Max@Example.ORG" });
  assert.equal(ok.monthlyRentCents, null);
  assert.equal(ok.email, "max@example.org");
  const lng = staySchema.parse({ ...base, kind: "LONG", endDate: null, nightlyPriceCents: 4500 });
  assert.equal(lng.nightlyPriceCents, null);
  assert.equal(lng.status, "CONFIRMED");
  assert.equal(staySchema.safeParse({ ...base, kind: "LONG", endDate: "2026-12-01" }).success, false);
  assert.equal(staySchema.safeParse({ ...base, kind: "SHORT", endDate: "2026-12-04", email: "kein-mail" }).success, false);
});
