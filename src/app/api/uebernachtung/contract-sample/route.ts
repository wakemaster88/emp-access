import { NextRequest } from "next/server";
import { addCalendarDays, berlinYmd } from "@/lib/berlin-day";
import { buildLodgingContractPdf } from "@/lib/lodging-contract";
import type { ContractRoom, ContractStay } from "@/lib/lodging-contract-text";
import { isStayKind } from "@/lib/lodging-rules";
import { jsonError, loadLandlord, lodgingSession } from "@/lib/lodging-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/uebernachtung/contract-sample?kind=SHORT|LONG – Mustervertrag mit
 * Beispieldaten und den gespeicherten Einstellungen, zum Prüfen der Texte.
 */
export async function GET(request: NextRequest) {
  const s = await lodgingSession({ requireAdmin: true });
  if ("error" in s) return s.error;
  const kind = request.nextUrl.searchParams.get("kind");
  if (!isStayKind(kind)) return jsonError("Art fehlt (SHORT oder LONG)");
  const today = berlinYmd(new Date());
  const room: ContractRoom = {
    name: "Zimmer 1",
    address: null,
    equipment: "Bett 140 cm, Kleiderschrank, Schreibtisch, Dusche/WC, WLAN",
    beds: 2,
    sizeSqm: 16,
  };
  const stay: ContractStay = {
    id: 1,
    kind,
    firstName: "Erika",
    lastName: "Mustermann",
    birthDate: "1990-04-12",
    street: "Musterstraße 1",
    zip: "12345",
    city: "Musterstadt",
    country: null,
    email: "erika@example.org",
    phone: null,
    persons: kind === "SHORT" ? 2 : 1,
    startDate: addCalendarDays(today, kind === "SHORT" ? 7 : 30),
    endDate: kind === "SHORT" ? addCalendarDays(today, 9) : null,
    nightlyPriceCents: kind === "SHORT" ? 4500 : null,
    cleaningFeeCents: kind === "SHORT" ? 2000 : null,
    monthlyRentCents: kind === "LONG" ? 39000 : null,
    utilitiesCents: kind === "LONG" ? 9000 : null,
    depositCents: kind === "SHORT" ? 10000 : 78000,
    terms: null,
  };
  const pdf = buildLodgingContractPdf({
    stay,
    room,
    landlord: await loadLandlord(s.db, s.accountId, kind),
    printedOn: today,
    sample: true,
  });
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="mustervertrag-${kind === "SHORT" ? "einzel" : "dauer"}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
