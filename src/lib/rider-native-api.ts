/**
 * Gemeinsamer Einstieg der lesenden Schnittstellen der nativen iOS-App
 * (`/api/rider/<token>/native/…`): bremst je Link, prüft die Sitzung und lädt
 * den Fahrer. Die Antworten gehören einer Person und werden nie zwischengespeichert.
 */
import { NextResponse } from "next/server";
import { publicRateLimit } from "./rate-limit";
import { riderApiView, type RiderApiView } from "./rider-auth";

/** Je Link und Seite: reicht für Ziehen zum Aktualisieren, nicht zum Abgrasen. */
const NATIVE_READ_LIMIT = { limit: 60, windowMs: 60_000 };

export async function nativeView(token: string, scope: string): Promise<RiderApiView | { error: NextResponse }> {
  const limited = publicRateLimit(token, `rider-native-${scope}`, NATIVE_READ_LIMIT);
  if (limited) return { error: limited };
  return riderApiView(token);
}

export function nativeJson<T>(body: T, init?: { status?: number }): NextResponse {
  return NextResponse.json(body, { status: init?.status, headers: { "Cache-Control": "private, no-store" } });
}
