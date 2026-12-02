import { NextRequest, NextResponse } from "next/server";
import { validateApiToken } from "@/lib/api-token-auth";
import { previewWriteData } from "@/lib/camera-live-mode";
import { processVehicleSighting } from "@/lib/vehicles";

const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024;

/**
 * POST (Hub): Fahrzeug-Schnappschuss + optionales Kennzeichen.
 * Query: cameraId, optional plate, delivery (Marke), deliveryOpened=1 oder
 * deliveryArmed=1 (Tor öffnet beim Klingeln)
 * Body: raw JPEG
 */
export async function POST(request: NextRequest) {
  const auth = await validateApiToken(request);
  if ("error" in auth) return auth.error;
  const { db, account } = auth;

  const q = request.nextUrl.searchParams;
  const cameraId = Number(q.get("cameraId"));
  if (!Number.isInteger(cameraId)) {
    return NextResponse.json({ error: "cameraId fehlt" }, { status: 400 });
  }
  const plate = q.get("plate");
  const skipActuators = q.get("localActed") === "1";
  const localDoorOpened = q.get("localDoor") === "1";
  const localShelly = q.get("localShelly");
  // Lieferdienst an der Aufschrift erkannt (delivery.ts am Hub).
  const deliveryRaw = q.get("delivery")?.trim().toUpperCase() ?? "";
  const deliveryBrand = /^[A-Z]{2,12}$/.test(deliveryRaw) ? deliveryRaw : null;
  const deliveryOpened = !!deliveryBrand && q.get("deliveryOpened") === "1";
  // Treffer gemerkt: Der Hub öffnet, sobald am Tor geklingelt wird.
  const deliveryArmed = !!deliveryBrand && !deliveryOpened && q.get("deliveryArmed") === "1";

  const camera = await db.camera.findFirst({
    where: { id: cameraId, accountId: account.id },
    select: { id: true, liveMode: true },
  });
  if (!camera) return NextResponse.json({ error: "Kamera nicht gefunden" }, { status: 404 });

  const buf = Buffer.from(await request.arrayBuffer());
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return NextResponse.json({ error: "Kein gültiges JPEG" }, { status: 400 });
  }
  if (buf.length > MAX_SNAPSHOT_BYTES) {
    return NextResponse.json({ error: "Schnappschuss zu groß" }, { status: 413 });
  }

  const now = new Date();
  // select {id}: verhindert, dass RETURNING die JPEG-Bytes zurueckueberraegt.
  await db.camera.update({
    where: { id: cameraId },
    // Livebild und Vorschau „nur auf Tippen“ oder „aus“: kein Vorschaubild, nur „zuletzt gesehen“.
    data: previewWriteData(camera.liveMode, buf, now, true),
    select: { id: true },
  });

  const result = await processVehicleSighting({
    accountId: account.id,
    cameraId,
    plate: plate?.trim() || null,
    source: plate?.trim() ? "CAMERA_PLATE" : "CAMERA_VEHICLE",
    seenAt: now,
    snapshot: buf,
    skipActuators,
    localDoorOpened,
    localShellyTriggered: localShelly === "1" || localShelly === "0",
    localShellyOk: localShelly === "1" ? true : localShelly === "0" ? false : null,
    deliveryBrand,
    deliveryOpened,
    deliveryArmed,
  });

  return NextResponse.json({
    ok: true,
    bytes: buf.length,
    ...result,
  });
}
