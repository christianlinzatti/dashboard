import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { describeIssue, fetchValidated, netHealth, validate } from "@/lib/net/validated";
import { lyricsResponseSchema, nowPlayingSchema, showResponseSchema } from "@/lib/net/responses";
import {
  BRIDGE_GRACE_MS,
  connectionIssues,
  createConnectionNotifier,
  faviconHref,
  NOTIFY_AFTER_MS,
  pageTitle,
  retryText,
} from "@/lib/live/connection";
import { backoffMs, BACKOFF_MS, createBridgeClient, initialBridgeStatus, type BridgeStatus } from "@/lib/bridge/client";
import { cacheBackend, cacheHealth, memoryCache, redisConfig, upstashCache } from "@/lib/lyrics/cache";
import { byUrgency, cacheHint, diagnose, opsFindings, summary, ttlText, type Finding } from "@/lib/debug/diagnose";

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

beforeEach(() => netHealth.setState({ sources: {} }));
afterEach(() => vi.useRealTimers());

describe("zentrale Prüfung von API-Antworten", () => {
  const schema = z.object({ a: z.number(), b: z.array(z.string()) });

  it("gültig: Daten kommen typisiert zurück, die Quelle gilt als gesund", async () => {
    const r = await fetchValidated("/x", schema, { source: "test", fetch: () => json({ a: 1, b: ["x"], extra: true }) });
    expect(r).toEqual({ ok: true, data: { a: 1, b: ["x"] }, status: 200 });
    expect(netHealth.getState().sources.test).toMatchObject({ error: null, failures: 0 });
  });

  it("unvollständig: Fehler „ungueltig“ mit dem ersten Feld, das nicht passt", async () => {
    const r = await fetchValidated("/x", schema, { source: "test", fetch: () => json({ a: "eins", b: [1] }) });
    expect(r).toMatchObject({ ok: false, kind: "ungueltig", status: 200 });
    expect(!r.ok && r.detail).toMatch(/^ungültige Antwort – a: .*\(\+1 weitere\)/);
    expect(netHealth.getState().sources.test?.error?.kind).toBe("ungueltig");
  });

  it("kein JSON, HTTP-Fehler, Netz weg, Abbruch – jeweils eigene Art; Fehler in Folge werden gezählt", async () => {
    const notJson = () => Promise.resolve(new Response("<html>", { status: 200 }));
    expect(await fetchValidated("/x", schema, { source: "t", fetch: notJson })).toMatchObject({ kind: "ungueltig" });
    expect(await fetchValidated("/x", schema, { source: "t", fetch: () => json({}, 502) })).toMatchObject({
      kind: "http",
      status: 502,
    });
    const offline = () => Promise.reject(new TypeError("Failed to fetch"));
    expect(await fetchValidated("/x", schema, { source: "t", fetch: offline })).toMatchObject({ kind: "netz" });
    expect(netHealth.getState().sources.t?.failures).toBe(3);
    const aborted = () => Promise.reject(Object.assign(new Error("x"), { name: "AbortError" }));
    expect(await fetchValidated("/x", schema, { source: "t", fetch: aborted })).toMatchObject({ kind: "abgebrochen" });
    expect(netHealth.getState().sources.t?.failures).toBe(3); // Abbruch ist kein Fehler der Quelle
    // erlaubter Statuscode: Körper wird gelesen
    expect(
      await fetchValidated("/x", schema, { source: "t", fetch: () => json({ a: 1, b: [] }, 429), accept: [429] }),
    ).toMatchObject({
      ok: true,
      status: 429,
    });
  });

  it("describeIssue nennt den Pfad", () => {
    const r = z.object({ lyrics: z.object({ lines: z.array(z.object({ startMs: z.number() })) }) }).safeParse({
      lyrics: { lines: [{ startMs: 1 }, { startMs: "x" }] },
    });
    expect(!r.success && describeIssue(r.error)).toMatch(/^lyrics\.lines\.1\.startMs:/);
  });

  it("Antwort-Schemas: Lyrics ohne Versuche ergänzt Standardwerte, kaputte Regie und Wiedergabe fallen auf", () => {
    expect(validate(lyricsResponseSchema, { lyrics: null }, "lyrics")).toMatchObject({
      ok: true,
      data: { instrumental: false, attempts: [] },
    });
    expect(validate(showResponseSchema, { genres: [] }, "show").ok).toBe(false);
    expect(validate(nowPlayingSchema, { state: "idle", user: "c" }, "spotify").ok).toBe(true);
    expect(validate(nowPlayingSchema, { state: "playing", progressMs: 5 }, "spotify").ok).toBe(false);
  });
});

describe("Verbindung: Hinweis, Seitentitel, Tab-Symbol, Benachrichtigung", () => {
  const bridge = (p: Partial<BridgeStatus>): BridgeStatus => ({ ...initialBridgeStatus, ...p });

  it("Netz > Server > Spotify; die Bridge nur, wenn es sie gibt und sie länger weg ist", () => {
    expect(connectionIssues({ online: true })).toEqual([]);
    expect(connectionIssues({ online: false, serverDown: true }).map((i) => i.id)).toEqual(["netz"]);
    expect(connectionIssues({ online: true, serverDown: true, spotifyError: "x" }).map((i) => i.id)).toEqual(["server"]);
    expect(connectionIssues({ online: true, spotifyError: "429" })).toMatchObject([{ id: "spotify", level: "warnung" }]);
    // am Laptop ohne Bridge: nie verbunden → kein Hinweis
    expect(connectionIssues({ online: true, bridge: bridge({ state: "getrennt", since: 0 }) }, 60_000)).toEqual([]);
    const lost = bridge({ state: "getrennt", everConnected: true, since: 1000, retryAt: 9000 });
    expect(connectionIssues({ online: true, bridge: lost }, 1000 + BRIDGE_GRACE_MS - 1)).toEqual([]);
    expect(connectionIssues({ online: true, bridge: lost }, 1000 + BRIDGE_GRACE_MS)).toMatchObject([
      { id: "bridge", retryAt: 9000 },
    ]);
  });

  it("Seitentitel mit Song und ⚠ bei Problemen; Countdown-Text", () => {
    const song = { title: "Neonlicht", artist: "Mira Sol", playing: true };
    expect(pageTitle([], song)).toBe("▶ Neonlicht – Mira Sol · Sonic Stage");
    expect(pageTitle([], { ...song, playing: false })).toBe("❚❚ Neonlicht – Mira Sol · Sonic Stage");
    expect(pageTitle([], null)).toBe("Sonic Stage");
    const issues = connectionIssues({ online: true, serverDown: true });
    expect(pageTitle(issues, song)).toBe("⚠ Server nicht erreichbar · ▶ Neonlicht – Mira Sol · Sonic Stage");
    expect(retryText(10_400, 2000)).toBe("neuer Versuch in 9 s");
    expect(retryText(1000, 2000)).toBe("verbinde …");
    expect(retryText(null)).toBeNull();
  });

  it("Tab-Symbol: roter Punkt bei Fehlern, gelber bei Warnungen, ohne Punkt im Normalbetrieb", () => {
    expect(decodeURIComponent(faviconHref("fehler"))).toContain("#ef4444");
    expect(decodeURIComponent(faviconHref("warnung"))).toContain("#f59e0b");
    expect(decodeURIComponent(faviconHref(null))).not.toContain('<circle cx="25"');
  });

  it("Benachrichtigung erst nach anhaltendem Problem im Hintergrund, je Problem einmal, dann „wieder da“", () => {
    const notify = createConnectionNotifier();
    const down = connectionIssues({ online: false });
    expect(notify(down, true, 0)).toEqual([]);
    expect(notify(down, false, NOTIFY_AFTER_MS)).toEqual([]); // Seite sichtbar: Hinweis reicht
    expect(notify(down, true, NOTIFY_AFTER_MS)).toMatchObject([{ title: "Sonic Stage: Kein Netz", tag: "ss-netz" }]);
    expect(notify(down, true, NOTIFY_AFTER_MS + 60_000)).toEqual([]); // nicht wiederholen
    expect(notify([], true, NOTIFY_AFTER_MS + 61_000)).toMatchObject([{ body: "Verbindung wieder da" }]);
    // kurzer Aussetzer ohne Benachrichtigung → auch kein „wieder da“
    expect(notify(down, true, 200_000)).toEqual([]);
    expect(notify([], true, 201_000)).toEqual([]);
  });
});

describe("Pi-Bridge: sichtbare, automatische Neuverbindung", () => {
  function sockets() {
    const list: Array<{ readyState: number; open(): void; close(): void } & Record<string, unknown>> = [];
    const create = () => {
      const s = {
        readyState: 0,
        onopen: null as (() => void) | null,
        onclose: null as (() => void) | null,
        onerror: null as (() => void) | null,
        send() {},
        close() {
          this.readyState = 3;
          this.onclose?.();
        },
        open() {
          this.readyState = 1;
          this.onopen?.();
        },
      };
      list.push(s);
      return s;
    };
    return { list, create };
  }

  it("Wartezeit wächst und wird nur verkürzt gestreut", () => {
    expect(backoffMs(0, () => 1)).toBe(BACKOFF_MS[0]);
    expect(backoffMs(0, () => 0)).toBe(BACKOFF_MS[0]! * 0.8);
    expect(backoffMs(99, () => 1)).toBe(BACKOFF_MS.at(-1));
  });

  it("meldet Countdown und Versuche; „Jetzt verbinden“ wartet nicht auf den Timer", () => {
    vi.useFakeTimers();
    let now = 1000;
    const { list, create } = sockets();
    const seen: BridgeStatus[] = [];
    const c = createBridgeClient({
      url: "ws://x",
      createSocket: create,
      onStatus: (s) => seen.push(s),
      random: () => 1,
      now: () => now,
    });
    c.start();
    list[0]!.open();
    expect(c.status()).toMatchObject({ state: "verbunden", everConnected: true, attempt: 0 });
    now = 5000;
    list[0]!.close();
    expect(c.status()).toMatchObject({ state: "getrennt", attempt: 1, retryAt: 5000 + BACKOFF_MS[0]!, since: 5000 });
    c.reconnectNow();
    expect(list).toHaveLength(2);
    expect(c.status().state).toBe("verbindet");
    c.reconnectNow(); // während des Aufbaus: kein zweiter Versuch
    expect(list).toHaveLength(2);
    list[1]!.close();
    expect(c.status()).toMatchObject({ state: "getrennt", attempt: 2, retryAt: 5000 + BACKOFF_MS[1]! });
    vi.advanceTimersByTime(BACKOFF_MS[1]!);
    expect(list).toHaveLength(3);
    list[2]!.open();
    expect(c.status()).toMatchObject({ state: "verbunden", attempt: 0, retryAt: null });
    expect(seen.some((s) => s.state === "getrennt" && s.retryAt)).toBe(true);
    c.stop();
  });
});

describe("Server-Cache: Upstash Redis als Produktionsstandard", () => {
  it("erkennt die Zugangsdaten (Upstash oder Vercel-Marketplace)", () => {
    expect(redisConfig({})).toBeNull();
    expect(redisConfig({ KV_REST_API_URL: "u", KV_REST_API_TOKEN: "t" })).toEqual({ url: "u", token: "t" });
    expect(cacheBackend({ UPSTASH_REDIS_REST_URL: "u", UPSTASH_REDIS_REST_TOKEN: "t" })).toBe("redis");
    expect(cacheBackend({})).toBe("speicher");
  });

  it("PING mit Laufzeit; Fehler und falsche Antwort werden gemeldet", async () => {
    const ok = upstashCache("https://r", "t", () => json({ result: "PONG" }));
    expect(await cacheHealth(ok, "redis")).toMatchObject({ backend: "redis", ok: true, latencyMs: expect.any(Number) });
    const down = upstashCache("https://r", "t", () => json({ error: "x" }, 500));
    expect(await cacheHealth(down, "redis")).toMatchObject({ ok: false, error: "Redis 500" });
    const odd = upstashCache("https://r", "t", () => json({ result: "nope" }));
    expect((await cacheHealth(odd, "redis")).error).toMatch(/unerwartet/);
    expect(await cacheHealth(memoryCache(), "speicher")).toEqual({ backend: "speicher", ok: true });
  });
});

describe("Debug-Panel: Fehler zuerst, Cache-Haltedauer sichtbar", () => {
  it("sortiert nach Dringlichkeit und fasst zusammen", () => {
    const items: Finding[] = [
      { label: "A", value: "", level: "ok" },
      { label: "B", value: "", level: "warnung" },
      { label: "C", value: "", level: "info" },
      { label: "D", value: "", level: "fehler" },
      { label: "E", value: "", level: "warnung" },
    ];
    expect(byUrgency(items).map((f) => f.label)).toEqual(["D", "B", "E", "C", "A"]);
    expect(summary(items)).toEqual({ text: "1 Fehler · 2 Warnungen", level: "fehler" });
    expect(summary([items[0]!])).toEqual({ text: "alles in Ordnung", level: "ok" });
  });

  it("Haltedauer und Neuversuch des Server-Caches je Ergebnis", () => {
    expect(ttlText(180 * 86400)).toBe("180 Tage");
    expect(ttlText(7200)).toBe("2 h");
    expect(ttlText(1800)).toBe("30 min");
    expect(cacheHint("lyrics", { state: "ok" })).toBe("Server-Cache hält das 180 Tage");
    expect(cacheHint("lyrics", { state: "missing" })).toBe("Server-Cache fragt nach 3 Tage neu");
    expect(cacheHint("info", { state: "ok", detail: "Quelle fehlt: Wikipedia 429" })).toMatch(/^Teilergebnis – .*2 h/);
    expect(cacheHint("concerts", { state: "ok", detail: "oeticket gesperrt" })).toMatch(/30 min/);
    expect(cacheHint("show", { state: "loading" })).toBeUndefined();
    expect(cacheHint("info", { state: "error" })).toMatch(/nicht im Server-Cache/);
  });

  it("Betrieb: Produktion ohne Redis ist ein Fehler, ungültige Antworten und getrennte Bridge stehen oben", () => {
    const f = opsFindings({
      at: 10_000,
      health: { production: true, cache: { backend: "speicher", ok: true } },
      bridge: { state: "getrennt", everConnected: true, retryAt: 18_000, attempt: 2 },
      sources: { lyrics: { error: { kind: "ungueltig", detail: "ungültige Antwort – lyrics.lines: …", at: 4000 }, failures: 2 } },
    });
    expect(f.find((x) => x.label === "Server-Cache")).toMatchObject({
      level: "fehler",
      value: expect.stringContaining("Upstash"),
    });
    expect(f.find((x) => x.label === "Pi-Bridge")!.value).toBe("getrennt – neuer Versuch in 8 s (2. Versuch)");
    expect(f.find((x) => x.label === "Lyrics-Dienst")).toMatchObject({
      level: "fehler",
      value: expect.stringContaining("2× in Folge (vor 6 s)"),
    });
    expect(opsFindings({ health: null })).toMatchObject([{ label: "Server", level: "fehler" }]);
    expect(opsFindings({ health: { cache: { backend: "redis", ok: true, latencyMs: 12 } } })).toMatchObject([
      { label: "Server-Cache", level: "ok", value: "Upstash Redis erreichbar (12 ms)" },
    ]);
    // ohne Song trotzdem sichtbar
    expect(diagnose({ song: null, ops: { online: false } }).map((x) => x.label)).toEqual(["Netz", "Song"]);
  });
});
