import { NextRequest, NextResponse } from "next/server";
import { deleteBlobs, storeLodgingContract } from "@/lib/blob-store";
import { clientIp } from "@/lib/key-signature";
import { isPlausibleSignatureToken } from "@/lib/keying";
import {
  CONTRACT_SUBTITLE,
  CONTRACT_TITLE,
  contractFacts,
  filledContractText,
  landlordLines,
  partyLabel,
  partyLines,
} from "@/lib/lodging-contract-text";
import { guestPdfAvailable, signState, signSubmitSchema } from "@/lib/lodging-signature";
import {
  consentFor,
  contentHash,
  readSnapshot,
  signedContractPdf,
  snapshotGuest,
  snapshotNumber,
} from "@/lib/lodging-signature-server";
import { firstIssue } from "@/lib/lodging-rules";
import { prisma } from "@/lib/prisma";
import { sendPushToAccount } from "@/lib/web-push";

export const dynamic = "force-dynamic";

/**
 * Öffentliche Seite „Mietvertrag unterschreiben“ (/mietvertrag/<token>).
 *   GET  – Vertrag aus dem eingefrorenen Stand; das erste Laden zählt als „geöffnet“
 *   POST – Unterschrift annehmen, PDF mit Protokoll erzeugen und ablegen
 *
 * Kein Login: der Token ist die Berechtigung. Ausgeliefert wird nur der
 * Snapshot dieses einen Vertrags, nie Daten aus der Übernachtung selbst.
 */

type Ctx = { params: Promise<{ token: string }> };

const notFound = () => NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });

async function load(token: string) {
  if (!isPlausibleSignatureToken(token)) return null;
  return prisma.lodgingSignature.findUnique({
    where: { token },
    select: {
      id: true,
      accountId: true,
      stayId: true,
      snapshot: true,
      contentHash: true,
      expiresAt: true,
      revokedAt: true,
      viewedAt: true,
      signedAt: true,
      signedName: true,
    },
  });
}

export async function GET(_request: NextRequest, { params }: Ctx) {
  const sig = await load((await params).token);
  if (!sig) return notFound();
  const snapshot = readSnapshot(sig.snapshot);
  if (!snapshot) return notFound();
  const now = new Date();
  const state = signState(sig, now);
  const { stay, room, landlord } = snapshot;
  const number = snapshotNumber(snapshot);

  const base = {
    state,
    kind: stay.kind,
    number,
    title: CONTRACT_TITLE[stay.kind],
    landlordName: landlord.name,
    landlordContact: landlord.contact,
    expiresAt: sig.expiresAt.toISOString(),
    signedAt: sig.signedAt?.toISOString() ?? null,
    signedName: sig.signedName,
    pdfAvailable: state === "OPEN" || guestPdfAvailable(sig, now),
  };
  if (state !== "OPEN") return NextResponse.json(base, { headers: { "Cache-Control": "private, no-store" } });

  // Erstes Öffnen festhalten. Link-Vorschauen in Messengern laden nur die
  // Seite, nicht diese Daten.
  if (!sig.viewedAt) {
    await prisma.lodgingSignature.updateMany({ where: { id: sig.id, viewedAt: null }, data: { viewedAt: now } }).catch(() => undefined);
  }

  return NextResponse.json(
    {
      ...base,
      contract: {
        subtitle: CONTRACT_SUBTITLE[stay.kind],
        partyLabel: partyLabel(stay.kind),
        guestName: snapshotGuest(snapshot),
        landlordLines: landlordLines(landlord),
        partyLines: partyLines(stay),
        facts: contractFacts(stay, room, landlord),
        body: filledContractText(stay, room, landlord, { number, printedOn: snapshot.preparedOn }),
        terms: stay.terms?.trim() || null,
        houseRules: landlord.houseRules?.trim() || null,
        landlordSignature: snapshot.landlordSignature,
        consent: consentFor(snapshot),
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const sig = await load((await params).token);
  if (!sig) return notFound();
  const snapshot = readSnapshot(sig.snapshot);
  if (!snapshot) return notFound();
  const signedAt = new Date();
  const state = signState(sig, signedAt);
  if (state === "SIGNED") return NextResponse.json({ error: "Dieser Vertrag ist schon unterschrieben." }, { status: 409 });
  if (state === "REVOKED") {
    return NextResponse.json({ error: "Dieser Link gilt nicht mehr. Du hast einen neuen bekommen oder bekommst ihn gleich." }, { status: 410 });
  }
  if (state === "EXPIRED") return NextResponse.json({ error: "Der Link ist abgelaufen. Bitte frag nach einem neuen." }, { status: 410 });

  const parsed = signSubmitSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });

  // Die Prüfsumme muss zum eingefrorenen Inhalt passen, sonst stimmt etwas mit dem Datensatz nicht.
  const hash = contentHash({
    stay: snapshot.stay,
    room: snapshot.room,
    landlord: snapshot.landlord,
    landlordSignature: snapshot.landlordSignature,
  });
  if (hash !== sig.contentHash) {
    console.error(`[mietvertrag] Prüfsumme passt nicht (Signatur ${sig.id})`);
    return NextResponse.json({ error: "Der Vertrag lässt sich gerade nicht unterschreiben. Bitte frag nach einem neuen Link." }, { status: 409 });
  }

  const ip = clientIp(request.headers);
  const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;
  const { signedName, signatureImage } = parsed.data;
  const pdf = signedContractPdf(snapshot, {
    image: signatureImage,
    name: signedName,
    signedAt: signedAt.toISOString(),
    viewedAt: (sig.viewedAt ?? signedAt).toISOString(),
    expiresAt: sig.expiresAt.toISOString(),
    ip,
    userAgent,
    consent: consentFor(snapshot),
    contentHash: sig.contentHash,
  });
  const stored = await storeLodgingContract(sig.accountId, new Uint8Array(pdf));

  // Bedingt schreiben: Zwei Geräte gleichzeitig, oder der Link wurde gerade
  // ersetzt – dann gewinnt nur der erste Stand.
  const claimed = await prisma.lodgingSignature.updateMany({
    where: { id: sig.id, signedAt: null, revokedAt: null, expiresAt: { gt: signedAt } },
    data: {
      signedAt,
      signedName,
      signatureImage,
      signerIp: ip,
      signerUserAgent: userAgent,
      viewedAt: sig.viewedAt ?? signedAt,
      ...stored,
    },
  });
  if (claimed.count === 0) {
    await deleteBlobs([stored.pdfBlob]);
    return NextResponse.json({ error: "Dieser Link gilt nicht mehr oder ist schon unterschrieben." }, { status: 409 });
  }

  await sendPushToAccount(sig.accountId, {
    title: "Mietvertrag unterschrieben",
    body: `${snapshotGuest(snapshot)} · ${snapshot.room.name} · ${snapshotNumber(snapshot)}`,
    url: "/uebernachtung",
    tag: `lodging-signed-${sig.id}`,
  }).catch(() => undefined);

  return NextResponse.json({ ok: true, signedAt: signedAt.toISOString() });
}
