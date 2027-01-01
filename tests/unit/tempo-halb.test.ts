import { describe, expect, it } from "vitest";
import { clipBeatAt, halbAt, moveParts } from "@/lib/dance/bewegung";
import { gehetzt } from "@/lib/dance/clip-wahl";
import { mixamoById } from "@/lib/dance/mixamo";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { grooveAt } from "@/lib/stage/groove";

const RICHTUNGEN = { deutschrock: ["deutschrock"], rap: ["german hip hop", "rap"], techno: ["techno"] };
// verschieden aufgebaute Songs, damit Anlauf, Antwort, Schleifen-Bruch und Welle alle vorkommen
const neonlicht = fixtures.neonlicht!;
const mitVorrefrain = {
  ...neonlicht,
  lyrics: {
    ...neonlicht.lyrics!,
    sections: neonlicht.lyrics!.sections.flatMap((x, i, alle) =>
      x.kind === "verse" && alle[i + 1]?.kind === "chorus"
        ? [
            { ...x, endMs: x.endMs - 14_000 },
            { ...x, kind: "prechorus" as const, startMs: x.endMs - 14_000 },
          ]
        : [x],
    ),
  },
};
const vorlagen = [mitVorrefrain, ...Object.values(fixtures)];
/** Regie der KI: Strophe und Refrain gleich stark und frei getanzt – ohne sie ist der Refrain immer gemeinsam */
const frei = { energy: "hoch", lyrics: "neon", crowd: "springen", effects: [] as [], moment: "frei" } as const;
const regie: SongStatic["show"] = {
  stage: "club",
  mood: "energetisch",
  genres: [],
  motto: "",
  sections: [
    { kind: "verse", ...frei },
    { kind: "chorus", ...frei },
  ],
};
const plaene = (genres: string[], bpm: number, anzahl = 40, show?: SongStatic["show"]) =>
  Array.from({ length: anzahl }, (_, i) => {
    const song = vorlagen[i % vorlagen.length]!;
    return planChoreography({ ...song, trackKey: `schnell-${i}`, music: { ...song.music, genres }, ...(show && { show }) }, bpm);
  });
const teile = (c: Choreography) =>
  c.phrases.flatMap((p) =>
    c.order.flatMap((id) =>
      moveParts(p.moves[id]!, p.startMs, p.endMs)
        .filter((x) => x.to > x.from)
        .map((x) => ({ ...x, p, id })),
    ),
  );
/** So viel schneller als aufgenommen läuft der Tanz (null: keine Aufnahme) */
const faktor = (c: Choreography, part: { clip: string; half?: true }) => {
  const aufnahme = mixamoById.get(part.clip)?.detectedBpm;
  return aufnahme ? (c.timeScale * 120 * (part.half ? 0.5 : 1)) / aufnahme : null;
};

describe("Schnelle Songs: aufgenommene Tänze wirken nicht gehetzt", () => {
  it.each(Object.entries(RICHTUNGEN))("%s bei 170 und 185 BPM: keiner läuft viel schneller als aufgenommen", (_, genres) => {
    const wechsel = new Set<string | undefined>();
    for (const bpm of [170, 185]) {
      let halbiert = 0;
      // die Welle ist selten: im Deutschrock mehr Songs
      for (const c of plaene(genres, bpm, genres === RICHTUNGEN.deutschrock ? 80 : 40))
        for (const { part, p, id } of teile(c)) {
          expect(faktor(c, part) ?? 1).toBeLessThanOrEqual(1.55);
          const geplant = (p.section === "bridge" && p.moment !== "solo") || (p.moment === "kontrast" && id !== c.order[0]);
          // halbes Tempo nur, wo es nötig ist (dazu Bridge und Kontrast wie immer)
          if (!geplant || p.anlauf) expect(!!part.half).toBe(gehetzt(part.clip, c.timeScale, 4));
          if (!part.half || (geplant && !p.anlauf)) continue;
          halbiert++;
          wechsel.add("why" in part ? String(part.why) : p.anlauf ? "anlauf" : undefined);
        }
      expect(halbiert).toBeGreaterThan(20);
    }
    if (genres === RICHTUNGEN.deutschrock) expect([...wechsel]).toEqual(expect.arrayContaining(["schleife", "frage", "welle"]));
  });

  it.each(Object.entries(RICHTUNGEN))(
    "%s: im Refrain und im Anlauf dorthin tanzt die Crew durchgehend in vollem Tempo",
    (_, genres) => {
      const taenze = new Set<string>();
      const wechsel = new Set<string | undefined>();
      let strophe = 0;
      for (const c of [...plaene(genres, 180), ...plaene(genres, 180, 80, regie)])
        for (const { part, p, id } of teile(c)) {
          if (p.section !== "chorus" && !p.anlauf) {
            if (p.section === "verse" && part.half) strophe++;
            continue;
          }
          // im Kontrast tanzt die Crew mit Absicht langsam
          if (!(p.moment === "kontrast" && id !== c.order[0])) expect(part.half).toBeUndefined();
          taenze.add(part.clip);
          wechsel.add("why" in part ? String(part.why) : p.anlauf ? "anlauf" : undefined);
        }
      // trotzdem Abwechslung, und die langsameren Tänze bleiben der Strophe
      expect(taenze.size).toBeGreaterThan(8);
      expect(strophe).toBeGreaterThan(5);
      expect([...wechsel]).toEqual(expect.arrayContaining(["anlauf", "antwort", "schleife"]));
    },
  );

  it("im Kontrast tanzt der Lead auch dort in vollem Tempo", () => {
    let n = 0;
    for (const c of plaene(RICHTUNGEN.deutschrock, 180))
      for (const p of c.phrases.filter((p) => p.moment === "kontrast")) {
        expect(p.moves[c.order[0]!]!.half).toBeUndefined();
        n++;
      }
    expect(n).toBeGreaterThan(3);
  });

  it("normales Tempo bleibt voll, der Walzer immer", () => {
    expect(gehetzt("BN_DanceShort_03", 124 / 120, 4)).toBe(false);
    expect(gehetzt("BN_DanceShort_03", 180 / 120, 4)).toBe(true);
    expect(gehetzt("BN_DanceShort_03", 180 / 120, 3)).toBe(false);
    // selbst gebaute und eingebaute Tänze bleiben auch schnell im Rahmen
    expect(gehetzt("Eigen_Pogo", 190 / 120, 4)).toBe(false);
    expect(gehetzt("Dance_RockDrive", 190 / 120, 4)).toBe(false);
  });

  it("halbes Tempo liegt auf dem Schlag, und die Figur federt dazu auf jedem zweiten – auch nach einem Wechsel in der Phrase", () => {
    let gewechselt = 0;
    for (const c of plaene(RICHTUNGEN.deutschrock, 180))
      for (const { part, from, to, p, id } of teile(c)) {
        expect(halbAt(p, from, id)).toBe(!!part.half);
        if (!part.half || to - from < 8 * c.beatMs) continue;
        const start = part.clipStartMs;
        expect(clipBeatAt(part, start + 8 * c.beatMs, c.timeScale) - clipBeatAt(part, start, c.timeScale)).toBe(4);
        if (from === p.startMs || p.moves[id]!.half) continue;
        const auf = Math.ceil(from / (2 * c.beatMs)) * 2 * c.beatMs + 2 * c.beatMs;
        const g = (t: number) => grooveAt(c, t + 1, { id }).squash;
        expect(g(auf + c.beatMs)).toBeLessThan(g(auf) / 2);
        gewechselt++;
      }
    expect(gewechselt).toBeGreaterThan(3);
  });
});
