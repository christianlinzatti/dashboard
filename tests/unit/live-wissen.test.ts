import { describe, expect, it } from "vitest";
import { liveStatsOf, setlistHistory, type SetlistEntry } from "@/lib/concerts/providers";
import { planChoreography } from "@/lib/dance/plan";
import { LIVE_SHOT_BARS, shotAt } from "@/lib/dance/evaluate";
import {
  forcedLiveWissen,
  lieblingWindow,
  liveSongKey,
  liveWissenFor,
  liveWissenOf,
  raritaetLine,
  type LiveWissen,
} from "@/lib/show/live-wissen";
import { fixtures } from "@/lib/song-context/fixtures";
import { liveStatsSchema, type LiveStats } from "@/lib/song-context/schema";
import { CHEER, crowdAt, lieblingSingAt, raritaetCheerAt } from "@/lib/stage/crowd";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

/** n Konzerte, je mit den Songs `songs(i)` (neueste zuerst) */
const shows = (n: number, songs: (i: number) => string[], encore?: (i: number) => string[]): SetlistEntry[] =>
  Array.from({ length: n }, (_, i) => ({
    date: `2026-${String(12 - Math.floor(i / 2)).padStart(2, "0")}-${String(28 - i).padStart(2, "0")}`,
    city: i % 2 ? "Graz" : "Wien",
    songs: songs(i),
    ...(encore && { encore: encore(i) }),
  }));

describe("Live-Wissen aus setlist.fm (lib/show/live-wissen.ts)", () => {
  it("Titel-Schlüssel ohne Remaster-Zusatz, Klammern und Satzzeichen", () => {
    expect(liveSongKey("Bohemian Rhapsody - Remastered 2011")).toBe("bohemian rhapsody");
    expect(liveSongKey("Amoi seg' ma uns wieder (Live)")).toBe("amoi seg ma uns wieder");
    expect(liveSongKey("Song [Bonus Track]")).toBe("song");
  });

  it("Statistik: gespielt, als letzter, in der Zugabe, zuletzt mit Ort; Konzerte ohne Songs zählen nicht", () => {
    const h = [
      ...shows(
        3,
        (i) => (i === 1 ? ["Intro", "Hit", "Schluss"] : ["Intro", "Hit (Live)", "Hit", "Schluss"]),
        () => ["Schluss"],
      ),
      { date: "2026-01-01", songs: [] },
    ];
    const s = liveStatsOf(h)!;
    expect(s.shows).toBe(3);
    expect(s.since).toBe(h[2]!.date);
    // doppelt im selben Konzert zählt einmal
    expect(s.songs.hit).toMatchObject({ n: 3, last: 0, encore: 0, date: h[0]!.date, city: "Wien" });
    expect(s.songs.schluss).toMatchObject({ n: 3, last: 3, encore: 3 });
    expect(() => liveStatsSchema.parse(s)).not.toThrow();
    expect(liveStatsOf([{ date: "2026-01-01", songs: [] }])).toBeUndefined();
  });

  it("setlist.fm: Zugabe-Sets werden erkannt", async () => {
    const http = async () =>
      ok({
        setlist: [
          {
            eventDate: "18-10-2026",
            artist: { name: "A" },
            sets: { set: [{ song: [{ name: "Eins" }] }, { encore: 1, song: [{ name: "Zwei" }] }] },
          },
        ],
      });
    const [e] = await setlistHistory("K", "A", http);
    expect(e).toMatchObject({ songs: ["Eins", "Zwei"], encore: ["Zwei"] });
  });

  it("Finale, Fan-Liebling, Rarität – sonst nichts; zu wenige Konzerte → nichts", () => {
    const stats = liveStatsOf(
      shows(20, (i) => [
        "Opener",
        ...(i < 18 ? ["Hymne"] : []),
        ...(i === 7 ? ["Seltenheit"] : []),
        ...(i % 2 ? ["Mal so"] : []),
        "Abschied",
      ]),
    )!;
    expect(liveWissenOf(stats, "Abschied")).toEqual({ kind: "finale", shows: 20, played: 20 });
    expect(liveWissenOf(stats, "Hymne")).toEqual({ kind: "liebling", shows: 20, played: 18 });
    expect(liveWissenOf(stats, "Seltenheit")).toMatchObject({ kind: "raritaet", played: 1, city: "Graz" });
    // nie gespielt: auch eine Rarität (ohne Datum)
    expect(liveWissenOf(stats, "Unbekannt")).toEqual({ kind: "raritaet", shows: 20, played: 0 });
    expect(liveWissenOf(stats, "Mal so")).toBeNull();
    const few: LiveStats = { ...stats, shows: 4 };
    expect(liveWissenOf(few, "Abschied")).toBeNull();
    // Rarität braucht genug Konzerte
    expect(liveWissenOf({ ...stats, shows: 8 }, "Seltenheit")).toBeNull();
    expect(liveWissenOf(undefined, "Abschied")).toBeNull();
  });

  it("Fan-Liebling nur unter den meistgespielten", () => {
    const stats = liveStatsOf(shows(10, () => ["A", "B", "C", "D", "E", "F", "G"]))!;
    // alle gleich oft: niemand liegt darüber → alle Lieblinge, außer G ist immer der letzte (Finale)
    expect(liveWissenOf(stats, "A")?.kind).toBe("liebling");
    expect(liveWissenOf(stats, "G")?.kind).toBe("finale");
    const top = liveStatsOf(shows(10, (i) => ["A", "B", "C", "D", "E", ...(i ? ["F"] : []), "X"]))!;
    // F (9 von 10) liegt hinter fünf Songs, die öfter liefen
    expect(liveWissenOf(top, "F")).toBeNull();
  });

  it("Ansage zur Rarität", () => {
    const w: LiveWissen = { kind: "raritaet", shows: 20, played: 1, date: "2019-03-14", city: "Linz" };
    expect(raritaetLine(w, "Lied")).toBe(
      "Eine Rarität für euch: „Lied“ – nur einmal in den letzten 20 Konzerten! Zuletzt live in Linz, März 2019.",
    );
    expect(raritaetLine({ kind: "raritaet", shows: 12, played: 0 }, "Lied")).toBe(
      "Eine Rarität für euch: „Lied“ – in den letzten 12 Konzerten nie!",
    );
  });

  it("Mitsing-Fenster: ab der ersten Zeile, höchstens acht Zeilen, endet vor dem Refrain", () => {
    const lines = Array.from({ length: 12 }, (_, i) => ({ startMs: 10_000 + i * 2000 }));
    expect(lieblingWindow(lines)).toEqual([10_000, 26_000]);
    expect(lieblingWindow(lines, 18_000)).toEqual([10_000, 18_000]);
    expect(lieblingWindow([])).toBeNull();
  });

  it("per Adresse erzwingbar", () => {
    expect(forcedLiveWissen("?live=raritaet")?.kind).toBe("raritaet");
    expect(forcedLiveWissen("?live=quatsch")).toBeNull();
    expect(forcedLiveWissen("")).toBeNull();
  });

  it("Demos haben kein Live-Wissen (Referenzbilder bleiben)", () => {
    for (const s of Object.values(fixtures)) expect(s && liveWissenFor(s)).toBeNull();
  });

  it("ändert sonst nichts am Plan; Menge singt mit bzw. jubelt", () => {
    const s = fixtures.neonlicht!;
    const bpm = s.music.bpmHint ?? 120;
    const base = planChoreography(s, bpm);
    for (const kind of ["finale", "liebling", "raritaet"] as const) {
      const c = planChoreography(s, bpm, { live: forcedLiveWissen(`?live=${kind}`) });
      expect(c.live?.kind).toBe(kind);
      expect({ ...c, live: undefined }).toEqual({ ...base, live: undefined });
    }
    const fav = planChoreography(s, bpm, { live: forcedLiveWissen("?live=liebling") });
    const [from, to] = fav.live!.sing!;
    expect(from).toBe(s.lyrics!.lines[0]!.startMs);
    const mid = (from + to) / 2;
    expect(lieblingSingAt(fav, mid)).toBe(1);
    expect(lieblingSingAt(base, mid)).toBe(0);
    expect(crowdAt(fav, mid).phones).toBeGreaterThanOrEqual(crowdAt(base, mid).phones);
    // die Kamera zeigt die mitsingende Menge zwei Takte lang, danach wie geplant
    expect(shotAt(fav, from + 1)).toBe("ueberkopf");
    const after = from + LIVE_SHOT_BARS * fav.barMs + 1;
    expect(shotAt(fav, after)).toBe(shotAt(base, after));

    const rare = planChoreography(s, bpm, { live: forcedLiveWissen("?live=raritaet") });
    const [c0, c1] = rare.live!.cheer!;
    expect(c0).toBe(base.vorspann!.einsatzMs);
    const at = (c0 + c1) / 2;
    expect(raritaetCheerAt(rare, at)).toBe(1);
    expect(crowdAt(rare, at).hands).toBe(CHEER.hands);
    expect(shotAt(rare, at)).toBe("publikum");
    expect(crowdAt(rare, c1 + 1)).toEqual(crowdAt(base, c1 + 1));
  });
});
