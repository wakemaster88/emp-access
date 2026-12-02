import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalJson,
  consentText,
  currentSignature,
  formatDateTime,
  guestPdfAvailable,
  signState,
  signSubmitSchema,
  signatureBadge,
  type SignatureSummary,
} from "./lodging-signature";

const now = new Date("2026-12-02T12:00:00Z");

test("Status: unterschrieben vor zurückgezogen vor abgelaufen", () => {
  const base = { signedAt: null, revokedAt: null, expiresAt: "2026-12-10T00:00:00Z" };
  assert.equal(signState(base, now), "OPEN");
  assert.equal(signState({ ...base, expiresAt: "2026-12-01T00:00:00Z" }, now), "EXPIRED");
  assert.equal(signState({ ...base, revokedAt: "2026-12-02T08:00:00Z" }, now), "REVOKED");
  assert.equal(signState({ ...base, signedAt: "2026-12-02T09:00:00Z", expiresAt: "2026-12-01T00:00:00Z" }, now), "SIGNED");
});

test("Gast lädt das PDF bis 30 Tage nach der Unterschrift, mindestens bis Linkende", () => {
  assert.equal(guestPdfAvailable({ signedAt: null, expiresAt: "2026-12-10T00:00:00Z" }, now), false);
  const signed = { signedAt: "2026-11-01T12:00:00Z", expiresAt: "2026-11-10T00:00:00Z" };
  assert.equal(guestPdfAvailable(signed, new Date("2026-12-01T11:00:00Z")), true);
  assert.equal(guestPdfAvailable(signed, new Date("2026-12-01T13:00:00Z")), false);
});

test("Prüfsummen-JSON hängt nicht an der Reihenfolge der Schlüssel", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [1, { y: 2, x: null }], c: "ü" } }), canonicalJson({ a: { c: "ü", d: [1, { x: null, y: 2 }] }, b: 1 }));
  assert.notEqual(canonicalJson({ a: 1 }), canonicalJson({ a: 2 }));
  assert.equal(canonicalJson({ a: undefined, b: 1 }), '{"b":1}');
});

const sum = (id: number, state: SignatureSummary["state"]): SignatureSummary => ({
  id,
  state,
  token: state === "OPEN" ? "t" : null,
  createdAt: "",
  createdBy: null,
  expiresAt: "",
  viewedAt: null,
  signedAt: state === "SIGNED" ? "2026-12-02T10:00:00Z" : null,
  signedName: null,
  stale: false,
});

test("Oben steht ein offener Link, sonst die letzte Unterschrift", () => {
  assert.equal(currentSignature([sum(3, "REVOKED"), sum(2, "SIGNED"), sum(1, "SIGNED")])?.id, 2);
  assert.equal(currentSignature([sum(3, "SIGNED"), sum(2, "OPEN")])?.id, 2);
  assert.equal(currentSignature([sum(1, "REVOKED")]), null);
  assert.deepEqual(signatureBadge([sum(1, "OPEN")]), { label: "Zur Unterschrift", tone: "warning" });
  assert.deepEqual(signatureBadge([sum(1, "SIGNED")]), { label: "Unterschrieben", tone: "success" });
  assert.equal(signatureBadge([sum(1, "EXPIRED")]), null);
});

test("Unterschrift: Name, PNG und Bestätigung sind Pflicht", () => {
  const png = "data:image/png;base64,iVBORw0KGgo=";
  assert.equal(signSubmitSchema.safeParse({ signedName: " Erika Muster ", signatureImage: png, accepted: true }).data?.signedName, "Erika Muster");
  assert.equal(signSubmitSchema.safeParse({ signedName: "Er", signatureImage: png, accepted: true }).success, false);
  assert.equal(signSubmitSchema.safeParse({ signedName: "Erika", signatureImage: "data:image/svg+xml;base64,PHN2Zz4=", accepted: true }).success, false);
  assert.equal(signSubmitSchema.safeParse({ signedName: "Erika", signatureImage: `${png}"<script>`, accepted: true }).success, false);
  assert.equal(signSubmitSchema.safeParse({ signedName: "Erika", signatureImage: png, accepted: false }).success, false);
});

test("Texte für Protokoll und Anzeige", () => {
  assert.match(consentText(true), /Hausordnung/);
  assert.doesNotMatch(consentText(false), /Hausordnung/);
  assert.equal(formatDateTime("2026-12-02T10:58:00Z"), "02.12.2026, 11:58 Uhr");
});
