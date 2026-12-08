import { test } from "node:test";
import assert from "node:assert/strict";
import { planAppAccountDelete } from "./rider-account-delete";
import { APP_ACCOUNT_DELETE, RIDER_LEGAL, riderHelpUrl, riderLinks } from "./rider-account-text";

const me = { id: 1, familyId: null as number | null, familyAdult: false, customerId: null as number | null, tickets: 0, chips: 0 };

test("planAppAccountDelete: die Zeile verschwindet nur, wenn nichts von der Anlage daran hängt", () => {
  assert.equal(planAppAccountDelete({ me, family: [] }).removeRow, true);
  // Abo, Kundenkonto oder Bändchen: Person bleibt, nur die App-Daten gehen.
  assert.equal(planAppAccountDelete({ me: { ...me, tickets: 1 }, family: [] }).removeRow, false);
  assert.equal(planAppAccountDelete({ me: { ...me, customerId: 7 }, family: [] }).removeRow, false);
  assert.equal(planAppAccountDelete({ me: { ...me, chips: 1 }, family: [] }).removeRow, false);
});

test("planAppAccountDelete: Kinder ohne Zugang gehen nur mit der letzten Erwachsenen", () => {
  const adult = { ...me, familyId: 3, familyAdult: true, tickets: 1 };
  const kid = { id: 2, familyAdult: false, hasLogin: false };
  const teen = { id: 3, familyAdult: false, hasLogin: true };
  const partner = { id: 4, familyAdult: true, hasLogin: true };
  const self = { id: 1, familyAdult: true, hasLogin: true };
  // Letzte Erwachsene: Kinder ohne eigenen Zugang verlieren ihre App-Daten, wer sich selbst anmeldet nicht.
  assert.deepEqual(planAppAccountDelete({ me: adult, family: [self, kid, teen] }).clearChildren, [2]);
  // Bleibt eine weitere Erwachsene, verwaltet sie die Kinder weiter.
  assert.deepEqual(planAppAccountDelete({ me: adult, family: [self, kid, partner] }).clearChildren, []);
  // Ein Kind, das sein eigenes Konto löscht, nimmt niemanden mit.
  assert.deepEqual(planAppAccountDelete({ me: { ...adult, familyAdult: false }, family: [self, kid] }).clearChildren, []);
  // Ohne Familie gibt es niemanden.
  assert.deepEqual(planAppAccountDelete({ me: { ...me, familyAdult: true }, family: [kid] }).clearChildren, []);
});

test("riderHelpUrl: Antwortadresse des Kontos, nie no-reply, sonst die Website", () => {
  const mail = { replyTo: "hilfe@example.com", fromEmail: "no-reply@example.com", websiteUrl: "https://example.com" };
  assert.equal(riderHelpUrl(mail, "Ride Pass"), "mailto:hilfe@example.com?subject=Ride%20Pass");
  assert.equal(riderHelpUrl({ ...mail, replyTo: null, fromEmail: "info@example.com" }, "Beach Pass"), "mailto:info@example.com?subject=Beach%20Pass");
  assert.equal(riderHelpUrl({ ...mail, replyTo: " " }, "Ride Pass"), "https://example.com");
  assert.equal(riderHelpUrl({ ...mail, replyTo: "noreply@example.com" }, "Ride Pass"), "https://example.com");
  // Keine brauchbare Adresse und keine sichere Website: die Website der Anlage.
  assert.equal(riderHelpUrl({ replyTo: null, fromEmail: null, websiteUrl: "javascript:alert(1)" }, "Ride Pass"), "https://www.tuttenbrocksee.com");
  assert.equal(riderHelpUrl(null, "Ride Pass"), "https://www.tuttenbrocksee.com");
  // Nichts, was aus dem Link ausbricht.
  assert.equal(riderHelpUrl({ ...mail, replyTo: "a@b.de?bcc=x@y.de\"><x" }, "Ride Pass"), "https://example.com");
});

test("riderLinks und Texte zum Löschen", () => {
  const links = riderLinks("mailto:hilfe@example.com");
  assert.deepEqual(links.map((l) => l.id), ["help", "privacy", "imprint"]);
  assert.equal(links[0].label, "Hilfe: schreib uns");
  assert.equal(riderLinks("https://example.com")[0].label, "Hilfe und Kontakt");
  assert.equal(RIDER_LEGAL.privacy, "https://www.tuttenbrocksee.com/datenschutz");
  assert.equal(RIDER_LEGAL.imprint, "https://www.tuttenbrocksee.com/impressum");
  // Das Versprechen an den Kunden: Abo und Statistik stehen unter „bleibt“, nie unter „gelöscht“.
  assert.ok(APP_ACCOUNT_DELETE.keeps.some((line) => /Abo/.test(line)));
  assert.ok(APP_ACCOUNT_DELETE.keeps.some((line) => /Starts/.test(line)));
  assert.ok(!APP_ACCOUNT_DELETE.deletes.some((line) => /Abo|Starts|Awards|Gutschein/.test(line)));
});
