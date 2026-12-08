import { NextRequest, NextResponse } from "next/server";
import { publicRateLimit } from "@/lib/rate-limit";
import { findRiderAuthProfile, riderAccess, riderHolder } from "@/lib/rider-auth";
import { nativeAccess, nativeAccessWhose } from "@/lib/rider-native";
import { nativeJson } from "@/lib/rider-native-api";
import { resetEmailFor } from "@/lib/rider-reset";
import { maskEmail } from "@/lib/rider-reset-key";
import { aboSentence, setupGreeting } from "@/lib/rider-setup";

export const dynamic = "force-dynamic";

/**
 * GET: Was die native App mit diesem Link tun soll: hinein, anmelden oder den
 * Zugang einrichten. Zeigt dasselbe wie die Seiten „Zugang einrichten“ und
 * „Anmelden“ der Web-App (Vorname und Abo beim Einrichten, verdeckte Adresse
 * beim Anmelden) und braucht wie sie nur den Link.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limited =
    publicRateLimit(ip, "rider-native-access-ip", { limit: 60, windowMs: 10 * 60_000 }) ??
    publicRateLimit(token, "rider-native-access", { limit: 30, windowMs: 10 * 60_000 });
  if (limited) return limited;

  const profile = await findRiderAuthProfile(token);
  if (!profile) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  const access = await riderAccess(profile);
  const setup = access === "setup" || access === "held";
  const [greeting, holder, email] = await Promise.all([
    setup ? setupGreeting(profile.id) : Promise.resolve(null),
    access === "held" ? riderHolder(profile) : Promise.resolve(null),
    access === "login" ? resetEmailFor(profile.id) : Promise.resolve(null),
  ]);
  return nativeJson(
    nativeAccess({
      token,
      access,
      greeting,
      aboText: setup ? aboSentence(greeting?.abo ?? null, nativeAccessWhose(access, greeting?.firstName ?? null)) : null,
      hasPassword: profile.passwordHash != null,
      hasPasskey: profile.passkeyCount > 0,
      maskedEmail: email ? maskEmail(email) : null,
      holder,
    }),
  );
}
