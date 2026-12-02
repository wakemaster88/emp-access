import { NextRequest, NextResponse } from "next/server";
import { jsonError, lodgingSession, parseId, serializeRoom } from "@/lib/lodging-server";
import { firstIssue, roomSchema } from "@/lib/lodging-rules";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** PUT /api/uebernachtung/rooms/[id] – Zimmer ändern (Verwaltung). */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const s = await lodgingSession({ requireAdmin: true });
  if ("error" in s) return s.error;
  const id = parseId((await params).id);
  if (!id) return jsonError("Zimmer nicht gefunden", 404);
  const room = await s.db.lodgingRoom.findFirst({ where: { id, accountId: s.accountId }, select: { id: true } });
  if (!room) return jsonError("Zimmer nicht gefunden", 404);
  const parsed = roomSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error));
  const clash = await s.db.lodgingRoom.findFirst({
    where: { accountId: s.accountId, name: parsed.data.name, id: { not: id } },
    select: { id: true },
  });
  if (clash) return jsonError("Ein Zimmer mit diesem Namen gibt es schon", 409);
  const updated = await s.db.lodgingRoom.update({ where: { id }, data: parsed.data });
  return NextResponse.json({ room: serializeRoom(updated) });
}

/**
 * DELETE /api/uebernachtung/rooms/[id] – nur ohne Übernachtungen. Sonst bleibt
 * das Zimmer für die Verträge stehen und wird stattdessen ausgeschaltet.
 */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const s = await lodgingSession({ requireAdmin: true });
  if ("error" in s) return s.error;
  const id = parseId((await params).id);
  if (!id) return jsonError("Zimmer nicht gefunden", 404);
  const room = await s.db.lodgingRoom.findFirst({ where: { id, accountId: s.accountId }, select: { id: true } });
  if (!room) return jsonError("Zimmer nicht gefunden", 404);
  const stays = await s.db.lodgingStay.count({ where: { accountId: s.accountId, roomId: id } });
  if (stays > 0) {
    return jsonError(
      `Das Zimmer hat ${stays === 1 ? "eine Übernachtung" : `${stays} Übernachtungen`}. Schalte es stattdessen auf inaktiv.`,
      409,
    );
  }
  await s.db.lodgingRoom.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
