/*
 * Service Worker von Sonic Stage – damit das Dashboard bei Verbindungsproblemen nicht leer bleibt:
 *
 * - Seiten (Startseite, Einstellungen, Fernbedienung): zuerst das Netz (neue Versionen kommen sofort an), ohne Netz
 *   die zuletzt geladene Fassung, sonst eine kleine Offline-Seite
 * - Programmteile (/_next/static, mit Prüfsumme im Namen): aus dem Cache, sonst Netz
 * - Songdaten (Lyrics, Infos, Regie, Tempo, Persönliches, zuletzt gehört, Einstellungen, Song-Gedächtnis): zuerst das
 *   Netz; antwortet es nicht rechtzeitig oder gar nicht, die zuletzt geladene Antwort (Kopfzeile x-ss-offline: 1)
 * - alles andere (Spotify-Wiedergabe, Anmeldung, Steuerung, Fotos, Videos) geht unverändert ans Netz
 *
 * Beim Abmelden werden die gespeicherten Songdaten gelöscht.
 */
const VERSION = "v1";
const PAGES_CACHE = `ss-seiten-${VERSION}`;
const STATIC_CACHE = `ss-programm-${VERSION}`;
const DATA_CACHE = `ss-daten-${VERSION}`;
const CACHES = [PAGES_CACHE, STATIC_CACHE, DATA_CACHE];

const PAGES = ["/", "/einstellungen", "/fernbedienung"];
const DATA_APIS = [
  "/api/lyrics",
  "/api/info",
  "/api/show",
  "/api/tempo",
  "/api/personal",
  "/api/recent",
  "/api/prefs",
  "/api/song-memory",
];
/** so lange warten Seiten bzw. Songdaten aufs Netz, bevor eine gespeicherte Fassung einspringt (falls vorhanden) */
const PAGE_TIMEOUT_MS = 4000;
const DATA_TIMEOUT_MS = 8000;
/** höchstens so viele Einträge je Cache (älteste fliegen raus) */
const LIMITS = { [DATA_CACHE]: 80, [STATIC_CACHE]: 250 };

self.addEventListener("install", (event) => {
  // Seiten vorab holen – schlägt das fehl (offline installiert), werden sie beim ersten Besuch gespeichert
  event.waitUntil(
    caches
      .open(PAGES_CACHE)
      .then((c) => Promise.all(PAGES.map((p) => c.add(new Request(p, { cache: "reload" })).catch(() => undefined))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("ss-") && !CACHES.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Abmelden: gespeicherte persönliche Daten weg
  if (req.method === "POST" && url.pathname === "/api/auth/logout") {
    event.waitUntil(caches.delete(DATA_CACHE));
    return;
  }
  if (req.method !== "GET") return;
  if (req.mode === "navigate" && PAGES.includes(url.pathname)) {
    event.respondWith(page(event, url.pathname));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(event, req));
    return;
  }
  if (DATA_APIS.includes(url.pathname)) event.respondWith(networkFirst(event, req, DATA_CACHE, DATA_TIMEOUT_MS));
});

/** Seite: Netz zuerst, gespeichert unter dem Pfad ohne Suchparameter (/?demo=… teilt sich die Fassung von /) */
async function page(event, path) {
  const cache = await caches.open(PAGES_CACHE);
  const key = new Request(path);
  const fresh = fetch(event.request).then((res) => {
    if (res.ok && res.type === "basic") event.waitUntil(cache.put(key, res.clone()));
    return res;
  });
  event.waitUntil(fresh.catch(() => undefined));
  let res;
  try {
    res = await withTimeout(fresh, PAGE_TIMEOUT_MS, () => cache.match(key));
  } catch {
    res = undefined; // kein Netz
  }
  if (res && (res.ok || res.status < 500)) return res;
  return (await cache.match(key)) ?? (await cache.match("/")) ?? res ?? offlinePage();
}

async function cacheFirst(event, req) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) event.waitUntil(cache.put(req, res.clone()).then(() => trim(STATIC_CACHE)));
  return res;
}

/** Netz zuerst; antwortet es nicht in `timeoutMs`, die gespeicherte Antwort (das Netz aktualisiert im Hintergrund) */
async function networkFirst(event, req, name, timeoutMs) {
  const cache = await caches.open(name);
  const fresh = fetch(req).then((res) => {
    if (res.ok) event.waitUntil(cache.put(req, res.clone()).then(() => trim(name)));
    return res;
  });
  event.waitUntil(fresh.catch(() => undefined));
  const stale = async () => {
    const hit = await cache.match(req);
    return hit ? marked(hit) : undefined;
  };
  try {
    const res = await withTimeout(fresh, timeoutMs, stale);
    // Fehlerantwort (z. B. 502, Dienst ausgefallen): lieber die letzte gute Antwort
    if (!res.ok && res.status >= 500) return (await stale()) ?? res;
    return res;
  } catch {
    return (await stale()) ?? Response.json({ error: "Offline – keine gespeicherte Antwort." }, { status: 503 });
  }
}

/** Ergebnis des Netzes – oder nach `ms` die Ersatzantwort, falls es eine gibt (sonst weiter aufs Netz warten) */
function withTimeout(fresh, ms, fallback) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(async () => {
      const alt = await fallback();
      if (alt && !settled) {
        settled = true;
        resolve(alt);
      }
    }, ms);
    fresh.then(
      (res) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(res);
        }
      },
      (err) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      },
    );
  });
}

/** gespeicherte Antwort kennzeichnen (Kurzdiagnose: „aus dem Offline-Speicher“) */
function marked(res) {
  const headers = new Headers(res.headers);
  headers.set("x-ss-offline", "1");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

async function trim(name) {
  const max = LIMITS[name];
  if (!max) return;
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(k);
}

function offlinePage() {
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>⚠ Offline · Sonic Stage</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05030a;color:#fff;font:20px system-ui,sans-serif;text-align:center}p{opacity:.7}</style></head>
<body><main><h1>Keine Verbindung</h1><p>Sonic Stage lädt neu, sobald das Netz wieder da ist.</p></main>
<script>addEventListener("online",()=>location.reload());setInterval(()=>navigator.onLine&&location.reload(),15000)</script></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
