import { NextRequest, NextResponse } from "next/server";
import { validateApiToken } from "@/lib/api-token-auth";

/**
 * GET (Hub, Token-Auth): Kamera-Konfiguration inklusive Zugangsdaten fuer
 * das lokale Kamera-Modul (Event-Polling + Schnappschuesse).
 */
export async function GET(request: NextRequest) {
  const auth = await validateApiToken(request);
  if ("error" in auth) return auth.error;
  const { db, account } = auth;

  const cameras = await db.camera.findMany({
    where: { accountId: account.id, enabled: true },
    select: {
      id: true,
      name: true,
      kind: true,
      host: true,
      macAddress: true,
      httpPort: true,
      https: true,
      username: true,
      password: true,
      channel: true,
      vehicleDetection: true,
      // Fallback-Regeln fuer „Fahrzeug ohne Kennzeichen“ (vision.ts am Hub).
      vehicleMinArea: true,
      vehicleZone: true,
      // Halteverbot mit Standzeit (noparking.ts am Hub).
      noParkDetection: true,
      noParkZone: true,
      noParkMinutes: true,
      // Lieferdienste an der Aufschrift (delivery.ts am Hub).
      deliveryMode: true,
      deliveryFrom: true,
      deliveryTo: true,
      deliveryBrands: true,
      deliveryBell: true,
      // Einstellung „Wächter“ je Kamera (sentinel.ts am Hub); null = wie der Raum.
      sentinelMode: true,
      // Livebild und Vorschau je Kamera (live-mode-rules.ts am Hub); null = automatisch.
      liveMode: true,
      // Laufende Tor-Offenhaltung: Der Hub nimmt sie nach einem Neustart
      // wieder auf (doorbird.ts, syncDoorbirds).
      doorHoldUntil: true,
    },
    orderBy: { id: "asc" },
  });
  return NextResponse.json(cameras);
}
