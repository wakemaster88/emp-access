import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_LONG_CONTRACT_TEXT, DEFAULT_SHORT_CONTRACT_TEXT } from "@/lib/lodging-contract-text";
import { jsonError, lodgingSession } from "@/lib/lodging-server";
import { firstIssue, settingsSchema } from "@/lib/lodging-rules";

export const dynamic = "force-dynamic";

/** Gleicher Text wie der Standard (bis auf Leerraum am Rand): nicht speichern. */
function unlessDefault(text: string | null, fallback: string): string | null {
  if (!text) return null;
  const norm = (v: string) => v.replace(/\r\n/g, "\n").trim();
  return norm(text) === norm(fallback) ? null : text;
}

/** PUT /api/uebernachtung/settings – Vermieter, Unterschrift, Zeiten, Vertragstexte, Hausordnung. */
export async function PUT(request: NextRequest) {
  const s = await lodgingSession({ requireAdmin: true });
  if ("error" in s) return s.error;
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error));
  const data = {
    ...parsed.data,
    // Standardtexte bleiben leer, damit spätere Verbesserungen am Standard ankommen.
    shortContractText: unlessDefault(parsed.data.shortContractText, DEFAULT_SHORT_CONTRACT_TEXT),
    longContractText: unlessDefault(parsed.data.longContractText, DEFAULT_LONG_CONTRACT_TEXT),
    // Fehlt das Feld, bleibt die gespeicherte Unterschrift; null entfernt sie.
    landlordSignature: parsed.data.landlordSignature,
    updatedBy: s.userName,
  };
  const existing = await s.db.lodgingSettings.findFirst({ where: { accountId: s.accountId }, select: { id: true } });
  if (existing) await s.db.lodgingSettings.update({ where: { id: existing.id }, data });
  else await s.db.lodgingSettings.create({ data: { ...data, accountId: s.accountId } });
  return NextResponse.json({ ok: true });
}
