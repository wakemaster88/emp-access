import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Öffnungen und Klicks des Newsletters, anonym gezählt. Ohne Datenbank.
 *
 * Jede Mail einer Aussendung bekommt beim Versand ein zufälliges Kürzel
 * (mailKey). Es steht nur in der Mail, nicht beim Empfänger in der
 * Datenbank. emp-access zählt damit, wie viele Mails geöffnet und welche
 * Links angeklickt wurden, weiß aber nicht, wer das war.
 *
 * - Öffnen: ein unsichtbares Bild (1×1 GIF) unter /nl/o/<Token>.
 * - Klicken: jeder https-Link läuft über /nl/k/<Token>?u=<Ziel> und wird
 *   weitergeleitet. Die Signatur deckt das Ziel ab, also keine offene
 *   Weiterleitung für fremde Adressen.
 *
 * Token: <o|k>.<Mandant>.<Aussendung>.<Kürzel>.<Signatur>
 *   Signatur  HMAC-SHA256 mit NewsletterConfig.tokenSecret, 128 Bit, base64url;
 *             beim Klick über Token und Ziel.
 *
 * Öffnungen sind nur ein Richtwert: Apple Mail lädt Bilder beim Zustellen
 * selbst (Datenschutz-Funktion), andere Programme laden Bilder erst nach
 * Erlaubnis. Klicks sind verlässlicher.
 */

export type TrackKind = "o" | "k";

export interface TrackToken {
  kind: TrackKind;
  accountId: number;
  campaignId: number;
  mailKey: string;
}

const TOKEN_RE = /^([ok])\.(\d{1,9})\.(\d{1,12})\.([A-Za-z0-9_-]{12})\.([A-Za-z0-9_-]{22})$/;

/** Zufälliges Kürzel einer Mail, 72 Bit. */
export function newMailKey(): string {
  return randomBytes(9).toString("base64url");
}

function sign(secret: string, body: string, url: string | null): string {
  return createHmac("sha256", secret)
    .update(`newsletter-track:${body}${url === null ? "" : `|${url}`}`)
    .digest()
    .subarray(0, 16)
    .toString("base64url");
}

export function createTrackToken(secret: string, t: TrackToken, url: string | null = null): string {
  const body = [t.kind, t.accountId, t.campaignId, t.mailKey].join(".");
  return `${body}.${sign(secret, body, t.kind === "k" ? (url ?? "") : null)}`;
}

/** Teile ohne Prüfung der Signatur (um den Schlüssel des Mandanten zu laden). */
export function parseTrackToken(token: unknown): (TrackToken & { body: string; sig: string }) | null {
  if (typeof token !== "string") return null;
  const m = TOKEN_RE.exec(token.trim());
  if (!m) return null;
  return {
    kind: m[1] as TrackKind,
    accountId: Number(m[2]),
    campaignId: Number(m[3]),
    mailKey: m[4],
    body: m.slice(1, 5).join("."),
    sig: m[5],
  };
}

/** Signatur prüfen; beim Klick gehört das Ziel dazu. */
export function verifyTrackToken(secret: string, token: unknown, kind: TrackKind, url: string | null = null): TrackToken | null {
  const p = parseTrackToken(token);
  if (!p || p.kind !== kind) return null;
  if (kind === "k" && !isTrackableUrl(url ?? "")) return null;
  const expected = Buffer.from(sign(secret, p.body, kind === "k" ? url : null));
  const given = Buffer.from(p.sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { kind: p.kind, accountId: p.accountId, campaignId: p.campaignId, mailKey: p.mailKey };
}

/** Nur https-Links laufen über die Weiterleitung (mailto: und tel: nicht). */
export function isTrackableUrl(url: string): boolean {
  if (!url || url.length > 2_000) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !!u.hostname;
  } catch {
    return false;
  }
}

export function openPixelUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/nl/o/${token}`;
}

export function clickUrl(origin: string, token: string, target: string): string {
  return `${origin.replace(/\/+$/, "")}/nl/k/${token}?u=${encodeURIComponent(target)}`;
}

/** Kurzer Schlüssel einer Zieladresse für den eindeutigen Index. */
export function urlHash(url: string): string {
  return createHash("sha256").update(url).digest("hex").slice(0, 32);
}

function unescapeAttr(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export interface TrackingOptions {
  secret: string;
  /** Adresse dieser App, z. B. https://www.emp-access.de */
  origin: string;
  accountId: number;
  campaignId: number;
  /** Für Tests fest vorgeben, sonst zufällig. */
  mailKey?: string;
  /** Links, die nie umgeleitet werden (Abmelden). */
  keep?: Array<string | null | undefined>;
}

/**
 * Zählbild und Weiterleitungen in eine fertige Mail (HTML aus
 * renderNewsletterHtml) einbauen. Die Links stehen dort als href="…" mit
 * maskierten Zeichen. Abmeldelinks und die eigenen Seiten unter /nl bleiben,
 * wie sie sind.
 */
export function applyTracking(html: string, o: TrackingOptions): { html: string; mailKey: string } {
  const mailKey = o.mailKey ?? newMailKey();
  const t = { accountId: o.accountId, campaignId: o.campaignId, mailKey };
  const keep = new Set(o.keep?.filter((k): k is string => !!k));
  const ownPages = `${o.origin.replace(/\/+$/, "")}/nl/`;

  const linked = html.replace(/href="(https:\/\/[^"]*)"/g, (whole, raw: string) => {
    const url = unescapeAttr(raw);
    if (keep.has(url) || url.startsWith(ownPages) || !isTrackableUrl(url)) return whole;
    const token = createTrackToken(o.secret, { kind: "k", ...t }, url);
    return `href="${escapeAttr(clickUrl(o.origin, token, url))}"`;
  });

  const pixel =
    `<img src="${escapeAttr(openPixelUrl(o.origin, createTrackToken(o.secret, { kind: "o", ...t })))}" ` +
    `width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;margin:0;padding:0;">`;
  const at = linked.lastIndexOf("</body>");
  return {
    html: at >= 0 ? `${linked.slice(0, at)}${pixel}\n${linked.slice(at)}` : `${linked}${pixel}`,
    mailKey,
  };
}

/** Durchsichtiges GIF, 1×1 Pixel. */
export const PIXEL_GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

/**
 * Wer lädt? „apple“: der Datenschutz von Apple Mail (lädt Bilder beim
 * Zustellen über eigene Server, Kennung nur „Mozilla/5.0“). „bot“:
 * Virenscanner, Link-Vorschauen und Skripte, die nicht zählen. Sonst ein
 * Mailprogramm oder Browser (auch der Bilder-Proxy von Gmail, der erst beim
 * Öffnen lädt).
 */
export type Loader = "apple" | "bot" | "person";

const BOT_RE =
  /bot\b|bot\/|crawl|spider|slurp|preview|scanner|python|curl|wget|go-http|java\/|okhttp|axios|node-fetch|undici|headless|phantom|barracuda|mimecast|proofpoint|safelinks|trendmicro|symantec|forcepoint|sophos|fortiguard|ironport|zscaler|libwww|httpclient|facebookexternalhit|whatsapp|telegram|slack|discord|linkedin|skype/i;

export function classifyLoader(userAgent: string | null | undefined): Loader {
  const ua = (userAgent ?? "").trim();
  if (!ua) return "bot";
  if (ua === "Mozilla/5.0") return "apple";
  if (BOT_RE.test(ua)) return "bot";
  return "person";
}
