import { prisma, type TenantDb } from "@/lib/prisma";
import { classifyLoader, parseTrackToken, urlHash, verifyTrackToken, type TrackToken } from "./tracking";

/**
 * Öffnungen und Klicks speichern und lesen (siehe tracking.ts). Speichern
 * läuft über den rohen Client (öffentliche Links ohne Anmeldung), der
 * Mandant kommt aus dem signierten Token. Lesen über den Mandanten-Client.
 */

/** Schlüssel der Mandanten kurz im Speicher, damit nicht jedes Zählbild die Datenbank fragt. */
const secrets = new Map<number, { secret: string | null; until: number }>();
const SECRET_TTL_MS = 5 * 60_000;

async function secretFor(accountId: number): Promise<string | null> {
  const hit = secrets.get(accountId);
  if (hit && hit.until > Date.now()) return hit.secret;
  const config = await prisma.newsletterConfig.findUnique({ where: { accountId }, select: { tokenSecret: true } });
  const secret = config?.tokenSecret ?? null;
  if (secrets.size > 100) secrets.clear();
  secrets.set(accountId, { secret, until: Date.now() + SECRET_TTL_MS });
  return secret;
}

/** Token des Zählbilds prüfen; null, wenn ungültig. */
export async function verifyOpenToken(token: unknown): Promise<TrackToken | null> {
  const p = parseTrackToken(token);
  if (!p || p.kind !== "o") return null;
  const secret = await secretFor(p.accountId);
  return secret ? verifyTrackToken(secret, token, "o") : null;
}

/** Token und Ziel eines Klicks prüfen; null, wenn ungültig (dann nicht weiterleiten). */
export async function verifyClickToken(token: unknown, url: string | null): Promise<TrackToken | null> {
  const p = parseTrackToken(token);
  if (!p || p.kind !== "k") return null;
  const secret = await secretFor(p.accountId);
  return secret ? verifyTrackToken(secret, token, "k", url) : null;
}

/**
 * Zählbild geladen. Scanner zählen nicht, Apple-Mail-Datenschutz getrennt.
 * Fehler (z. B. gelöschte Aussendung) gehen nur ins Protokoll.
 */
export async function recordOpen(t: TrackToken, userAgent: string | null): Promise<"person" | "apple" | "bot"> {
  const loader = classifyLoader(userAgent);
  if (loader === "bot") return loader;
  const person = loader === "person";
  try {
    await prisma.$executeRaw`
      INSERT INTO "NewsletterOpen" ("accountId", "campaignId", "mailKey", "opens", "openedAt", "proxyOpenedAt", "lastAt", "createdAt")
      VALUES (
        ${t.accountId}, ${t.campaignId}, ${t.mailKey}, 1,
        CASE WHEN ${person} THEN CURRENT_TIMESTAMP ELSE NULL END,
        CASE WHEN ${person} THEN NULL ELSE CURRENT_TIMESTAMP END,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      )
      ON CONFLICT ("campaignId", "mailKey") DO UPDATE SET
        "opens" = "NewsletterOpen"."opens" + 1,
        "openedAt" = COALESCE("NewsletterOpen"."openedAt", EXCLUDED."openedAt"),
        "proxyOpenedAt" = COALESCE("NewsletterOpen"."proxyOpenedAt", EXCLUDED."proxyOpenedAt"),
        "lastAt" = CURRENT_TIMESTAMP`;
  } catch (err) {
    console.error("[newsletter] Öffnung nicht gespeichert:", err instanceof Error ? err.message : err);
  }
  return loader;
}

/** Klick auf einen Link: je Mail und Ziel einmal, dazu „geöffnet“ für die Mail. */
export async function recordClick(t: TrackToken, url: string, userAgent: string | null): Promise<"person" | "apple" | "bot"> {
  const loader = classifyLoader(userAgent);
  if (loader === "bot") return loader;
  const hash = urlHash(url);
  try {
    await prisma.$transaction([
      prisma.$executeRaw`
        INSERT INTO "NewsletterClick" ("accountId", "campaignId", "mailKey", "url", "urlHash", "clicks", "firstAt", "lastAt")
        VALUES (${t.accountId}, ${t.campaignId}, ${t.mailKey}, ${url.slice(0, 2_000)}, ${hash}, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT ("campaignId", "mailKey", "urlHash") DO UPDATE SET
          "clicks" = "NewsletterClick"."clicks" + 1,
          "lastAt" = CURRENT_TIMESTAMP`,
      prisma.$executeRaw`
        INSERT INTO "NewsletterOpen" ("accountId", "campaignId", "mailKey", "clicks", "clickedAt", "lastAt", "createdAt")
        VALUES (${t.accountId}, ${t.campaignId}, ${t.mailKey}, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT ("campaignId", "mailKey") DO UPDATE SET
          "clicks" = "NewsletterOpen"."clicks" + 1,
          "clickedAt" = COALESCE("NewsletterOpen"."clickedAt", CURRENT_TIMESTAMP),
          "lastAt" = CURRENT_TIMESTAMP`,
    ]);
  } catch (err) {
    console.error("[newsletter] Klick nicht gespeichert:", err instanceof Error ? err.message : err);
  }
  return loader;
}

// ---------------------------------------------------------------------------
// Lesen für die Verwaltung
// ---------------------------------------------------------------------------

export interface EngagementCounts {
  /** Mails, deren Bild ein Mailprogramm geladen hat oder in denen geklickt wurde. */
  opened: number;
  /** Mails, deren Bild nur der Apple-Mail-Datenschutz geladen hat. */
  appleOnly: number;
  /** Mails mit mindestens einem Klick. */
  clicked: number;
}

export const NO_ENGAGEMENT: EngagementCounts = { opened: 0, appleOnly: 0, clicked: 0 };

/** Zahlen je Aussendung. */
export async function loadEngagement(db: TenantDb, accountId: number, campaignIds: number[]): Promise<Map<number, EngagementCounts>> {
  const out = new Map<number, EngagementCounts>();
  if (campaignIds.length === 0) return out;
  const base = { accountId, campaignId: { in: campaignIds } };
  const [opened, appleOnly, clicked] = await Promise.all([
    db.newsletterOpen.groupBy({
      by: ["campaignId"],
      where: { ...base, OR: [{ openedAt: { not: null } }, { clickedAt: { not: null } }] },
      _count: { _all: true },
    }),
    db.newsletterOpen.groupBy({
      by: ["campaignId"],
      where: { ...base, proxyOpenedAt: { not: null }, openedAt: null, clickedAt: null },
      _count: { _all: true },
    }),
    db.newsletterOpen.groupBy({
      by: ["campaignId"],
      where: { ...base, clickedAt: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const get = (id: number) => {
    let e = out.get(id);
    if (!e) {
      e = { ...NO_ENGAGEMENT };
      out.set(id, e);
    }
    return e;
  };
  for (const g of opened) get(g.campaignId).opened = g._count._all;
  for (const g of appleOnly) get(g.campaignId).appleOnly = g._count._all;
  for (const g of clicked) get(g.campaignId).clicked = g._count._all;
  return out;
}

export interface LinkClicks {
  url: string;
  /** Klicks mit Wiederholungen. */
  clicks: number;
  /** Mails, aus denen geklickt wurde. */
  mails: number;
}

/** Klicks je Link einer Aussendung, meistgeklickt zuerst. */
export async function loadLinkClicks(db: TenantDb, accountId: number, campaignId: number): Promise<LinkClicks[]> {
  const rows = await db.newsletterClick.groupBy({
    by: ["urlHash", "url"],
    where: { accountId, campaignId },
    _sum: { clicks: true },
    _count: { _all: true },
  });
  return rows
    .map((r) => ({ url: r.url, clicks: r._sum.clicks ?? 0, mails: r._count._all }))
    .sort((a, b) => b.mails - a.mails || b.clicks - a.clicks);
}

/** Zeitpunkte der ersten Öffnung je Mail (Mailprogramm oder Klick), für den Verlauf. */
export async function loadFirstOpens(db: TenantDb, accountId: number, campaignId: number): Promise<Date[]> {
  const rows = await db.newsletterOpen.findMany({
    where: { accountId, campaignId, OR: [{ openedAt: { not: null } }, { clickedAt: { not: null } }] },
    select: { openedAt: true, clickedAt: true },
  });
  return rows
    .map((r) => (r.openedAt && r.clickedAt ? (r.openedAt < r.clickedAt ? r.openedAt : r.clickedAt) : (r.openedAt ?? r.clickedAt)))
    .filter((d): d is Date => !!d);
}
