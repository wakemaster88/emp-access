import { prisma } from "@/lib/prisma";
import { isUniqueConstraintError, withDbRetry } from "@/lib/db-errors";
import { controlShelly } from "@/lib/shelly";
import { maybeSurveillanceAlert, maybeSurveillanceTelegramAlert } from "@/lib/surveillance";
import { sendPushToAccount } from "@/lib/web-push";
import { storeSightingSnapshot } from "@/lib/blob-store";
import type { HubTaskActor } from "@/lib/hub-task-rules";
import { recordDeviceAction, type DeviceActionBy } from "@/lib/device-action-log";
import { formatPlateDisplay, matchAllowedPlate, normalizePlate } from "@/lib/plate-match";

const SHELLY_ACTIONS = ["ON", "OFF", "TOGGLE"] as const;

/** Kennzeichen normalisieren und anzeigen: plate-match.ts (reine Logik, ohne Datenbank). */
export { formatPlateDisplay, normalizePlate };

/**
 * Verarbeitet eine Fahrzeug-Sichtung: Historie anlegen, bei bekanntem
 * Kennzeichen gegen die Whitelist pruefen und ggf. Shelly/Push.
 */
export async function processVehicleSighting(opts: {
  accountId: number;
  cameraId?: number | null;
  plate?: string | null;
  source?: "CAMERA_VEHICLE" | "CAMERA_PLATE" | "MANUAL";
  seenAt?: Date;
  snapshot?: Buffer | null;
  /**
   * Hub hat Tür/Shelly schon lokal geschaltet. Cloud legt dann nur die
   * Historie an und sendet Push — keinen zweiten DOORBIRD_OPEN-Task.
   */
  skipActuators?: boolean;
  localDoorOpened?: boolean;
  localShellyTriggered?: boolean;
  localShellyOk?: boolean | null;
  /** Lieferdienst an der Aufschrift erkannt (Hub), z. B. "DHL". */
  deliveryBrand?: string | null;
  /** Hub hat fuer den Lieferdienst das Tor geoeffnet. */
  deliveryOpened?: boolean;
  /** Hub oeffnet fuer den Lieferdienst, sobald am Tor geklingelt wird. */
  deliveryArmed?: boolean;
  /** Von Hand ausgeloest: angemeldeter Benutzer, steht im DoorBird-Task. */
  by?: HubTaskActor;
}): Promise<{
  sightingId: number;
  matched: boolean;
  shellyTriggered: boolean;
  shellyOk: boolean | null;
  doorbirdTriggered: boolean;
  vehicleName: string | null;
}> {
  const seenAt = opts.seenAt ?? new Date();
  const plateRaw = opts.plate?.trim() ? formatPlateDisplay(opts.plate) : null;
  const plateNormalized = plateRaw ? normalizePlate(plateRaw) : null;
  const source =
    opts.source ??
    (plateNormalized ? "CAMERA_PLATE" : "CAMERA_VEHICLE");
  const snapshot =
    opts.snapshot?.length ? new Uint8Array(opts.snapshot) : null;
  // Bild in den Blob-Speicher; die Bytes bleiben nur fuer Telegram im Speicher.
  const storedSnapshot = await storeSightingSnapshot("vehicle-sightings", opts.accountId, snapshot);

  let vehicle =
    plateNormalized
      ? await prisma.allowedVehicle.findUnique({
          where: {
            accountId_plateNormalized: {
              accountId: opts.accountId,
              plateNormalized,
            },
          },
          include: { shellyDevice: true },
        })
      : null;

  if (vehicle && !vehicle.isActive) vehicle = null;

  // Kreis mit Umlaut, ohne Umlaut gelesen (LUD-AB 123 für LÜD-AB 123): wie am
  // Hub nur bei gleichen Zeichen und ohne Verwechslung mit einem anderen Kreis
  // (matchAllowedPlate), unter den aktiven Fahrzeugen wie in der Hub-Liste.
  if (!vehicle && plateNormalized) {
    const withUmlaut = await prisma.allowedVehicle.findMany({
      where: {
        accountId: opts.accountId,
        isActive: true,
        OR: [{ plate: { contains: "Ä" } }, { plate: { contains: "Ö" } }, { plate: { contains: "Ü" } }],
      },
      include: { shellyDevice: true },
    });
    vehicle = matchAllowedPlate(plateNormalized, withUmlaut);
  }

  const cameraAllowed =
    !vehicle ||
    vehicle.cameraId == null ||
    source === "MANUAL" ||
    (opts.cameraId != null && opts.cameraId === vehicle.cameraId);

  let shellyTriggered = false;
  let shellyOk: boolean | null = null;
  let doorbirdTriggered = false;

  if (opts.skipActuators) {
    doorbirdTriggered = !!opts.localDoorOpened;
    shellyTriggered = !!opts.localShellyTriggered;
    shellyOk = opts.localShellyOk ?? null;
  } else {
    // Gemeinsamer Cooldown fuer Shelly- und DoorBird-Ausloesung.
    const cooldownMs = vehicle ? Math.max(1, vehicle.cooldownMinutes) * 60_000 : 0;
    const cooledDown =
      !!vehicle &&
      (!vehicle.lastTriggeredAt ||
        seenAt.getTime() - vehicle.lastTriggeredAt.getTime() >= cooldownMs);

    // Protokoll: von Hand ausgeloest (Sitzung) oder automatisch per Kennzeichen.
    const logBy: DeviceActionBy | null = vehicle
      ? opts.by
        ? { source: "admin", actorId: opts.by.adminId, actorLabel: `fahrzeug:${vehicle.id}` }
        : { source: "regel", actorLabel: `fahrzeug:${vehicle.id}` }
      : null;

    if (vehicle?.shellyDeviceId && vehicle.shellyDevice && cameraAllowed) {
      if (cooledDown) {
        const action = (SHELLY_ACTIONS.includes(vehicle.shellyAction as (typeof SHELLY_ACTIONS)[number])
          ? vehicle.shellyAction
          : "ON"
        ).toLowerCase() as "on" | "off" | "toggle";

        const cloud = await prisma.apiConfig.findFirst({
          where: { accountId: opts.accountId, provider: "SHELLY" },
          select: { baseUrl: true },
        });

        shellyTriggered = true;
        shellyOk = await controlShelly(
          {
            ipAddress: vehicle.shellyDevice.ipAddress,
            shellyId: vehicle.shellyDevice.shellyId,
            shellyAuthKey: vehicle.shellyDevice.shellyAuthKey,
            cloudServer: cloud?.baseUrl ?? undefined,
          },
          action,
          vehicle.timerSeconds ?? undefined
        );
        recordDeviceAction({
          accountId: opts.accountId,
          deviceId: vehicle.shellyDeviceId,
          deviceName: vehicle.shellyDevice.name,
          action,
          result: shellyOk ? "ok" : "fehler",
          by: logBy ?? undefined,
        });
      }
    }

    // DoorBird: Hub-Task nur als Fallback, wenn der Hub nicht schon lokal geöffnet hat.
    if (vehicle?.doorbirdCameraId && cameraAllowed && cooledDown) {
      try {
        await prisma.hubTask.create({
          data: {
            type: "DOORBIRD_OPEN",
            payload: { cameraId: vehicle.doorbirdCameraId, ...(opts.by ? { by: opts.by } : {}) },
            accountId: opts.accountId,
          },
        });
        doorbirdTriggered = true;
        // Kamera-Tueren haben keine Device-Zeile: deviceId 0, Kamera im Namen.
        recordDeviceAction({
          accountId: opts.accountId,
          deviceId: 0,
          deviceName: `Kamera (Kamera ${vehicle.doorbirdCameraId})`,
          action: "doorbird_open",
          result: "ok",
          by: logBy ?? undefined,
        });
        console.log(
          `[vehicles] DoorBird-Türöffner ausgelöst: ${vehicle.name} (${plateRaw}) → Kamera ${vehicle.doorbirdCameraId}`
        );
      } catch (err) {
        console.error("[vehicles] DoorBird-Task fehlgeschlagen:", err);
      }
    }
  }

  if (vehicle && (shellyTriggered || doorbirdTriggered)) {
    await prisma.allowedVehicle.update({
      where: { id: vehicle.id },
      data: { lastTriggeredAt: seenAt },
    });
  }

  if (vehicle?.notifyOnDetection) {
    const cam = opts.cameraId
      ? await prisma.camera.findFirst({
          where: { id: opts.cameraId, accountId: opts.accountId },
          select: { name: true },
        })
      : null;
    sendPushToAccount(opts.accountId, {
      title: `Fahrzeug erkannt: ${vehicle.name}`,
      body: `${plateRaw ?? "ohne Kennzeichen"} · ${cam?.name ?? "Kamera"}`,
      url: "/fahrzeuge",
      tag: `vehicle-match-${vehicle.id}`,
    }).catch((err) => console.error("[vehicles] push failed:", err));
  }

  const sighting = await prisma.vehicleSighting.create({
    data: {
      accountId: opts.accountId,
      cameraId: opts.cameraId ?? null,
      plate: plateRaw,
      plateNormalized,
      allowedVehicleId: vehicle?.id ?? null,
      source,
      matched: !!vehicle,
      shellyTriggered,
      shellyOk,
      deliveryBrand: opts.deliveryBrand ?? null,
      deliveryOpened: !!opts.deliveryOpened,
      seenAt,
      ...storedSnapshot,
    },
    // select {id}: RETURNING soll die Snapshot-Bytes nicht zurueckuebertragen.
    select: { id: true },
  });

  // Lieferdienst: immer melden, mit Hinweis ob das Tor offen ist.
  if (opts.deliveryBrand && opts.cameraId) {
    const cam = await prisma.camera.findFirst({
      where: { id: opts.cameraId, accountId: opts.accountId },
      select: { name: true },
    });
    sendPushToAccount(opts.accountId, {
      title: opts.deliveryOpened
        ? `${opts.deliveryBrand} am ${cam?.name ?? "Tor"}: Tor geöffnet`
        : `${opts.deliveryBrand} am ${cam?.name ?? "Tor"}`,
      body: opts.deliveryOpened
        ? `Lieferdienst erkannt${plateRaw ? ` · ${plateRaw}` : ""}`
        : opts.deliveryArmed
          ? `Lieferdienst erkannt${plateRaw ? ` · ${plateRaw}` : ""} – Tor öffnet automatisch beim Klingeln`
          : `Lieferdienst erkannt${plateRaw ? ` · ${plateRaw}` : ""} – Tor öffnen in der Kamera-Zentrale`,
      url: "/cameras",
      tag: `delivery-${opts.cameraId}`,
    }).catch((err) => console.error("[vehicles] delivery push failed:", err));
  }

  // Ueberwachungs-Push erst hier, nach der Pruefung auf dem Hub (frueher
  // schon beim rohen VEHICLE-Alarm). Freigegebene Fahrzeuge bleiben still,
  // wie Whitelist-Personen; sie haben ihren eigenen Push (notifyOnDetection).
  // Push und Telegram laufen nebeneinander und werden abgewartet: Serverlos
  // endet die Funktion mit der Antwort an den Hub.
  const cameraId = opts.cameraId;
  await Promise.all([
    cameraId && source !== "MANUAL" && !vehicle
      ? maybeSurveillanceAlert({
          accountId: opts.accountId,
          cameraId,
          type: "VEHICLE",
          at: seenAt,
        }).catch((err) => console.error("[vehicles] surveillance push failed:", err))
      : null,
    snapshot && cameraId
      ? maybeSurveillanceTelegramAlert({
          accountId: opts.accountId,
          cameraId,
          type: "VEHICLE",
          snapshot,
          detail: [vehicle?.name ?? null, plateRaw, vehicle ? "erlaubt" : "unbekannt"].filter(Boolean).join(" · "),
          at: seenAt,
        }).catch((err) => console.error("[vehicles] surveillance telegram failed:", err))
      : null,
  ]);

  return {
    sightingId: sighting.id,
    matched: !!vehicle,
    shellyTriggered,
    shellyOk,
    doorbirdTriggered,
    vehicleName: vehicle?.name ?? null,
  };
}

/** Bestehende Sichtung einem Whitelist-Fahrzeug zuordnen (Plate und/oder ID). */
export async function assignVehicleToSighting(opts: {
  accountId: number;
  sightingId: number;
  allowedVehicleId?: number | null;
  plate?: string | null;
  createVehicle?: { name: string; plate: string } | null;
}): Promise<{
  id: number;
  allowedVehicleId: number | null;
  plate: string | null;
  matched: boolean;
}> {
  const sighting = await prisma.vehicleSighting.findFirst({
    where: { id: opts.sightingId, accountId: opts.accountId },
    select: { id: true, cameraId: true },
  });
  if (!sighting) throw new Error("Sichtung nicht gefunden");

  let vehicleId = opts.allowedVehicleId ?? null;
  let plateRaw =
    opts.plate?.trim() ? formatPlateDisplay(opts.plate) : null;

  if (opts.createVehicle) {
    const plate = formatPlateDisplay(opts.createVehicle.plate);
    const plateNormalized = normalizePlate(plate);
    if (plateNormalized.length < 2) throw new Error("Ungültiges Kennzeichen");
    try {
      const created = await withDbRetry(() =>
        prisma.allowedVehicle.create({
          data: {
            accountId: opts.accountId,
            name: opts.createVehicle!.name.trim() || plate,
            plate,
            plateNormalized,
            cameraId: null,
            notifyOnDetection: false,
          },
          select: { id: true, plate: true },
        })
      );
      vehicleId = created.id;
      plateRaw = created.plate;
    } catch (err) {
      if (!isUniqueConstraintError(err)) throw err;
      const existing = await prisma.allowedVehicle.findUnique({
        where: {
          accountId_plateNormalized: {
            accountId: opts.accountId,
            plateNormalized,
          },
        },
        select: { id: true, plate: true },
      });
      if (!existing) throw err;
      vehicleId = existing.id;
      plateRaw = existing.plate;
    }
  } else if (vehicleId) {
    const v = await prisma.allowedVehicle.findFirst({
      where: { id: vehicleId, accountId: opts.accountId },
      select: { id: true, plate: true },
    });
    if (!v) throw new Error("Fahrzeug nicht gefunden");
    if (!plateRaw) plateRaw = v.plate;
  }

  const plateNormalized = plateRaw ? normalizePlate(plateRaw) : null;

  // Falls nur Plate gesetzt: Whitelist-Match versuchen.
  if (!vehicleId && plateNormalized) {
    const match = await prisma.allowedVehicle.findUnique({
      where: {
        accountId_plateNormalized: {
          accountId: opts.accountId,
          plateNormalized,
        },
      },
      select: { id: true },
    });
    if (match) vehicleId = match.id;
  }

  const updated = await withDbRetry(() =>
    prisma.vehicleSighting.update({
      where: { id: sighting.id },
      data: {
        plate: plateRaw,
        plateNormalized,
        allowedVehicleId: vehicleId,
        matched: !!vehicleId,
        source: plateNormalized ? "MANUAL" : "CAMERA_VEHICLE",
      },
      select: {
        id: true,
        allowedVehicleId: true,
        plate: true,
        matched: true,
      },
    })
  );

  return updated;
}
