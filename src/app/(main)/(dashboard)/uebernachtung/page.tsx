import { redirect } from "next/navigation";
import { BedDouble, House, LogIn, LogOut } from "lucide-react";
import { Header } from "@/components/layout/header";
import { StatCard } from "@/components/ui/stat-card";
import { OccupancyPlan } from "@/components/uebernachtung/occupancy-plan";
import { StaysBoard } from "@/components/uebernachtung/stays-board";
import { UebernachtungTabs } from "@/components/uebernachtung/uebernachtung-tabs";
import { isTenantAdminRole } from "@/lib/api-auth";
import { safeAuth } from "@/lib/auth";
import { berlinYmd } from "@/lib/berlin-day";
import { loadLandlords, serializeRoom, serializeStay } from "@/lib/lodging-server";
import { signatureSelect, withSignatures } from "@/lib/lodging-signature-server";
import { occupiesNight, stayPhase } from "@/lib/lodging-rules";
import { tenantClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * Übernachtung: Belegung der Zimmer, Einzel- und Dauerübernachtungen und der
 * passende Mietvertrag je Übernachtung (PDF).
 */
export default async function UebernachtungPage() {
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
    db.lodgingStay.findMany({
      where: { accountId },
      include: { room: true, signatures: { select: signatureSelect } },
      orderBy: { startDate: "desc" },
      take: 1000,
    }),
  ]);
  const rooms = roomsRaw.map(({ _count, ...r }) => serializeRoom(r, _count.stays));
  // Vermieterangaben nur laden, wenn es Unterschriften gibt (für „seit dem Link geändert“).
  const landlords = staysRaw.some((s) => s.signatures.length > 0) ? await loadLandlords(db, accountId) : null;
  const now = new Date();
  const stays = staysRaw.map(({ room, signatures, ...s }) => {
    const row = serializeStay(s, room.name);
    return landlords ? withSignatures(row, room, landlords, signatures, now) : row;
  });

  const confirmed = stays.filter((s) => s.status === "CONFIRMED");
  const activeRooms = rooms.filter((r) => r.active).length;
  const occupiedRooms = new Set(confirmed.filter((s) => occupiesNight(s, today)).map((s) => s.roomId)).size;
  const arrivals = confirmed.filter((s) => s.startDate === today).length;
  const departures = confirmed.filter((s) => s.endDate === today).length;
  const longTerm = confirmed.filter((s) => s.kind === "LONG" && stayPhase(s, today) === "current").length;

  return (
    <>
      <Header title="Übernachtung" accountName={session.user.accountName} />
      <div className="page-content space-y-4 sm:space-y-5">
        <UebernachtungTabs value="belegung" isAdmin={isAdmin} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Heute belegt" value={occupiedRooms} suffix={`von ${activeRooms}`} icon={BedDouble} tone="primary" hint="Zimmer heute Nacht" />
          <StatCard label="Anreisen heute" value={arrivals} icon={LogIn} tone="info" hint="Einzel und Dauer" />
          <StatCard label="Abreisen heute" value={departures} icon={LogOut} tone="warning" hint="Abreise oder Mietende" />
          <StatCard label="Dauermieter" value={longTerm} icon={House} tone="success" hint="laufende Mietverträge" />
        </div>
        <OccupancyPlan rooms={rooms} stays={stays} today={today} />
        <StaysBoard stays={stays} rooms={rooms} today={today} isAdmin={isAdmin} />
      </div>
    </>
  );
}
