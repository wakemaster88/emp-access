import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

/** Lädt public/sw.js in eine Sandbox und gibt die Angaben zur Offline-Seite zurück. */
function loadServiceWorker() {
  const code = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
  const sandbox: Record<string, unknown> = {
    self: { addEventListener() {}, location: { origin: "https://example.test" } },
    URL,
    Map,
    Headers,
    Response,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${code}\n;globalThis.__sw = { OFFLINE_URL, PRECACHE };`, sandbox);
  return sandbox.__sw as { OFFLINE_URL: string; PRECACHE: string[] };
}

test("Offline-Seite ist eine statische Datei und wird beim Installieren vorab geladen", () => {
  const { OFFLINE_URL, PRECACHE } = loadServiceWorker();
  assert.equal(OFFLINE_URL, "/offline.html");
  assert.ok(PRECACHE.includes(OFFLINE_URL));
  const html = readFileSync(join(process.cwd(), "public", OFFLINE_URL), "utf8");
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Keine Verbindung/);
  assert.match(html, /<a class="retry" href="">\s*<svg[\s\S]*?Erneut versuchen\s*<\/a>/);
});

test("Offline-Seite braucht ohne Netz keine weiteren Dateien", () => {
  const html = readFileSync(join(process.cwd(), "public/offline.html"), "utf8");
  assert.doesNotMatch(html, /<script/i, "kein Skript");
  assert.doesNotMatch(html, /<link\b/i, "keine nachgeladenen Stylesheets oder Icons");
  assert.doesNotMatch(html, /\bsrc=/i, "keine Bilder oder Skripte von außen");
  assert.doesNotMatch(html, /url\(/i, "keine Hintergrundbilder oder Schriften");
  assert.doesNotMatch(html, /@import/i);
  // Einziger Verweis: dieselbe Adresse neu laden.
  assert.deepEqual(html.match(/href="[^"]*"/g), ['href=""']);
});

/** Service Worker mit Attrappen für Netz und Cache; gibt die registrierten Ereignisse zurück. */
function runServiceWorker(
  store: Map<string, Response>,
  riderPages = new Map<string, Response>(),
  network: (url: string) => Promise<Response> = async () => {
    throw new TypeError("offline");
  },
) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const added: string[] = [];
  const cache = {
    addAll: async (urls: string[]) => {
      added.push(...urls);
    },
    // Lokale Kopien der Kunden-App, Schlüssel ist die volle Adresse.
    match: async (key: unknown) => riderPages.get(String(key)),
    keys: async () => [],
    put: async (key: unknown, res: Response) => {
      riderPages.set(String(key), res);
    },
    delete: async () => true,
  };
  const sandbox: Record<string, unknown> = {
    self: {
      addEventListener: (type: string, fn: (event: unknown) => void) => (handlers[type] = fn),
      location: { origin: "https://example.test" },
      skipWaiting: () => Promise.resolve(),
    },
    caches: {
      open: async () => cache,
      match: async (url: string) => store.get(url),
      keys: async () => [],
    },
    fetch: async (url: unknown) => network(String(url)),
    URL,
    Map,
    Headers,
    Response,
    Promise,
    Date,
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(join(process.cwd(), "public/sw.js"), "utf8"), sandbox);
  return { handlers, added };
}

async function navigateOffline(path: string, store: Map<string, Response>, riderPages?: Map<string, Response>) {
  const { handlers } = runServiceWorker(store, riderPages);
  let answer: Promise<Response> | null = null;
  handlers.fetch({
    request: { method: "GET", url: `https://example.test${path}`, mode: "navigate", headers: new Headers() },
    preloadResponse: Promise.resolve(undefined),
    respondWith: (p: Promise<Response>) => (answer = p),
    waitUntil: () => {},
  });
  assert.ok(answer, "Service Worker beantwortet die Navigation");
  return answer as Promise<Response>;
}

test("Ohne Netz zeigt der Service Worker die vorab geladene Offline-Seite", async () => {
  const { handlers, added } = runServiceWorker(new Map());
  let installing: Promise<unknown> | null = null;
  handlers.install({ waitUntil: (p: Promise<unknown>) => (installing = p) });
  await installing;
  assert.ok(added.includes("/offline.html"));

  const page = new Response("<!doctype html>offline", { headers: { "Content-Type": "text/html" } });
  const store = new Map([["/offline.html", page]]);
  assert.equal(await (await navigateOffline("/dashboard", store)).text(), "<!doctype html>offline");
  // Kunden-App, deren eigene Offline-Seite (noch) nicht im Cache liegt: die allgemeine.
  const rider = new Response("<!doctype html>offline", { headers: { "Content-Type": "text/html" } });
  assert.equal(
    await (await navigateOffline("/app/abcdefghijklmnopqrstuv", new Map([["/offline.html", rider]]))).text(),
    "<!doctype html>offline",
  );
});

test("Fehlt die Offline-Seite im Cache, kommt eine schlichte Textantwort", async () => {
  const res = await navigateOffline("/dashboard", new Map());
  assert.equal(res.status, 503);
  assert.equal(await res.text(), "Offline");
});

const RIDER_TOKEN = "abcdefghijklmnopqrstuv";

function riderOfflinePage() {
  const html = readFileSync(join(process.cwd(), "public/offline-app.html"), "utf8");
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

/** Gespeicherte Kopie einer Seite der Kunden-App, `ageMs` alt. */
function riderCopy(ageMs = 60_000) {
  return new Response("<!doctype html>start", {
    headers: { "Content-Type": "text/html", "x-emp-cached-at": String(Date.now() - ageMs) },
  });
}

test("Offline-Seite der Kunden-App ist eigenständig und wird vorab geladen", () => {
  const { PRECACHE } = loadServiceWorker();
  assert.ok(PRECACHE.includes("/offline-app.html"));
  const html = readFileSync(join(process.cwd(), "public/offline-app.html"), "utf8");
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<html lang="de">/);
  assert.match(html, /<h1>Gerade offline<\/h1>/);
  assert.doesNotMatch(html, /<script/i, "kein Skript");
  assert.doesNotMatch(html, /<link\b/i, "keine nachgeladenen Stylesheets oder Icons");
  assert.doesNotMatch(html, /\bsrc=/i, "keine Bilder oder Skripte von außen");
  assert.doesNotMatch(html, /url\(/i, "keine Hintergrundbilder oder Schriften");
  assert.doesNotMatch(html, /@import/i);
  // Beide Tasten laden ab Werk dieselbe Adresse neu; „Zum Start“ ist versteckt.
  assert.deepEqual(html.match(/href="[^"]*"/g), ['href=""', 'href=""']);
  assert.match(html, /<a class="btn ghost" data-start hidden id="start" href="">/);
});

test("Kunden-App ohne Netz: eigene Offline-Seite, für /app und /beach", async () => {
  const store = () => new Map([["/offline-app.html", riderOfflinePage()], ["/offline.html", new Response("verwaltung")]]);
  for (const path of [`/app/${RIDER_TOKEN}/awards`, `/beach/${RIDER_TOKEN}`, "/app", "/app/anmelden"]) {
    const html = await (await navigateOffline(path, store())).text();
    assert.match(html, /Gerade offline/, path);
    // Ohne gespeicherte Startseite bleibt „Zum Start“ versteckt.
    assert.match(html, /data-start hidden id="start" href=""/, path);
  }
  // Die Verwaltung behält ihre Seite.
  assert.equal(await (await navigateOffline("/dashboard", store())).text(), "verwaltung");
});

test("Kunden-App ohne Netz: Taste zur gespeicherten Startseite", async () => {
  const store = () => new Map([["/offline-app.html", riderOfflinePage()]]);
  const start = `https://example.test/app/${RIDER_TOKEN}`;

  const html = await (await navigateOffline(`/app/${RIDER_TOKEN}/awards`, store(), new Map([[start, riderCopy()]]))).text();
  assert.match(html, new RegExp(`<a class="btn ghost" id="start" href="/app/${RIDER_TOKEN}">`));
  assert.doesNotMatch(html, / data-start hidden/);
  assert.match(html, /<p>Deine Startseite ist gespeichert/);

  // Beach Pass hat seine eigene Startseite; die Kopie von /app zählt dort nicht.
  const beach = await (await navigateOffline(`/beach/${RIDER_TOKEN}/profil`, store(), new Map([[start, riderCopy()]]))).text();
  assert.match(beach, /data-start hidden id="start" href=""/);

  // Kopie älter als die Aufbewahrung: die App würde sie nicht mehr zeigen.
  const old = await (
    await navigateOffline(`/app/${RIDER_TOKEN}/awards`, store(), new Map([[start, riderCopy(15 * 86_400_000)]]))
  ).text();
  assert.match(old, /data-start hidden id="start" href=""/);

  // Nur Zeichen eines Tokens wandern in die Seite.
  const odd = await (await navigateOffline(`/app/${RIDER_TOKEN}%22%3E/awards`, store(), new Map([[start, riderCopy()]]))).text();
  assert.match(odd, /data-start hidden id="start" href=""/);
});

test("Kunden-App ohne Netz: liegt die gewünschte Seite lokal vor, kommt sie statt der Offline-Seite", async () => {
  const start = `https://example.test/app/${RIDER_TOKEN}`;
  const res = await navigateOffline(`/app/${RIDER_TOKEN}`, new Map([["/offline-app.html", riderOfflinePage()]]), new Map([[start, riderCopy()]]));
  assert.equal(await res.text(), "<!doctype html>start");
});

/** Schickt dem Service Worker die Nachricht RIDER_KEEP und wartet, bis er fertig ist. */
async function keepPages(urls: unknown, riderPages: Map<string, Response>, network?: (url: string) => Promise<Response>) {
  const { handlers } = runServiceWorker(new Map(), riderPages, network);
  let work: Promise<unknown> = Promise.resolve();
  handlers.message({ data: { type: "RIDER_KEEP", urls }, waitUntil: (p: Promise<unknown>) => (work = p) });
  await work;
}

const voucherPage = () => new Response("<!doctype html>gutschein", { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });

test("Kunden-App: offene Gutscheine werden vorab lokal gespeichert", async () => {
  const pages = new Map<string, Response>();
  const asked: string[] = [];
  const voucher = `https://example.test/app/${RIDER_TOKEN}/gutscheine/41`;
  const family = `https://example.test/app/${RIDER_TOKEN}/als/zyxwvutsrqponmlkjihgfe/gutscheine/7`;
  await keepPages([`/app/${RIDER_TOKEN}/gutscheine/41`, family], pages, async (url) => {
    asked.push(url);
    return voucherPage();
  });
  assert.deepEqual(asked, [voucher, family]);
  assert.equal(await pages.get(voucher)!.clone().text(), "<!doctype html>gutschein");
  // Die Kopie trägt ihren Zeitpunkt, damit die App ihr Alter kennt.
  assert.ok(Number(pages.get(voucher)!.headers.get("x-emp-cached-at")) > 0);

  // Eine frische Kopie wird nicht noch einmal geholt.
  asked.length = 0;
  await keepPages([voucher], pages, async (url) => {
    asked.push(url);
    return voucherPage();
  });
  assert.deepEqual(asked, []);
});

test("Kunden-App: vorab gespeichert werden nur Gutschein-Seiten der eigenen Herkunft", async () => {
  const pages = new Map<string, Response>();
  const asked: string[] = [];
  const network = async (url: string) => {
    asked.push(url);
    return voucherPage();
  };
  await keepPages(
    [
      "https://fremd.test/app/abcdefghijklmnopqrstuv/gutscheine/1",
      `/app/${RIDER_TOKEN}/profil`,
      `/app/${RIDER_TOKEN}/gutscheine/1?x=1`,
      `/app/${RIDER_TOKEN}/gutscheine/abc`,
      "/app/kurz/gutscheine/1",
      "/api/rider/abcdefghijklmnopqrstuv/kasse-code",
      42,
    ],
    pages,
    network,
  );
  assert.deepEqual(asked, []);
  assert.equal(pages.size, 0);
  // Keine Liste: nichts passiert.
  await keepPages("nix", pages, network);
  assert.deepEqual(asked, []);
});

test("Kunden-App: ohne Anmeldung oder mit Fehler wird nichts gespeichert", async () => {
  const pages = new Map<string, Response>();
  const url = `/app/${RIDER_TOKEN}/gutscheine/41`;
  await keepPages([url], pages, async () => new Response("", { status: 401 }));
  await keepPages([url], pages, async () => new Response("kaputt", { status: 500, headers: { "Content-Type": "text/html" } }));
  await keepPages([url], pages, async () => new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }));
  await keepPages([url], pages);
  assert.equal(pages.size, 0);
});
