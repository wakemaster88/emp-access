import { NextRequest, NextResponse } from "next/server";
import { jsonError, lodgingSession, parseId } from "@/lib/lodging-server";
import { loadStayWithSignatures } from "@/lib/lodging-signature-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** DELETE /api/uebernachtung/signatures/[id] – offenen Link zurückziehen. Unterschriebenes bleibt. */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const s = await lodgingSession();
  if ("error" in s) return s.error;
  const id = parseId((await params).id);
  if (!id) return jsonError("Link nicht gefunden", 404);
  const sig = await s.db.lodgingSignature.findFirst({ where: { id, accountId: s.accountId }, select: { id: true, stayId: true, signedAt: true } });
  if (!sig) return jsonError("Link nicht gefunden", 404);
  if (sig.signedAt) return jsonError("Der Vertrag ist schon unterschrieben.", 409);
  await s.db.lodgingSignature.updateMany({ where: { id, accountId: s.accountId, signedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  const stay = await loadStayWithSignatures(s.db, s.accountId, sig.stayId);
  return NextResponse.json({ stay });
}
