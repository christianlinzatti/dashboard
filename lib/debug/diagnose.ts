import { CACHE_TTL } from "@/lib/cache-policy";

/**
 * Kurzdiagnose aus dem Song-Kontext (Debug-Panel und /debug): die häufigsten Fragen auf einen Blick –
 * Warum keine Lyrics? Warum kein Mikrofon? Läuft überhaupt ein Song? Arbeitet auf dem gesendeten JSON, daher
 * bewusst tolerant gegenüber fehlenden Feldern.
 */
export type Finding = {
  label: string;
  value: string;
  level: "ok" | "warnung" | "fehler" | "info";
  /** Zusatz in kleiner Schrift (z. B. wie lange der Server-Cache das Ergebnis hält, wann er neu fragt) */
  hint?: string;
};

/** Reihenfolge nach Dringlichkeit: Fehler zuerst, dann Warnungen, dann Hinweise und was in Ordnung ist */
const LEVEL_ORDER: Record<Finding["level"], number> = { fehler: 0, warnung: 1, info: 2, ok: 3 };

/** stabil nach Dringlichkeit sortiert (innerhalb einer Stufe bleibt die Reihenfolge der Diagnose) */
export const byUrgency = (items: readonly Finding[]) =>
  items
    .map((f, i) => [f, i] as const)
    .sort((a, b) => LEVEL_ORDER[a[0].level] - LEVEL_ORDER[b[0].level] || a[1] - b[1])
    .map(([f]) => f);

/** Zusammenfassung für die Kopfzeile: „2 Fehler · 1 Warnung“ bzw. „alles in Ordnung“ */
export function summary(items: readonly Finding[]): { text: string; level: Finding["level"] } {
  const n = (l: Finding["level"]) => items.filter((f) => f.level === l).length;
  const [e, w] = [n("fehler"), n("warnung")];
  if (!e && !w) return { text: "alles in Ordnung", level: "ok" };
  const parts = [e && `${e} Fehler`, w && `${w} Warnung${w === 1 ? "" : "en"}`].filter(Boolean);
  return { text: parts.join(" · "), level: e ? "fehler" : "warnung" };
}

/** Haltedauer lesbar: „180 Tage“, „2 h“, „30 min“ */
export function ttlText(seconds: number): string {
  if (seconds >= 2 * DAY_S) return `${Math.round(seconds / DAY_S)} Tage`;
  if (seconds >= DAY_S) return "1 Tag";
  if (seconds >= 3600) return `${Math.round(seconds / 3600)} h`;
  return `${Math.round(seconds / 60)} min`;
}
const DAY_S = 24 * 3600;

/**
 * Was der Server-Cache mit einem Ergebnis macht – damit man im Debug-Panel sieht, ob ein Fehler „hängen bleibt“:
 * Treffer halten lange, Teilergebnisse und „nichts gefunden“ werden bald neu gefragt.
 */
export function cacheHint(
  source: "lyrics" | "info" | "show" | "concerts",
  st: { state?: string; detail?: string } | undefined,
): string | undefined {
  const s = st?.state;
  if (!s || s === "idle" || s === "loading") return undefined;
  if (s === "error") return "nicht im Server-Cache – der Browser versucht es erneut";
  const keep = (sec: number) => `Server-Cache hält das ${ttlText(sec)}`;
  const retry = (sec: number) => `Server-Cache fragt nach ${ttlText(sec)} neu`;
  switch (source) {
    case "lyrics":
      return s === "ok" ? keep(CACHE_TTL.lyricsFound) : retry(CACHE_TTL.lyricsMissing);
    case "info":
      if (s === "missing") return retry(CACHE_TTL.infoMissing);
      return st?.detail ? `Teilergebnis – ${retry(CACHE_TTL.infoPartial)}` : keep(CACHE_TTL.infoFound);
    case "show":
      return s === "ok" ? keep(CACHE_TTL.showBrief) : retry(CACHE_TTL.showBriefMissing);
    case "concerts":
      return st?.detail ? `Teilergebnis – ${retry(CACHE_TTL.concertsPartial)}` : keep(CACHE_TTL.concerts);
  }
}

type Ctx = {
  song?: {
    track?: { title?: string };
    artists?: Array<{ name?: string }>;
    lyrics?: { lines?: unknown };
    status?: {
      lyrics?: { state?: string; provider?: string; detail?: string };
      show?: { state?: string; provider?: string; detail?: string };
      music?: { state?: string; provider?: string; detail?: string };
      wetter?: { state?: string; provider?: string; detail?: string };
      concerts?: { state?: string; detail?: string };
      info?: { state?: string; detail?: string };
    };
    info?: { photos?: Array<{ source?: string }> };
    concerts?: Array<{ distanceKm?: number }>;
    concertArea?: { name?: string; radiusKm?: number };
    show?: { motto?: string };
    memory?: {
      drops?: Array<{ ms?: number; seen?: number }>;
      bpm?: number;
      bpmSeen?: number;
      plays?: number;
      struktur?: { sections?: unknown[] };
      dreier?: { bpm?: number };
    };
  } | null;
  playback?: { isPlaying?: boolean };
  live?: { micState?: string };
  env?: { secureContext?: boolean; micApi?: boolean; origin?: string };
  offset?: { manual?: number; device?: number; song?: number; measured?: { n?: number; spreadMs?: number } | null };
  canvas?: { mode?: string; state?: string; kind?: string; error?: string; theme?: string; ledWall?: boolean };
  ops?: Ops;
};

/** Betrieb: Verbindungen, Server-Cache, gescheiterte oder ungültige Antworten (vom Debug-Panel gesammelt) */
export type Ops = {
  online?: boolean;
  /** /api/health – oder null, wenn der Server nicht antwortet */
  health?: {
    ok?: boolean;
    production?: boolean;
    cache?: { backend?: string; ok?: boolean; latencyMs?: number; error?: string };
    warnings?: string[];
    /** Einrichtung je Funktion (aus dem Register, siehe lib/setup/registry.ts) */
    setup?: Array<{
      id?: string;
      label?: string;
      state?: string;
      essential?: boolean;
      missing?: string[];
      extras?: { set?: string[]; recommended?: string[] };
      without?: string;
      docs?: string;
    }>;
  } | null;
  bridge?: { state?: string; attempt?: number; retryAt?: number | null; everConnected?: boolean };
  /** Quellen mit Fehler (netHealth) */
  sources?: Record<string, { error?: { kind?: string; detail?: string; at?: number } | null; failures?: number }>;
  /** Bereiche der Oberfläche: abgefangene Fehler und Renderzeiten (components/dashboard/Feature.tsx) */
  features?: Record<
    string,
    { renders?: number; maxMs?: number; slow?: number; errors?: number; lastError?: { message?: string; at?: number } }
  >;
  /** Service Worker aktiv (Offline-Speicher für Seiten und Songdaten) */
  serviceWorker?: boolean;
  /** Uhrzeit beim Sammeln (für „vor 12 s“) */
  at?: number;
};

const SOURCE_LABEL: Record<string, string> = {
  server: "Server",
  spotify: "Spotify (Wiedergabe)",
  lyrics: "Lyrics-Dienst",
  info: "Info-Dienst",
  show: "Regie",
  tempo: "Tempo",
  wetter: "Wetterdienst",
  entdecken: "Neu für dich",
  persoenlich: "Persönliches",
  "spotify-bibliothek": "Spotify-Bibliothek",
  "spotify-zuletzt": "Zuletzt gehört",
  health: "Betriebsstatus",
};

/**
 * Einrichtung (gleiche Quelle wie .env.example und die Anleitung): fehlende Pflicht-Funktionen als Fehler, nicht
 * eingerichtete Erweiterungen als Hinweis mit dem Abschnitt der Anleitung, alles Laufende in einer Zeile.
 */
export function setupFindings(setup: NonNullable<NonNullable<Ops["health"]>["setup"]>, production: boolean): Finding[] {
  const out: Finding[] = [];
  const doc = (f: { docs?: string }) => (f.docs ? `Anleitung: README ${f.docs}` : undefined);
  for (const f of setup) {
    // der Server-Cache hat seine eigene Zeile (mit Erreichbarkeit)
    if (f.id === "cache") continue;
    if (f.state === "fehlt")
      out.push({
        label: `Einrichtung: ${f.label ?? f.id}`,
        value: `${(f.missing ?? []).join(", ")} fehlt – ${f.without ?? "nicht verfügbar"}`,
        level: f.essential ? "fehler" : "info",
        hint: doc(f),
      });
    else if (f.state === "aus")
      out.push({ label: `Einrichtung: ${f.label ?? f.id}`, value: "abgeschaltet", level: "info", hint: doc(f) });
    else if (production && f.extras?.recommended?.length)
      out.push({
        label: `Einrichtung: ${f.label ?? f.id}`,
        value: `läuft – empfohlen: ${f.extras.recommended.join(", ")}`,
        level: "info",
        hint: doc(f),
      });
  }
  const active = setup.filter((f) => f.state === "aktiv").map((f) => f.label ?? f.id);
  if (active.length) out.push({ label: "Eingerichtet", value: active.join(" · "), level: "ok" });
  return out;
}

/** so lange (ms) darf ein einzelnes Rendern eines Bereichs höchstens dauern, bevor es auffällt */
const SLOW_FEATURE_MS = 50;

/** Bereiche: abgestürzte (Fehlergrenze hat gegriffen) und auffällig langsame */
export function featureFindings(features: NonNullable<Ops["features"]>): Finding[] {
  const out: Finding[] = [];
  for (const [name, f] of Object.entries(features)) {
    if (f.errors)
      out.push({
        label: `Bereich ${name}`,
        value: `${f.errors}× abgestürzt${f.lastError?.message ? ` (${f.lastError.message})` : ""} – ausgeblendet, mit dem nächsten Song neu versucht; alles andere läuft weiter`,
        level: "fehler",
      });
    else if ((f.maxMs ?? 0) > SLOW_FEATURE_MS)
      out.push({
        label: `Bereich ${name}`,
        value: `langsam: bis ${f.maxMs} ms je Rendern (${f.slow ?? 0}× über einem Bild, ${f.renders ?? 0} gesamt)`,
        level: "warnung",
      });
  }
  return out;
}

/** Betrieb zuerst: Netz, Server, Server-Cache (Redis), Bridge, gescheiterte und kaputte Antworten */
export function opsFindings(o: Ops): Finding[] {
  const out: Finding[] = [];
  if (o.online === false) out.push({ label: "Netz", value: "offline – das Gerät hat keine Netzverbindung", level: "fehler" });
  const h = o.health;
  if (h === null) out.push({ label: "Server", value: "antwortet nicht (Betriebsstatus nicht abrufbar)", level: "fehler" });
  else if (h?.cache) {
    const c = h.cache;
    if (c.backend === "redis")
      out.push(
        c.ok
          ? { label: "Server-Cache", value: `Upstash Redis erreichbar (${c.latencyMs ?? "?"} ms)`, level: "ok" }
          : {
              label: "Server-Cache",
              value: `Upstash Redis nicht erreichbar: ${c.error ?? "Fehler"} – Server arbeitet ohne Cache (langsamer, mehr Anfragen an die Quellen)`,
              level: "fehler",
            },
      );
    else
      out.push({
        label: "Server-Cache",
        value: h.production
          ? "nur Arbeitsspeicher – in Produktion Upstash Redis verbinden (Einstellungen, Alexa-Stand und Cache gehen sonst verloren)"
          : "nur Arbeitsspeicher (Entwicklung – in Produktion Upstash Redis)",
        level: h.production ? "fehler" : "info",
      });
  }
  out.push(...setupFindings(h?.setup ?? [], !!h?.production));
  const b = o.bridge;
  if (b?.everConnected && b.state !== "verbunden") {
    const wait = b.retryAt && o.at ? Math.max(0, Math.ceil((b.retryAt - o.at) / 1000)) : null;
    out.push({
      label: "Pi-Bridge",
      value: `getrennt – ${wait !== null ? `neuer Versuch in ${wait} s` : "verbindet …"}${b.attempt ? ` (${b.attempt}. Versuch)` : ""}`,
      level: "warnung",
    });
  } else if (b?.state === "verbunden") out.push({ label: "Pi-Bridge", value: "verbunden", level: "ok" });
  for (const [name, s] of Object.entries(o.sources ?? {})) {
    if (!s.error || name === "server") continue;
    const ago = s.error.at && o.at ? ` (vor ${Math.max(0, Math.round((o.at - s.error.at) / 1000))} s)` : "";
    out.push({
      label: SOURCE_LABEL[name] ?? name,
      value: `${s.error.detail ?? s.error.kind ?? "Fehler"}${s.failures && s.failures > 1 ? ` · ${s.failures}× in Folge` : ""}${ago}`,
      level: s.error.kind === "ungueltig" ? "fehler" : "warnung",
    });
  }
  out.push(...featureFindings(o.features ?? {}));
  if (o.sources?.server?.error)
    out.push({ label: "Server", value: `nicht erreichbar (${o.sources.server.error.detail ?? "Netzfehler"})`, level: "fehler" });
  return out;
}

const ENABLE_CANVAS = "in /einstellungen „Spotify Canvas“ wählen (oder Steuerleiste: „Canvas: aus“ antippen)";

/** Warum (k)eine Spotify Canvas zu sehen ist */
export function canvasFinding(c: NonNullable<Ctx["canvas"]>): Finding {
  const label = "Canvas";
  if (!c.mode || c.mode === "aus") return { label, value: `aus – ${ENABLE_CANVAS}`, level: "info" };
  if (c.state === "laedt") return { label, value: "wird geladen …", level: "info" };
  if (c.state === "fehler")
    return { label, value: `Spotify liefert keine: ${c.error ?? "Fehler"} (siehe „Spotify-Zugriff“)`, level: "warnung" };
  if (c.state !== "da") return { label, value: "dieser Song hat bei Spotify keine Canvas", level: "info" };
  if (c.mode === "vollbild") return { label, value: `läuft als Vollbild (${c.kind ?? "Video"})`, level: "ok" };
  if (c.ledWall) return { label, value: `läuft auf der LED-Wand (Bühne „${c.theme ?? "?"}“)`, level: "ok" };
  return {
    label,
    value: `vorhanden, aber Bühne „${c.theme ?? "?"}“ hat keine LED-Wand – nur Club, Festival und Stadion zeigen sie (oder „Vollbild“ wählen)`,
    level: "warnung",
  };
}

const sec = (ms: number) => `${ms >= 0 ? "+" : "−"}${(Math.abs(ms) / 1000).toFixed(1).replace(".", ",")} s`;

const MIC: Record<string, Omit<Finding, "label">> = {
  aus: { value: "aus – in der Steuerleiste (Bildschirm antippen) „Mikro an“ tippen; erst dann fragt der Browser", level: "info" },
  startet: { value: "startet … (Berechtigungsabfrage offen?)", level: "warnung" },
  aktiv: { value: "aktiv", level: "ok" },
  verweigert: {
    value: "verweigert – im Browser die Mikrofon-Berechtigung für diese Seite erlauben (Schloss-Symbol in der Adresszeile)",
    level: "fehler",
  },
  "nicht-verfuegbar": {
    value: "nicht verfügbar – kein Mikrofon gefunden oder unsichere Verbindung (nur https oder localhost erlaubt)",
    level: "fehler",
  },
  fehler: { value: "Fehler beim Start (Mikrofon belegt?)", level: "fehler" },
};

const LYRICS_LEVEL: Record<string, Finding["level"]> = {
  ok: "ok",
  loading: "info",
  idle: "info",
  missing: "warnung",
  error: "fehler",
};

export function diagnose(ctx: Ctx): Finding[] {
  const out: Finding[] = ctx.ops ? opsFindings(ctx.ops) : [];
  const song = ctx.song;
  if (!song)
    return [...out, { label: "Song", value: "kein Song – Spotify spielt nichts oder ist nicht angemeldet", level: "warnung" }];
  if (ctx.canvas) out.push(canvasFinding(ctx.canvas));
  out.push({
    label: "Song",
    value: `${song.track?.title ?? "?"} – ${(song.artists ?? []).map((a) => a.name).join(", ")} · ${ctx.playback?.isPlaying ? "spielt" : "pausiert"}`,
    level: "info",
  });
  const l = song.status?.lyrics;
  const lines = Array.isArray(song.lyrics?.lines)
    ? song.lyrics.lines.length
    : typeof song.lyrics?.lines === "string"
      ? song.lyrics.lines
      : null;
  out.push({
    label: "Lyrics",
    value: [
      l?.state ?? "unbekannt",
      l?.provider && `von ${l.provider}`,
      lines !== null && `${typeof lines === "number" ? `${lines} Zeilen` : lines}`,
      l?.detail,
    ]
      .filter(Boolean)
      .join(" · "),
    level: LYRICS_LEVEL[l?.state ?? ""] ?? "warnung",
    hint: cacheHint("lyrics", l),
  });
  out.push({ ...showFinding(song.status?.show, !!song.show), hint: cacheHint("show", song.status?.show) });
  // Stimmung und Songtyp mit den Quellen, die abgestimmt haben (lib/song-context/charakter.ts)
  const charakter = song.status?.music?.detail;
  if (charakter) out.push({ label: "Charakter", value: charakter, level: "info" });
  out.push({ ...infoFinding(song), hint: cacheHint("info", song.status?.info) });
  out.push({ ...concertFinding(song), hint: cacheHint("concerts", song.status?.concerts) });
  // echtes Wetter am Heimatort (Open-Meteo); der Ort selbst steht hier nicht
  const wetter = song.status?.wetter;
  if (wetter)
    out.push({
      label: "Wetter",
      value: wetter.detail ?? wetter.state ?? "unbekannt",
      level: wetter.state === "error" ? "warnung" : "info",
    });
  const mem = song.memory;
  out.push({
    label: "Song-Gedächtnis",
    value: mem
      ? `${mem.plays ?? 0}× mit Mikrofon gehört · ${mem.drops?.length ?? 0} Drops bekannt${mem.bpm ? ` · ${mem.bpm} BPM ${mem.bpmSeen ?? 1}× gemessen` : ""}${mem.struktur?.sections ? ` · Aufbau aus dem Klang (${mem.struktur.sections.length} Abschnitte)` : ""}${mem.dreier ? ` · Dreiertakt gehört (${mem.dreier.bpm} BPM)` : ""}`
      : "noch nichts gemessen – mit eingeschaltetem Mikrofon merkt sich das Dashboard Drops, Tempo und Aufbau",
    level: mem?.drops?.length ? "ok" : "info",
  });
  if (ctx.offset) {
    const o = ctx.offset;
    const parts = [
      `von Hand ${sec(o.manual ?? 0)}`,
      `Lautsprecher ${sec(o.device ?? 0)}`,
      ...(o.song ? [`dieser Song ${sec(o.song)}`] : []),
    ];
    out.push({
      label: "Lyrics-Versatz",
      value: `${parts.join(" · ")}${o.measured ? ` · gemessen an ${o.measured.n} Einsätzen (±${o.measured.spreadMs} ms)` : " · noch nicht gemessen (Mikrofon an, Gesang)"}`,
      level: o.measured ? "ok" : "info",
    });
  }
  const mic = MIC[ctx.live?.micState ?? "aus"] ?? { value: ctx.live?.micState ?? "?", level: "info" as const };
  out.push({ label: "Mikrofon", ...mic });
  if (ctx.env) {
    if (ctx.env.secureContext === false)
      out.push({
        label: "Verbindung",
        value: `unsicher (${ctx.env.origin ?? "http"}) – Mikrofon nur über https oder http://localhost`,
        level: "fehler",
      });
    else if (ctx.env.micApi === false)
      out.push({ label: "Verbindung", value: "Browser bietet kein Mikrofon an (getUserMedia fehlt)", level: "fehler" });
  }
  return out;
}

/** KI-Regie: wurde die KI gefragt (Modellname) oder lief die Show nach festen Regeln? */
function showFinding(s: { state?: string; provider?: string; detail?: string } | undefined, hasBrief: boolean): Finding {
  const label = "KI-Regie";
  const extra = s?.detail ? ` · ${s.detail}` : "";
  switch (s?.state) {
    case "ok":
      return s.provider && s.provider !== "regeln"
        ? { label, value: `ja – ${s.provider}${hasBrief ? " (Bühne, Abschnitte, Motto)" : ""}${extra}`, level: "ok" }
        : { label, value: `nein – feste Regeln${extra}`, level: "info" };
    case "missing":
      return {
        label,
        value: s.detail ? `nein – ${s.detail}, Show nach festen Regeln` : "nein – keine KI eingerichtet, Show nach festen Regeln",
        level: s.detail ? "warnung" : "info",
      };
    case "loading":
      return { label, value: "wird gefragt …", level: "info" };
    case "error":
      return { label, value: `Fehler${extra}`, level: "fehler" };
    default:
      return { label, value: "noch nicht gefragt", level: "info" };
  }
}

/** Umgebung des Browsers, in dem das Dashboard läuft (fürs Debug-Panel und den Versand an /debug) */
export function browserEnv() {
  if (typeof window === "undefined") return undefined;
  return {
    secureContext: window.isSecureContext,
    micApi: !!navigator.mediaDevices?.getUserMedia,
    origin: location.origin,
    userAgent: navigator.userAgent,
  };
}

/** Konzerttermine: wie viele, wie viele im Umkreis, fehlende Quellen (Details unter „Konzerttermine“) */
function concertFinding(song: NonNullable<Ctx["song"]>): Finding {
  const st = song.status?.concerts;
  if (!st && !song.concerts) return { label: "Konzerte", value: "noch nicht geladen", level: "info" };
  const list = song.concerts ?? [];
  const radius = song.concertArea?.radiusKm ?? 200;
  const near = list.filter((c) => c.distanceKm !== undefined && c.distanceKm <= radius).length;
  const parts = [
    `${list.length} Termin${list.length === 1 ? "" : "e"}`,
    `${near} im Umkreis von ${radius} km${song.concertArea?.name ? ` um ${song.concertArea.name}` : ""}`,
    st?.detail,
  ];
  return { label: "Konzerte", value: parts.filter(Boolean).join(" · "), level: st?.detail ? "warnung" : "ok" };
}

const SOURCE_NAME: Record<string, string> = { commons: "Wikipedia", theaudiodb: "TheAudioDB", flickr: "Flickr", demo: "Demo" };

/** Infos und Fotos: wie viele Fotos aus welcher Quelle, welche Quelle ausgefallen ist (mit Abhilfe) */
function infoFinding(song: NonNullable<Ctx["song"]>): Finding {
  const st = song.status?.info;
  if (!st || st.state === "idle" || st.state === "loading")
    return { label: "Infos & Fotos", value: st?.state === "loading" ? "lädt …" : "noch nicht geladen", level: "info" };
  const photos = song.info?.photos ?? [];
  const bySource = new Map<string, number>();
  for (const p of photos)
    bySource.set(SOURCE_NAME[p.source ?? ""] ?? "andere", (bySource.get(SOURCE_NAME[p.source ?? ""] ?? "andere") ?? 0) + 1);
  const counts = [...bySource].map(([k, n]) => `${k} ${n}`).join(", ");
  const throttled = /\b429\b|ausgelastet/.test(st.detail ?? "");
  const parts = [
    st.state === "missing"
      ? "nichts gefunden"
      : `${photos.length} Foto${photos.length === 1 ? "" : "s"}${counts ? ` (${counts})` : ""}`,
    st.detail,
    throttled ? "Tipp: INFO_CONTACT (E-Mail) setzen – Wikimedia/MusicBrainz drosseln anonyme Server seltener" : null,
  ];
  return {
    label: "Infos & Fotos",
    value: parts.filter(Boolean).join(" · "),
    level: st.detail ? "warnung" : st.state === "missing" ? "info" : "ok",
  };
}
