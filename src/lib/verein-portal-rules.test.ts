import assert from "node:assert/strict";
import { test } from "node:test";
import {
  billingCsv,
  billingTotals,
  bookingPrice,
  canVereinCancel,
  isDateBookable,
  monthBounds,
  parseEuroToCents,
  portalLimitError,
  portalOpenable,
  portalSlotStates,
} from "./verein-portal-rules";

const NOW = new Date("2026-11-08T10:00:00+01:00");

test("Buchungsfenster: heute bis heute + Vorlauf", () => {
  assert.equal(isDateBookable("2026-11-08", 30, NOW), true);
  assert.equal(isDateBookable("2026-11-07", 30, NOW), false);
  assert.equal(isDateBookable("2026-12-08", 30, NOW), true);
  assert.equal(isDateBookable("2026-12-09", 30, NOW), false);
});

test("Storno nur bis zur Frist vor Beginn", () => {
  assert.equal(canVereinCancel(new Date("2026-11-10T10:00:00+01:00"), 48, NOW), true);
  assert.equal(canVereinCancel(new Date("2026-11-10T09:59:00+01:00"), 48, NOW), false);
  assert.equal(canVereinCancel(new Date("2026-11-08T10:30:00+01:00"), 0, NOW), true);
});

test("Slot-Zustand: eigene Buchung vor belegt, Vergangenes zaehlt nicht als frei", () => {
  const states = portalSlotStates(
    [
      { startTime: "12:00", endTime: "13:00", startIso: "2026-11-08T12:00:00+01:00", available: true },
      { startTime: "09:00", endTime: "10:00", startIso: "2026-11-08T09:00:00+01:00", available: true },
      { startTime: "14:00", endTime: "15:00", startIso: "2026-11-08T14:00:00+01:00", available: false },
      { startTime: "16:00", endTime: "17:00", startIso: "2026-11-08T16:00:00+01:00", available: false },
      { startTime: "18:00", endTime: "19:00", startIso: "2026-11-08T18:00:00+01:00", available: true },
    ],
    { mine: new Set(["16:00"]), blocked: new Set(["18:00"]), now: NOW },
  );
  assert.deepEqual(
    states.map((s) => `${s.startTime}:${s.state}`),
    ["09:00:past", "12:00:free", "14:00:taken", "16:00:mine", "18:00:taken"],
  );
});

test("Euro-Eingabe", () => {
  assert.equal(parseEuroToCents("45"), 4500);
  assert.equal(parseEuroToCents("45,5"), 4550);
  assert.equal(parseEuroToCents("45.05 €"), 4505);
  assert.equal(parseEuroToCents(""), 0);
  assert.equal(parseEuroToCents("abc"), null);
  assert.equal(parseEuroToCents("-3"), null);
});

test("Monatsgrenzen", () => {
  assert.deepEqual(monthBounds("2026-02"), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(monthBounds("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
  assert.equal(monthBounds("2026-13"), null);
});

test("Summen und CSV zaehlen nur gebuchte Slots", () => {
  const rows = [
    { id: 1, vereinName: "WSC; Nord", serviceName: "Bahnmiete A", date: "2026-11-12", slotStart: "18:00", slotEnd: "19:00", priceCents: 12000, status: "BOOKED" as const, bookedBy: "Jan", bookedFor: "Jugend", billedAt: null, invoiceRef: null },
    { id: 2, vereinName: "WSC; Nord", serviceName: "Bahnmiete A", date: "2026-11-13", slotStart: "18:00", slotEnd: "19:00", priceCents: 12000, status: "CANCELED" as const, bookedBy: "Jan", billedAt: null, invoiceRef: null },
    { id: 3, vereinName: "WSC; Nord", serviceName: "Bahnmiete B", date: "2026-11-14", slotStart: "10:00", slotEnd: "11:00", priceCents: 9950, status: "BOOKED" as const, bookedBy: null, billedAt: new Date("2026-11-30T12:00:00Z"), invoiceRef: "R-17" },
    { id: 4, vereinName: "WSC; Nord", serviceName: "Übungslift", date: "2026-11-15", slotStart: "09:00", slotEnd: "10:00", priceCents: 0, status: "BOOKED" as const, bookedBy: "Jan", bookedFor: "Vorstand", inclusive: true, billedAt: null, invoiceRef: null },
  ];
  assert.deepEqual(billingTotals(rows), { openCents: 12000, billedCents: 9950, openCount: 2, billedCount: 1 });
  const csv = billingCsv(rows).replace("﻿", "").trim().split("\r\n");
  assert.equal(csv.length, 4);
  assert.equal(csv[0].split(";")[5], "Art");
  assert.equal(csv[1], '"WSC; Nord";12.11.2026;18:00;19:00;Bahnmiete A;Miete;120,00;Jugend;Jan;;');
  assert.equal(csv[2], '"WSC; Nord";14.11.2026;10:00;11:00;Bahnmiete B;Miete;99,50;;;30.11.2026;R-17');
  assert.equal(csv[3], '"WSC; Nord";15.11.2026;09:00;10:00;Übungslift;Inklusiv;0,00;Vorstand;Jan;;');
});

test("Abrechnungs-CSV sichert freie Texte, der Betrag bleibt eine Zahl", () => {
  const rows = [
    { id: 1, vereinName: "WSC", serviceName: "Bahnmiete A", date: "2026-11-12", slotStart: "18:00", slotEnd: "19:00", priceCents: -1500, status: "BOOKED" as const, bookedBy: "@Jan", bookedFor: "=HYPERLINK(1)", billedAt: null, invoiceRef: "+R-1" },
  ];
  const csv = billingCsv(rows).replace("﻿", "").trim().split("\r\n");
  assert.equal(csv[1], "WSC;12.11.2026;18:00;19:00;Bahnmiete A;Miete;-15,00;'=HYPERLINK(1);'@Jan;;'+R-1");
});

test("Inklusivmiete kostet 0 € und nur, wenn freigeschaltet", () => {
  assert.deepEqual(bookingPrice({ priceCents: 7500, inclusive: true }, false), { ok: true, priceCents: 7500, inclusive: false });
  assert.deepEqual(bookingPrice({ priceCents: 7500, inclusive: true }, undefined), { ok: true, priceCents: 7500, inclusive: false });
  assert.deepEqual(bookingPrice({ priceCents: 7500, inclusive: true }, true), { ok: true, priceCents: 0, inclusive: true });
  assert.equal(bookingPrice({ priceCents: 12500, inclusive: false }, true).ok, false);
});

test("Zugangsfenster mit Vor- und Nachbereitung", async () => {
  const { accessWindow, isInAccessWindow, clampedBerlinHm } = await import("./verein-portal-rules");
  const b = { startDate: new Date("2026-11-10T20:00:00+01:00"), endDate: new Date("2026-11-10T21:00:00+01:00") };
  assert.equal(isInAccessWindow(b, 30, 45, new Date("2026-11-10T19:29:00+01:00")), false);
  assert.equal(isInAccessWindow(b, 30, 45, new Date("2026-11-10T19:30:00+01:00")), true);
  assert.equal(isInAccessWindow(b, 30, 45, new Date("2026-11-10T21:45:00+01:00")), true);
  assert.equal(isInAccessWindow(b, 30, 45, new Date("2026-11-10T21:46:00+01:00")), false);
  const w = accessWindow(b.startDate, b.endDate, 30, 45);
  assert.equal(clampedBerlinHm(w.from, "2026-11-10", "start"), "19:30");
  assert.equal(clampedBerlinHm(w.to, "2026-11-10", "end"), "21:45");
  const late = accessWindow(new Date("2026-11-10T23:00:00+01:00"), new Date("2026-11-10T23:45:00+01:00"), 0, 60);
  assert.equal(clampedBerlinHm(late.to, "2026-11-10", "end"), "23:59");
  const early = accessWindow(new Date("2026-11-10T00:15:00+01:00"), new Date("2026-11-10T01:00:00+01:00"), 30, 0);
  assert.equal(clampedBerlinHm(early.from, "2026-11-10", "start"), "00:00");
});

test("portalLimitError: ohne Grenzen nie eine Meldung (wie bisher)", () => {
  const none = { maxOpenBookings: null, maxInclusivePerMonth: null };
  for (const inclusive of [false, true]) {
    assert.equal(portalLimitError(none, { openBookings: 1000, inclusiveInMonth: 1000 }, { date: "2026-12-05", inclusive }), null);
  }
});

test("portalLimitError: offene Buchungen", () => {
  const limits = { maxOpenBookings: 3, maxInclusivePerMonth: null };
  assert.equal(portalLimitError(limits, { openBookings: 2, inclusiveInMonth: 0 }, { date: "2026-12-05", inclusive: false }), null);
  const msg = portalLimitError(limits, { openBookings: 3, inclusiveInMonth: 0 }, { date: "2026-12-05", inclusive: false });
  assert.match(msg ?? "", /3 offene Buchungen und Anfragen \(höchstens 3\)/);
  const zero = portalLimitError({ maxOpenBookings: 0, maxInclusivePerMonth: null }, { openBookings: 3, inclusiveInMonth: 0 }, { date: "2026-12-05", inclusive: false }) ?? "";
  assert.match(zero, /gerade keine Buchungen und Anfragen möglich/);
  assert.doesNotMatch(zero, /höchstens 0/);
  const one = portalLimitError({ maxOpenBookings: 1, maxInclusivePerMonth: null }, { openBookings: 1, inclusiveInMonth: 0 }, { date: "2026-12-05", inclusive: false }) ?? "";
  assert.match(one, /schon eine offene Buchung oder Anfrage \(höchstens 1\)/);
});

test("portalLimitError: Inklusivmieten je Monat nur bei Inklusivmiete", () => {
  const limits = { maxOpenBookings: null, maxInclusivePerMonth: 2 };
  assert.equal(portalLimitError(limits, { openBookings: 0, inclusiveInMonth: 5 }, { date: "2026-12-05", inclusive: false }), null);
  assert.equal(portalLimitError(limits, { openBookings: 0, inclusiveInMonth: 1 }, { date: "2026-12-05", inclusive: true }), null);
  const msg = portalLimitError(limits, { openBookings: 0, inclusiveInMonth: 2 }, { date: "2026-12-05", inclusive: true });
  assert.match(msg ?? "", /im Dezember schon 2-mal gebucht \(höchstens 2\)/);
  assert.match(portalLimitError(limits, { openBookings: 0, inclusiveInMonth: 2 }, { date: "2027-03-01", inclusive: true }) ?? "", /im März/);
});

test("portalLimitError: Inklusivmiete mit Grenze 0 und Einzahl", () => {
  const zero = portalLimitError({ maxOpenBookings: null, maxInclusivePerMonth: 0 }, { openBookings: 0, inclusiveInMonth: 0 }, { date: "2026-12-05", inclusive: true }) ?? "";
  assert.match(zero, /im Dezember über das Portal nicht buchbar/);
  assert.doesNotMatch(zero, /0-mal/);
  const one = portalLimitError({ maxOpenBookings: null, maxInclusivePerMonth: 1 }, { openBookings: 0, inclusiveInMonth: 1 }, { date: "2026-12-05", inclusive: true }) ?? "";
  assert.match(one, /schon einmal gebucht \(höchstens 1\)/);
});

test("Portal bietet nur Geraete an, die oeffnen koennen: kein Sensor, keine fremden Typen", () => {
  assert.equal(portalOpenable({ type: "LOQED_SMARTLOCK", category: null }), true);
  assert.equal(portalOpenable({ type: "SHELLY", category: "TUER" }), true);
  assert.equal(portalOpenable({ type: "SHELLY", category: null }), true, "ohne Kategorie wie bisher");
  assert.equal(portalOpenable({ type: "SHELLY", category: "SENSOR" }), false, "Tuerkontakt oeffnet nichts");
  assert.equal(portalOpenable({ type: "HUE_LIGHT", category: null }), false);
  assert.equal(portalOpenable({ type: "GARDENA_VALVE", category: "SENSOR" }), false);
});
