import { beforeEach, describe, expect, it, vi } from "vitest";
import { runCommand } from "@/lib/live/run-command";
import { wunschListe, wunschStore, zurueckgehalten } from "@/lib/live/wuensche";
import { memoryCache } from "@/lib/lyrics/cache";
import { findeStelle, istFaellig, kannEinreihen, VORAUS_MAX, wartezeit } from "@/lib/playlists/einreihen";
import { programmStore } from "@/lib/playlists/programm";
import type { Programm } from "@/lib/playlists/schema";
import { createPlaylistService } from "@/lib/playlists/service";
import type { Command } from "@/lib/song-context/snapshot";

const id = (n: number) => String(n).padStart(22, "x");
const uri = (n: number) => `spotify:track:${id(n)}`;
const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Auftakt, Anstieg zum Höhepunkt (3), Durchatmen (5), Anstieg, Finale, Zugabe */
const BOGEN = [0.7, 0.5, 0.7, 0.95, 0.5, 0.15, 0.35, 0.6, 0.95, 0.85];
const konzert = (energien: readonly (number | undefined)[] = BOGEN, extra: Partial<Programm> = {}): Programm => ({
  id: "spotify:playlist:37i9dQZF1DXcBWIGoYBM5M",
  art: "konzert",
  name: "Sommer",
  songs: energien.map((energie, i) => ({
    uri: uri(i),
    title: `Song ${i}`,
    artist: `Künstler ${i}`,
    durationMs: 200_000,
    ...(energie === undefined ? {} : { energie }),
  })),
  ...extra,
});
const spiele = (n: number) => programmStore.getState().spiele({ trackKey: id(n), title: `Song ${n}`, artist: `Künstler ${n}` });
/** Konzert läuft, gerade der n-te Song */
const laeuft = (n: number, p = konzert()) => {
  programmStore.getState().leeren();
  spiele(n);
  programmStore.getState().lade(p);
  return programmStore.getState();
};
const wunsch = (energie: number | null, extra = {}) => ({ uri: uri(77), title: "Glut", artist: "Mira Sol", energie, ...extra });

beforeEach(() => {
  programmStore.getState().leeren();
  wunschStore.setState({ liste: [] });
});

describe("Songwunsch an der passenden Stelle des Konzerts", () => {
  it("eine Ballade wartet aufs Durchatmen, ein Kracher kommt am Höhepunkt, Passendes gleich", () => {
    // nach Song 4 geht es ins Durchatmen (0,5 → 0,15)
    expect(findeStelle(laeuft(1), wunsch(0.2))).toMatchObject({ platz: 4, uri: uri(4), nach: "Song 4" });
    expect(findeStelle(laeuft(0), wunsch(0.98))).toMatchObject({ platz: 2 });
    expect(findeStelle(laeuft(1), wunsch(0.6))).toBeNull();
  });

  it("niemand wartet ewig: höchstens ein paar Songs voraus, nie hinter die Zugabe", () => {
    const lang = konzert([...Array.from({ length: 12 }, () => 0.9), 0.1, 0.1, 0.9]);
    expect(findeStelle(laeuft(0, lang), wunsch(0.1))).toBeNull();
    const nah = findeStelle(laeuft(12 - VORAUS_MAX, lang), wunsch(0.1));
    expect(nah?.platz).toBe(12);
    // letzter Song: es gibt keine Lücke mehr
    expect(kannEinreihen(laeuft(9))).toBe(false);
    expect(findeStelle(laeuft(9), wunsch(0.1))).toBeNull();
  });

  it("weicht aus: nicht neben denselben Künstler, nicht alle Wünsche in dieselbe Lücke", () => {
    const s = laeuft(1);
    const frei = findeStelle(s, wunsch(0.2))!;
    const daneben = findeStelle(s, wunsch(0.2, { artist: "Künstler 5, Gast" }));
    expect(frei.platz).toBe(4);
    expect([4, 5]).not.toContain(daneben?.platz);
    const voll = findeStelle(s, wunsch(0.2), [frei.uri, frei.uri]);
    expect(voll?.platz).not.toBe(frei.platz);
  });

  it("steht der Song noch im Programm, kommt er nicht zweimal – auch als andere Ausgabe", () => {
    const s = laeuft(1);
    expect(findeStelle(s, wunsch(null, { title: "Song 7", artist: "Künstler 7" }))).toEqual({
      uri: uri(7),
      selbst: true,
      platz: 7,
      nach: "Song 6",
    });
    // schon gespielt: dann noch einmal
    expect(findeStelle(s, wunsch(0.6, { uri: uri(0), title: "Song 0", artist: "Künstler 0" }))).toBeNull();
  });

  it("nur im geplanten Konzert mit gemessener Energie", () => {
    expect(kannEinreihen(laeuft(1))).toBe(true);
    expect(kannEinreihen(laeuft(1, konzert(BOGEN, { art: "playlist" })))).toBe(false);
    expect(kannEinreihen(laeuft(1, konzert([undefined, undefined, undefined])))).toBe(false);
    expect(findeStelle(laeuft(1), wunsch(null))).toBeNull();
    programmStore.getState().leeren();
    expect(kannEinreihen(programmStore.getState())).toBe(false);
  });

  it("dran, sobald der Song davor läuft oder übersprungen ist; ohne Konzert unklar", () => {
    const s = findeStelle(laeuft(1), wunsch(0.2))!;
    const stand = () => programmStore.getState();
    expect(istFaellig(s, stand())).toBe(false);
    spiele(3);
    // ein anderer Wunsch dazwischen ändert nichts
    spiele(99);
    expect(istFaellig(s, stand())).toBe(false);
    spiele(4);
    expect(istFaellig(s, stand())).toBe(true);
    spiele(8);
    expect(istFaellig(s, stand())).toBe(true);
    stand().lade(null);
    expect(istFaellig(s, stand())).toBeNull();
    // der gewünschte Song steht selbst im Programm: er kommt von allein, nur übersprungen muss er nachgeholt werden
    const selbst = { uri: uri(7), selbst: true as const };
    expect(istFaellig(selbst, laeuft(7))).toBe(false);
    expect(istFaellig(selbst, laeuft(8))).toBe(true);
  });

  it("Wartezeit: Rest des laufenden Songs, die Songs davor und andere Wünsche", () => {
    const s = laeuft(1);
    const stelle = { uri: uri(3), platz: 3, nach: "Song 3" };
    expect(wartezeit(s, stelle, 50_000)).toBe(450_000);
    expect(wartezeit(s, { ...stelle, selbst: true }, 50_000)).toBe(250_000);
    expect(wartezeit(s, stelle, 50_000, 1)).toBeGreaterThan(600_000);
  });
});

describe("Der Bildschirm nimmt den Wunsch an", () => {
  const cmd = { type: "wunsch", title: "Glut", artist: "Mira Sol", geraet: "handywunsch", id: "w", createdAt: 0 } as Command;
  const server = (suche: Response) => {
    const calls: string[] = [];
    const http = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url.split("?")[0]}${init?.body ? ` ${String(init.body)}` : ""}`);
      return url.startsWith("/api/playlists/wunsch") ? suche : ok({ ok: true, uri: uri(77) });
    }) as unknown as typeof fetch;
    return { calls, http };
  };
  const offen = () => zurueckgehalten(wunschStore.getState().liste);

  it("hält ihn zurück und sagt dem Gast, wann er kommt; der Gastgeber sieht, wonach", async () => {
    laeuft(1);
    const { calls, http } = server(ok({ uri: uri(77), energie: 0.2 }));
    const r = await runCommand(cmd, http);
    expect(r).toEqual({ ok: true, detail: expect.stringMatching(/^kommt in etwa \d+ Minuten$/) as string });
    // noch nichts in der Warteschlange – die lässt sich nicht mehr ändern
    expect(calls).toEqual(["GET /api/playlists/wunsch"]);
    expect(offen().map((x) => [x.uri, x.stelle.platz])).toEqual([[uri(77), 4]]);
    const { liste, angehaengt } = wunschStore.getState();
    expect(wunschListe(liste, undefined, Date.now())[0]).toMatchObject({ title: "Glut", stand: "wartet", nach: "Song 4" });
    angehaengt(offen()[0]!.e);
    expect(offen()).toEqual([]);
    expect(wunschListe(wunschStore.getState().liste, undefined, Date.now())[0]).not.toHaveProperty("nach");
  });

  it("passt er gleich oder klappt das Messen nicht: hinten an die Warteschlange wie sonst", async () => {
    for (const suche of [ok({ uri: uri(77), energie: 0.6 }), ok({ error: "kaputt" }, 502)]) {
      wunschStore.setState({ liste: [] });
      laeuft(1);
      const { calls, http } = server(suche);
      expect((await runCommand(cmd, http)).ok).toBe(true);
      expect(calls[1]).toMatch(/^POST \/api\/playlists\/abspielen .*"queue":true/);
      expect(offen()).toEqual([]);
      expect(wunschStore.getState().liste[0]).toMatchObject({ ok: true, uri: uri(77) });
    }
  });

  it("gibt es den Song bei Spotify nicht, zählt der Wunsch nicht", async () => {
    laeuft(1);
    const { calls, http } = server(ok({ error: "„Glut“ gibt es bei Spotify nicht." }, 404));
    expect(await runCommand(cmd, http)).toEqual({ ok: false, detail: "„Glut“ gibt es bei Spotify nicht." });
    expect(calls).toHaveLength(1);
    expect(wunschStore.getState().liste).toEqual([]);
  });

  it("die Liste zeigt wartende Wünsche in der Reihenfolge, in der sie kommen", () => {
    const eintragen = (title: string, platz?: number) => {
      const w = wunschStore.getState().eintragen({ title, artist: "X", geraet: `handy-${title}` });
      if ("grund" in w) throw new Error(w.grund);
      w.fertig(uri(50), undefined, platz === undefined ? undefined : { uri: uri(platz), platz, nach: `Song ${platz}` });
    };
    eintragen("Spät", 7);
    eintragen("Früh", 3);
    eintragen("Gleich");
    expect(wunschListe(wunschStore.getState().liste, undefined, Date.now()).map((z) => z.title)).toEqual([
      "Gleich",
      "Früh",
      "Spät",
    ]);
  });
});

describe("Energie des Wunschs (Server)", () => {
  const call = async () => ok({ tracks: { items: [{ uri: uri(77), artists: [{ name: "Mira Sol" }] }] } });
  const klang = { energy: 0.8, acousticness: 0.1, valence: 0.5, tempo: 120 };

  it("misst einmal; ein Ausfall gilt nicht als unbekannt", async () => {
    let kaputt = true;
    const http = vi.fn(async () =>
      kaputt ? ok({}, 500) : ok({ content: [{ href: `https://open.spotify.com/track/${id(77)}`, ...klang }] }),
    );
    const svc = createPlaylistService({ cache: memoryCache(), fetch: http });
    const song = { title: "Glut", artist: "Mira Sol" };
    expect(await svc.wunschSong(song, call)).toEqual({ uri: uri(77), energie: null });
    kaputt = false;
    const r = await svc.wunschSong(song, call);
    expect(r?.energie).toBeGreaterThan(0.6);
    const fragen = http.mock.calls.length;
    expect(await svc.wunschSong(song, call)).toEqual(r);
    expect(http.mock.calls.length).toBe(fragen);
  });

  it("unbekannt bei Spotify → null", async () => {
    const svc = createPlaylistService({ cache: memoryCache(), fetch: async () => ok({}) });
    expect(await svc.wunschSong({ title: "Glut", artist: "Mira Sol" }, async () => ok({ tracks: { items: [] } }))).toBeNull();
  });
});
