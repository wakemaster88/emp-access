import { safeAuth } from "@/lib/auth";
import { tenantClient } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { Header } from "@/components/layout/header";
import { CamerasView } from "@/components/cameras/cameras-view";
import { shownSnapshotAt } from "@/lib/camera-live-mode";

export default async function CamerasPage() {
  const session = await safeAuth();
  if (!session?.user) redirect("/login");
  if (!session.user.accountId) redirect("/");

  const accountId = session.user.accountId;
  const db = tenantClient(accountId);

  const [cameras, events, hubAgents, networkCameras] = await Promise.all([
    db.camera.findMany({
      where: { accountId },
      select: {
        id: true,
        name: true,
        kind: true,
        host: true,
        httpPort: true,
        https: true,
        username: true,
        channel: true,
        enabled: true,
        vehicleDetection: true,
        vehicleMinArea: true,
        vehicleZone: true,
        noParkDetection: true,
        noParkZone: true,
        noParkMinutes: true,
        deliveryMode: true,
        deliveryFrom: true,
        deliveryTo: true,
        deliveryBrands: true,
        deliveryBell: true,
        sentinelMode: true,
        liveMode: true,
        notes: true,
        snapshotAt: true,
        lastSeenAt: true,
        doorHoldUntil: true,
        doorHoldPulseAt: true,
        doorHoldError: true,
      },
      orderBy: { name: "asc" },
    }),
    db.cameraEvent.findMany({
      where: { accountId },
      include: { camera: { select: { id: true, name: true } } },
      orderBy: { startedAt: "desc" },
      take: 50,
    }),
    db.hubAgent.findMany({
      where: { accountId },
      select: { name: true, lastSeenAt: true },
    }),
    // Im Netzwerk-Bereich erfasste Kameras als Vorschlaege fuer den
    // "Neue Kamera"-Dialog (Name + IP vorbefuellen).
    db.networkClient.findMany({
      where: { accountId, type: "CAMERA", ipAddress: { not: null } },
      select: { id: true, name: true, ipAddress: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const fiveMinAgo = new Date();
  fiveMinAgo.setMinutes(fiveMinAgo.getMinutes() - 5);
  const hubOnline = hubAgents.some((h) => h.lastSeenAt && h.lastSeenAt > fiveMinAgo);

  return (
    <>
      <Header title="Kameras" accountName={session.user.accountName} />
      <div className="page-content space-y-4 sm:space-y-5">
        <CamerasView
          cameras={cameras.map((c) => ({
            ...c,
            // JSON-Spalte → Punktliste; alles andere (null, kaputt) heisst „keine Zone“.
            vehicleZone: Array.isArray(c.vehicleZone) ? (c.vehicleZone as [number, number][]) : null,
            noParkZone: Array.isArray(c.noParkZone) ? (c.noParkZone as [number, number][]) : null,
            // Livebild und Vorschau „nur auf Tippen“ oder „aus“: kein Vorschaubild.
            snapshotAt: shownSnapshotAt(c.liveMode, c.snapshotAt?.toISOString() ?? null),
            lastSeenAt: c.lastSeenAt?.toISOString() ?? null,
            doorHoldUntil: c.doorHoldUntil?.toISOString() ?? null,
            doorHoldPulseAt: c.doorHoldPulseAt?.toISOString() ?? null,
            doorHoldError: c.doorHoldError,
          }))}
          events={events.map((e) => ({
            id: e.id,
            type: e.type,
            startedAt: e.startedAt.toISOString(),
            endedAt: e.endedAt?.toISOString() ?? null,
            camera: e.camera,
          }))}
          hubOnline={hubOnline}
          networkCameras={networkCameras.map((n) => ({
            id: n.id,
            name: n.name,
            ipAddress: n.ipAddress!,
          }))}
        />
      </div>
    </>
  );
}
