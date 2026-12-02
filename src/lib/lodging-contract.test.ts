import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLodgingContractPdf, lodgingContractFileName } from "./lodging-contract";
import {
  CONTRACT_PLACEHOLDERS,
  DEFAULT_LONG_CONTRACT_TEXT,
  DEFAULT_SHORT_CONTRACT_TEXT,
  contractFacts,
  contractValues,
  fillPlaceholders,
  type ContractLandlord,
  type ContractRoom,
  type ContractStay,
} from "./lodging-contract-text";

const landlord: ContractLandlord = {
  name: "Muster GmbH",
  address: "Seestraße 1\n12345 Musterstadt",
  representative: null,
  contact: null,
  bankAccount: "Muster GmbH\nIBAN DE00 0000",
  checkInTime: null,
  checkOutTime: "10:30",
  contractText: null,
  houseRules: null,
};
const room: ContractRoom = { name: "Zimmer 1", address: null, equipment: "Bett, Schrank", beds: 2, sizeSqm: 18.5 };
const stay: ContractStay = {
  id: 3,
  kind: "SHORT",
  firstName: "Erika",
  lastName: "Müßig",
  birthDate: null,
  street: null,
  zip: null,
  city: null,
  country: null,
  email: null,
  phone: null,
  persons: 2,
  startDate: "2026-12-03",
  endDate: "2026-12-05",
  nightlyPriceCents: 4500,
  cleaningFeeCents: 2000,
  monthlyRentCents: null,
  utilitiesCents: null,
  depositCents: null,
  terms: "Frühstück inklusive",
};

test("Platzhalter: bekannte werden ersetzt, unbekannte bleiben stehen", () => {
  const v = contractValues(stay, room, landlord, { number: "E-2026-0003", printedOn: "2026-12-02" });
  assert.equal(fillPlaceholders("{Gast} reist bis {Abreisezeit} Uhr ab, {Unbekannt}", v), "Erika Müßig reist bis 10:30 Uhr ab, {Unbekannt}");
  assert.equal(v.Anreisezeit, "15:00");
  assert.equal(v.Gesamtpreis, "110,00 €");
  assert.equal(v.Kaution, "keine");
  assert.equal(v.Bankverbindung, "Muster GmbH, IBAN DE00 0000");
});

test("Standardtexte nutzen nur bekannte Platzhalter", () => {
  const known = new Set(CONTRACT_PLACEHOLDERS.map((p) => p.key));
  for (const text of [DEFAULT_SHORT_CONTRACT_TEXT, DEFAULT_LONG_CONTRACT_TEXT]) {
    for (const m of text.matchAll(/\{([^{}]+)\}/g)) assert.ok(known.has(m[1]), `unbekannter Platzhalter {${m[1]}}`);
  }
});

test("Vertragsdaten: Einzel mit Gesamtpreis, Dauer unbefristet mit Gesamtmiete", () => {
  const s = contractFacts(stay, room, landlord);
  assert.ok(s.some((f) => f.label === "Gesamtpreis" && f.value === "110,00 €" && f.strong));
  assert.ok(s.some((f) => f.label === "Lage" && f.value === "Seestraße 1, 12345 Musterstadt"));
  const l = contractFacts({ ...stay, kind: "LONG", endDate: null, monthlyRentCents: 39000, utilitiesCents: 9000 }, room, landlord);
  assert.ok(l.some((f) => f.label === "Mietende" && f.value === "unbefristet"));
  assert.ok(l.some((f) => f.label === "Gesamtmiete" && f.value === "480,00 € je Monat"));
});

test("PDF entsteht für beide Arten, mit Hausordnung als zweite Seite", () => {
  const a = buildLodgingContractPdf({ stay, room, landlord, printedOn: "2026-12-02" });
  assert.ok(a.byteLength > 2000);
  assert.equal(Buffer.from(a).subarray(0, 5).toString(), "%PDF-");
  const b = buildLodgingContractPdf({
    stay: { ...stay, kind: "LONG", endDate: null, monthlyRentCents: 39000, utilitiesCents: 9000 },
    room,
    landlord: { ...landlord, houseRules: "Nachtruhe ab 22 Uhr." },
    printedOn: "2026-12-02",
  });
  assert.ok(/\/Count 3\b/.test(Buffer.from(b).toString("latin1")), "drei Seiten erwartet");
});

test("Dateiname ohne Umlaute", () => {
  assert.equal(lodgingContractFileName(stay), "mietvertrag-e-2026-0003-muessig.pdf");
});

// 4×2-PNG (Graustufen) als Unterschrift.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAAAAABawyK/AAAAEElEQVR4nGNg+P//Pwj/BwAe6wb6HfuhiwAAAABJRU5ErkJggg==";

test("Unterschrieben per Link: Bilder und Protokoll als eigene Seite", () => {
  const preview = buildLodgingContractPdf({
    stay,
    room,
    landlord,
    printedOn: "2026-12-02",
    signing: { landlordImage: PNG, preparedAt: "2026-12-02T10:40:00Z", preparedBy: "Aaron" },
  });
  const signed = buildLodgingContractPdf({
    stay,
    room,
    landlord,
    printedOn: "2026-12-02",
    signing: {
      landlordImage: PNG,
      preparedAt: "2026-12-02T10:40:00Z",
      preparedBy: "Aaron",
      tenant: {
        image: PNG,
        name: "Erika Müßig",
        signedAt: "2026-12-02T10:58:00Z",
        viewedAt: "2026-12-02T10:45:00Z",
        expiresAt: "2026-12-16T10:40:00Z",
        ip: "203.0.113.7",
        userAgent: "Testgerät",
        consent: "Ich habe den Mietvertrag gelesen und bin mit ihm einverstanden.",
        contentHash: "a".repeat(64),
      },
    },
  });
  const p = Buffer.from(preview).toString("latin1");
  const s = Buffer.from(signed).toString("latin1");
  const pages = (pdf: string) => Number(/\/Type \/Pages[\s\S]*?\/Count (\d+)/.exec(pdf)?.[1]);
  assert.ok(pages(p) >= 1);
  assert.equal(pages(s), pages(p) + 1, "unterschrieben: Vertrag plus Protokollseite");
  assert.ok(/\/Subtype \/Image/.test(s), "Unterschrift als Bild eingebettet");
});

test("Kaputtes Unterschriftsbild verhindert den Vertrag nicht", () => {
  const pdf = buildLodgingContractPdf({
    stay,
    room,
    landlord,
    printedOn: "2026-12-02",
    signing: { landlordImage: "data:image/png;base64,AAAA", preparedAt: "2026-12-02T10:40:00Z", preparedBy: null },
  });
  assert.equal(Buffer.from(pdf).subarray(0, 5).toString(), "%PDF-");
});
