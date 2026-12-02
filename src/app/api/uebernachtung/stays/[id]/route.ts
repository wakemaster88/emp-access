import { NextRequest, NextResponse } from "next/server";
import { jsonError, lodgingSession, parseId, roomConflictMessage, stayData } from "@/lib/lodging-server";
import { loadStayWithSignatures } from "@/lib/lodging-signature-server";
import { firstIssue, staySchema } from "@/lib/lodging-rules";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** PUT /api/uebernachtung/stays/[id] – Übernachtung ändern oder stornieren. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const s = await lodgingSession();
  if ("error" in s) return s.error;
  const id = parseId((await params).id);
  if (!id) return jsonError("Übernachtung nicht gefunden", 404);
  const current = await s.db.lodgingStay.findFirst({ where: { id, accountId: s.accountId }, select: { id: true, roomId: true } });
  if (!current) return jsonError("Übernachtung nicht gefunden", 404);
  const parsed = staySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error));
  const d = parsed.data;
  const room = await s.db.lodgingRoom.findFirst({
    where: { id: d.roomId, accountId: s.accountId },
    select: { id: true, name: true, beds: true, shared: true, active: true },
  });
  if (!room) return jsonError("Zimmer nicht gefunden", 404);
  // In ein inaktives Zimmer umziehen geht nicht; im bisherigen Zimmer bleiben schon.
  if (!room.active && room.id !== current.roomId) {
    return jsonError(`${room.name} ist inaktiv. Schalte es unter Zimmer wieder ein.`, 409);
  }
  if (d.status === "CONFIRMED") {
    const conflict = await roomConflictMessage(s.db, s.accountId, room, { id, ...d });
    if (conflict) return jsonError(conflict, 409);
  }
  await s.db.lodgingStay.update({ where: { id }, data: stayData(d) });
  // Storniert: offene Links zum Unterschreiben gelten nicht mehr.
  if (d.status === "CANCELLED") {
    await s.db.lodgingSignature.updateMany({
      where: { accountId: s.accountId, stayId: id, signedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  return NextResponse.json({ stay: await loadStayWithSignatures(s.db, s.accountId, id) });
}

/** DELETE /api/uebernachtung/stays/[id] – endgültig löschen (Verwaltung). Sonst stornieren. */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const s = await lodgingSession({ requireAdmin: true });
  if ("error" in s) return s.error;
  const id = parseId((await params).id);
  if (!id) return jsonError("Übernachtung nicht gefunden", 404);
  const stay = await s.db.lodgingStay.findFirst({ where: { id, accountId: s.accountId }, select: { id: true } });
  if (!stay) return jsonError("Übernachtung nicht gefunden", 404);
  // Unterschriebene Verträge bleiben aufbewahrt: dann nur stornieren.
  const signed = await s.db.lodgingSignature.count({ where: { accountId: s.accountId, stayId: id, signedAt: { not: null } } });
  if (signed > 0) {
    return jsonError("Zu dieser Übernachtung gibt es einen unterschriebenen Vertrag. Setze sie stattdessen auf „Storniert“.", 409);
  }
  await s.db.lodgingSignature.deleteMany({ where: { accountId: s.accountId, stayId: id, signedAt: null } });
  try {
    await s.db.lodgingStay.delete({ where: { id } });
  } catch {
    return jsonError("Löschen ging nicht, gerade wurde ein Vertrag unterschrieben. Setze die Übernachtung auf „Storniert“.", 409);
  }
  return NextResponse.json({ ok: true });
}
