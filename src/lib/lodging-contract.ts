import { jsPDF } from "jspdf";
import { contractNumber, formatYmd } from "./lodging-rules";
import { formatDateTime } from "./lodging-signature";
import {
  CONTRACT_SUBTITLE,
  CONTRACT_TITLE,
  contractFacts,
  filledContractText,
  landlordLines,
  partyLabel,
  partyLines,
  type ContractLandlord,
  type ContractRoom,
  type ContractStay,
} from "./lodging-contract-text";

/**
 * Mietvertrag einer Übernachtung als A4-PDF zum Drucken und Unterschreiben:
 * Kopf mit Vertragsnummer, Vermieter und Gast bzw. Mieter nebeneinander, die
 * Vertragsdaten als Tabelle, danach der Vertragstext (eigener Text aus den
 * Einstellungen oder der Standardtext), besondere Vereinbarungen,
 * Unterschriftenfelder und als Anlage die Hausordnung.
 *
 * Graustufen statt Farbe: druckt sauber auf jedem Drucker.
 */

export interface LodgingContractInput {
  stay: ContractStay;
  room: ContractRoom;
  landlord: ContractLandlord;
  /** Druckdatum "YYYY-MM-DD" (Europe/Berlin). */
  printedOn: string;
  /** Musterausdruck aus den Einstellungen: Hinweis im Kopf. */
  sample?: boolean;
  /** Vertrag zum Unterschreiben per Link: Unterschriften als Bild, Protokoll als letzte Seite. */
  signing?: ContractSigning;
}

export interface ContractSigning {
  /** Unterschrift des Vermieters (PNG-Data-URL) oder null. */
  landlordImage: string | null;
  preparedAt: string;
  preparedBy: string | null;
  /** Fehlt, solange der Gast noch nicht unterschrieben hat. */
  tenant?: {
    image: string;
    name: string;
    signedAt: string;
    viewedAt: string | null;
    expiresAt: string;
    ip: string | null;
    userAgent: string | null;
    consent: string;
    contentHash: string;
  };
}

const PAGE_W = 210;
const PAGE_H = 297;
const M = 20;
const RIGHT = PAGE_W - M;
const CONTENT_W = RIGHT - M;
const BOTTOM = PAGE_H - 22;
const FOOTER_Y = PAGE_H - 12;

const INK = 20;
const MUTED = 105;
const LINE = 200;

/** Standardschrift kennt keine typografischen Sonderzeichen außerhalb von WinAnsi. */
function pdfSafe(s: string): string {
  return s
    .replace(/[\u2009\u202f\u00a0]/g, " ")
    .replace(/\u2192/g, "->")
    .replace(/[\u2010\u2011]/g, "-");
}

export function lodgingContractFileName(stay: { id: number; kind: ContractStay["kind"]; startDate: string; lastName: string }): string {
  const umlaut: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };
  const name = stay.lastName
    .replace(/[äöüÄÖÜß]/g, (c) => umlaut[c])
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `mietvertrag-${contractNumber(stay).toLowerCase()}${name ? `-${name}` : ""}.pdf`;
}

export function buildLodgingContractPdf(input: LodgingContractInput): ArrayBuffer {
  const { stay, room, landlord } = input;
  const number = contractNumber(stay);
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  let y = M;

  const ink = (gray: number) => pdf.setTextColor(gray, gray, gray);
  const font = (style: "normal" | "bold", size: number) => {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
  };
  const ensure = (needed: number) => {
    if (y + needed <= BOTTOM) return;
    pdf.addPage();
    y = M;
  };
  const rule = () => {
    pdf.setDrawColor(LINE, LINE, LINE);
    pdf.setLineWidth(0.2);
    pdf.line(M, y, RIGHT, y);
  };
  const lines = (text: string, width: number): string[] => pdf.splitTextToSize(pdfSafe(text), width) as string[];

  /** Absatz mit Umbruch über Seiten hinweg. */
  const paragraph = (text: string, opts: { size?: number; lh?: number; style?: "normal" | "bold"; gray?: number } = {}) => {
    const size = opts.size ?? 9.5;
    const lh = opts.lh ?? 4.4;
    font(opts.style ?? "normal", size);
    ink(opts.gray ?? INK);
    for (const line of lines(text, CONTENT_W)) {
      ensure(lh);
      pdf.text(line, M, y);
      y += lh;
    }
  };

  const heading = (text: string, size = 10.5) => {
    ensure(14);
    y += 2.5;
    font("bold", size);
    ink(INK);
    for (const line of lines(text, CONTENT_W)) {
      pdf.text(line, M, y);
      y += 5;
    }
    y += 0.5;
  };

  // ── Kopf ──
  font("normal", 9);
  ink(MUTED);
  pdf.text(pdfSafe(landlord.name), M, y);
  pdf.text(`Vertrag Nr. ${number}`, RIGHT, y, { align: "right" });
  y += 9;
  font("bold", 17);
  ink(INK);
  pdf.text(pdfSafe(CONTRACT_TITLE[stay.kind]), M, y);
  y += 6;
  font("normal", 10);
  ink(MUTED);
  pdf.text(pdfSafe(CONTRACT_SUBTITLE[stay.kind]), M, y);
  if (input.sample) {
    font("bold", 9);
    pdf.text("MUSTER", RIGHT, y, { align: "right" });
  }
  y += 5;
  rule();
  y += 7;

  // ── Vertragsparteien nebeneinander ──
  const colW = (CONTENT_W - 8) / 2;
  const partyBlock = (x: number, title: string, rows: string[]): number => {
    let yy = y;
    font("normal", 8);
    ink(MUTED);
    pdf.text(title.toUpperCase(), x, yy);
    yy += 5;
    rows.forEach((row, i) => {
      font(i === 0 ? "bold" : "normal", i === 0 ? 10.5 : 9.5);
      ink(INK);
      for (const l of lines(row, colW)) {
        pdf.text(l, x, yy);
        yy += i === 0 ? 5 : 4.3;
      }
    });
    return yy;
  };
  const leftEnd = partyBlock(M, "Vermieter", landlordLines(landlord));
  const rightEnd = partyBlock(M + colW + 8, partyLabel(stay.kind), partyLines(stay));
  y = Math.max(leftEnd, rightEnd) + 3;
  font("normal", 9);
  ink(MUTED);
  pdf.text(pdfSafe(`Vermieter und ${partyLabel(stay.kind)} schließen folgenden Vertrag.`), M, y);
  y += 6;

  // ── Vertragsdaten ──
  heading("Vertragsdaten");
  const labelW = 46;
  const valueW = CONTENT_W - labelW;
  for (const fact of contractFacts(stay, room, landlord)) {
    font(fact.strong ? "bold" : "normal", 9.5);
    const valueLines = lines(fact.value, valueW);
    const h = Math.max(1, valueLines.length) * 4.4 + 2.2;
    ensure(h);
    pdf.setDrawColor(LINE, LINE, LINE);
    pdf.setLineWidth(0.15);
    pdf.line(M, y - 3.6, RIGHT, y - 3.6);
    font("normal", 9);
    ink(MUTED);
    pdf.text(pdfSafe(fact.label), M, y);
    font(fact.strong ? "bold" : "normal", 9.5);
    ink(INK);
    valueLines.forEach((l, i) => pdf.text(l, M + labelW, y + i * 4.4));
    y += h;
  }
  pdf.setDrawColor(LINE, LINE, LINE);
  pdf.line(M, y - 3.6, RIGHT, y - 3.6);
  y += 2;

  // ── Vertragstext ──
  const body = filledContractText(stay, room, landlord, { number, printedOn: input.printedOn });
  const blocks = body.split(/\r?\n/);
  for (const raw of blocks) {
    const line = raw.trim();
    if (!line) {
      y += 1.6;
      continue;
    }
    if (line.startsWith("§")) {
      heading(line, 10);
      continue;
    }
    paragraph(line);
  }

  if (stay.terms?.trim()) {
    heading("Besondere Vereinbarungen");
    for (const raw of stay.terms.trim().split(/\r?\n/)) {
      if (raw.trim()) paragraph(raw.trim());
      else y += 1.6;
    }
  }

  // ── Unterschriften ──
  const sigW = (CONTENT_W - 12) / 2;
  const guestName = `${stay.firstName} ${stay.lastName}`;
  /** Bild in ein Feld einpassen, unten bündig, Seitenverhältnis bleibt. */
  const drawImage = (image: string | null | undefined, x: number, bottom: number, maxW: number, maxH: number) => {
    if (!image) return;
    try {
      const props = pdf.getImageProperties(image);
      const scale = Math.min(maxW / props.width, maxH / props.height);
      const w = props.width * scale;
      const h = props.height * scale;
      pdf.addImage(image, "PNG", x, bottom - h, w, h);
    } catch {
      // Ein kaputtes Bild darf den Vertrag nicht verhindern.
    }
  };
  const signing = input.signing;
  if (!signing) {
    ensure(44);
    y += 12;
    const signature = (x: number, label: string, name: string) => {
      pdf.setDrawColor(120, 120, 120);
      pdf.setLineWidth(0.25);
      pdf.line(x, y, x + sigW, y);
      font("normal", 8.5);
      ink(MUTED);
      pdf.text("Ort, Datum", x, y + 4);
      pdf.line(x, y + 20, x + sigW, y + 20);
      pdf.text(pdfSafe(`${label}: ${name}`), x, y + 24);
    };
    signature(M, "Vermieter", landlord.name);
    signature(M + sigW + 12, partyLabel(stay.kind), guestName);
    y += 30;
  } else {
    ensure(46);
    y += 8;
    const lineY = y + 22;
    const signature = (x: number, label: string, name: string, image: string | null | undefined, notes: string[]) => {
      drawImage(image, x, lineY - 1, sigW, 20);
      pdf.setDrawColor(120, 120, 120);
      pdf.setLineWidth(0.25);
      pdf.line(x, lineY, x + sigW, lineY);
      font("normal", 8.5);
      ink(INK);
      pdf.text(pdfSafe(`${label}: ${name}`), x, lineY + 4.5);
      ink(MUTED);
      notes.forEach((n, i) => pdf.text(pdfSafe(n), x, lineY + 8.8 + i * 4));
    };
    signature(M, "Vermieter", landlord.name, signing.landlordImage, [
      `Zur Unterschrift bereitgestellt am ${formatDateTime(signing.preparedAt)}`,
    ]);
    const t = signing.tenant;
    signature(
      M + sigW + 12,
      partyLabel(stay.kind),
      t ? t.name : guestName,
      t?.image,
      t ? [`Elektronisch unterschrieben am ${formatDateTime(t.signedAt)}`, "Nachweis: Unterschriftsprotokoll, letzte Seite"] : ["Unterschrift folgt elektronisch per Link"],
    );
    y = lineY + 18;
  }

  // ── Anlage Hausordnung ──
  if (landlord.houseRules?.trim()) {
    pdf.addPage();
    y = M;
    font("bold", 14);
    ink(INK);
    pdf.text("Anlage: Hausordnung", M, y);
    y += 8;
    for (const raw of landlord.houseRules.trim().split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) {
        y += 1.6;
        continue;
      }
      if (line.startsWith("§")) heading(line, 10);
      else paragraph(line);
    }
  }

  // ── Unterschriftsprotokoll ──
  if (signing?.tenant) {
    const t = signing.tenant;
    pdf.addPage();
    y = M;
    font("bold", 14);
    ink(INK);
    pdf.text("Unterschriftsprotokoll", M, y);
    y += 6;
    paragraph(
      "Der Vertrag wurde elektronisch über einen persönlichen Link unterschrieben (einfache elektronische Signatur). " +
        "Der Vertragsinhalt wurde beim Erzeugen des Links festgeschrieben. Die Prüfsumme belegt, dass der unterschriebene Inhalt diesem Stand entspricht.",
      { gray: MUTED, size: 9 },
    );
    y += 3;
    const rows: [string, string][] = [
      ["Vertrag", `${CONTRACT_TITLE[stay.kind]} Nr. ${number}`],
      [partyLabel(stay.kind), guestName],
      ["Bereitgestellt", `${formatDateTime(signing.preparedAt)}${signing.preparedBy ? ` von ${signing.preparedBy}` : ""}`],
      ["Link gültig bis", formatDateTime(t.expiresAt)],
      ["Geöffnet", t.viewedAt ? formatDateTime(t.viewedAt) : "–"],
      ["Unterschrieben", formatDateTime(t.signedAt)],
      ["Name beim Unterschreiben", t.name],
      ["Bestätigt", `„${t.consent}“`],
      ["IP-Adresse", t.ip ?? "–"],
      ["Gerät", t.userAgent ?? "–"],
      ["Prüfsumme (SHA-256)", t.contentHash],
    ];
    const labelW2 = 50;
    for (const [label, value] of rows) {
      font("normal", 9.5);
      const valueLines = lines(value, CONTENT_W - labelW2);
      const h = Math.max(1, valueLines.length) * 4.4 + 2.2;
      ensure(h);
      pdf.setDrawColor(LINE, LINE, LINE);
      pdf.setLineWidth(0.15);
      pdf.line(M, y - 3.6, RIGHT, y - 3.6);
      font("normal", 9);
      ink(MUTED);
      pdf.text(pdfSafe(label), M, y);
      font("normal", 9.5);
      ink(INK);
      valueLines.forEach((l, i) => pdf.text(l, M + labelW2, y + i * 4.4));
      y += h;
    }
    pdf.setDrawColor(LINE, LINE, LINE);
    pdf.line(M, y - 3.6, RIGHT, y - 3.6);
    ensure(30);
    y += 4;
    font("normal", 9);
    ink(MUTED);
    pdf.text("Unterschrift", M, y);
    drawImage(t.image, M + labelW2, y + 20, 70, 22);
    y += 24;
  }

  // ── Fußzeile auf jeder Seite ──
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    font("normal", 8);
    ink(MUTED);
    pdf.text(pdfSafe(`${CONTRACT_TITLE[stay.kind]} · Nr. ${number} · Stand ${formatYmd(input.printedOn)}`), M, FOOTER_Y);
    pdf.text(`Seite ${i} von ${pages}`, RIGHT, FOOTER_Y, { align: "right" });
  }

  return pdf.output("arraybuffer");
}
