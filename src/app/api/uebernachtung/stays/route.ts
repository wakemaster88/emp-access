import { NextRequest, NextResponse } from "next/server";
import { jsonError, lodgingSession, roomConflictMessage, serializeStay, stayData } from "@/lib/lodging-server";
import { firstIssue, staySchema } from "@/lib/lodging-rules";

export const dynamic = "force-dynamic";

/** GET /api/uebernachtung/stays – Übernachtungen des Kontos (neueste Anreise zuerst). */
export async function GET() {
  const s = await lodgingSession();
  if ("error" in s) return s.error;
  const stays = await s.db.lodgingStay.findMany({
    where: { accountId: s.accountId },
    include: { room: { select: { name: true } } },
    orderBy: { startDate: "desc" },
    take: 1000,
  });
  return NextResponse.json({ stays: stays.map(({ room, ...st }) => serializeStay(st, room.name)) });
}

/** POST /api/uebernachtung/stays – Einzel- oder Dauerübernachtung anlegen. */
export async function POST(request: NextRequest) {
  const s = await lodgingSession();
  if ("error" in s) return s.error;
  const parsed = staySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error));
  const d = parsed.data;
  const room = await s.db.lodgingRoom.findFirst({
    where: { id: d.roomId, accountId: s.accountId },
    select: { id: true, name: true, beds: true, shared: true, active: true },
  });
  if (!room) return jsonError("Zimmer nicht gefunden", 404);
  if (!room.active) return jsonError(`${room.name} ist inaktiv. Schalte es unter Zimmer wieder ein.`, 409);
  if (d.status === "CONFIRMED") {
    const conflict = await roomConflictMessage(s.db, s.accountId, room, { id: 0, ...d });
    if (conflict) return jsonError(conflict, 409);
  }
  const stay = await s.db.lodgingStay.create({
    data: { ...stayData(d), accountId: s.accountId, createdBy: s.userName },
  });
  return NextResponse.json({ stay: serializeStay(stay, room.name) }, { status: 201 });
}
