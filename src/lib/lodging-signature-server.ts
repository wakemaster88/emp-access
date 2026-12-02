import { createHash } from "node:crypto";
import { berlinYmd } from "@/lib/berlin-day";
import { escapeHtml, wrapEmailHtml } from "@/lib/email-templates";
import { buildLodgingContractPdf } from "@/lib/lodging-contract";
import { CONTRACT_TITLE, defaultContractText, partyName } from "@/lib/lodging-contract-text";
import { contractNumber, formatRange, type StayKind, type StayRow } from "@/lib/lodging-rules";
import {
  canonicalJson,
  consentText,
  formatDateTime,
  signState,
  type SignatureContent,
  type SignatureSnapshot,
  type SignatureSummary,
} from "@/lib/lodging-signature";
import type { TenantDb } from "@/lib/prisma";
import { contractRoom, contractStay, loadLandlords, serializeStay, type LandlordContext } from "@/lib/lodging-server";

/**
 * Serverseite von „Mietvertrag per Link unterschreiben“: Inhalt einfrieren,
 * Prüfsumme bilden, Status für die Oberfläche, das unterschriebene PDF und
 * die Mail an den Gast. Regeln ohne Datenbank stehen in lodging-signature.ts.
 */

/** Felder einer Unterschrift, die die Oberfläche braucht. */
export const signatureSelect = {
  id: true,
  token: true,
  createdAt: true,
  createdBy: true,
  expiresAt: true,
  revokedAt: true,
  viewedAt: true,
  signedAt: true,
  signedName: true,
  contentHash: true,
} as const;

export type SignatureRowDb = {
  id: number;
  token: string;
  createdAt: Date;
  createdBy: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  viewedAt: Date | null;
  signedAt: Date | null;
  signedName: string | null;
  contentHash: string;
};

/** Was der Gast unterschreibt, aus den aktuellen Daten. Standardtexte stehen wörtlich drin. */
export function signatureContent(
  row: StayRow,
  room: Parameters<typeof contractRoom>[0],
  landlords: LandlordContext,
): SignatureContent {
  const landlord = landlords.byKind[row.kind];
  return {
    stay: contractStay(row),
    room: contractRoom(room),
    landlord: { ...landlord, contractText: landlord.contractText?.trim() || defaultContractText(row.kind) },
    landlordSignature: landlords.signature,
  };
}

export function contentHash(content: SignatureContent): string {
  return createHash("sha256").update(canonicalJson(content)).digest("hex");
}

export function buildSnapshot(content: SignatureContent, now: Date, preparedBy: string | null): SignatureSnapshot {
  return { version: 1, ...content, preparedOn: berlinYmd(now), preparedAt: now.toISOString(), preparedBy };
}

/** Snapshot aus der Datenbank lesen; null, wenn er nicht passt. */
export function readSnapshot(value: unknown): SignatureSnapshot | null {
  const s = value as Partial<SignatureSnapshot> | null;
  if (!s || s.version !== 1 || !s.stay || !s.room || !s.landlord || typeof s.preparedAt !== "string") return null;
  return s as SignatureSnapshot;
}

export function summarizeSignatures(rows: SignatureRowDb[], currentHash: string | null, now: Date): SignatureSummary[] {
  return [...rows]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((r) => {
      const state = signState(r, now);
      return {
        id: r.id,
        state,
        token: state === "OPEN" ? r.token : null,
        createdAt: r.createdAt.toISOString(),
        createdBy: r.createdBy,
        expiresAt: r.expiresAt.toISOString(),
        viewedAt: r.viewedAt?.toISOString() ?? null,
        signedAt: r.signedAt?.toISOString() ?? null,
        signedName: r.signedName,
        stale: currentHash != null && (state === "OPEN" || state === "SIGNED") && r.contentHash !== currentHash,
      };
    });
}

/** Übernachtung mit ihren Unterschriften für die Oberfläche. */
export function withSignatures(
  row: StayRow,
  room: Parameters<typeof contractRoom>[0],
  landlords: LandlordContext,
  rows: SignatureRowDb[],
  now: Date,
): StayRow {
  if (rows.length === 0) return { ...row, signatures: [] };
  const hash = contentHash(signatureContent(row, room, landlords));
  return { ...row, signatures: summarizeSignatures(rows, hash, now) };
}

/** Eine Übernachtung mit Unterschriften frisch aus der Datenbank, oder null. */
export async function loadStayWithSignatures(db: TenantDb, accountId: number, stayId: number, now = new Date()): Promise<StayRow | null> {
  const stay = await db.lodgingStay.findFirst({
    where: { id: stayId, accountId },
    include: { room: true, signatures: { select: signatureSelect } },
  });
  if (!stay) return null;
  const { room, signatures, ...rest } = stay;
  const landlords = await loadLandlords(db, accountId);
  return withSignatures(serializeStay(rest, room.name), room, landlords, signatures, now);
}

/** Das unterschriebene PDF (oder ohne `tenant` die Vorschau für den Gast). */
export function signedContractPdf(
  snapshot: SignatureSnapshot,
  tenant?: NonNullable<Parameters<typeof buildLodgingContractPdf>[0]["signing"]>["tenant"],
): ArrayBuffer {
  return buildLodgingContractPdf({
    stay: snapshot.stay,
    room: snapshot.room,
    landlord: snapshot.landlord,
    printedOn: snapshot.preparedOn,
    signing: {
      landlordImage: snapshot.landlordSignature,
      preparedAt: snapshot.preparedAt,
      preparedBy: snapshot.preparedBy,
      tenant,
    },
  });
}

export function consentFor(snapshot: SignatureSnapshot): string {
  return consentText(Boolean(snapshot.landlord.houseRules?.trim()));
}

/** Nummer des Vertrags aus dem Snapshot. */
export function snapshotNumber(snapshot: SignatureSnapshot): string {
  return contractNumber(snapshot.stay);
}

/** Mail an den Gast mit dem Link zum Unterschreiben. */
export function signingMail(args: {
  snapshot: SignatureSnapshot;
  url: string;
  expiresAt: Date;
  brandColor?: string | null;
  logoUrl?: string | null;
  websiteUrl?: string | null;
}): { subject: string; html: string; text: string } {
  const { snapshot, url } = args;
  const kind: StayKind = snapshot.stay.kind;
  const title = CONTRACT_TITLE[kind];
  const number = snapshotNumber(snapshot);
  const landlord = snapshot.landlord.name;
  const when = `${snapshot.room.name} (${formatRange(snapshot.stay.startDate, snapshot.stay.endDate)})`;
  const until = formatDateTime(args.expiresAt);
  const subject = `${title} ${number} zum Unterschreiben`;
  const intro = `Hallo ${snapshot.stay.firstName},`;
  const body = `hier ist dein Mietvertrag von ${landlord} für ${when}. Lies ihn in Ruhe durch und unterschreib ihn direkt auf deinem Handy oder Computer.`;
  const note = `Der Link gilt bis ${until}. Danach bekommst du das unterschriebene PDF zum Speichern.`;
  const innerHtml = `
    <p style="margin:0 0 14px">${escapeHtml(intro)}</p>
    <p style="margin:0 0 14px">${escapeHtml(body)}</p>
    <p style="margin:22px 0;text-align:center"><a href="${escapeHtml(url)}" style="display:inline-block;background:${escapeHtml(args.brandColor || "#236770")};color:#ffffff;text-decoration:none;font-weight:600;padding:13px 22px;border-radius:10px">Vertrag ansehen und unterschreiben</a></p>
    <p style="margin:0 0 14px;color:#55534e;font-size:14px">${escapeHtml(note)}</p>
    <p style="margin:18px 0 0;color:#85827c;font-size:12.5px;word-break:break-all">Klappt die Taste nicht? Diesen Link öffnen:<br><a href="${escapeHtml(url)}" style="color:#236770">${escapeHtml(url)}</a></p>`;
  const html = wrapEmailHtml({
    innerHtml,
    accountName: landlord,
    brandColor: args.brandColor,
    logoUrl: args.logoUrl,
    websiteUrl: args.websiteUrl,
    preheader: `${title} ${number}: bitte lesen und unterschreiben.`,
  });
  const text = [intro, "", body, "", url, "", note].join("\n");
  return { subject, html, text };
}

/** Kurzer Name für Push und Protokoll. */
export function snapshotGuest(snapshot: SignatureSnapshot): string {
  return partyName(snapshot.stay);
}
