import { NextRequest, NextResponse } from "next/server";
import { jsonError, lodgingSession, serializeRoom } from "@/lib/lodging-server";
import { firstIssue, roomSchema } from "@/lib/lodging-rules";

export const dynamic = "force-dynamic";

/** GET /api/uebernachtung/rooms – Zimmer des Kontos. */
export async function GET() {
  const s = await lodgingSession();
  if ("error" in s) return s.error;
  const rooms = await s.db.lodgingRoom.findMany({
    where: { accountId: s.accountId },
    include: { _count: { select: { stays: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ rooms: rooms.map(({ _count, ...r }) => serializeRoom(r, _count.stays)) });
}

/** POST /api/uebernachtung/rooms – Zimmer anlegen (Verwaltung). */
export async function POST(request: NextRequest) {
  const s = await lodgingSession({ requireAdmin: true });
  if ("error" in s) return s.error;
  const parsed = roomSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error));
  const exists = await s.db.lodgingRoom.findFirst({ where: { accountId: s.accountId, name: parsed.data.name }, select: { id: true } });
  if (exists) return jsonError("Ein Zimmer mit diesem Namen gibt es schon", 409);
  const room = await s.db.lodgingRoom.create({ data: { ...parsed.data, accountId: s.accountId } });
  return NextResponse.json({ room: serializeRoom(room) }, { status: 201 });
}
