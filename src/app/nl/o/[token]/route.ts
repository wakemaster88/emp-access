import { after, type NextRequest } from "next/server";
import { PIXEL_GIF } from "@/lib/newsletter/tracking";
import { recordOpen, verifyOpenToken } from "@/lib/newsletter/tracking-store";

/**
 * Zählbild des Newsletters (1×1 GIF, siehe src/lib/newsletter/tracking.ts).
 * Antwortet immer mit dem Bild, auch bei ungültigem Token, damit kein
 * kaputtes Bild in der Mail steht. Gezählt wird nach der Antwort.
 */

export const dynamic = "force-dynamic";

function pixel(): Response {
  return new Response(new Uint8Array(PIXEL_GIF), {
    status: 200,
    headers: {
      "content-type": "image/gif",
      "content-length": String(PIXEL_GIF.length),
      // Jedes Öffnen soll ankommen, nichts zwischenspeichern.
      "cache-control": "no-store, no-cache, must-revalidate, private, max-age=0",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const userAgent = request.headers.get("user-agent");
  after(async () => {
    const t = await verifyOpenToken(token).catch(() => null);
    if (t) await recordOpen(t, userAgent);
  });
  return pixel();
}

/** HEAD (Vorabprüfung von Scannern) zählt nicht. */
export function HEAD() {
  return pixel();
}
