import { beforeEach, describe, expect, it, vi } from "vitest";
import { programmStore } from "@/lib/playlists/programm";
import { MOTTO_MAX, playlistStilSchema, type PlaylistRef, type Programm } from "@/lib/playlists/schema";
import { RICHTUNGEN, type Richtung } from "@/lib/playlists/richtung";
import { abendBuehne, buehneFuer, FREMD_MAX, stilAus, stilText } from "@/lib/playlists/stil";

const id = (n: number) => String(n).padStart(22, "a");
const programm = (extra: Partial<Programm> = {}): Programm => ({
  id: `spotify:playlist:${id(0)}`,
  art: "playlist",
  name: "Sommer 2026",
  songs: [0, 1, 2].map((i) => ({ uri: `spotify:track:${id(i)}`, title: `Song ${i}`, artist: "Band" })),
  ...extra,
});
const spiele = (n: number) => programmStore.getState().spiele({ trackKey: id(n), title: `Song ${n}`, artist: "Band" });
const stil = { buehne: "festival", profil: "karaoke", motto: "Omas 80." } as const;
const gilt = () => stilAus(programmStore.getState());

describe("Eigene Handschrift einer Playlist", () => {
  beforeEach(() => programmStore.getState().leeren());

  it("gilt, solange die Playlist läuft, und endet mit einer anderen", () => {
    spiele(0);
    expect(gilt()).toBeNull();
    programmStore.getState().lade(programm(), { stil });
    expect(gilt()).toEqual(stil);
    spiele(1);
    expect(gilt()).toEqual(stil);
    programmStore.getState().lade(programm({ id: `spotify:playlist:${id(9)}` }), { stil: null });
    expect(gilt()).toBeNull();
  });

  it("von Hand umgestellt geht vor – bis zur nächsten Playlist", () => {
    spiele(0);
    programmStore.getState().lade(programm(), { stil });
    programmStore.getState().umgestellt("buehne");
    programmStore.getState().lade(programm(), { stil }); // nächster Song: neu gefragt
    expect(gilt()).toEqual({ profil: "karaoke", motto: "Omas 80." });
    programmStore.getState().lade(programm({ id: `spotify:playlist:${id(9)}` }), { stil });
    expect(gilt()).toEqual(stil);
  });

  it("Konzert aus mehreren Playlists ist ein anderes Programm als das aus der ersten allein", () => {
    spiele(0);
    programmStore.getState().lade(programm({ art: "konzert" }), { stil });
    programmStore.getState().umgestellt("buehne");
    const aus = [`spotify:playlist:${id(0)}`, "deezer:playlist:77"];
    programmStore.getState().lade(programm({ art: "konzert", aus }), { stil });
    expect(gilt()).toEqual(stil);
  });

  it("Konzert: einzelne Wünsche unterbrechen es nicht, ein anderer Abend schon", () => {
    spiele(0);
    programmStore.getState().lade(programm({ art: "konzert" }), { stil });
    for (let i = 0; i < FREMD_MAX; i++) spiele(50 + i);
    expect(gilt()).toEqual(stil);
    spiele(99);
    expect(gilt()).toBeNull();
    spiele(1);
    expect(gilt()).toEqual(stil);
  });

  it("nicht lesbare Spotify-Playlist (Discover Weekly): kein Song ist bekannt, die Handschrift bleibt", () => {
    programmStore.getState().lade(programm({ songs: [] }), { stil });
    for (let i = 0; i < 10; i++) spiele(i);
    expect(gilt()).toEqual(stil);
  });

  it("Beschreibung und Grenzen", () => {
    expect(stilText(stil)).toBe("Festival · Profil Karaoke · „Omas 80.“");
    expect(stilText(stil, { motto: false })).toBe("Festival · Profil Karaoke");
    expect(stilText(null)).toBe("");
    expect(playlistStilSchema.safeParse({ motto: "x".repeat(MOTTO_MAX + 1) }).success).toBe(false);
    expect(playlistStilSchema.safeParse({ buehne: "mond" }).success).toBe(false);
  });
});

describe("Konzert in einer Musikrichtung", () => {
  beforeEach(() => programmStore.getState().leeren());
  const abend = () => abendBuehne(programmStore.getState());
  const konzert = (...richtungen: Richtung[]) => programm({ art: "konzert", ...(richtungen.length ? { richtungen } : {}) });

  it("eine Bühne für den Abend; passen die Richtungen nicht zusammen, wählt jeder Song", () => {
    expect(RICHTUNGEN.map((r) => buehneFuer([r]))).toEqual(["lagerhalle", "hinterhof", "hinterhof", "zeche"]);
    expect(buehneFuer(["deutschrap", "hiphop"])).toBe("hinterhof");
    expect(buehneFuer(["techno", "deutschrock"])).toBeNull();
    expect(buehneFuer()).toBeNull();
  });

  it("steht auch bei Wünschen, weicht der Hand und endet mit dem Konzert; ein anderer Abend beginnt neu", () => {
    spiele(0);
    programmStore.getState().lade(konzert("techno"));
    expect(abend()).toBe("lagerhalle");
    for (let i = 0; i < FREMD_MAX; i++) spiele(50 + i);
    expect(abend()).toBe("lagerhalle");
    spiele(99);
    expect(abend()).toBeNull();
    spiele(1);
    programmStore.getState().umgestellt("buehne");
    programmStore.getState().lade(konzert("techno"));
    expect(abend()).toBeNull();
    // dieselben Quellen, andere Musikrichtung: ein neues Konzert
    programmStore.getState().lade(konzert("deutschrock"));
    expect(abend()).toBe("zeche");
    programmStore.getState().lade(konzert());
    expect(abend()).toBeNull();
  });
});

describe("Handschrift im Konto", () => {
  it("speichern, beim erneuten Merken behalten, leeren; unbekannte Playlist: 404", async () => {
    vi.resetModules();
    const p: PlaylistRef = { id: `spotify:playlist:${id(0)}`, name: "Sommer" };
    let prefs: { playlists?: PlaylistRef[] } = { playlists: [p] };
    vi.doMock("@/lib/server/prefs-store", () => ({
      prefsStore: () => ({ get: async () => prefs, set: async (_: string, v: typeof prefs) => void (prefs = v) }),
    }));
    vi.doMock("@/lib/server/spotify-route", () => ({
      json: (b: unknown, status = 200) => Response.json(b, { status }),
      withSpotify: (fn: (call: unknown, s: { uid: string }) => Promise<Response>) => fn(vi.fn(), { uid: "ich" }),
    }));
    const { POST } = await import("@/app/api/playlists/route");
    const post = (body: unknown) =>
      POST(
        new Request("http://localhost/api/playlists", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
    expect((await post({ action: "stil", id: p.id, stil })).status).toBe(200);
    expect(prefs.playlists?.[0]?.stil).toEqual(stil);
    await post({ action: "merken", playlist: { ...p, name: "Sommer 2026" } });
    expect(prefs.playlists?.[0]).toMatchObject({ name: "Sommer 2026", stil });
    await post({ action: "stil", id: p.id, stil: {} });
    expect(prefs.playlists?.[0]?.stil).toBeUndefined();
    expect((await post({ action: "stil", id: `spotify:playlist:${id(7)}`, stil })).status).toBe(404);
    vi.doUnmock("@/lib/server/prefs-store");
    vi.doUnmock("@/lib/server/spotify-route");
  });
});
