import { NextRequest, NextResponse } from "next/server";
import { ymdToDbDate } from "@/lib/gamification";
import { prisma } from "@/lib/prisma";
import { loadRiderRecap } from "@/lib/rider-app";
import { nativeRecap } from "@/lib/rider-native";
import { nativeJson, nativeView } from "@/lib/rider-native-api";

export const dynamic = "force-dynamic";

/** GET: Saisonrückblick der nativen App, für das laufende oder das vergangene Jahr (`?jahr=`). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await nativeView(token, "recap");
  if ("error" in view) return view.error;
  const { rider } = view;
  const wanted = Number(request.nextUrl.searchParams.get("jahr"));
  const data = await loadRiderRecap(rider, wanted === rider.year - 1 ? wanted : rider.year);
  if (!data) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  const other = data.year === rider.year ? rider.year - 1 : rider.year;
  // Knopf zur anderen Saison nur, wenn es dort Besuchstage gibt (sonst führt er auf eine leere Seite).
  const otherDays =
    other === rider.year
      ? rider.visitDays
      : rider.ticketIds.length === 0
        ? 0
        : await prisma.riderDayStat.count({
            where: {
              accountId: rider.accountId,
              ticketId: { in: rider.ticketIds },
              day: { gte: ymdToDbDate(`${other}-01-01`), lte: ymdToDbDate(`${other}-12-31`) },
            },
          });
  return nativeJson(nativeRecap({ rider, data, otherDays }));
}
