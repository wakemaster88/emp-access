import { redirect } from "next/navigation";
import { Header } from "@/components/layout/header";
import { RoomsBoard, type RoomOccupancy } from "@/components/uebernachtung/rooms-board";
import { UebernachtungTabs } from "@/components/uebernachtung/uebernachtung-tabs";
import { isTenantAdminRole } from "@/lib/api-auth";
import { safeAuth } from "@/lib/auth";
import { berlinYmd } from "@/lib/berlin-day";
import { serializeRoom, serializeStay } from "@/lib/lodging-server";
import { occupiedRange, occupiesNight } from "@/lib/lodging-rules";
import { tenantClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Zimmer für Übernachtungen anlegen und verwalten, mit Belegung heute. */
export default async function UebernachtungZimmerPage() {
  const session = await safeAuth();
  if (!session?.user) redirect("/login");
  if (!session.user.accountId) redirect("/");
  const accountId = session.user.accountId;
  const db = tenantClient(accountId);
  const isAdmin = isTenantAdminRole(session.user.role);
  const today = berlinYmd(new Date());

  const [roomsRaw, staysRaw] = await Promise.all([
    db.lodgingRoom.findMany({
      where: { accountId },
      include: { _count: { select: { stays: true } } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    // Nur was heute oder später noch belegt (Dauer ohne Ende inklusive).
    db.lodgingStay.findMany({
      where: { accountId, status: "CONFIRMED", OR: [{ endDate: null }, { endDate: { gte: new Date(`${today}T00:00:00.000Z`) } }] },
      include: { room: { select: { name: true } } },
      orderBy: { startDate: "asc" },
    }),
  ]);
  const rooms = roomsRaw.map(({ _count, ...r }) => serializeRoom(r, _count.stays));
  const stays = staysRaw.map(({ room, ...s }) => serializeStay(s, room.name));

  const occupancy: Record<number, RoomOccupancy> = {};
  for (const r of rooms) {
    const here = stays.filter((s) => s.roomId === r.id);
    const tonight = here.filter((s) => occupiesNight(s, today));
    // Belegt bis: letzter belegter Tag der heutigen Gäste (unbefristet schlägt alles).
    let until: string | null = null;
    if (tonight.some((s) => occupiedRange(s).to === null)) until = null;
    else if (tonight.length) until = tonight.map((s) => s.endDate ?? today).sort().at(-1) ?? null;
    const next = here.filter((s) => s.startDate > today).map((s) => s.startDate).sort()[0] ?? null;
    occupancy[r.id] = { guests: tonight.map((s) => `${s.firstName} ${s.lastName}`), until, next };
  }

  return (
    <>
      <Header title="Übernachtung" accountName={session.user.accountName} />
      <div className="page-content space-y-4 sm:space-y-5">
        <UebernachtungTabs value="zimmer" isAdmin={isAdmin} />
        <RoomsBoard rooms={rooms} occupancy={occupancy} isAdmin={isAdmin} />
      </div>
    </>
  );
}
