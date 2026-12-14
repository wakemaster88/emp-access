import { test } from "node:test";
import assert from "node:assert/strict";
import {
  campaignBrand, confirmMailBlocks, forceColorScheme, inlineHtml, inlineText, isLinkUrl, parseBlocks, renderNewsletterHtml, renderNewsletterText, textOn,
} from "./blocks";
import { publicPageHtml } from "./public-page";

test("parseBlocks: gültige Bausteine, leere Texte fallen weg", () => {
  const r = parseBlocks([
    { type: "heading", text: "  Saisonstart  " },
    { type: "text", text: "" },
    { type: "text", text: "Hallo\r\nWelt" },
    { type: "image", url: "https://example.com/a.jpg", alt: "Lift", link: "https://example.com" },
    { type: "button", label: "Jetzt buchen", url: "https://example.com/buchen" },
    { type: "divider" },
  ]);
  assert.ok("blocks" in r);
  assert.deepEqual(r.blocks, [
    { type: "heading", text: "Saisonstart" },
    { type: "text", text: "Hallo\nWelt" },
    { type: "image", url: "https://example.com/a.jpg", alt: "Lift", link: "https://example.com" },
    { type: "button", label: "Jetzt buchen", url: "https://example.com/buchen" },
    { type: "divider" },
  ]);
});

test("parseBlocks: unsichere Adressen und unbekannte Arten werden abgelehnt", () => {
  assert.ok("error" in parseBlocks([{ type: "image", url: "http://example.com/a.jpg" }]));
  assert.ok("error" in parseBlocks([{ type: "button", label: "x", url: "javascript:alert(1)" }]));
  assert.ok("error" in parseBlocks([{ type: "script" }]));
  assert.ok("error" in parseBlocks("kein Array"));
  assert.ok("error" in parseBlocks(Array.from({ length: 41 }, () => ({ type: "divider" }))));
});

test("inlineHtml: maskiert HTML, setzt fett und sichere Links", () => {
  assert.equal(
    inlineHtml("<b>x</b> **neu** [Buchen](https://a.de/b?x=1&y=2) [böse](javascript:alert(1))", "#000000"),
    '&lt;b&gt;x&lt;/b&gt; <strong>neu</strong> <a href="https://a.de/b?x=1&amp;y=2" style="color:#000000;text-decoration:underline;">Buchen</a> [böse](javascript:alert(1))',
  );
});

test("inlineText: Links als Text mit Adresse", () => {
  assert.equal(inlineText("**Neu:** [Buchen](https://a.de)"), "Neu: Buchen (https://a.de)");
});

test("isLinkUrl: https, mailto und tel", () => {
  assert.ok(isLinkUrl("https://tuttenbrocksee.com"));
  assert.ok(isLinkUrl("mailto:info@tuttenbrocksee.com"));
  assert.ok(isLinkUrl("tel:+49 2521 123"));
  assert.ok(!isLinkUrl("http://tuttenbrocksee.com"));
  assert.ok(!isLinkUrl("javascript:alert(1)"));
});

test("renderNewsletterHtml: Abmeldelink, Pflichtangaben und Vorschauzeile", () => {
  const html = renderNewsletterHtml([{ type: "text", text: "Hallo" }], {
    brand: { accountName: "Tuttenbrocksee", color: "#1a6d73", legalFooter: "Firma GmbH\nStraße 1" },
    preheader: "Neue Angebote",
    unsubscribeUrl: "https://example.com/abmelden?t=abc",
    reason: "Du bekommst diese Mail, weil du den Newsletter bestellt hast.",
  });
  assert.match(html, /Newsletter abbestellen/);
  assert.match(html, /href="https:\/\/example.com\/abmelden\?t=abc"/);
  assert.match(html, /Firma GmbH<br>Straße 1/);
  assert.match(html, /Neue Angebote/);
  assert.doesNotMatch(html, /<script/i);
});

test("renderNewsletterText: Abmeldelink im Text", () => {
  const text = renderNewsletterText([{ type: "heading", text: "Neu" }, { type: "button", label: "Buchen", url: "https://a.de" }], {
    brand: { accountName: "X" },
    unsubscribeUrl: "https://example.com/abmelden",
  });
  assert.match(text, /^NEU\n\nBuchen: https:\/\/a.de/);
  assert.match(text, /Newsletter abbestellen: https:\/\/example.com\/abmelden/);
});

test("confirmMailBlocks: Taste mit dem Bestätigungslink", () => {
  const blocks = confirmMailBlocks("Tuttenbrocksee", "https://example.com/c");
  assert.ok(blocks.some((b) => b.type === "button" && b.url === "https://example.com/c"));
});

test("renderNewsletterHtml: Website-Design mit Logo, Akzentlinie und großer erster Überschrift", () => {
  const html = renderNewsletterHtml(
    [
      { type: "heading", text: "Nikolausfahren" },
      { type: "text", text: "Am 6. Dezember" },
      { type: "heading", text: "Kostüm" },
      { type: "button", label: "Mehr", url: "https://a.de" },
    ],
    { brand: { accountName: "TwinCable", logoUrl: "https://x.de/logo.png", websiteUrl: "https://www.tuttenbrocksee.com" } },
  );
  assert.match(html, /<img src="https:\/\/x.de\/logo.png" alt="TwinCable"/);
  assert.match(html, /border-bottom:4px solid #fbbf24/);
  assert.match(html, /<h1 class="nl-h1 nl-ink"[^>]*>Nikolausfahren<\/h1>/);
  assert.match(html, /<h2[^>]*>Kostüm<\/h2>/);
  assert.match(html, /background:#1a6d73;"><a href="https:\/\/a.de" style="[^"]*color:#ffffff/);
  assert.match(html, />tuttenbrocksee.com<\/a>/);
  assert.match(html, /@media only screen and \(max-width:620px\)/);
  assert.doesNotMatch(html, /fonts.googleapis/);
});

test("renderNewsletterHtml: erstes Bild randlos als Titelbild, eigene Farben", () => {
  const html = renderNewsletterHtml(
    [{ type: "image", url: "https://x.de/a.jpg", alt: "See" }, { type: "text", text: "Hallo" }, { type: "image", url: "https://x.de/b.jpg" }],
    { brand: { accountName: "X", color: "#fbbf24", accentColor: "#ff0000" } },
  );
  assert.match(html, /<img src="https:\/\/x.de\/a.jpg" alt="See" width="600"/);
  assert.match(html, /<img src="https:\/\/x.de\/b.jpg" alt="" width="536"/);
  assert.match(html, /border-bottom:4px solid #ff0000/);
  // Ohne Logo steht der Name im Kopf.
  assert.match(html, /font-weight:700;color:#0f172a;">X<\/div>/);
});

test("renderNewsletterHtml: eigene dunkle Ansicht, Vorschau fest hell oder dunkel", () => {
  const html = renderNewsletterHtml(
    [{ type: "heading", text: "Hallo" }, { type: "text", text: "Mehr [hier](https://a.de)" }, { type: "divider" }],
    { brand: { accountName: "X" } },
  );
  assert.match(html, /<meta name="color-scheme" content="light dark">/);
  const dark = html.slice(html.indexOf("@media (prefers-color-scheme: dark)"));
  assert.match(dark, /\.nl-card\{background:#0f172a!important\}/);
  assert.match(dark, /\.nl-ink\{color:#f8fafc!important\}/);
  // Links auf dunklem Grund heller: Petrol 45 % mit Weiß gemischt.
  assert.match(dark, /\.nl-text a\{color:#81afb2!important\}/);
  assert.match(html, /\[data-ogsc\] \.nl-ink\{/);
  assert.match(html, /<p class="nl-text" style=/);
  assert.match(html, /<hr class="nl-line"/);

  assert.ok(forceColorScheme(html, "dark").includes("@media all{"));
  assert.ok(!forceColorScheme(html, "dark").includes("prefers-color-scheme"));
  assert.ok(forceColorScheme(html, "light").includes("@media not all{"));
});

test("textOn: weiße Schrift auf Petrol, dunkle auf Gelb", () => {
  assert.equal(textOn("#1a6d73"), "#ffffff");
  assert.equal(textOn("#fbbf24"), "#0f172a");
  assert.equal(textOn("#4f46e5"), "#ffffff");
});

test("publicPageHtml: Logo, Akzentlinie und Taste in der Hauptfarbe", () => {
  const html = publicPageHtml({
    title: "Newsletter abbestellen",
    lines: ["Text"],
    emailForm: { label: "Abmeldelink schicken" },
    brand: { accountName: "TwinCable", logoUrl: "https://x.de/logo.png", websiteUrl: "https://www.tuttenbrocksee.com" },
  });
  assert.match(html, /<a href="https:\/\/www.tuttenbrocksee.com"><img src="https:\/\/x.de\/logo.png" alt="TwinCable"/);
  assert.match(html, /border-bottom:4px solid #fbbf24/);
  assert.match(html, /background:#1a6d73;color:#ffffff/);
  assert.doesNotMatch(html, /<script/i);
});

test("parseBlocks: Angebote, Schritte, Hinweis-Box und Dachzeile", () => {
  const r = parseBlocks([
    { type: "heading", text: "Lieblinge", kicker: " Unterm Baum " },
    {
      type: "offers",
      items: [
        { title: "Wakeboard 2 Std.", text: "36 €", image: "https://a.de/w.jpg", alt: "Fahrer", label: "Verschenken", url: "https://a.de/w" },
        { title: "Nur Titel", alt: "ohne Bild fällt weg", label: "ohne Link fällt weg" },
      ],
    },
    { type: "steps", items: [{ title: "Aussuchen", text: "Online wählen" }, { title: "Verschenken" }] },
    { type: "box", kicker: "Für Stammgäste", title: "Abo", text: "Ab 49 €", label: "Ansehen", url: "https://a.de/abo" },
    { type: "box", title: "Nur Titel" },
  ]);
  assert.ok("blocks" in r);
  assert.deepEqual(r.blocks, [
    { type: "heading", text: "Lieblinge", kicker: "Unterm Baum" },
    {
      type: "offers",
      items: [
        { title: "Wakeboard 2 Std.", text: "36 €", image: "https://a.de/w.jpg", alt: "Fahrer", label: "Verschenken", url: "https://a.de/w" },
        { title: "Nur Titel" },
      ],
    },
    { type: "steps", items: [{ title: "Aussuchen", text: "Online wählen" }, { title: "Verschenken" }] },
    { type: "box", kicker: "Für Stammgäste", title: "Abo", text: "Ab 49 €", label: "Ansehen", url: "https://a.de/abo" },
    { type: "box", title: "Nur Titel" },
  ]);
});

test("parseBlocks: neue Bausteine prüfen Grenzen und Adressen", () => {
  const offer = { title: "x" };
  assert.ok("error" in parseBlocks([{ type: "offers", items: [] }]));
  assert.ok("error" in parseBlocks([{ type: "offers", items: [offer, offer, offer, offer] }]));
  assert.ok("error" in parseBlocks([{ type: "offers", items: [{ title: "" }] }]));
  assert.ok("error" in parseBlocks([{ type: "offers", items: [{ title: "x", image: "http://a.de/x.jpg" }] }]));
  assert.ok("error" in parseBlocks([{ type: "offers", items: [{ title: "x", url: "javascript:alert(1)" }] }]));
  assert.ok("error" in parseBlocks([{ type: "steps", items: [{ title: "nur einer" }] }]));
  assert.ok("error" in parseBlocks([{ type: "steps", items: Array.from({ length: 5 }, () => ({ title: "x" })) }]));
  assert.ok("error" in parseBlocks([{ type: "box", title: "" }]));
  assert.ok("error" in parseBlocks([{ type: "box", title: "x", label: "Taste ohne Ziel" }]));
  assert.ok("error" in parseBlocks([{ type: "box", title: "x", url: "https://a.de" }]));
  assert.ok("error" in parseBlocks([{ type: "heading", text: "x", kicker: "k".repeat(61) }]));
});

test("renderNewsletterHtml: Angebote in Spalten, Schritte nummeriert, Box in der Hauptfarbe", () => {
  const html = renderNewsletterHtml(
    [
      { type: "heading", text: "Weihnachten", kicker: "Geschenkidee" },
      {
        type: "offers",
        items: [
          { title: "Wakeboard <2 Std.>", text: "**36 €**", image: "https://a.de/w.jpg", url: "https://a.de/w" },
          { title: "Aquapark", url: "https://a.de/a", label: "Verschenken" },
        ],
      },
      { type: "steps", items: [{ title: "Aussuchen" }, { title: "Bezahlen" }, { title: "Freuen" }] },
      { type: "box", kicker: "Stammgäste", title: "Abo", text: "Ab 49 €", label: "Ansehen", url: "https://a.de/abo" },
    ],
    { brand: { accountName: "TwinCable", color: "#1a6d73", accentColor: "#fbbf24" } },
  );
  assert.match(html, /nl-kicker[^>]*>Geschenkidee</);
  assert.equal((html.match(/class="nl-col" width="50%"/g) ?? []).length, 2);
  assert.equal((html.match(/class="nl-col" width="33%"/g) ?? []).length, 3);
  assert.match(html, /Wakeboard &lt;2 Std\.&gt;/);
  assert.match(html, /<strong>36 €<\/strong>/);
  assert.match(html, />Ansehen&nbsp;&rarr;</);
  assert.match(html, />Verschenken&nbsp;&rarr;</);
  assert.match(html, /class="nl-box" style="background:#1a6d73;/);
  // Taste in der Box: Gelb mit dunkler Schrift.
  assert.match(html, /background:#fbbf24;"><a href="https:\/\/a\.de\/abo" style="[^"]*color:#0f172a;/);
  assert.match(html, /\.nl-col\{display:block!important;width:100%!important/);
});

test("renderNewsletterText: neue Bausteine als lesbarer Text", () => {
  const text = renderNewsletterText(
    [
      { type: "heading", text: "Lieblinge", kicker: "Unterm Baum" },
      { type: "offers", items: [{ title: "SUP", text: "16 €", url: "https://a.de/s" }] },
      { type: "steps", items: [{ title: "Aussuchen", text: "online" }, { title: "Freuen" }] },
      { type: "box", title: "Abo", label: "Ansehen", url: "https://a.de/abo" },
    ],
    { brand: { accountName: "x" } },
  );
  assert.match(text, /Unterm Baum\nLIEBLINGE/);
  assert.match(text, /SUP\n16 €\nAnsehen: https:\/\/a\.de\/s/);
  assert.match(text, /1\. Aussuchen: online\n2\. Freuen/);
  assert.match(text, /ABO\nAnsehen: https:\/\/a\.de\/abo/);
});

test("campaignBrand: eigene Farbe der Aussendung, sonst Einstellungen", () => {
  const brand = { accountName: "Tuttenbrocksee", color: "#1a6d73", accentColor: "#fbbf24", logoUrl: "https://example.com/logo.png" };
  assert.deepEqual(campaignBrand(brand, "#B91C1C"), { ...brand, color: "#b91c1c" });
  assert.equal(campaignBrand(brand, null), brand);
  assert.equal(campaignBrand(brand, ""), brand);
  assert.equal(campaignBrand(brand, "rot"), brand);
  const html = renderNewsletterHtml([{ type: "button", label: "Gutschein", url: "https://example.com" }], {
    brand: campaignBrand(brand, "#b91c1c"),
  });
  assert.match(html, /background:#b91c1c/);
  assert.doesNotMatch(html, /background:#1a6d73/);
  assert.match(html, /#fbbf24/);
});
