import { test } from "node:test";
import assert from "node:assert/strict";
import { renderNewsletterHtml, linkLabels, type NewsletterBlock } from "./blocks";
import {
  PIXEL_GIF, applyTracking, classifyLoader, createTrackToken, parseTrackToken, urlHash, verifyTrackToken,
} from "./tracking";
import { engagementSummary, opensByHour, sumEngagement } from "./stats";

const SECRET = "geheim-geheim-geheim-geheim-geheim-1234";
const ORIGIN = "https://www.emp-access.de";
const KEY = "AbCdEfGhIjKl";

const blocks: NewsletterBlock[] = [
  { type: "image", url: "https://example.org/titel.jpg", alt: "Nikolaus", link: "https://tuttenbrocksee.com/?a=1&b=2" },
  { type: "heading", text: "Nikolausfahren" },
  { type: "text", text: "Mehr auf [unserer Website](https://tuttenbrocksee.com/nikolaus) oder [Mail](mailto:info@tuttenbrocksee.com)." },
  { type: "button", label: "Jetzt buchen", url: "https://anny.co/b/wakeboard?utm_campaign=nikolaus-2026" },
];
const unsubscribeUrl = "https://www.emp-access.de/nl/abmelden?t=u.1.5.3.20000.xyz";

function render(): string {
  return renderNewsletterHtml(blocks, {
    brand: { accountName: "Tuttenbrocksee", websiteUrl: "https://www.tuttenbrocksee.com" },
    unsubscribeUrl,
  });
}

test("Token: Öffnen und Klick signiert, Ziel gehört zur Signatur", () => {
  const t = { accountId: 1, campaignId: 7, mailKey: KEY };
  const open = createTrackToken(SECRET, { kind: "o", ...t });
  assert.match(open, /^o\.1\.7\.AbCdEfGhIjKl\.[A-Za-z0-9_-]{22}$/);
  assert.deepEqual(verifyTrackToken(SECRET, open, "o"), { kind: "o", ...t });
  assert.equal(verifyTrackToken("anderer-schluessel", open, "o"), null);
  assert.equal(verifyTrackToken(SECRET, open, "k", "https://a.de/"), null, "falsche Art");

  const click = createTrackToken(SECRET, { kind: "k", ...t }, "https://anny.co/x");
  assert.ok(verifyTrackToken(SECRET, click, "k", "https://anny.co/x"));
  assert.equal(verifyTrackToken(SECRET, click, "k", "https://boese.example/"), null, "anderes Ziel: keine offene Weiterleitung");
  assert.equal(verifyTrackToken(SECRET, click, "k", null), null);
  assert.equal(verifyTrackToken(SECRET, createTrackToken(SECRET, { kind: "k", ...t }, "javascript:alert(1)"), "k", "javascript:alert(1)"), null);

  const tampered = open.replace("o.1.7.", "o.1.8.");
  assert.equal(verifyTrackToken(SECRET, tampered, "o"), null);
  assert.equal(parseTrackToken("o.1.7.kurz.abc"), null);
  assert.equal(parseTrackToken(42), null);
});

test("applyTracking: Links umgeleitet, Abmelden und mailto bleiben, Zählbild vor </body>", () => {
  const html = render();
  const { html: out, mailKey } = applyTracking(html, {
    secret: SECRET, origin: ORIGIN, accountId: 1, campaignId: 7, mailKey: KEY, keep: [unsubscribeUrl],
  });
  assert.equal(mailKey, KEY);
  // Abmeldelink und mailto unverändert.
  assert.ok(out.includes(`href="${unsubscribeUrl}"`));
  assert.ok(out.includes('href="mailto:info@tuttenbrocksee.com"'));
  // Keine direkten Links auf die Ziele mehr.
  assert.ok(!out.includes('href="https://anny.co/'));
  assert.ok(!out.includes('href="https://tuttenbrocksee.com/nikolaus"'));
  assert.ok(!out.includes('href="https://www.tuttenbrocksee.com"'));

  const hrefs = [...out.matchAll(/href="(https:\/\/www\.emp-access\.de\/nl\/k\/[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  assert.equal(hrefs.length, 4, "Titelbild, Textlink, Taste, Website im Fuß");
  const targets = hrefs.map((h) => {
    const u = new URL(h);
    const token = u.pathname.split("/").pop()!;
    const target = u.searchParams.get("u")!;
    assert.ok(verifyTrackToken(SECRET, token, "k", target), `Signatur passt zu ${target}`);
    return target;
  });
  assert.deepEqual(targets.sort(), [
    "https://anny.co/b/wakeboard?utm_campaign=nikolaus-2026",
    "https://tuttenbrocksee.com/?a=1&b=2",
    "https://tuttenbrocksee.com/nikolaus",
    "https://www.tuttenbrocksee.com",
  ]);

  const pixel = /<img src="(https:\/\/www\.emp-access\.de\/nl\/o\/[^"]+)" width="1" height="1" alt=""/.exec(out);
  assert.ok(pixel, "Zählbild vorhanden");
  assert.ok(out.indexOf(pixel![0]) < out.indexOf("</body>"));
  assert.ok(verifyTrackToken(SECRET, pixel![1].split("/").pop(), "o"));
  // Das Titelbild selbst (src) bleibt, wie es ist.
  assert.ok(out.includes('src="https://example.org/titel.jpg"'));
});

test("applyTracking: jede Mail ein anderes Kürzel", () => {
  const a = applyTracking(render(), { secret: SECRET, origin: ORIGIN, accountId: 1, campaignId: 7 });
  const b = applyTracking(render(), { secret: SECRET, origin: ORIGIN, accountId: 1, campaignId: 7 });
  assert.match(a.mailKey, /^[A-Za-z0-9_-]{12}$/);
  assert.notEqual(a.mailKey, b.mailKey);
});

test("applyTracking: eigene Seiten unter /nl bleiben", () => {
  const html = '<a href="https://www.emp-access.de/nl/bestaetigen?t=x">ok</a></body>';
  const { html: out } = applyTracking(html, { secret: SECRET, origin: ORIGIN, accountId: 1, campaignId: 1, mailKey: KEY });
  assert.ok(out.includes('href="https://www.emp-access.de/nl/bestaetigen?t=x"'));
});

test("classifyLoader: Apple-Datenschutz, Scanner, Menschen", () => {
  assert.equal(classifyLoader("Mozilla/5.0"), "apple");
  assert.equal(classifyLoader(""), "bot");
  assert.equal(classifyLoader(null), "bot");
  assert.equal(classifyLoader("python-requests/2.31"), "bot");
  assert.equal(classifyLoader("Barracuda Sentinel (EE)"), "bot");
  assert.equal(classifyLoader("Mozilla/5.0 (compatible; Googlebot/2.1)"), "bot");
  assert.equal(classifyLoader("WhatsApp/2.23"), "bot");
  assert.equal(
    classifyLoader("Mozilla/5.0 (Windows NT 5.1; rv:11.0) Gecko Firefox/11.0 (via ggpht.com GoogleImageProxy)"),
    "person",
    "Gmail lädt erst beim Öffnen",
  );
  assert.equal(
    classifyLoader("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"),
    "person",
  );
});

test("PIXEL_GIF ist ein GIF", () => {
  assert.equal(PIXEL_GIF.subarray(0, 6).toString("ascii"), "GIF89a");
});

test("urlHash: fest und kurz", () => {
  assert.equal(urlHash("https://a.de/"), urlHash("https://a.de/"));
  assert.notEqual(urlHash("https://a.de/"), urlHash("https://a.de/x"));
  assert.equal(urlHash("https://a.de/").length, 32);
});

test("linkLabels: Taste, Bild, Textlink", () => {
  const labels = linkLabels(blocks);
  assert.equal(labels.get("https://anny.co/b/wakeboard?utm_campaign=nikolaus-2026"), "Jetzt buchen");
  assert.equal(labels.get("https://tuttenbrocksee.com/?a=1&b=2"), "Bild: Nikolaus");
  assert.equal(labels.get("https://tuttenbrocksee.com/nikolaus"), "unserer Website");
});

test("engagementSummary und sumEngagement: Bezug zugestellt, ungezählte fallen raus", () => {
  const a = engagementSummary({ delivered: 100, sent: 110 }, { opened: 40, appleOnly: 20, clicked: 10 }, true);
  assert.deepEqual(a, { tracked: true, base: 100, opened: 40, appleOnly: 20, clicked: 10 });
  const noDelivery = engagementSummary({ delivered: 0, sent: 50 }, { opened: 5, appleOnly: 0, clicked: 1 }, true);
  assert.equal(noDelivery.base, 50);
  const old = engagementSummary({ delivered: 4366, sent: 4947 }, undefined, false);
  assert.deepEqual(old, { tracked: false, base: 4366, opened: 0, appleOnly: 0, clicked: 0 });
  assert.deepEqual(sumEngagement([a, old, noDelivery]), { tracked: true, base: 150, opened: 45, appleOnly: 20, clicked: 11 });
  assert.equal(sumEngagement([old]).tracked, false);
});

test("opensByHour: Stunden ab Start, spätere extra", () => {
  const from = new Date("2026-12-02T14:52:00Z");
  const { buckets, later } = opensByHour(
    [
      new Date("2026-12-02T14:50:00Z"), // Uhr vor: erste Stunde
      new Date("2026-12-02T14:59:00Z"),
      new Date("2026-12-02T15:10:00Z"),
      new Date("2026-12-02T16:59:59Z"),
      new Date("2026-12-02T17:00:00Z"),
    ],
    from,
    3,
  );
  assert.equal(buckets[0].start.toISOString(), "2026-12-02T14:00:00.000Z");
  assert.deepEqual(buckets.map((b) => b.count), [2, 1, 1]);
  assert.equal(later, 1);
});
