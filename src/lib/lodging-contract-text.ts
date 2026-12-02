import {
  STAY_PARTY_LABEL,
  formatCents,
  formatYmd,
  longStayMonthly,
  nightsBetween,
  nightsLabel,
  personsLabel,
  shortStayTotal,
  type StayKind,
} from "./lodging-rules";

/**
 * Vertragstexte für Übernachtungen: Standardtexte, Platzhalter und das
 * Befüllen aus den Daten einer Übernachtung. Ohne PDF-Bibliothek, damit die
 * Einstellungsseite (Client) Standardtexte und Platzhalter zeigen kann; das
 * PDF baut src/lib/lodging-contract.ts.
 *
 * Die Standardtexte sind Vorlagen und ersetzen keine Rechtsberatung. Sie
 * verweisen auf die „Vertragsdaten“ (Tabelle oben im Vertrag), damit sie
 * ohne Bedingungen auskommen. Eine Zeile, die mit „§“ beginnt, wird im PDF
 * eine Überschrift.
 */

export const DEFAULT_CHECK_IN = "15:00";
export const DEFAULT_CHECK_OUT = "11:00";

export const CONTRACT_TITLE: Record<StayKind, string> = {
  SHORT: "Mietvertrag Einzelübernachtung",
  LONG: "Mietvertrag Dauerübernachtung",
};

export const CONTRACT_SUBTITLE: Record<StayKind, string> = {
  SHORT: "Beherbergungsvertrag über eine vorübergehende Übernachtung",
  LONG: "Mietvertrag über ein möbliertes Zimmer",
};

export const DEFAULT_SHORT_CONTRACT_TEXT = `§ 1 Vertragsgegenstand
Der Vermieter überlässt dem Gast das in den Vertragsdaten genannte Zimmer mit Einrichtung zur vorübergehenden Übernachtung für den vereinbarten Zeitraum. Das Zimmer dürfen nur die angegebenen Personen nutzen. Eine Nutzung als dauerhafte Wohnung ist nicht vereinbart.

§ 2 Anreise und Abreise
Das Zimmer steht am Anreisetag ab {Anreisezeit} Uhr bereit. Am Abreisetag räumt der Gast das Zimmer bis {Abreisezeit} Uhr und gibt alle Schlüssel zurück. Eine spätere Abreise ist nur nach Absprache möglich und kann berechnet werden.

§ 3 Preis und Zahlung
Der Gesamtpreis ergibt sich aus den Vertragsdaten und enthält die gesetzliche Umsatzsteuer. Er ist spätestens bei Anreise fällig, soweit nichts anderes vereinbart ist. Für Überweisungen gilt: {Bankverbindung}.

§ 4 Kaution
Ist in den Vertragsdaten eine Kaution genannt, hinterlegt der Gast sie bei Anreise. Der Vermieter zahlt sie nach der Abreise und der Prüfung des Zimmers zurück und darf berechtigte Ansprüche aus diesem Vertrag damit verrechnen.

§ 5 Nutzung und Hausordnung
Der Gast behandelt Zimmer und Einrichtung pfleglich. Rauchen und offenes Feuer sind im Zimmer nicht erlaubt, Haustiere nur nach vorheriger Absprache. Von 22 bis 7 Uhr gilt Nachtruhe. Der Gast darf das Zimmer nicht an Dritte weitergeben. Eine beigefügte Hausordnung ist Teil dieses Vertrags.

§ 6 Haftung
Der Gast haftet für Schäden, die er oder seine Mitreisenden schuldhaft verursachen, auch für verlorene Schlüssel. Der Vermieter haftet unbeschränkt bei Vorsatz und grober Fahrlässigkeit sowie für Schäden an Leben, Körper und Gesundheit, im Übrigen nur bei Verletzung wesentlicher Vertragspflichten und begrenzt auf den vorhersehbaren Schaden. Die gesetzliche Haftung für eingebrachte Sachen (§§ 701 ff. BGB) bleibt unberührt.

§ 7 Rücktritt und Nichtanreise
Tritt der Gast vom Vertrag zurück oder reist er nicht an, bleibt er zur Zahlung des vereinbarten Preises verpflichtet. Der Vermieter rechnet ersparte Aufwendungen und Einnahmen aus einer anderweitigen Vermietung des Zimmers an.

§ 8 Meldeschein
Soweit gesetzlich vorgeschrieben, füllt der Gast bei Anreise einen Meldeschein aus.

§ 9 Schlussbestimmungen
Änderungen und Ergänzungen dieses Vertrags bedürfen der Textform. Ist eine Bestimmung unwirksam, bleibt der Vertrag im Übrigen wirksam. Es gilt deutsches Recht.`;

export const DEFAULT_LONG_CONTRACT_TEXT = `§ 1 Mietgegenstand
Der Vermieter vermietet dem Mieter das in den Vertragsdaten genannte möblierte Zimmer zu Wohnzwecken. Die mitvermietete Einrichtung ergibt sich aus der Ausstattung in den Vertragsdaten und dem Übergabeprotokoll. Gemeinschaftsflächen darf der Mieter mitbenutzen, soweit vorhanden.

§ 2 Mietzeit
Das Mietverhältnis beginnt am {Mietbeginn}. {Mietzeit}

§ 3 Miete und Nebenkosten
Miete und Nebenkostenpauschale ergeben sich aus den Vertragsdaten. Mit der Pauschale sind Heizung, Warmwasser, Wasser, Strom, Müllabfuhr und, soweit vorhanden, Internet abgegolten; eine gesonderte Abrechnung erfolgt nicht. Die Gesamtmiete von {Gesamtmiete} ist monatlich im Voraus zu zahlen, spätestens am dritten Werktag eines Monats. Für angefangene Monate wird anteilig nach Tagen gerechnet. Für Überweisungen gilt: {Bankverbindung}.

§ 4 Kaution
Ist in den Vertragsdaten eine Kaution genannt, leistet der Mieter sie zu Beginn des Mietverhältnisses. Er darf sie in drei gleichen monatlichen Teilzahlungen erbringen; die erste ist zu Beginn des Mietverhältnisses fällig. Der Vermieter zahlt die Kaution nach Ende des Mietverhältnisses und Rückgabe des Zimmers zurück, soweit keine Ansprüche aus dem Mietverhältnis offen sind.

§ 5 Kündigung
Die Kündigung bedarf der Schriftform. Bei einem Mietverhältnis auf unbestimmte Zeit gelten die gesetzlichen Kündigungsfristen. Das Recht zur fristlosen Kündigung aus wichtigem Grund bleibt unberührt.

§ 6 Nutzung
Der Mieter behandelt Zimmer und Einrichtung pfleglich und sorgt für ausreichendes Lüften und Heizen. Untervermietung und die dauerhafte Aufnahme weiterer Personen sind nur mit Zustimmung des Vermieters erlaubt. Rauchen ist im Zimmer nicht erlaubt, Haustiere nur nach Absprache. Eine beigefügte Hausordnung ist Teil dieses Vertrags.

§ 7 Schäden und Haftung
Der Mieter meldet Schäden unverzüglich. Er haftet für Schäden, die er oder seine Besucher schuldhaft verursachen, auch für verlorene Schlüssel.

§ 8 Betreten des Zimmers
Der Vermieter darf das Zimmer nach rechtzeitiger Ankündigung zu üblichen Tageszeiten betreten, wenn ein sachlicher Grund besteht, etwa für Reparaturen, zum Ablesen von Zählern oder für Besichtigungen nach einer Kündigung. Bei Gefahr ist das Betreten jederzeit erlaubt.

§ 9 Rückgabe
Bei Ende des Mietverhältnisses gibt der Mieter das Zimmer geräumt, besenrein, mit der vollständigen Einrichtung und allen Schlüsseln zurück.

§ 10 Schlussbestimmungen
Änderungen und Ergänzungen dieses Vertrags bedürfen der Textform. Ist eine Bestimmung unwirksam, bleibt der Vertrag im Übrigen wirksam. Es gilt deutsches Recht.`;

export function defaultContractText(kind: StayKind): string {
  return kind === "SHORT" ? DEFAULT_SHORT_CONTRACT_TEXT : DEFAULT_LONG_CONTRACT_TEXT;
}

/** Platzhalter für eigene Vertragstexte, mit Beispiel für die Einstellungsseite. */
export const CONTRACT_PLACEHOLDERS: { key: string; hint: string; kinds: StayKind[] }[] = [
  { key: "Vermieter", hint: "Name des Vermieters", kinds: ["SHORT", "LONG"] },
  { key: "Gast", hint: "Vor- und Nachname von Gast bzw. Mieter", kinds: ["SHORT", "LONG"] },
  { key: "Zimmer", hint: "Name des Zimmers", kinds: ["SHORT", "LONG"] },
  { key: "Vertragsnummer", hint: "z. B. E-2026-0012", kinds: ["SHORT", "LONG"] },
  { key: "Datum", hint: "Datum des Ausdrucks", kinds: ["SHORT", "LONG"] },
  { key: "Kaution", hint: "Betrag oder „keine“", kinds: ["SHORT", "LONG"] },
  { key: "Bankverbindung", hint: "aus den Einstellungen", kinds: ["SHORT", "LONG"] },
  { key: "Anreise", hint: "Datum der Anreise", kinds: ["SHORT"] },
  { key: "Abreise", hint: "Datum der Abreise", kinds: ["SHORT"] },
  { key: "Anreisezeit", hint: "z. B. 15:00", kinds: ["SHORT"] },
  { key: "Abreisezeit", hint: "z. B. 11:00", kinds: ["SHORT"] },
  { key: "Nächte", hint: "z. B. 2 Nächte", kinds: ["SHORT"] },
  { key: "Personen", hint: "z. B. 2 Personen", kinds: ["SHORT", "LONG"] },
  { key: "Preis je Nacht", hint: "Betrag", kinds: ["SHORT"] },
  { key: "Endreinigung", hint: "Betrag oder „keine“", kinds: ["SHORT"] },
  { key: "Gesamtpreis", hint: "Nächte mal Preis plus Endreinigung", kinds: ["SHORT"] },
  { key: "Mietbeginn", hint: "Datum", kinds: ["LONG"] },
  { key: "Mietende", hint: "Datum oder „unbefristet“", kinds: ["LONG"] },
  { key: "Mietzeit", hint: "Satz: unbefristet oder endet am …", kinds: ["LONG"] },
  { key: "Miete", hint: "Miete je Monat", kinds: ["LONG"] },
  { key: "Nebenkosten", hint: "Pauschale je Monat", kinds: ["LONG"] },
  { key: "Gesamtmiete", hint: "Miete plus Nebenkosten je Monat", kinds: ["LONG"] },
];

/** Ersetzt {Platzhalter}. Unbekannte bleiben stehen, damit Tippfehler auffallen. */
export function fillPlaceholders(text: string, values: Record<string, string>): string {
  return text.replace(/\{([^{}\n]{1,40})\}/g, (match, key: string) => {
    const v = values[key.trim()];
    return v === undefined ? match : v;
  });
}

/** Daten, aus denen ein Vertrag entsteht (Übernachtung, Zimmer, Vermieter). */
export interface ContractStay {
  id: number;
  kind: StayKind;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  street: string | null;
  zip: string | null;
  city: string | null;
  country: string | null;
  email: string | null;
  phone: string | null;
  persons: number;
  startDate: string;
  endDate: string | null;
  nightlyPriceCents: number | null;
  cleaningFeeCents: number | null;
  monthlyRentCents: number | null;
  utilitiesCents: number | null;
  depositCents: number | null;
  terms: string | null;
}

export interface ContractRoom {
  name: string;
  address: string | null;
  equipment: string | null;
  beds: number;
  sizeSqm: number | null;
}

export interface ContractLandlord {
  name: string;
  address: string | null;
  representative: string | null;
  contact: string | null;
  bankAccount: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  contractText: string | null;
  houseRules: string | null;
}

export function partyName(stay: Pick<ContractStay, "firstName" | "lastName">): string {
  return `${stay.firstName} ${stay.lastName}`.trim();
}

/** Bankverbindung einzeilig für den Fließtext. */
function bankInline(bank: string | null): string {
  const v = (bank ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(", ");
  return v || "Bankverbindung laut Rechnung";
}

export function contractValues(
  stay: ContractStay,
  room: ContractRoom,
  landlord: ContractLandlord,
  meta: { number: string; printedOn: string },
): Record<string, string> {
  const nights = stay.endDate ? nightsBetween(stay.startDate, stay.endDate) : 0;
  const total = shortStayTotal({ ...stay });
  const monthly = longStayMonthly({ ...stay });
  return {
    Vermieter: landlord.name,
    Gast: partyName(stay),
    Mieter: partyName(stay),
    Zimmer: room.name,
    Vertragsnummer: meta.number,
    Datum: formatYmd(meta.printedOn),
    Kaution: stay.depositCents ? formatCents(stay.depositCents) : "keine",
    Bankverbindung: bankInline(landlord.bankAccount),
    Anreise: formatYmd(stay.startDate),
    Abreise: formatYmd(stay.endDate),
    Anreisezeit: landlord.checkInTime || DEFAULT_CHECK_IN,
    Abreisezeit: landlord.checkOutTime || DEFAULT_CHECK_OUT,
    "Nächte": nightsLabel(nights),
    Personen: personsLabel(stay.persons),
    "Preis je Nacht": formatCents(stay.nightlyPriceCents),
    Endreinigung: stay.cleaningFeeCents ? formatCents(stay.cleaningFeeCents) : "keine",
    Gesamtpreis: formatCents(total),
    Mietbeginn: formatYmd(stay.startDate),
    Mietende: stay.endDate ? formatYmd(stay.endDate) : "unbefristet",
    Mietzeit: stay.endDate
      ? `Es endet am ${formatYmd(stay.endDate)}, ohne dass es einer Kündigung bedarf.`
      : "Es läuft auf unbestimmte Zeit.",
    Miete: formatCents(stay.monthlyRentCents),
    Nebenkosten: stay.utilitiesCents ? formatCents(stay.utilitiesCents) : "keine",
    Gesamtmiete: formatCents(monthly),
  };
}

/** Zeilen der Tabelle „Vertragsdaten“ (Bezeichnung, Wert, fett). */
export function contractFacts(
  stay: ContractStay,
  room: ContractRoom,
  landlord: ContractLandlord,
): { label: string; value: string; strong?: boolean }[] {
  const v = contractValues(stay, room, landlord, { number: "", printedOn: stay.startDate });
  const location = room.address?.trim() || landlord.address?.trim() || "";
  const roomLine = [
    room.name,
    room.sizeSqm ? `${String(room.sizeSqm).replace(".", ",")} m²` : null,
    room.beds > 1 ? `${room.beds} Schlafplätze` : null,
  ].filter(Boolean).join(" · ");
  const rows: { label: string; value: string; strong?: boolean }[] = [
    { label: "Zimmer", value: roomLine },
  ];
  if (location) rows.push({ label: "Lage", value: location.replace(/\r?\n/g, ", ") });
  if (room.equipment?.trim()) rows.push({ label: "Ausstattung", value: room.equipment.trim() });
  if (stay.kind === "SHORT") {
    rows.push(
      { label: "Anreise", value: `${formatYmd(stay.startDate, { weekday: true })} ab ${v.Anreisezeit} Uhr` },
      { label: "Abreise", value: `${formatYmd(stay.endDate, { weekday: true })} bis ${v.Abreisezeit} Uhr` },
      { label: "Nächte", value: v["Nächte"] },
      { label: "Personen", value: v.Personen },
      { label: "Preis je Nacht", value: v["Preis je Nacht"] },
    );
    if (stay.cleaningFeeCents) rows.push({ label: "Endreinigung", value: v.Endreinigung });
    rows.push({ label: "Gesamtpreis", value: v.Gesamtpreis, strong: true });
  } else {
    rows.push(
      { label: "Mietbeginn", value: formatYmd(stay.startDate, { weekday: true }) },
      { label: "Mietende", value: stay.endDate ? formatYmd(stay.endDate, { weekday: true }) : "unbefristet" },
      { label: "Personen", value: v.Personen },
      { label: "Miete je Monat", value: v.Miete },
      { label: "Nebenkostenpauschale", value: stay.utilitiesCents ? `${v.Nebenkosten} je Monat` : "keine" },
      { label: "Gesamtmiete", value: `${v.Gesamtmiete} je Monat`, strong: true },
    );
  }
  rows.push({ label: "Kaution", value: v.Kaution });
  return rows;
}

/** Anschriftzeilen von Gast bzw. Mieter. */
export function partyLines(stay: ContractStay): string[] {
  const lines = [partyName(stay)];
  if (stay.birthDate) lines.push(`geb. ${formatYmd(stay.birthDate)}`);
  if (stay.street) lines.push(stay.street);
  const place = [stay.zip, stay.city].filter(Boolean).join(" ");
  if (place) lines.push(place);
  if (stay.country && !/^(deutschland|germany|de)$/i.test(stay.country.trim())) lines.push(stay.country);
  if (stay.phone) lines.push(`Tel. ${stay.phone}`);
  if (stay.email) lines.push(stay.email);
  return lines;
}

export function landlordLines(landlord: ContractLandlord): string[] {
  const lines = [landlord.name];
  for (const raw of [landlord.address, landlord.representative, landlord.contact]) {
    for (const l of (raw ?? "").split(/\r?\n/)) if (l.trim()) lines.push(l.trim());
  }
  return lines;
}

export function partyLabel(kind: StayKind): string {
  return STAY_PARTY_LABEL[kind];
}

/** Vertragstext mit ausgefüllten Platzhaltern, wie er im PDF und auf der Unterschriftsseite steht. */
export function filledContractText(
  stay: ContractStay,
  room: ContractRoom,
  landlord: ContractLandlord,
  meta: { number: string; printedOn: string },
): string {
  return fillPlaceholders(landlord.contractText?.trim() || defaultContractText(stay.kind), contractValues(stay, room, landlord, meta));
}
