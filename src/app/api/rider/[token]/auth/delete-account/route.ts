import { NextRequest, NextResponse } from "next/server";
import { checkRiderPassword, clearRiderCookie, riderApiSession, riderPasswordLimitResponse } from "@/lib/rider-auth";
import { riderAuthContext } from "@/lib/rider-auth-api";
import { deleteRiderAppAccount } from "@/lib/rider-account-delete";
import { APP_ACCOUNT_DELETE } from "@/lib/rider-account-text";
import { FAMILY_INVITE_COOKIE } from "@/lib/rider-family-invite";
import { NEWS_READ_COOKIE } from "@/lib/rider-news-read";

/**
 * POST: App-Konto löschen. Nur die Person selbst, mit gültiger Sitzung.
 * `confirm: true` ist Pflicht; wer ein Passwort hat, gibt es noch einmal ein.
 * Gelöscht werden nur die in der App gesammelten Daten, Abo und Statistik
 * bleiben (lib/rider-account-delete). Web-App und native App nutzen dieselbe
 * Schnittstelle.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const ctx = await riderAuthContext(request, params, "delete-account");
  if ("error" in ctx) return ctx.error;
  const session = await riderApiSession(ctx.profile.token);
  if ("error" in session) return session.error;
  const { profile } = session;

  const body = (await request.json().catch(() => null)) as { confirm?: unknown; password?: unknown } | null;
  if (body?.confirm !== true) {
    return NextResponse.json({ error: "Bitte bestätige, dass du dein App-Konto löschen möchtest." }, { status: 400 });
  }
  if (profile.passwordHash) {
    const check = await checkRiderPassword(profile, body.password, ctx.ip);
    if (check === "locked" || check === "slow") return riderPasswordLimitResponse(check);
    if (check !== "ok") return NextResponse.json({ error: "Das Passwort stimmt nicht." }, { status: 400 });
  }

  const result = await deleteRiderAppAccount(profile.id, profile.accountId);
  if (!result) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  const res = clearRiderCookie(NextResponse.json({ ok: true, message: APP_ACCOUNT_DELETE.done }));
  res.cookies.delete(FAMILY_INVITE_COOKIE);
  res.cookies.delete(NEWS_READ_COOKIE);
  return res;
}
