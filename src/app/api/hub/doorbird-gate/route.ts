import { NextRequest, NextResponse } from "next/server";
import { validateApiToken } from "@/lib/api-token-auth";
import { sendTelegramPhoto } from "@/lib/telegram";
import { escapeTelegramHtml } from "@/lib/telegram-text";
import { deliveryBrandLabel } from "@/lib/delivery-brands";

/**
 * Öffnungswunsch am Tor (Token-Auth, vom Hub):
 * Der Hub schickt einen DoorBird-Schnappschuss, wenn ein Fahrzeug vor dem
 * Tor steht (MOTION + Vision-Check) oder geklingelt wird. Wir senden das
 * Foto per Telegram mit Inline-Button "Tor öffnen" – der Klick landet im
 * Telegram-Webhook und legt einen DOORBIRD_OPEN-Task an.
 *
 * Hat der Hub für einen erkannten Lieferdienst schon geöffnet
 * (`delivery=DHL&deliveryOpened=1`), sagt das Foto das und hat keinen Knopf.
 */
export async function POST(request: NextRequest) {
  const auth = await validateApiToken(request);
  if ("error" in auth) return auth.error;
  const { db, account } = auth;

  const cameraId = Number(request.nextUrl.searchParams.get("cameraId"));
  if (!Number.isInteger(cameraId)) {
    return NextResponse.json({ error: "cameraId fehlt" }, { status: 400 });
  }
  const trigger = request.nextUrl.searchParams.get("trigger") === "DOORBELL"
    ? "DOORBELL"
    : "MOTION";
  const deliveryRaw = request.nextUrl.searchParams.get("delivery")?.trim().toUpperCase() ?? "";
  const delivery = /^[A-Z]{2,12}$/.test(deliveryRaw) ? deliveryRaw : null;
  const deliveryOpened = !!delivery && request.nextUrl.searchParams.get("deliveryOpened") === "1";

  const camera = await db.camera.findFirst({
    where: { id: cameraId, accountId: account.id, kind: "DOORBIRD" },
    select: { id: true, name: true },
  });
  if (!camera) {
    return NextResponse.json({ error: "DoorBird nicht gefunden" }, { status: 404 });
  }

  const body = Buffer.from(await request.arrayBuffer());
  if (body.length < 100) {
    return NextResponse.json({ error: "Kein Bild" }, { status: 400 });
  }

  const telegramConfigs = await db.telegramConfig.findMany({
    where: { accountId: account.id, isActive: true },
    select: { botToken: true, chatId: true },
  });
  if (telegramConfigs.length === 0) {
    return NextResponse.json({ sent: 0, reason: "no-telegram" });
  }

  const timeStr = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  const title = trigger === "DOORBELL" ? "🔔 Klingel am Tor" : "🚗 Fahrzeug am Tor";
  const deliveryLine = delivery
    ? `\n${escapeTelegramHtml(deliveryBrandLabel(delivery))} erkannt – ${
        deliveryOpened ? "Tor automatisch geöffnet" : "automatisches Öffnen fehlgeschlagen"
      }`
    : "";
  const caption = `<b>${title}</b>${deliveryLine}\n${escapeTelegramHtml(camera.name)} · ${timeStr} Uhr`;

  let sent = 0;
  for (const tg of telegramConfigs) {
    try {
      // Schon offen: kein Knopf, sonst öffnet jemand ein zweites Mal.
      const keyboard = deliveryOpened
        ? undefined
        : { inline_keyboard: [[{ text: "🚪 Tor öffnen", callback_data: `door:${camera.id}` }]] };
      const res = await sendTelegramPhoto(tg.botToken, tg.chatId, body, caption, "HTML", keyboard);
      if (res.ok) sent++;
      else console.error("[doorbird-gate] telegram failed:", res.description);
    } catch (err) {
      console.error("[doorbird-gate] telegram error:", err);
    }
  }

  return NextResponse.json({ sent });
}
