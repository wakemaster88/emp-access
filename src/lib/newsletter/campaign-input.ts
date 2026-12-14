import { isHexColor, parseBlocks, type NewsletterBlock } from "./blocks";
import { parseGroupIds } from "./rules";
import type { TenantDb } from "@/lib/prisma";

/** Eigene Farbe einer Aussendung: leer = null, sonst #RRGGBB (klein geschrieben). */
export function parseCampaignColor(raw: unknown): string | null | { error: string } {
  const color = typeof raw === "string" ? raw.trim() : "";
  if (!color) return null;
  return isHexColor(color) ? color.toLowerCase() : { error: "Farbe: als #RRGGBB, z. B. #b91c1c" };
}

/** Betreff, Vorschauzeile, Farbe, Bausteine und Empfänger-Gruppen einer Aussendung aus einer Anfrage. */
export function parseCampaignInput(
  body: Record<string, unknown> | null,
):
  | { subject: string; preheader: string | null; brandColor: string | null; blocks: NewsletterBlock[]; groupIds: number[] }
  | { error: string } {
  if (!body) return { error: "Ungültige Anfrage" };
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  if (!subject) return { error: "Betreff fehlt" };
  if (subject.length > 150) return { error: "Betreff: höchstens 150 Zeichen" };
  const preheader = typeof body.preheader === "string" ? body.preheader.trim() : "";
  if (preheader.length > 200) return { error: "Vorschauzeile: höchstens 200 Zeichen" };
  const brandColor = parseCampaignColor(body.brandColor);
  if (brandColor && typeof brandColor === "object") return brandColor;
  const parsed = parseBlocks(body.blocks ?? []);
  if ("error" in parsed) return parsed;
  const groupIds = parseGroupIds(body.groupIds);
  if (!groupIds) return { error: "Ungültige Empfänger-Gruppen" };
  return { subject, preheader: preheader || null, brandColor, blocks: parsed.blocks, groupIds };
}

/** Nur Gruppen dieses Mandanten behalten. */
export async function knownGroupIds(
  db: TenantDb,
  accountId: number,
  ids: number[],
): Promise<number[]> {
  if (ids.length === 0) return [];
  const found = await db.newsletterGroup.findMany({ where: { accountId, id: { in: ids } }, select: { id: true } });
  const ok = new Set(found.map((g) => g.id));
  return ids.filter((id) => ok.has(id));
}
