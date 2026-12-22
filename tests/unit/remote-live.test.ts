import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allowed, forRole, GUEST_COMMANDS } from "@/lib/remote/permissions";
import { createGuestToken, GUEST_TTL_MS, readGuestToken } from "@/lib/remote/access";
import { streamFrames } from "@/lib/remote/stream";
import { ACK_TIMEOUT_MS, DONE_VISIBLE_MS, pendingText, settle, type Pending } from "@/lib/remote/pending";
import { toRemoteTrack, tracksOf } from "@/lib/remote/tracks";
import { createLiveStore, isDeviceId, REMOTE_ALIVE_MS } from "@/lib/server/live-store";
import { memoryCache } from "@/lib/lyrics/cache";
import { runCommand } from "@/lib/live/run-command";
import { guestQr } from "@/lib/live/guest-qr";
import { commandSchema, snapshotSchema, type Command, type CommandInput } from "@/lib/song-context/snapshot";
import { songContext } from "@/lib/song-context/store";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";

const cmd = (c: CommandInput) => ({ ...c, id: "c1", createdAt: 0 }) as Command;
const SECRET = "test-secret-mindestens-32-zeichen-lang!!";

beforeEach(() => vi.stubEnv("SESSION_SECRET", SECRET));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("Rechte: Konto und Gast", () => {
  it("Gäste: Musik, Lautstärke, Effekte, Foto, Zugabe, gemerkte Playlists, Handylicht – nicht Bühne, Licht, Bildschirm, Lyrics, Likes", () => {
    for (const t of [
      "effekt",
      "wiedergabe",
      "lautstaerke",
      "springen",
      "warteschlange",
      "foto",
      "zugabe",
      "playlist",
      "handylicht",
      "jubeln",
    ] as const)
      expect(allowed("gast", t)).toBe(true);
    for (const t of [
      "buehne",
      "lampen",
      "strobo",
      "bildschirm",
      "versatz",
      "merken",
      "abspann",
      "gaeste-qr",
      "qualitaet",
      "regie",
      "moment",
    ] as const)
      expect(allowed("gast", t)).toBe(false);
    expect([...GUEST_COMMANDS].every((t) => allowed("konto", t))).toBe(true);
    expect(allowed("konto", "buehne")).toBe(true);
  });

  it("Gäste sehen nichts Persönliches", () => {
    const snap = { trackKey: "t", title: "Song", user: { trackSaved: true }, concerts: [], evening: {}, volume: 40, acks: [] };
    expect(forRole(snap, "gast")).toEqual({ trackKey: "t", title: "Song", volume: 40, acks: [] });
    expect(forRole(snap, "konto")).toBe(snap);
    expect(forRole(null, "gast")).toBeNull();
  });
});

describe("Gäste-Link", () => {
  it("signiert, an Konto und Generation gebunden, läuft nach 12 h ab", () => {
    const { token, expiresAt } = createGuestToken("uid-1", 3, 1000);
    expect(expiresAt).toBe(1000 + GUEST_TTL_MS);
    expect(readGuestToken(token, 2000)).toMatchObject({ k: "gast", uid: "uid-1", e: 3 });
    expect(readGuestToken(token, expiresAt + 1)).toBeNull();
    // manipuliert: ein Byte im verschlüsselten Teil kippen. Früher „letzte zwei Zeichen durch xx ersetzen“ –
    // das ergab bei ≈ 1 von 256 Zufalls-IVs dasselbe letzte Byte, der Test wackelte.
    const [iv, tag, body = ""] = token.split(".");
    const bytes = Buffer.from(body, "base64url");
    bytes[0]! ^= 0xff;
    expect(readGuestToken([iv, tag, bytes.toString("base64url")].join("."), 2000)).toBeNull();
    expect(readGuestToken(null)).toBeNull();
    vi.stubEnv("SESSION_SECRET", "ein-ganz-anderes-geheimnis-mit-32-zeichen");
    expect(readGuestToken(token, 2000)).toBeNull();
  });

  it("Zurücksetzen erhöht die Generation (alte Links ungültig)", async () => {
    const store = createLiveStore(memoryCache());
    expect(await store.guestEpoch("u")).toBe(0);
    expect(await store.rotateGuests("u")).toBe(1);
    expect(await store.guestEpoch("u")).toBe(1);
  });
});

describe("Mehrere Fernbedienungen", () => {
  it("zählt offene Geräte je Rolle, vergisst stille nach 90 s", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const store = createLiveStore(memoryCache());
    await store.markRemote("u", { id: "handyaaa", role: "konto" });
    await store.markRemote("u", { id: "handybbb", role: "gast" });
    await store.markRemote("u", { id: "handyccc", role: "gast" });
    await store.markRemote("u", { id: "handyaaa", role: "konto" }); // dasselbe Gerät zählt einmal
    expect(await store.remotes("u")).toEqual({ konto: 1, gast: 2 });
    vi.setSystemTime(REMOTE_ALIVE_MS - 1000);
    await store.markRemote("u", { id: "handybbb", role: "gast" });
    vi.setSystemTime(REMOTE_ALIVE_MS + 10);
    expect(await store.remotes("u")).toEqual({ konto: 0, gast: 1 });
    // Befehle merken, von wem sie kommen
    const c = await store.pushCommand("u", { type: "effekt", kind: "konfetti" }, { remote: true, from: "gast" });
    expect(c.from).toBe("gast");
    expect((await store.takeCommands("u")).commands).toMatchObject([{ id: c.id, from: "gast" }]);
  });
});

describe("Geräte-IDs sind nur Werte, nie Objektschlüssel", () => {
  it("lehnt Sonderzeichen und Namen wie __proto__ ab, zählt höchstens 50 Geräte", async () => {
    expect(isDeviceId("abc123xyz")).toBe(true);
    for (const bad of ["__proto__", "a-b-c-d-e", "kurz", "x".repeat(41), 42, null]) expect(isDeviceId(bad)).toBe(false);
    const store = createLiveStore(memoryCache());
    await store.markRemote("u", { id: "__proto__", role: "gast" });
    expect(await store.remotes("u")).toEqual({ konto: 0, gast: 0 });
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
    // auch ein harmloser Name wie „constructor“ landet nur als Wert in der Liste
    await store.markRemote("u", { id: "constructor", role: "konto" });
    expect(await store.remotes("u")).toEqual({ konto: 1, gast: 0 });
    for (let i = 0; i < 60; i++) await store.markRemote("u", { id: `geraet${i}`, role: "gast" });
    expect(await store.remotes("u")).toEqual({ konto: 0, gast: 50 });
  });
});

describe("Live-Strom (Server-Sent Events)", () => {
  it("sendet den Stand nur bei Änderungen, Lebenszeichen zwischendurch, und endet nach der Laufzeit", async () => {
    let t = 0;
    const states = [{ a: 1 }, { a: 1 }, { a: 2 }, { a: 2 }];
    let i = 0;
    const alive = vi.fn(async () => undefined);
    const frames: string[] = [];
    for await (const f of streamFrames({
      read: async () => states[Math.min(i++, states.length - 1)],
      alive,
      durationMs: 20_000,
      tickMs: 1000,
      now: () => t,
      sleep: async (ms) => void (t += ms),
    }))
      frames.push(f);
    expect(frames[0]).toBe("retry: 1000\n\n");
    expect(frames.filter((f) => f.startsWith("event: stand"))).toEqual([
      'event: stand\ndata: {"a":1}\n\n',
      'event: stand\ndata: {"a":2}\n\n',
    ]);
    expect(frames).toContain(": ping\n\n");
    expect(frames.at(-1)).toBe("event: ende\ndata: {}\n\n");
    expect(alive).toHaveBeenCalledTimes(1); // alle 30 s, hier nur am Anfang
  });

  it("hört auf, wenn der Browser die Verbindung schließt; Lesefehler beenden den Strom nicht", async () => {
    const ctrl = new AbortController();
    let n = 0;
    const frames: string[] = [];
    for await (const f of streamFrames({
      read: async () => {
        if (++n === 1) throw new Error("Redis weg");
        if (n === 3) ctrl.abort();
        return { n };
      },
      signal: ctrl.signal,
      sleep: async () => undefined,
    }))
      frames.push(f);
    expect(frames).toEqual(["retry: 1000\n\n", 'event: stand\ndata: {"n":2}\n\n', 'event: stand\ndata: {"n":3}\n\n']);
  });
});

describe("Sofortiges Feedback mit Quittung", () => {
  const p = (over: Partial<Pending>): Pending => ({ key: "k", label: "Konfetti", state: "gesendet", id: "c1", at: 0, ...over });

  it("Quittung des Bildschirms bestätigt bzw. meldet den Fehler", () => {
    expect(settle([p({})], [{ id: "c1", ok: true }], 500)).toMatchObject([{ state: "ok", at: 500 }]);
    expect(settle([p({})], [{ id: "c1", ok: false, detail: "Kein aktives Spotify-Gerät." }], 500)).toMatchObject([
      { state: "fehler", detail: "Kein aktives Spotify-Gerät." },
    ]);
    expect(settle([p({})], [{ id: "andere", ok: true }], 500)).toMatchObject([{ state: "gesendet" }]);
  });

  it("ohne Quittung nach 15 s: Fehler „Bildschirm hat nicht reagiert“; erledigte Meldungen verschwinden", () => {
    expect(settle([p({})], [], ACK_TIMEOUT_MS + 1)).toMatchObject([
      { state: "fehler", detail: expect.stringContaining("nicht reagiert") },
    ]);
    expect(settle([p({ state: "ok", at: 0 })], [], DONE_VISIBLE_MS + 1)).toEqual([]);
    expect(settle([p({ state: "sendet" })], [], 999_999)).toHaveLength(1); // wartet auf den Server
  });

  it("Texte", () => {
    expect(pendingText(p({ state: "sendet" }))).toBe("Konfetti …");
    expect(pendingText(p({ state: "ok" }))).toBe("✓ Konfetti");
    expect(pendingText(p({ state: "fehler", detail: "als Gast nicht erlaubt" }))).toBe("✕ Konfetti: als Gast nicht erlaubt");
  });
});

describe("Kiosk führt Befehle aus und quittiert", () => {
  beforeEach(() => {
    songContext.getState().setSong(neonlicht);
    songContext.getState().setFrozen(true);
  });

  it("neue Befehle: gültig mit Grenzen", () => {
    expect(commandSchema.safeParse({ type: "lautstaerke", percent: 40 }).success).toBe(true);
    expect(commandSchema.safeParse({ type: "lautstaerke", percent: 140 }).success).toBe(false);
    expect(commandSchema.safeParse({ type: "wiedergabe", action: "next" }).success).toBe(true);
    expect(commandSchema.safeParse({ type: "wiedergabe", action: "shuffle" }).success).toBe(false);
    expect(commandSchema.safeParse({ type: "warteschlange", uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC" }).success).toBe(true);
    expect(commandSchema.safeParse({ type: "warteschlange", uri: "https://evil" }).success).toBe(false);
    expect(commandSchema.safeParse({ type: "springen", positionMs: 30_000 }).success).toBe(true);
  });

  it("Spotify-Befehle gehen über die eigene API; Fehler kommen als Quittung zurück", async () => {
    const calls: Array<[string, unknown]> = [];
    const ok = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push([url, init?.body ? JSON.parse(String(init.body)) : undefined]);
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    expect(await runCommand(cmd({ type: "wiedergabe", action: "next" }), ok)).toEqual({ ok: true });
    expect(await runCommand(cmd({ type: "lautstaerke", percent: 35 }), ok)).toEqual({ ok: true });
    expect(await runCommand(cmd({ type: "springen", positionMs: 60_000 }), ok)).toEqual({ ok: true });
    expect(await runCommand(cmd({ type: "warteschlange", uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC" }), ok)).toEqual({
      ok: true,
    });
    expect(calls).toEqual([
      ["/api/player/next", undefined],
      ["/api/player/volume", { percent: 35 }],
      ["/api/player/seek", { positionMs: 60_000 }],
      ["/api/player/queue", { uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC" }],
    ]);
    const noDevice = (async () =>
      Response.json({ error: "Kein aktives Spotify-Gerät." }, { status: 404 })) as unknown as typeof fetch;
    expect(await runCommand(cmd({ type: "wiedergabe", action: "play" }), noDevice)).toEqual({
      ok: false,
      detail: "Kein aktives Spotify-Gerät.",
    });
    const offline = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await runCommand(cmd({ type: "wiedergabe", action: "play" }), offline)).toMatchObject({ ok: false });
  });

  it("Effekt ohne Song: Fehler-Quittung; Gäste-QR blendet sich ein", async () => {
    expect(await runCommand(cmd({ type: "effekt", kind: "konfetti" }))).toEqual({ ok: true });
    songContext.getState().setSong(null);
    expect(await runCommand(cmd({ type: "effekt", kind: "konfetti" }))).toMatchObject({ ok: false });
    await runCommand(cmd({ type: "gaeste-qr", on: true }));
    expect(guestQr.getState().until).toBeGreaterThan(Date.now());
    await runCommand(cmd({ type: "gaeste-qr", on: false }));
    expect(guestQr.getState().until).toBe(0);
  });

  it("Schnappschuss mit Lautstärke, nächstem Titel und Quittungen ist gültig", () => {
    const base = {
      trackKey: "t",
      title: "x",
      artists: [],
      album: "a",
      isPlaying: true,
      positionMs: 1,
      durationMs: 2,
      section: null,
      activeSinger: null,
      bpm: 120,
      palette: { dominant: "#000", accent: "#fff" },
      light: null,
      updatedAt: 1,
    };
    expect(
      snapshotSchema.safeParse({
        ...base,
        volume: 55,
        device: "Wohnzimmer",
        upNext: { title: "B", artist: "C" },
        acks: [{ id: "c1", ok: true }],
      }).success,
    ).toBe(true);
    expect(snapshotSchema.safeParse({ ...base, volume: 101 }).success).toBe(false);
  });
});

describe("Titel für Warteschlange, zuletzt gehört, Suche", () => {
  const raw = (id: string | null, extra = {}) => ({
    id,
    type: "track",
    name: `Song ${id}`,
    duration_ms: 1000,
    artists: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
    ],
    album: {
      name: "x",
      images: [
        { url: "big", width: 640 },
        { url: "small", width: 64 },
      ],
    },
    ...extra,
  });

  it("wandelt um, nimmt das kleine Cover, verwirft lokale Dateien und Podcasts", () => {
    expect(toRemoteTrack(raw("4uLU6hMCjMI75M1A2tKUQC"))).toEqual({
      uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
      title: "Song 4uLU6hMCjMI75M1A2tKUQC",
      artist: "A, B",
      imageUrl: "small",
      durationMs: 1000,
    });
    expect(toRemoteTrack(raw(null))).toBeNull();
    expect(toRemoteTrack(raw("x", { is_local: true }))).toBeNull();
    expect(toRemoteTrack({ type: "episode", name: "Podcast" })).toBeNull();
    expect(tracksOf([raw("a1"), { kaputt: true }, raw("a2"), raw("a3")], 2).map((t) => t.uri)).toEqual([
      "spotify:track:a1",
      "spotify:track:a2",
    ]);
  });
});
