import { NextResponse } from "next/server";
import { appleAppSiteAssociation, iosAppIds } from "@/lib/ios-app-links";

export const dynamic = "force-dynamic";

/** GET: Verknüpfung der Domain mit der nativen iOS-App (lib/ios-app-links). Ohne `IOS_APP_IDS` 404. */
export function GET() {
  const body = appleAppSiteAssociation(iosAppIds());
  if (!body) return new NextResponse(null, { status: 404 });
  // Apple verlangt JSON ohne Weiterleitung; eine Stunde im Cache reicht (Apples CDN hält selbst länger vor).
  return NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=3600" } });
}
