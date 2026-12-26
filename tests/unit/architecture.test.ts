import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  ENV,
  envExample,
  FEATURES,
  features,
  SETUP_BEGIN,
  SETUP_END,
  setupStatus,
  mdCell,
  setupTable,
  SOURCES,
} from "@/lib/setup/registry";
import { sourceUrl } from "@/lib/setup/sources";
import { api, LIST_SEP } from "@/lib/api/contracts";
import { apiUrl, callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";
import { createSongContextStore } from "@/lib/song-context/store";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { Fetched } from "@/lib/net/validated";
import { featureFindings, setupFindings } from "@/lib/debug/diagnose";
import { featureHealth } from "@/lib/live/feature-health";

afterEach(() => vi.useRealTimers());

/** Text wörtlich in einem regulären Ausdruck (alle Sonderzeichen maskiert) */
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** alle .ts/.tsx-Dateien unter einem Ordner */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === "node_modules" ? [] : files(p);
    return /\.tsx?$/.test(f) ? [p] : [];
  });
}
const code = [...files("lib"), ...files("app"), ...files("components")].filter((f) => !f.includes("fixtures"));

describe("Register: Umgebungsvariablen, Funktionen, Quellen", () => {
  it("jede Variable, die der Code liest, steht im Register (und damit in .env.example und der Anleitung)", () => {
    const used = new Set<string>();
    for (const f of code)
      for (const m of readFileSync(f, "utf8").matchAll(/(?:process\.)?env\.([A-Z][A-Z0-9_]{3,})\b/g)) used.add(m[1]!);
    // NEXT_PUBLIC_APP_VERSION setzt next.config.ts selbst (Commit), niemand trägt sie ein
    const technical = new Set(["NODE_ENV", "VITEST", "CI", "NEXT_PUBLIC_APP_VERSION"]);
    const known = new Set(ENV.map((e) => e.key));
    expect([...used].filter((k) => !technical.has(k) && !known.has(k)).sort()).toEqual([]);
  });

  it(".env.example und die Konfigurationstabelle der README sind aktuell (npm run docs:setup)", () => {
    expect(readFileSync(".env.example", "utf8")).toBe(envExample());
    const readme = readFileSync("README.md", "utf8");
    const part = readme.slice(readme.indexOf(SETUP_BEGIN), readme.indexOf(SETUP_END) + SETUP_END.length);
    expect(part).toBe(setupTable());
  });

  it("Doku-Anker der Funktionen gibt es in der README", () => {
    const anchors = new Set(
      [...readFileSync("README.md", "utf8").matchAll(/^#{2,3} (.+)$/gm)].map(
        (m) =>
          "#" +
          m[1]!
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\s-]/gu, "")
            .trim()
            .replace(/\s/g, "-"),
      ),
    );
    for (const f of Object.values(FEATURES)) expect(anchors, `${f.id}: ${f.docs}`).toContain(f.docs);
  });

  it("keine verstreuten API-Adressen: Provider bauen URLs über sourceUrl()", () => {
    const hosts = Object.values(SOURCES).map((s) => s.base.replace(/^https:\/\//, "").split("/")[0]!);
    const offenders: string[] = [];
    for (const f of code) {
      if (f.startsWith("lib/setup/") || f.includes("concerts/shared")) continue;
      const text = readFileSync(f, "utf8");
      for (const h of hosts)
        for (const m of text.matchAll(
          new RegExp(
            `https://${escapeRegExp(h)}(/(api|ws|v1|v2|rest|w/|2\\.0|search|services|discovery|wiki/Special|track/isrc|color-lyrics|canvaz)[^"'\`\\s]*)`,
            "g",
          ),
        ))
          offenders.push(`${f}: ${m[0]}`);
    }
    expect(offenders).toEqual([]);
  });

  it("Markdown-Zellen: Backslash und senkrechter Strich werden maskiert", () => {
    expect(mdCell("a|b\\c")).toBe("a\\|b\\\\c");
    expect(escapeRegExp("a.b*c\\d")).toBe("a\\.b\\*c\\\\d");
  });

  it("sourceUrl: Basis, Pfad und Suchparameter (undefinierte fallen weg)", () => {
    expect(sourceUrl("lrclib", "/get", { track_name: "A B", x: undefined, n: 3 })).toBe(
      "https://lrclib.net/api/get?track_name=A+B&n=3",
    );
    expect(sourceUrl("lastfm", "/", new URLSearchParams({ method: "x" }))).toBe("https://ws.audioscrobbler.com/2.0/?method=x");
    expect(sourceUrl("musixmatch", "macro.subtitles.get")).toBe("https://apic-desktop.musixmatch.com/ws/1.1/macro.subtitles.get");
    for (const s of Object.values(SOURCES)) expect(s.base).toMatch(/^https:\/\/[^/]+(\/[\w./-]*[^/])?$/);
  });

  it("Einrichtungsstand je Funktion – nur Namen, nie Werte", () => {
    const none = setupStatus({});
    const by = (list: ReturnType<typeof setupStatus>, id: string) => list.find((f) => f.id === id)!;
    expect(none.map((f) => f.id)).toEqual([...features]);
    expect(by(none, "spotify")).toMatchObject({
      state: "fehlt",
      essential: true,
      missing: ["SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET", "SESSION_SECRET"],
    });
    expect(by(none, "lyrics").state).toBe("aktiv"); // läuft ohne Schlüssel
    expect(by(none, "regie")).toMatchObject({ state: "fehlt", missing: ["ANTHROPIC_API_KEY"] });
    const env = {
      SPOTIFY_CLIENT_ID: "id",
      SPOTIFY_CLIENT_SECRET: "geheim",
      SESSION_SECRET: "x".repeat(40),
      KV_REST_API_URL: "u",
      KV_REST_API_TOKEN: "t",
      OPENAI_API_KEY: "sk-geheim",
    };
    const set = setupStatus(env);
    expect(by(set, "spotify").state).toBe("aktiv");
    expect(by(set, "cache").state).toBe("aktiv"); // Vercel-Marketplace-Variante
    expect(by(set, "regie")).toMatchObject({ state: "aktiv", extras: { set: ["OPENAI_API_KEY"] } });
    expect(by(set, "spotify").extras.recommended).toEqual(["ALLOWED_SPOTIFY_USERS"]);
    expect(JSON.stringify(set)).not.toMatch(/geheim|sk-/);
    expect(by(setupStatus({ ...env, SESSION_SECRET: "kurz" }), "spotify")).toMatchObject({
      state: "fehlt",
      missing: ["SESSION_SECRET (mind. 32 Zeichen)"],
    });
  });

  it("Kurzdiagnose: fehlende Pflicht ist ein Fehler mit Abschnitt der Anleitung, Erweiterungen nur Hinweise", () => {
    const f = setupFindings(setupStatus({}), true);
    expect(f.find((x) => x.label === "Einrichtung: Spotify-Anmeldung")).toMatchObject({
      level: "fehler",
      hint: "Anleitung: README #spotify-einrichten",
    });
    expect(f.find((x) => x.label === "Einrichtung: KI-Regie")).toMatchObject({ level: "info" });
    expect(f.some((x) => x.label.includes("Server-Cache"))).toBe(false); // hat eine eigene Zeile
    expect(f.find((x) => x.label === "Eingerichtet")!.value).toContain("Lyrics");
  });
});

describe("Exporte", () => {
  it("exportiert wird nur, was eine andere Datei braucht (sonst `export` weglassen)", () => {
    const alle = ["app", "bridge", "components", "lib", "playwright", "scripts", "tests"].flatMap((d) =>
      readdirSync(d, { recursive: true, encoding: "utf8" })
        .filter((f) => /\.(tsx?|m[jt]s)$/.test(f) && !f.includes("node_modules"))
        .map((f) => join(d, f)),
    );
    for (const f of readdirSync(".")) if (/\.(tsx?|m[jt]s)$/.test(f)) alle.push(f);
    const texte = new Map(alle.map((f) => [f, readFileSync(f, "utf8")]));
    const inDateien = new Map<string, number>();
    for (const t of texte.values()) for (const w of new Set(t.match(/[\w$]+/g))) inDateien.set(w, (inDateien.get(w) ?? 0) + 1);
    const unnoetig: string[] = [];
    for (const [f, t] of texte)
      if (/^(lib|components)\//.test(f))
        for (const m of t.matchAll(/^export (?:async )?(?:function\*?|const|let|class|type|interface|enum) ([\w$]+)/gm))
          if (inDateien.get(m[1]!) === 1) unnoetig.push(`${f}: ${m[1]}`);
    expect(unnoetig).toEqual([]);
  });
});

/** Längste Datei heute: 867 Zeilen. Wer die Grenze erreicht, teilt nach Thema (Vorbild: components/stage/figur/) statt sie anzuheben */
const MAX_ZEILEN = 900;

describe("Dateigröße", () => {
  it(`keine Quelldatei hat mehr als ${MAX_ZEILEN} Zeilen`, () => {
    const zuLang = ["app", "components", "lib"]
      .flatMap(files)
      .map((f) => ({ f, zeilen: readFileSync(f, "utf8").trimEnd().split("\n").length }))
      .filter((x) => x.zeilen > MAX_ZEILEN)
      .map((x) => `${x.f}: ${x.zeilen}`);
    expect(zuLang).toEqual([]);
  });
});

describe("Shader", () => {
  it("pow() nie direkt auf ein Varying: am Rand liegt es minimal unter null, das ergibt NaN und ein schwarzes Bild", () => {
    const funde = files("components/stage").flatMap((f) =>
      [...readFileSync(f, "utf8").matchAll(/\bpow\((?:1\.0 - )?v[A-Z]\w*(?:\.\w+)?, /g)].map((m) => `${f}: ${m[0]}`),
    );
    expect(funde).toEqual([]);
  });
});

describe("Importe", () => {
  it("keine Kreise: keine Datei braucht über Umwege sich selbst (gemeinsame Typen in eine eigene Datei, z. B. typen.ts)", () => {
    const alle = ["app", "components", "lib"].flatMap(files);
    const gibt = new Set(alle);
    const ziel = (von: string, name: string) => {
      const p = name.startsWith("@/") ? name.slice(2) : name.startsWith(".") ? join(dirname(von), name) : null;
      return p === null ? undefined : [p, `${p}.ts`, `${p}.tsx`, `${p}/index.ts`, `${p}/index.tsx`].find((f) => gibt.has(f));
    };
    // auch reine Typ-Importe: sie laufen zwar nicht mit, verflechten die Dateien aber genauso
    const braucht = new Map(
      alle.map((f) => [
        f,
        [...readFileSync(f, "utf8").matchAll(/^(?:import|export|\}).*? from "([^"]+)";$|^import "([^"]+)";$/gm)].flatMap(
          (m) => ziel(f, (m[1] ?? m[2])!) ?? [],
        ),
      ]),
    );
    const fertig = new Set<string>();
    const kreise: string[] = [];
    const gehe = (f: string, weg: string[]) => {
      if (weg.includes(f)) return void kreise.push([...weg.slice(weg.indexOf(f)), f].join(" → "));
      if (fertig.has(f)) return;
      for (const z of braucht.get(f)!) gehe(z, [...weg, f]);
      fertig.add(f);
    };
    for (const f of alle) gehe(f, []);
    expect([...braucht.values()].flat().length).toBeGreaterThan(1000); // die Importe wurden gefunden
    expect(kreise).toEqual([]);
  });
});

describe("API-Verträge", () => {
  it("Adressen aus typisierten Parametern; die Route liest sie mit demselben Schema", () => {
    const url = apiUrl(api.tempo, { isrc: "DEUM71234567", durationMs: 200_000 });
    expect(url).toBe("/api/tempo?isrc=DEUM71234567&durationMs=200000");
    const q = api.tempo.query.safeParse(Object.fromEntries(new URL(url, "http://x").searchParams));
    expect(q.success && q.data).toEqual({ isrc: "DEUM71234567", durationMs: 200_000 });
    const lyr = apiUrl(api.lyrics, {
      trackKey: "t",
      title: "T",
      artists: ["A", "B"].join(LIST_SEP),
      durationMs: 1000,
      isrc: undefined,
    });
    expect(lyr).not.toContain("isrc");
    expect(api.lyrics.query.safeParse(Object.fromEntries(new URL(lyr, "http://x").searchParams)).success).toBe(true);
  });

  it("jede Route hat Methode, Pfad unter /api und ein Antwort-Schema", () => {
    for (const [name, c] of Object.entries(api)) {
      expect(c.path, name).toMatch(/^\/api\//);
      expect(c.response, name).toBeInstanceOf(z.ZodType);
    }
  });

  it("callApi prüft die Antwort gegen den Vertrag", async () => {
    const fetchOk = (async () => Response.json({ bpm: 124 })) as unknown as typeof fetch;
    expect(await callApi(api.tempo, { source: "t", query: { isrc: "DEUM71234567" }, fetch: fetchOk })).toMatchObject({
      ok: true,
      data: { bpm: 124 },
    });
    const fetchBad = (async () => Response.json({ bpm: "schnell" })) as unknown as typeof fetch;
    expect(await callApi(api.tempo, { source: "t", query: { isrc: "DEUM71234567" }, fetch: fetchBad })).toMatchObject({
      ok: false,
      kind: "ungueltig",
    });
  });
});

describe("Gemeinsamer Lader für Song-Quellen", () => {
  type R = { n: number };
  const setup = (def: Partial<SourceDef<R>> & Pick<SourceDef<R>, "load">) => {
    const store = createSongContextStore();
    store.getState().setSong({ ...neonlicht, status: { ...neonlicht.status, info: { state: "idle" } }, info: undefined });
    const stop = startSourceLoader(store, {
      status: "info",
      label: "Testquelle",
      needed: (s) => s.status.info?.state === "idle",
      apply: (d) => ({ state: d.n > 0 ? "ok" : "missing", provider: "test", detail: `n=${d.n}` }),
      ...def,
    });
    return { store, stop, status: () => store.getState().song!.status.info };
  };
  const ok = (n: number): Promise<Fetched<R>> => Promise.resolve({ ok: true, data: { n }, status: 200 });
  const down: Fetched<R> = { ok: false, kind: "netz", detail: "keine Verbindung" };

  it("lädt → ok, mit Anbieter, Detail und Zeitstempel", async () => {
    const { status, stop } = setup({ load: () => ok(2) });
    await vi.waitFor(() =>
      expect(status()).toMatchObject({ state: "ok", provider: "test", detail: "n=2", updatedAt: expect.any(Number) }),
    );
    stop();
  });

  it("Fehler: einheitlicher Text, Countdown bis zum Neuversuch, danach erfolgreich", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const { status, stop } = setup({ load: async () => (++calls === 1 ? down : ok(1)), retryDelays: [5000] });
    await vi.waitFor(() =>
      expect(status()).toMatchObject({ state: "error", detail: "Testquelle nicht erreichbar – neuer Versuch in 5 s" }),
    );
    await vi.advanceTimersByTimeAsync(5000);
    expect(status()).toMatchObject({ state: "ok" });
    expect(calls).toBe(2);
    stop();
  });

  it("vorübergehend leer: als Fehler mit Countdown, nach dem letzten Versuch „nichts gefunden“", async () => {
    vi.useFakeTimers();
    const { status, stop } = setup({
      load: () => ok(0),
      apply: () => ({ state: "missing", detail: "Quellen im Timeout", retry: "vorübergehend" }),
      retryDelays: [1000],
    });
    await vi.waitFor(() =>
      expect(status()).toMatchObject({ state: "error", detail: "Quellen im Timeout – neuer Versuch in 1 s" }),
    );
    await vi.advanceTimersByTimeAsync(1000);
    expect(status()).toMatchObject({ state: "missing", detail: "Quellen im Timeout" });
    stop();
  });

  it("Antwort für einen inzwischen gewechselten Song wird verworfen", async () => {
    let release!: (v: Fetched<R>) => void;
    const { store, stop } = setup({ load: () => new Promise((r) => (release = r)) });
    store.getState().setSong({ ...neonlicht, trackKey: "anderer", status: { ...neonlicht.status, info: { state: "missing" } } });
    release({ ok: true, data: { n: 5 }, status: 200 });
    await Promise.resolve();
    expect(store.getState().song!.status.info?.state).toBe("missing");
    stop();
  });

  it("wartet auf einen Auslöser (z. B. Lyrics fertig) – höchstens bis zur Frist", async () => {
    vi.useFakeTimers();
    let ready = false;
    let calls = 0;
    const { store, stop } = setup({
      load: () => (calls++, ok(1)),
      trigger: () => String(ready),
      ready: () => (ready ? true : 6000),
    });
    expect(calls).toBe(0);
    ready = true;
    store.getState().mergeSong({ album: { ...neonlicht.album } }); // irgendeine Änderung → Auslöser neu bewerten
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls).toBe(1); // nicht noch einmal
    stop();
  });
});

describe("Bereiche der Oberfläche", () => {
  it("abgestürzte Bereiche sind Fehler, langsame Warnungen", () => {
    featureHealth.reset();
    featureHealth.render("lyrics", 4);
    featureHealth.render("infokarte", 80);
    featureHealth.error("konzerte", "x is undefined");
    const f = featureFindings(featureHealth.snapshot());
    expect(f.find((x) => x.label === "Bereich konzerte")).toMatchObject({
      level: "fehler",
      value: expect.stringContaining("x is undefined"),
    });
    expect(f.find((x) => x.label === "Bereich infokarte")).toMatchObject({
      level: "warnung",
      value: expect.stringContaining("80 ms"),
    });
    expect(f.some((x) => x.label === "Bereich lyrics")).toBe(false);
  });
});
