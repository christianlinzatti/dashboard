import { beforeEach, describe, expect, it } from "vitest";
import { EXIT_BARS } from "@/lib/dance/evaluate";
import type { Choreography } from "@/lib/dance/plan";
import { albumAbend, programmStore } from "@/lib/playlists/programm";
import type { Programm } from "@/lib/playlists/schema";
import {
  ALBUM_ZEILEN,
  albumFinale,
  albumListe,
  albumTafelAt,
  HAKEN_BARS,
  LISTE_MAX_BARS,
  LISTE_MIN_BARS,
} from "@/lib/stage/albumabend";

const id = (n: number) => String(n).padStart(22, "a");
const album = (n = 8, extra: Partial<Programm> = {}): Programm => ({
  id: `spotify:album:${id(0)}`,
  art: "album",
  name: "Amore",
  total: n,
  songs: Array.from({ length: n }, (_, i) => ({
    uri: `spotify:track:${id(i)}`,
    title: `Song ${i} - Remastered 2011`,
    artist: "Wanda",
  })),
  ...extra,
});
const store = programmStore.getState;
const spiele = (n: number) => store().spiele({ trackKey: id(n), title: `Song ${n} - Remastered 2011`, artist: "Wanda" });

describe("Albumabend", () => {
  beforeEach(() => store().leeren());

  it("beginnt mit dem zweiten Song in Reihenfolge; ein Wunsch oder „zurück“ beendet ihn nicht, Mischen schon", () => {
    spiele(0);
    store().lade(album());
    expect(albumAbend(store())).toBe(false);
    spiele(1);
    expect(albumAbend(store())).toBe(true);
    spiele(99);
    expect(albumAbend(store())).toBe(true);
    spiele(2);
    spiele(1);
    expect(albumAbend(store())).toBe(true);
    // zwei Titel übersprungen
    spiele(4);
    expect(albumAbend(store())).toBe(true);
    store().lade(album(), { gemischt: true });
    expect(albumAbend(store())).toBe(false);
    // kreuz und quer: das ist Zufallswiedergabe, auch bevor Spotify es meldet
    store().leeren();
    spiele(0);
    store().lade(album());
    spiele(6);
    expect(albumAbend(store())).toBe(false);
    expect(store().gemischt).toBe(true);
  });

  it("nur bei Alben, nicht bei Playlists", () => {
    spiele(0);
    store().lade(album(8, { art: "playlist" }));
    spiele(1);
    expect(albumAbend(store())).toBe(false);
  });

  it("das Bühnenbild des ersten Songs bleibt – auch wenn es vor dem Programm feststand oder später noch wechselte", () => {
    spiele(0);
    store().steht(id(0), "club");
    store().lade(album());
    expect(store().albumBuehne).toBe("club");
    // die Regie meldet sich beim ersten Song etwas später
    store().steht(id(0), "strand");
    expect(store().albumBuehne).toBe("strand");
    spiele(1);
    store().steht(id(1), "festival");
    expect(store().albumBuehne).toBe("strand");
    store().lade(album(8, { id: `spotify:album:${id(5)}` }));
    expect(store().albumBuehne).toBe("festival");
    store().lade(null);
    expect(store().albumBuehne).toBeNull();
  });

  it("nach einem Neustart mitten im Album gilt die Bühne, die gerade steht", () => {
    spiele(4);
    store().steht(id(4), "stadion");
    store().lade(album(), { gehoert: [2, 3] });
    expect(albumAbend(store())).toBe(true);
    expect(store().albumBuehne).toBe("stadion");
  });

  it("Titelliste: Ausschnitt um den laufenden Song, Zusätze weg", () => {
    spiele(0);
    store().lade(album());
    expect(albumListe(store(), id(0))).toBeNull();
    spiele(1);
    expect(albumListe(store(), id(1))?.zeilen.map((z) => z.stand)).toEqual(["fertig", "jetzt", "kommt", "kommt", "kommt"]);
    expect(albumListe(store(), id(0))).toBeNull(); // die Bühne spielt noch den vorigen Song
    for (const n of [2, 3, 4, 5, 6, 7]) spiele(n);
    const ende = albumListe(store(), id(7))!;
    expect(ende.zeilen).toHaveLength(ALBUM_ZEILEN);
    expect(ende.zeilen.at(-1)).toEqual({ nr: 8, titel: "Song 7", stand: "jetzt" });
    expect(albumFinale(store(), id(7))).toBe(true);
    spiele(6);
    expect(albumFinale(store(), id(6))).toBe(false);
    spiele(99);
    expect(albumListe(store(), id(99))).toBeNull();
  });

  it("erscheint am Schluss, hakt ab und räumt die Wand für den Laser", () => {
    const c = (outro: number) =>
      ({ durationMs: 200_000, barMs: 2000, phrases: [{ section: "outro", startMs: outro }] }) as unknown as Choreography;
    const ab = (bars: number) => 200_000 - bars * 2000;
    const beginn = (outro: number) => Array.from({ length: 200 }, (_, s) => s * 1000).find((t) => albumTafelAt(c(outro), t));
    expect(beginn(100_000)).toBe(ab(LISTE_MAX_BARS));
    expect(beginn(ab(8))).toBe(ab(8));
    expect(beginn(ab(1))).toBe(ab(LISTE_MIN_BARS));
    expect(albumTafelAt(c(ab(8)), ab(HAKEN_BARS) - 1)).toEqual({ amount: 1, abgehakt: false });
    expect(albumTafelAt(c(ab(8)), ab(HAKEN_BARS))).toEqual({ amount: 1, abgehakt: true });
    expect(albumTafelAt(c(ab(8)), ab(EXIT_BARS))).toBeNull();
  });
});
