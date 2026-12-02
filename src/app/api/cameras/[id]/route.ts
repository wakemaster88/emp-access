import { NextRequest, NextResponse } from "next/server";
import { getSessionWithDb } from "@/lib/api-auth";
import { detectionUpdateData, mergeDetectionSettings } from "@/lib/camera-detection";
import { LIVE_MODE_ERROR, liveModeUpdateData, parseLiveMode, previewAllowed } from "@/lib/camera-live-mode";
import {
  INVALID_HOST_ERROR,
  PASSWORD_REQUIRED_ERROR,
  addressChangeNeedsPassword,
  isHostAddress,
} from "@/lib/net-address";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionWithDb({ requireAdmin: true });
  if ("error" in session) return session.error;
  const { db, accountId } = session;

  const { id } = await params;
  const cameraId = Number(id);
  if (isNaN(cameraId)) return NextResponse.json({ error: "Ungültige ID" }, { status: 400 });

  // Ohne select wuerde auch der Snapshot (Bytes) mitgeladen.
  const existing = await db.camera.findFirst({
    where: { id: cameraId, accountId: accountId! },
    select: {
      id: true,
      name: true,
      kind: true,
      host: true,
      httpPort: true,
      https: true,
      username: true,
      password: true,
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
    },
  });
  if (!existing) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });

  const body = await request.json();

  const merged = mergeDetectionSettings(existing, body);
  if ("error" in merged) return NextResponse.json({ error: merged.error }, { status: 400 });

  // Livebild und Vorschau: fehlt das Feld, bleibt der bisherige Wert.
  const liveMode = body.liveMode === undefined ? undefined : parseLiveMode(body.liveMode);
  if (liveMode === "invalid") return NextResponse.json({ error: LIVE_MODE_ERROR }, { status: 400 });
  // Nur auf Tippen oder aus: das gespeicherte Vorschaubild faellt im selben Update weg.
  const liveModeData =
    liveMode !== undefined
      ? liveModeUpdateData(liveMode)
      : previewAllowed(existing.liveMode)
        ? {}
        : { snapshot: null, snapshotAt: null };

  const name = body.name !== undefined ? String(body.name).trim() : existing.name;
  if (!name) return NextResponse.json({ error: "Name darf nicht leer sein" }, { status: 400 });
  if (name !== existing.name) {
    const dup = await db.camera.findFirst({
      where: { accountId: accountId!, name, NOT: { id: cameraId } },
      select: { id: true },
    });
    if (dup) return NextResponse.json({ error: "Eine Kamera mit diesem Namen existiert bereits" }, { status: 400 });
  }

  // Adresse: ein neuer Host muss eine reine IP oder ein Hostname sein.
  const host = body.host !== undefined ? String(body.host).trim() : existing.host;
  if (host !== existing.host && !isHostAddress(host)) {
    return NextResponse.json({ error: INVALID_HOST_ERROR }, { status: 400 });
  }
  const httpPort = body.httpPort !== undefined ? (Number(body.httpPort) || 80) : existing.httpPort;
  const https = typeof body.https === "boolean" ? body.https : existing.https;
  // Nur Leerzeichen zaehlen nicht als neu eingegebenes Passwort.
  const passwordEntered = typeof body.password === "string" ? body.password.trim() !== "" : !!body.password;
  if (!passwordEntered && addressChangeNeedsPassword(existing, { host, httpPort, https })) {
    return NextResponse.json({ error: PASSWORD_REQUIRED_ERROR }, { status: 400 });
  }

  const camera = await db.camera.update({
    where: { id: cameraId },
    data: {
      name,
      kind:
        body.kind === "DOORBIRD" || body.kind === "REOLINK" ? body.kind : existing.kind,
      host,
      httpPort,
      https,
      username: body.username !== undefined ? String(body.username).trim() : existing.username,
      // Leeres Passwort im Formular bedeutet "unveraendert lassen".
      password: passwordEntered ? String(body.password) : existing.password,
      channel: body.channel !== undefined ? (Number(body.channel) || 0) : existing.channel,
      enabled: typeof body.enabled === "boolean" ? body.enabled : existing.enabled,
      ...detectionUpdateData(merged.settings),
      ...liveModeData,
      notes: body.notes !== undefined ? (body.notes?.trim() || null) : existing.notes,
    },
    select: { id: true, name: true, host: true, enabled: true },
  });
  return NextResponse.json(camera);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionWithDb({ requireAdmin: true });
  if ("error" in session) return session.error;
  const { db, accountId } = session;

  const { id } = await params;
  const cameraId = Number(id);
  if (isNaN(cameraId)) return NextResponse.json({ error: "Ungültige ID" }, { status: 400 });

  const existing = await db.camera.findFirst({
    where: { id: cameraId, accountId: accountId! },
    select: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });

  await db.camera.delete({ where: { id: cameraId }, select: { id: true } });
  return NextResponse.json({ ok: true });
}
