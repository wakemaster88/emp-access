import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyCurrentMailLinkKey } from "@/lib/day-guest";
import { publicRateLimit } from "@/lib/rate-limit";
import { mailLinkSession, setRiderCookie } from "@/lib/rider-auth";
import { NATIVE_API_VERSION, nativeMailChoice, type NativeMail } from "@/lib/rider-native";
import { nativeJson } from "@/lib/rider-native-api";
import { completeOnboarding, onboardingState } from "@/lib/rider-onboarding";

export const dynamic = "force-dynamic";

const schema = z.object({ key: z.string().min(10).max(800) });

/**
 * POST: Link aus der Anmelde-Mail in der nativen App einlösen. Dasselbe wie
 * `/app/mail/<schlüssel>` im Browser, nur als JSON statt Weiterleitung:
 *
 * - "choose": Zur Adresse gibt es ein Kundenkonto oder Abos ohne Profil. Die
 *   App zeigt die Auswahl und schließt mit `POST /api/rider/onboarding` ab.
 * - "ready": Profil steht. Mit `signedIn` ist die Sitzung gesetzt (der Link
 *   belegt die Adresse), sonst richtet die App zuerst den Zugang ein.
 *
 * POST statt GET: Der Aufruf legt beim ersten Mal das Profil an; den Link
 * selbst öffnet die App, nicht ein Postfach beim Prüfen.
 */
export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limited = publicRateLimit(ip, "rider-mail-open", { limit: 20, windowMs: 10 * 60_000 });
  if (limited) return limited;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  const link = await verifyCurrentMailLinkKey(parsed.data.key);
  if (!link) {
    return NextResponse.json({ error: "Dieser Link gilt nicht mehr. Fordere einfach einen neuen an.", state: "expired" }, { status: 401 });
  }

  const state = await onboardingState(link.accountId, link.email);
  const persons = state.konto?.persons ?? [];
  if (state.abos.length > 0 || persons.length > 0) {
    return nativeJson(
      nativeMailChoice({ email: link.email, persons, guess: state.konto?.guess ?? null, abos: state.abos, now: new Date() }),
    );
  }
  const token = await completeOnboarding(link.accountId, link.email, {});
  if (!token) return NextResponse.json({ error: "Die App ist gerade nicht freigeschaltet." }, { status: 403 });
  const session = await mailLinkSession(token, link.email, link.version);
  const body: NativeMail = { version: NATIVE_API_VERSION, state: "ready", token, signedIn: session != null };
  const res = nativeJson(body);
  return session ? setRiderCookie(res, session) : res;
}
