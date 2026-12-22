import { describe, expect, it } from "vitest";
import { planLyricsModes } from "@/lib/lyrics/director";
import {
  notizInPause,
  notizOhneLyrics,
  NOTIZ_MS,
  NOTIZ_OHNE_LYRICS_MS,
  pauseAnteil,
  pauseNach,
  pausenNotizen,
} from "@/lib/lyrics/pause";
import { MENGE_FARBE, rufeOf, wortFarbe, wortRollen, wortText, zeilenFarben } from "@/lib/lyrics/rollen";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { line, withBackground } from "@/lib/song-context/fixtures/helpers";

const neon = fixtures.neonlicht!;
const funken = fixtures.funkenflug!;

describe("Text-Hierarchie", () => {
  it("dieselben Rufe wie im Planer der Bühne", () => {
    for (const s of [neon, funken]) expect(rufeOf(s)).toEqual(planChoreography(s, s.music.bpmHint ?? 120).rufe ?? []);
    expect(rufeOf(null)).toEqual([]);
  });

  it("Antwort der Menge in Gold und groß, Klammern außerhalb des Refrains sind Crew", () => {
    const i = funken.lyrics!.lines.findIndex((l) => l.text === "Funkenflug, Funkenflug");
    expect(wortRollen(funken.lyrics!.lines[i]!, i, rufeOf(funken))).toEqual(["lead", "menge"]);
    expect(wortRollen(line(0, 4, "Ich geh (geh weiter) jetzt"), 0, [])).toEqual(["lead", "lead", "crew", "crew", "lead"]);
    // Wörter ohne Text zählen bei den Rufen nicht mit
    const l = line(0, 4, "hier hey");
    l.words!.splice(1, 0, { startMs: 1, endMs: 2, text: " " });
    expect(wortRollen(l, 0, [{ startMs: 0, endMs: 1, lineIdx: 0, words: [1] }])).toEqual(["lead", "lead", "menge"]);
    expect(wortText("(hey!)", "menge")).toBe("HEY!");
    expect(wortText("(hey!)", "crew")).toBe("(hey!)");
    expect(wortFarbe(["#111"], 0, 2, "menge")).toBe(MENGE_FARBE);
  });

  it("gemeinsam gesungene Zeile läuft von einer Farbe in die andere", () => {
    const last = neon.lyrics!.lines.at(-1)!;
    const [mira, kai] = neon.artists.map((a) => a.color);
    expect(zeilenFarben(neon, last)).toEqual([mira, kai]);
    expect(zeilenFarben(neon, neon.lyrics!.lines[0]!)).toEqual([mira]);
    expect(zeilenFarben(neon, { agent: "v9" })).toEqual([neon.album.palette.accent]);
    expect(wortFarbe([mira!, kai!], 0, 3)).toContain(" 0%");
    expect(wortFarbe([mira!, kai!], 2, 3)).toContain(" 100%");
  });

  it("Wechselgesang in der Bridge kommt als Duett", () => {
    const s = structuredClone(neon);
    const at = s.lyrics!.lines.findIndex((l) => l.startMs >= 108_000);
    s.lyrics!.lines.splice(
      at,
      2,
      line(109, 112, "Hörst du mich", "v1"),
      line(112.5, 115, "ich bin hier", "v2"),
      line(116, 119, "bleib bei mir", "v1"),
    );
    expect(planLyricsModes(s)[at]).toBe("duett");
    expect(planLyricsModes(neon)[at]).toBe("schreibmaschine");
  });
});

describe("Gesangspausen", () => {
  const lines = [line(6, 8, "a"), line(9, 10, "b"), withBackground(line(20, 22, "c"), 21, 23, "(c)"), line(40, 42, "d")];
  it("zählt nur lange Pausen, der Anteil läuft bis zum nächsten Einsatz", () => {
    expect(pauseNach(lines, -1)).toEqual({ startMs: 0, endMs: 6000, nr: 0 });
    expect(pauseNach(lines, 0)).toEqual({ startMs: 8000, endMs: 9000, nr: 1 });
    expect(pauseNach(lines, 1)).toEqual({ startMs: 10_000, endMs: 20_000, nr: 1 });
    expect(pauseNach(lines, 2)?.nr).toBe(2);
    expect(pauseNach(lines, 3)).toBeNull();
    expect(pauseAnteil(pauseNach(lines, 1), 15_000)).toBe(0.5);
    expect(pauseAnteil(null, 1)).toBe(0);
  });

  it("jede lange Pause bringt die nächste Notiz, kurze bleiben ohne", () => {
    const n = ["x", "y", "z"];
    expect(notizInPause(n, pauseNach(lines, 0), 8500)).toBeNull();
    expect(notizInPause(n, pauseNach(lines, -1), 100)).toBe("x");
    expect(notizInPause(n, pauseNach(lines, 1), 10_100)).toBe("y");
    expect(notizInPause(n, pauseNach(lines, 1), 10_100 + NOTIZ_MS)).toBe("z");
    expect(notizInPause([], pauseNach(lines, 1), 10_100)).toBeNull();
    expect([0, 1, 2, 3, 4].map((i) => notizOhneLyrics(n, i * NOTIZ_OHNE_LYRICS_MS))).toEqual([null, "x", "y", "z", null]);
  });

  it("Notizen aus Live-Wissen, Hörzahlen, Fakten und Album", () => {
    const n = pausenNotizen(neon, { kind: "liebling", shows: 20, played: 19 });
    expect(n[0]).toBe("Live in 19 von 20 Konzerten gespielt");
    expect(n[1]).toBe("Schon 37× von dir gehört");
    expect(n.at(-1)).toMatch(/^Aus dem Album „Stadt aus Glas“/);
    // abgeschalteter Fakten-Ticker gilt auch hier
    expect(pausenNotizen(neon, null, []).join()).not.toContain("Lumen Labs");
    expect(
      pausenNotizen(
        { ...neon, user: undefined, info: undefined, discover: undefined, album: { ...neon.album, name: neon.track.title } },
        null,
      ),
    ).toEqual([]);
  });
});
