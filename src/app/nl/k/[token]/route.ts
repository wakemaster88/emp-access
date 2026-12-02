import { after, type NextRequest } from "next/server";
import { INVALID_LINK_PAGE, publicPageResponse } from "@/lib/newsletter/public-page";
import { recordClick, verifyClickToken } from "@/lib/newsletter/tracking-store";

/**
 * Klick auf einen Link im Newsletter: zählen und weiterleiten (siehe
 * src/lib/newsletter/tracking.ts). Weitergeleitet wird nur, wenn die
 * Signatur zum Ziel passt, sonst wäre das eine offene Weiterleitung.
 */

export const dynamic = "force-dynamic";

async function handle(request: NextRequest, token: string, count: boolean): Promise<Response> {
  const target = request.nextUrl.searchParams.get("u");
  const t = await verifyClickToken(token, target).catch(() => null);
  if (!t || !target) return publicPageResponse(INVALID_LINK_PAGE);
  if (count) {
    const userAgent = request.headers.get("user-agent");
    after(() => recordClick(t, target, userAgent).then(() => undefined));
  }
  return new Response(null, {
    status: 302,
    headers: {
      location: target,
      // Das Ziel sieht höchstens den Rechner (Referrer-Policy aus next.config:
      // strict-origin-when-cross-origin), nie das Token.
      "cache-control": "no-store, private",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  return handle(request, (await params).token, true);
}

/** HEAD (Vorabprüfung von Scannern) leitet weiter, zählt aber nicht. */
export async function HEAD(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  return handle(request, (await params).token, false);
}
