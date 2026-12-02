import { NextRequest, NextResponse } from "next/server";
import { sendEmail } from "@/lib/email-sender";
import { jsonError, lodgingSession, parseId } from "@/lib/lodging-server";
import { signPath, signState } from "@/lib/lodging-signature";
import { readSnapshot, signingMail } from "@/lib/lodging-signature-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/uebernachtung/signatures/[id]/mail – Link per E-Mail an den Gast
 * schicken (Adresse aus der Übernachtung). Nur auf Tastendruck im Team.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const s = await lodgingSession();
  if ("error" in s) return s.error;
  const id = parseId((await params).id);
  if (!id) return jsonError("Link nicht gefunden", 404);
  const sig = await s.db.lodgingSignature.findFirst({
    where: { id, accountId: s.accountId },
    select: { token: true, expiresAt: true, signedAt: true, revokedAt: true, snapshot: true, stay: { select: { email: true } } },
  });
  if (!sig) return jsonError("Link nicht gefunden", 404);
  if (signState(sig, new Date()) !== "OPEN") return jsonError("Der Link ist nicht mehr offen. Erzeuge einen neuen.", 409);
  const to = sig.stay.email?.trim();
  if (!to) return jsonError("In der Übernachtung fehlt die E-Mail-Adresse des Gastes.", 400);
  const snapshot = readSnapshot(sig.snapshot);
  if (!snapshot) return jsonError("Der Vertrag zu diesem Link ist nicht lesbar. Erzeuge einen neuen Link.", 500);

  const config = await s.db.emailConfig.findFirst({ where: { accountId: s.accountId } });
  if (!config || !config.isActive || !config.apiKey) {
    return jsonError("Der E-Mail-Versand ist nicht eingerichtet. Kopiere den Link und schicke ihn selbst.", 409);
  }
  const url = `${request.nextUrl.origin}${signPath(sig.token)}`;
  const mail = signingMail({
    snapshot,
    url,
    expiresAt: sig.expiresAt,
    brandColor: config.brandColor,
    logoUrl: config.logoUrl,
    websiteUrl: config.websiteUrl,
  });
  const result = await sendEmail({ config, to, subject: mail.subject, html: mail.html, text: mail.text });
  await s.db.emailSend
    .create({
      data: {
        accountId: s.accountId,
        to,
        subject: mail.subject,
        status: result.ok ? "SENT" : "FAILED",
        errorMessage: result.ok ? null : (result.error ?? "Unbekannter Fehler").slice(0, 500),
      },
    })
    .catch(() => undefined);
  if (!result.ok) return jsonError("Die E-Mail ging nicht raus. Kopiere den Link und schicke ihn selbst.", 502);
  return NextResponse.json({ ok: true, to });
}
