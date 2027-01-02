import { describe, expect, it } from "vitest";
import { IDLE_CLIP } from "@/lib/dance/clips";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { planMitrufe } from "@/lib/live/mitruf";
import { schnellePassagen } from "@/lib/lyrics/silbentempo";
import { planDoubletime } from "@/lib/show/doubletime";
import { planZwischenrufe } from "@/lib/show/zwischenrufe";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import type { LyricLine } from "@/lib/song-context/schema";
import { crowdAt } from "@/lib/stage/crowd";
import { doubletimeAt, doubletimeShotAt, lauschtAt } from "@/lib/stage/doubletime";

/** Strophe aus Zeilen zu 2 s: `je` = Silben je Sekunde */
const strophe = (je: readonly number[], luftMs = 100): LyricLine[] =>
  je.map((v, i) => {
    const startMs = i * 2000;
    const endMs = startMs + 2000 - luftMs;
    return { startMs, endMs, text: Array.from({ length: Math.round((v * (endMs - startMs)) / 1000) }, () => "la").join(" ") };
  });
const mal = (n: number, v: number) => Array.from({ length: n }, () => v);
const passagen = (lines: LyricLine[], quality: "word" | "line" | "plain" = "line") => schnellePassagen({ lines, quality });

describe("Schnelle Passagen im Songtext", () => {
  it("findet die Passage, in der doppelt so schnell gerappt wird", () => {
    const p = passagen(strophe([...mal(10, 5), ...mal(4, 9), ...mal(4, 5)]));
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ startMs: 20_000, endMs: 27_900, vonZeile: 10, bisZeile: 13 });
    expect(p[0]!.jeSekunde).toBeGreaterThan(8);
  });

  it.each([
    ["eine einzelne flinke Zeile", [...mal(10, 5), 10, ...mal(4, 5)]],
    ["wer den ganzen Song so schnell rappt", mal(16, 9)],
    ["schneller, aber nur gegen einen langsamen Song", [...mal(10, 3), ...mal(4, 6), ...mal(4, 3)]],
    ["unmögliche Zeiten", [...mal(10, 5), ...mal(4, 20), ...mal(4, 5)]],
    ["zu wenige Zeilen zum Vergleichen", [5, 5, 9, 9, 9]],
  ])("nicht: %s", (_, je) => {
    expect(passagen(strophe(je))).toEqual([]);
  });

  it("kurze Einwürfe zerreißen sie nicht, eine Pause schon", () => {
    const lines = strophe([...mal(10, 5), ...mal(4, 9), ...mal(4, 5)]);
    const mitEinwurf = (pauseMs: number) => [
      ...lines.slice(0, 12),
      { startMs: 24_000, endMs: 24_300, text: "Yeah" },
      ...lines.slice(12).map((l) => ({ ...l, startMs: l.startMs + 300 + pauseMs, endMs: l.endMs + 300 + pauseMs })),
    ];
    expect(passagen(mitEinwurf(100))).toMatchObject([{ vonZeile: 10, bisZeile: 14 }]);
    expect(passagen(mitEinwurf(1000))).toEqual([]);
  });

  it("ohne Zeiten nie, mit Wortzeiten zählt das letzte Wort statt des Zeilenendes", () => {
    const lines = strophe([...mal(10, 5), ...mal(4, 7), ...mal(4, 5)]);
    expect(passagen(strophe([...mal(10, 5), ...mal(4, 9)]), "plain")).toEqual([]);
    expect(passagen(lines, "word")).toEqual([]);
    const mitWorten = lines.map((l, i) =>
      i < 10 || i > 13 ? l : { ...l, words: [{ text: l.text, startMs: l.startMs, endMs: l.startMs + 1450 }] },
    );
    expect(passagen(mitWorten, "word")).toHaveLength(1);
    expect(passagen(mitWorten, "line")).toEqual([]);
  });

  it("in keiner Demo", () => {
    for (const song of Object.values(fixtures)) expect(schnellePassagen(song.lyrics)).toEqual([]);
  });
});

const song = demoAnders(fixtures.neonlicht!, { richtung: "deutschrap", doubletime: true });
const grund = planChoreography(song, 124, { rap: true });
const doubletime = planDoubletime(grund, song, "rap");
const c = { ...grund, doubletime, mitrufe: planMitrufe({ ...grund, doubletime }, song, "rap") };
const d = doubletime[0]!;
const mitte = (d.startMs + d.endMs) / 2;

describe("Doubletime auf der Bühne", () => {
  it("nur im Rap; wer rappt, steht fest – auch der Gast", () => {
    expect(doubletime).toHaveLength(1);
    expect(d.wer).toBe(song.cast.find((m) => m.artistId === "demo-kai")!.avatarId);
    expect(d.wer).not.toBe(c.order[0]);
    expect(d.endMs - d.startMs).toBeGreaterThan(4000);
    for (const ton of ["techno", "deutschrock", null] as const) expect(planDoubletime(grund, song, ton)).toEqual([]);
  });

  it("die Verschiebung der Lyrics verschiebt auch die Passage", () => {
    expect(planDoubletime(grund, song, "rap", 500)[0]!.endMs).toBe(d.endMs + 500);
  });

  it("andere Momente gehen vor: gekürzt oder ganz weg", () => {
    const bei = (startMs: number, endMs: number) => planDoubletime({ ...grund, singAlong: { startMs, endMs } }, song, "rap");
    const gekuerzt = bei(d.endMs - 1000, d.endMs + 9000)[0]!;
    expect(gekuerzt).toMatchObject({ startMs: d.startMs, endMs: d.endMs - 1000 });
    expect(gekuerzt.ohhMs).toBeUndefined();
    expect(bei(mitte - 500, mitte + 500)).toEqual([]);
  });

  it("die Kamera bleibt am Rapper, jeden fünften Takt mit etwas Abstand", () => {
    for (let t = d.startMs + 50; t < d.endMs; t += 211) {
      expect(["nah", "figur"]).toContain(shotAt(c, t));
      expect(shotAt(c, t)).toBe(doubletimeShotAt(c, t));
    }
    const lang = { ...c, doubletime: [{ ...d, endMs: d.startMs + 12 * c.barMs }] };
    const takte = Array.from({ length: 12 }, (_, i) => doubletimeShotAt(lang, d.startMs + (i + 0.5) * c.barMs));
    expect(takte.flatMap((s, i) => (s === "figur" ? [i] : []))).toEqual([4, 9]);
    // … danach einen Takt über die Köpfe der jubelnden Menge – nicht, wenn gleich etwas anderes kommt
    expect(shotAt({ ...c, pits: [] }, d.endMs + 100)).toBe("ueberkopf");
    expect(doubletimeShotAt(c, d.endMs + 1.1 * c.barMs)).toBeNull();
    expect(doubletimeShotAt({ ...c, doubletime: [{ ...d, ohhMs: undefined }] }, d.endMs)).toBeNull();
  });

  it("niemand ruft dazwischen etwas in die Menge", () => {
    const ruf = planZwischenrufe({ ...grund, doubletime: undefined }, "rap")[0]!;
    const drueber = [{ startMs: ruf.startMs - 1000, endMs: ruf.endMs + 1000 }];
    expect(planZwischenrufe({ ...grund, doubletime: drueber }, "rap")).not.toContainEqual(ruf);
  });

  it("alle außer dem Rapper bleiben stehen und tanzen danach weiter", () => {
    const ruhe = (id: string, t: number) =>
      layersAt(c, id, t)
        .filter((l) => l.clip === IDLE_CLIP)
        .reduce((s, l) => s + l.weight, 0);
    for (const id of c.order) {
      expect(lauschtAt(c, id, mitte)).toBe(id === d.wer ? 0 : 1);
      if (id !== d.wer) expect(ruhe(id, mitte)).toBeCloseTo(1, 3);
    }
    expect(ruhe(d.wer!, mitte)).toBeLessThan(0.5);
    expect(doubletimeAt(c, d.endMs + c.beatMs)).toBe(0);
  });

  it("die Menge nimmt die Hände herunter und reißt sie danach hoch", () => {
    const vorher = crowdAt({ ...c, doubletime: undefined }, mitte);
    expect(vorher.hands + vorher.jump).toBeGreaterThan(0.05);
    expect(crowdAt(c, mitte)).toMatchObject({ hands: 0, jump: 0, mosh: 0, clap: 0 });
    expect(crowdAt(c, mitte).phones).toBeGreaterThanOrEqual(0.3);
    expect(crowdAt(c, d.endMs + 2 * c.beatMs).hands).toBeGreaterThan(0.8);
  });

  it("nach der letzten Zeile „Ohh!“ und Jubel, währenddessen Ruhe", () => {
    const reaktionen = c.mitrufe.filter((m) => m.art === "reaktion");
    const drin = reaktionen.filter((m) => m.startMs >= d.startMs && m.startMs < d.endMs + 3000);
    expect(drin).toHaveLength(1);
    expect(drin[0]).toMatchObject({ vowel: "o" });
    expect(drin[0]!.startMs).toBeGreaterThanOrEqual(d.ohhMs!);
    expect(drin[0]!.startMs).toBeLessThan(d.ohhMs! + 200);
    expect(c.mitrufe.some((m) => m.art === "jubel" && m.startMs > d.endMs && m.startMs < d.endMs + 1000)).toBe(true);
  });
});
