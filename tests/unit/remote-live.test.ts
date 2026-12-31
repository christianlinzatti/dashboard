import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allowed, forRole, guestCommands } from "@/lib/remote/permissions";
import { gastStufen, STUFEN } from "@/lib/remote/stufen";
import {
  forcedWunsch,
  karteBei,
  WUNSCH_ABEND_MS,
  WUNSCH_FENSTER_MS,
  WUNSCH_GESAMT,
  WUNSCH_GLEICH_MS,
  WUNSCH_JE_HANDY,
  WUNSCH_KARTE_MS,
  wunschGrund,
  wunschListe,
  wunschPasst,
  wunschStore,
} from "@/lib/live/wuensche";
import { createGuestToken, GUEST_TTL_MS, readGuestToken } from "@/lib/remote/access";
import { streamFrames } from "@/lib/remote/stream";
import { ACK_TIMEOUT_MS, DONE_VISIBLE_MS, KONZERT_WARTEN_MS, pendingText, settle, type Pending } from "@/lib/remote/pending";
import { toRemoteTrack, tracksOf } from "@/lib/remote/tracks";
import { createLiveStore, isDeviceId, REMOTE_ALIVE_MS } from "@/lib/server/live-store";
import { deezerSearchTracks } from "@/lib/music/deezer";
import { memoryCache } from "@/lib/lyrics/cache";
import { seal } from "@/lib/server/crypto";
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
  const MITFEIERN = ["handylicht", "jubeln", "stimme"];
  const WUENSCHEN = [...MITFEIERN, "wunsch"];
  const MITSTEUERN = [...WUENSCHEN, "effekt", "zugabe", "foto", "wiedergabe", "lautstaerke", "springen", "playlist"];

  it("Gäste-Stufen: mitfeiern ⊂ Songs wünschen ⊂ mitsteuern", () => {
    expect(guestCommands("mitfeiern")).toEqual(MITFEIERN);
    expect(guestCommands("wuenschen")).toEqual(WUENSCHEN);
    expect(guestCommands("mitsteuern")).toEqual(MITSTEUERN);
    expect(Object.keys(STUFEN)).toEqual([...gastStufen]);
  });

  it("jeder Befehl: Konto darf alles, Gäste nur, was ihre Stufe nennt – neue Befehle sind für Gäste erst einmal zu", () => {
    const alle = commandSchema.options.map((o) => o.shape.type.value);
    expect(alle).toEqual(expect.arrayContaining(["buehne", "warteschlange", "gaeste-qr", "merken"]));
    for (const t of alle) {
      expect(allowed("konto", t)).toBe(true);
      expect(allowed("gast", t, "mitfeiern")).toBe(MITFEIERN.includes(t));
      expect(allowed("gast", t, "wuenschen")).toBe(WUENSCHEN.includes(t));
      expect(allowed("gast", t, "mitsteuern")).toBe(MITSTEUERN.includes(t));
      // ohne Stufe: die kleinste
      expect(allowed("gast", t)).toBe(MITFEIERN.includes(t));
    }
  });

  it("Gäste sehen nichts Persönliches", () => {
    const snap = {
      trackKey: "t",
      title: "Song",
      user: { trackSaved: true },
      concerts: [],
      evening: {},
      wuensche: [],
      volume: 40,
      acks: [],
    };
    expect(forRole(snap, "gast")).toEqual({ trackKey: "t", title: "Song", volume: 40, acks: [] });
    // die laufende Playlist steht auch auf der Bühne – die Fernbedienung zeigt sie allen
    const programm = { id: "deezer:playlist:1", art: "playlist", name: "Sommer", nr: 5, von: 24 };
    expect(forRole({ ...snap, programm }, "gast")).toMatchObject({ programm });
    expect(forRole(snap, "konto")).toBe(snap);
    expect(forRole(null, "gast")).toBeNull();
  });
});

describe("Gäste-Link", () => {
  it("signiert, an Konto und Generation gebunden, läuft nach 12 h ab", () => {
    const { token, expiresAt } = createGuestToken("uid-1", 3, "wuenschen", 1000);
    expect(expiresAt).toBe(1000 + GUEST_TTL_MS);
    expect(readGuestToken(token, 2000)).toMatchObject({ k: "gast", uid: "uid-1", e: 3, s: "wuenschen" });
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

  it("ohne oder mit unbekannter Stufe (alte Links) nur mitfeiern", () => {
    const claim = { k: "gast", uid: "u", e: 0, exp: 5000 };
    expect(readGuestToken(seal(claim, SECRET, "gast"), 1000)?.s).toBe("mitfeiern");
    expect(readGuestToken(seal({ ...claim, s: "alles" }, SECRET, "gast"), 1000)?.s).toBe("mitfeiern");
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
    // ein Konzert planen dauert länger
    const konzert = p({ wartenMs: KONZERT_WARTEN_MS });
    expect(settle([konzert], [], ACK_TIMEOUT_MS + 1)).toMatchObject([{ state: "gesendet" }]);
    expect(settle([konzert], [], KONZERT_WARTEN_MS + 1)).toMatchObject([{ state: "fehler" }]);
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
    expect(guestQr.getState().stufe).toBe("wuenschen");
    await runCommand(cmd({ type: "gaeste-qr", on: true, stufe: "mitfeiern" }));
    expect(guestQr.getState().stufe).toBe("mitfeiern");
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

describe("Songwünsche der Gäste", () => {
  const wunsch = (title: string, geraet = "handyaaa") => ({ title, artist: "Mira Sol", geraet });
  const eintrag = (song: string, at: number, geraet = "handyaaa") => ({ song: `${song}|mira sol`, at, geraet });

  it("höchstens drei je Handy im Zeitfenster, danach wieder frei", () => {
    const l = Array.from({ length: WUNSCH_JE_HANDY }, (_, i) => eintrag(`song ${i}`, i * 60_000));
    expect(wunschGrund(l.slice(1), wunsch("Neu"), 180_000)).toBeNull();
    expect(wunschGrund(l, wunsch("Neu"), 180_000)).toBe("Der nächste Wunsch geht in 7 Minuten.");
    expect(wunschGrund(l, wunsch("Neu"), WUNSCH_FENSTER_MS - 1000)).toBe("Der nächste Wunsch geht in einer Minute.");
    expect(wunschGrund(l, wunsch("Neu", "handybbb"), 180_000)).toBeNull();
    expect(wunschGrund(l, wunsch("Neu"), WUNSCH_FENSTER_MS)).toBeNull();
  });

  it("alle Handys zusammen begrenzt (Geräte-IDs lassen sich neu würfeln)", () => {
    const l = Array.from({ length: WUNSCH_GESAMT }, (_, i) => eintrag(`song ${i}`, 0, `handy${i}xx`));
    expect(wunschGrund(l, wunsch("Neu", "handyneu"), 1000)).toMatch(/sehr viele Wünsche/);
  });

  it("denselben Song nicht gleich noch mal, auch anders geschrieben und von anderen", () => {
    const l = [eintrag("sternfall", 0)];
    expect(wunschGrund(l, wunsch("STERNFALL!", "handybbb"), 1000)).toBe("Der Song ist schon gewünscht.");
    expect(wunschGrund(l, wunsch("Sternfall"), WUNSCH_GLEICH_MS)).toBeNull();
  });

  it("der Bildschirm hängt den Song an; ein gescheiterter Wunsch zählt nicht", async () => {
    const c = cmd({ type: "wunsch", title: "Glut", artist: "Mira Sol", isrc: "ATRA71400030", geraet: "handywunsch" });
    const calls: unknown[] = [];
    const antwort = (status: number, body: unknown) =>
      (async (url: string, init?: RequestInit) => {
        calls.push([url, JSON.parse(String(init?.body))]);
        return new Response(JSON.stringify(body), { status });
      }) as unknown as typeof fetch;
    expect(await runCommand(c, antwort(404, { error: "Kein aktives Spotify-Gerät." }))).toEqual({
      ok: false,
      detail: "Kein aktives Spotify-Gerät.",
    });
    expect(await runCommand(c, antwort(200, { ok: true }))).toEqual({ ok: true });
    expect(calls[1]).toEqual([
      "/api/playlists/abspielen",
      { track: { title: "Glut", artist: "Mira Sol", isrc: "ATRA71400030" }, queue: true },
    ]);
    expect(await runCommand(c, antwort(200, { ok: true }))).toEqual({ ok: false, detail: "Der Song ist schon gewünscht." });
    expect(calls).toHaveLength(2);
  });

  describe("Wunschliste des Abends", () => {
    const T = 1_800_000_000_000;
    const song = (title: string, spotifyId = "id", name = "Mira Sol") => ({
      trackKey: `k-${title}`,
      track: { title, spotifyId },
      artists: [{ name }],
    });
    const wuensche = (title: string, at: number, name?: string, geraet = "handyaaa") => {
      const w = wunschStore.getState().eintragen({ ...wunsch(title, geraet), name }, at);
      if ("grund" in w) throw new Error(w.grund);
      return w;
    };
    beforeEach(() => wunschStore.setState({ liste: [] }));

    it("erscheint erst, wenn der Song an der Warteschlange hängt – mehrere nacheinander", () => {
      const a = wuensche("Glut", T, "  Anna <b> ");
      const b = wuensche("Sternfall", T + 10, undefined, "handybbb");
      const liste = () => wunschStore.getState().liste;
      expect(karteBei(liste(), T + 20)).toBeUndefined();
      expect(wunschListe(liste(), undefined, T + 20)).toEqual([]);
      a.fertig("spotify:track:glut", T + 100);
      b.fertig(undefined, T + 200);
      expect(karteBei(liste(), T + 200)).toMatchObject({ title: "Glut", name: "Anna b" });
      expect(karteBei(liste(), T + 100 + WUNSCH_KARTE_MS)).toMatchObject({ title: "Sternfall" });
      expect(karteBei(liste(), T + 100 + 2 * WUNSCH_KARTE_MS)).toBeUndefined();
    });

    it("bei sehr vielen Wünschen auf einmal kommen die letzten nur in die Liste", () => {
      for (let i = 0; i < 8; i++) wuensche(`Lied ${i}`, T, undefined, `handy${i}xx`).fertig(undefined, T);
      const { liste } = wunschStore.getState();
      expect(liste.filter((e) => e.karteAt !== undefined)).toHaveLength(4);
      expect(wunschListe(liste, undefined, T)).toHaveLength(8);
    });

    it("läuft → oben, dann die wartenden, dann die gespielten; ohne Geräte-IDs; gescheiterte und alte fehlen", () => {
      for (const [i, t] of ["Eins", "Zwei", "Drei"].entries())
        wuensche(t, T + i, `Gast ${i}`).fertig(`spotify:track:${t}`, T + i);
      wuensche("Weg", T + 5, undefined, "handybbb").zurueck();
      const s = wunschStore.getState();
      s.gestartet(song("Eins", "Eins"), T + 1000);
      s.gestartet(song("Etwas anderes"), T + 2000);
      s.gestartet(song("Zwei", "Zwei"), T + 3000);
      const zeilen = wunschListe(wunschStore.getState().liste, "k-Zwei", T + 3000);
      expect(zeilen.map((z) => [z.title, z.stand])).toEqual([
        ["Zwei", "laeuft"],
        ["Drei", "wartet"],
        ["Eins", "gespielt"],
      ]);
      expect(JSON.stringify(zeilen)).not.toContain("handy");
      expect(snapshotSchema.shape.wuensche.safeParse(zeilen).success).toBe(true);
      expect(wunschListe(wunschStore.getState().liste, "k-Zwei", T + WUNSCH_ABEND_MS + 10)).toEqual([]);
    });

    it("erkennt den Song an der Kennung oder, bei einer anderen Ausgabe, an Titel und Künstler", () => {
      const e = { uri: "spotify:track:abc", title: "Glut (Remastered)", artist: "Mira Sol, Kai Vento" };
      expect(wunschPasst(e, song("Ganz anders", "abc", "X"))).toBe(true);
      expect(wunschPasst(e, song("Glut - Remastered 2011", "neu"))).toBe(true);
      expect(wunschPasst(e, song("Glut", "neu", "Kai Vento"))).toBe(false);
      expect(wunschPasst(e, song("Glutnest", "neu"))).toBe(false);
    });

    it("Demo-Schalter", () => {
      expect(forcedWunsch("?wunsch=Anna")).toEqual({ name: "Anna", laeuft: false });
      expect(forcedWunsch("?wunsch=laeuft:Anna")).toEqual({ name: "Anna", laeuft: true });
      expect(forcedWunsch("?wunsch=")).toEqual({ name: undefined, laeuft: false });
      expect(forcedWunsch("?demo=x")).toBeNull();
    });
  });

  it("nur saubere Wünsche: Titel, Künstler und Geräte-ID nötig", () => {
    const w = { type: "wunsch", title: "Glut", artist: "Mira Sol", geraet: "handyaaa" };
    expect(commandSchema.safeParse(w).success).toBe(true);
    for (const bad of [
      { title: " " },
      { artist: "" },
      { isrc: "x" },
      { geraet: "__proto__" },
      { title: "x".repeat(301) },
      { name: "x".repeat(41) },
    ])
      expect(commandSchema.safeParse({ ...w, ...bad }).success).toBe(false);
  });

  it("Suche bei Deezer: dieselbe Aufnahme nur einmal, höchstens acht", async () => {
    const t = (title: string, isrc?: string) => ({ title, isrc, duration: 200, artist: { name: "Mira Sol" } });
    const data = [t("Glut", "atra71400030"), t("GLUT", "ATRA71400031"), ...Array.from({ length: 12 }, (_, i) => t(`Lied ${i}`))];
    const urls: string[] = [];
    const http = async (u: string) => {
      urls.push(u);
      return new Response(JSON.stringify({ data }));
    };
    const hits = await deezerSearchTracks("glut & asche", 8, http);
    expect(hits).toHaveLength(8);
    expect(hits[0]).toEqual({ title: "Glut", artist: "Mira Sol", isrc: "ATRA71400030", durationMs: 200_000 });
    expect(hits[1]?.title).toBe("Lied 0");
    expect(new URL(urls[0]!).searchParams.get("q")).toBe("glut & asche");
    await expect(deezerSearchTracks("x", 8, async () => new Response("", { status: 500 }))).rejects.toThrow();
  });
});
