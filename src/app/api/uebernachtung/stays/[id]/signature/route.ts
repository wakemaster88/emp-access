import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { createSignatureToken } from "@/lib/keying";
import { jsonError, loadLandlords, lodgingSession, parseId, serializeStay } from "@/lib/lodging-server";
import { SIGN_LINK_DAYS } from "@/lib/lodging-signature";
import { buildSnapshot, contentHash, loadStayWithSignatures, signatureContent } from "@/lib/lodging-signature-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/uebernachtung/stays/[id]/signature – Link zum Unterschreiben
 * erzeugen. Der Vertragsinhalt wird dabei eingefroren; ein noch offener
 * Link derselben Übernachtung wird ersetzt. Unterschriebene Verträge
 * bleiben unberührt.
 */
export async function POST(_request: NextRequest, { params }: Ctx) {
  const s = await lodgingSession();
  if ("error" in s) return s.error;
  const id = parseId((await params).id);
  if (!id) return jsonError("Übernachtung nicht gefunden", 404);
  const stay = await s.db.lodgingStay.findFirst({ where: { id, accountId: s.accountId }, include: { room: true } });
  if (!stay) return jsonError("Übernachtung nicht gefunden", 404);
  if (stay.status === "CANCELLED") return jsonError("Die Übernachtung ist storniert.", 409);

  const { room, ...rest } = stay;
  const row = serializeStay(rest, room.name);
  const content = signatureContent(row, room, await loadLandlords(s.db, s.accountId));
  const now = new Date();
  const snapshot = buildSnapshot(content, now, s.userName);

  await s.db.lodgingSignature.updateMany({
    where: { accountId: s.accountId, stayId: id, signedAt: null, revokedAt: null },
    data: { revokedAt: now },
  });
  await s.db.lodgingSignature.create({
    data: {
      accountId: s.accountId,
      stayId: id,
      token: createSignatureToken(),
      expiresAt: new Date(now.getTime() + SIGN_LINK_DAYS * 86_400_000),
      snapshot: snapshot as unknown as Prisma.InputJsonObject,
      contentHash: contentHash(content),
      createdBy: s.userName,
    },
  });
  const updated = await loadStayWithSignatures(s.db, s.accountId, id, now);
  return NextResponse.json({ stay: updated }, { status: 201 });
}
