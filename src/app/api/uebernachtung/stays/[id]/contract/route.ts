import { NextRequest } from "next/server";
import { berlinYmd } from "@/lib/berlin-day";
import { buildLodgingContractPdf, lodgingContractFileName } from "@/lib/lodging-contract";
import {
  contractRoom,
  contractStay,
  jsonError,
  loadLandlord,
  lodgingSession,
  parseId,
  serializeStay,
} from "@/lib/lodging-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/uebernachtung/stays/[id]/contract – Mietvertrag als PDF, frisch
 * aus den aktuellen Daten. `?download=1` lädt herunter, sonst öffnet der
 * Browser das PDF zum Drucken.
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const s = await lodgingSession();
  if ("error" in s) return s.error;
  const id = parseId((await params).id);
  if (!id) return jsonError("Übernachtung nicht gefunden", 404);
  const stay = await s.db.lodgingStay.findFirst({ where: { id, accountId: s.accountId }, include: { room: true } });
  if (!stay) return jsonError("Übernachtung nicht gefunden", 404);
  const { room, ...rest } = stay;
  const row = serializeStay(rest, room.name);
  const landlord = await loadLandlord(s.db, s.accountId, row.kind);
  const pdf = buildLodgingContractPdf({
    stay: contractStay(row),
    room: contractRoom(room),
    landlord,
    printedOn: berlinYmd(new Date()),
  });
  const fileName = lodgingContractFileName(row);
  const disposition = request.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline";
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
