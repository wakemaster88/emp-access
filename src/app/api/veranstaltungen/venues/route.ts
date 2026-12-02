import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { venueSession } from "@/lib/venue-session";

export const dynamic = "force-dynamic";

/** Alle Ressourcen mit Veranstaltungs-Einstellungen. */
export async function GET() {
  const s = await venueSession();
  if ("error" in s) return s.error;
  const areas = await prisma.accessArea.findMany({
    where: { accountId: s.accountId },
    select: {
      id: true, name: true, eventVenue: true, eventBufferMinutes: true, eventCapacity: true,
      eventPricePerPersonCents: true, eventIncluded: true, eventTerms: true, eventExtras: true,
    },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ areas });
}

const putSchema = z.object({
  areaId: z.coerce.number().int().positive(),
  eventVenue: z.boolean(),
  bufferMinutes: z.coerce.number().int().min(0).max(24 * 60),
  capacity: z.coerce.number().int().min(1).max(10_000).nullish(),
  /** Raummiete netto je Person in Cent; leer = keine. */
  pricePerPersonCents: z.coerce.number().int().min(0).max(10_000_000).nullish(),
  /** Eine Zeile je Punkt, sieht der Partner. */
  included: z.string().max(4000).nullish(),
  terms: z.string().max(4000).nullish(),
});

const textOrNull = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** Ressource als Veranstaltungsraum ein-/ausschalten, Puffer, Kapazität, Raummiete, Leistungen und Bedingungen. */
export async function PUT(request: NextRequest) {
  const s = await venueSession({ requireAdmin: true });
  if ("error" in s) return s.error;
  const parsed = putSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Eingabe" }, { status: 400 });
  const d = parsed.data;
  const res = await prisma.accessArea.updateMany({
    where: { id: d.areaId, accountId: s.accountId },
    data: {
      eventVenue: d.eventVenue,
      eventBufferMinutes: d.bufferMinutes,
      eventCapacity: d.capacity ?? null,
      // Ohne Feld (alter Client) bleibt der bisherige Wert stehen.
      ...(d.pricePerPersonCents !== undefined ? { eventPricePerPersonCents: d.pricePerPersonCents } : {}),
      ...(d.included !== undefined ? { eventIncluded: textOrNull(d.included) } : {}),
      ...(d.terms !== undefined ? { eventTerms: textOrNull(d.terms) } : {}),
    },
  });
  if (res.count === 0) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

const patchSchema = z.object({
  areaId: z.coerce.number().int().positive(),
  /** Bereich bietet Zusatzleistungen fuer alle Veranstaltungsraeume an (z. B. Strandbad). */
  eventExtras: z.boolean(),
});

/** Bereich fuer Zusatzleistungen aller Raeume ein- oder ausschalten. */
export async function PATCH(request: NextRequest) {
  const s = await venueSession({ requireAdmin: true });
  if ("error" in s) return s.error;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Eingabe" }, { status: 400 });
  const { areaId, eventExtras } = parsed.data;
  const area = await prisma.accessArea.findFirst({
    where: { id: areaId, accountId: s.accountId },
    select: { id: true, eventVenue: true, _count: { select: { venueExtras: true } } },
  });
  if (!area) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  if (eventExtras && area.eventVenue) {
    return NextResponse.json({ error: "Das ist ein Veranstaltungsraum. Leistungen dort direkt anlegen." }, { status: 400 });
  }
  if (!eventExtras && area._count.venueExtras > 0) {
    return NextResponse.json({ error: "Erst die Leistungen dieses Bereichs löschen." }, { status: 409 });
  }
  await prisma.accessArea.updateMany({ where: { id: area.id, accountId: s.accountId }, data: { eventExtras } });
  return NextResponse.json({ ok: true });
}
