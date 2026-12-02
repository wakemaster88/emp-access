import { NextRequest, NextResponse } from "next/server";
import { validateApiToken } from "@/lib/api-token-auth";
import { recordDeviceAction } from "@/lib/device-action-log";
import {
  DELIVERY_SIGHTING_LOOKBACK_MS,
  buildDeliveryGatePush,
  deliveryGateActorLabel,
  parseDeliveryGateReport,
} from "@/lib/delivery-gate";
import { sendPushToAccount } from "@/lib/web-push";

/** Push an mehrere Geräte kann dauern; ohne Export endet die Route nach 10 s. */
export const maxDuration = 30;

/**
 * POST (Hub, Token-Auth): Tor-Öffnung für einen Lieferdienst melden.
 * Body: { cameraId, doorbirdId, brand, plate, evidence, trigger, ok, error, push }
 *
 * Schreibt jede Öffnung und jeden Fehlversuch ins Geräte-Protokoll
 * (DeviceActionLog, Quelle „lieferdienst“), setzt an der passenden Sichtung
 * „Tor geöffnet“ und schickt bei `push` die Meldung (ersetzt die
 * Klingel-Push). Geschaltet hat der Hub schon selbst.
 */
export async function POST(request: NextRequest) {
  const auth = await validateApiToken(request);
  if ("error" in auth) return auth.error;
  const { db, account } = auth;

  const parsed = parseDeliveryGateReport(await request.json().catch(() => null));
  if ("problem" in parsed) return NextResponse.json({ error: parsed.problem }, { status: 400 });
  const { report } = parsed;

  const [camera, doorbird] = await Promise.all([
    db.camera.findFirst({
      where: { id: report.cameraId, accountId: account.id },
      select: { id: true, name: true },
    }),
    db.camera.findFirst({
      where: { id: report.doorbirdId, accountId: account.id, kind: "DOORBIRD" },
      select: { id: true, name: true },
    }),
  ]);
  if (!camera) return NextResponse.json({ error: "Kamera nicht gefunden" }, { status: 404 });
  if (!doorbird) return NextResponse.json({ error: "DoorBird nicht gefunden" }, { status: 404 });

  // Kamera-Türen haben keine Device-Zeile: deviceId 0, Kamera im Namen (wie vehicles.ts).
  recordDeviceAction({
    accountId: account.id,
    deviceId: 0,
    deviceName: `${doorbird.name} (Kamera ${doorbird.id})`,
    action: "doorbird_open",
    result: report.ok ? "ok" : "fehler",
    by: { source: "lieferdienst", actorLabel: deliveryGateActorLabel(report) },
  });

  // Sichtung dazu: die jüngste dieser Kamera und Marke ohne „Tor geöffnet“.
  let sightingId: number | null = null;
  if (report.ok) {
    const sighting = await db.vehicleSighting.findFirst({
      where: {
        accountId: account.id,
        cameraId: camera.id,
        deliveryBrand: report.brand,
        deliveryOpened: false,
        seenAt: { gte: new Date(Date.now() - DELIVERY_SIGHTING_LOOKBACK_MS) },
      },
      orderBy: { seenAt: "desc" },
      select: { id: true },
    });
    if (sighting) {
      await db.vehicleSighting.update({
        where: { id: sighting.id },
        data: { deliveryOpened: true },
        select: { id: true },
      });
      sightingId = sighting.id;
    }
  }

  let pushed = 0;
  if (report.push) {
    try {
      const res = await sendPushToAccount(account.id, buildDeliveryGatePush(report, camera, doorbird));
      pushed = res.sent;
    } catch (err) {
      console.error("[delivery-gate] push failed:", err);
    }
  }

  return NextResponse.json({ ok: true, sightingId, pushed });
}
