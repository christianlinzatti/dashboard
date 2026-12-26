import { describe, expect, it } from "vitest";
import { layersAt, weightShiftAt } from "@/lib/dance/evaluate";
import { expressionAt, lifeSeed, postureOf } from "@/lib/dance/life";
import { lookSeed } from "@/lib/avatars/looks";
import { planChoreography } from "@/lib/dance/plan";
import { CHEER_HOP, CHEER_KINDS, cheerHopAt, cheerKind, reactionAt } from "@/lib/dance/reactions";
import { fixtures } from "@/lib/song-context/fixtures";
import { lastPart } from "@/lib/dance/bewegung";

const song = fixtures.neonlicht!;
const c = planChoreography(song, 124);
const crew = c.order.slice(1);
const lead = c.order[0]!;

describe("Persönlichkeit und Gruppe (lib/dance)", () => {
  it("Haltung je Figur: fest, klein, verschieden", () => {
    const a = postureOf(lifeSeed("sol-groove"));
    const b = postureOf(lifeSeed("aurora-synth"));
    expect(a).toEqual(postureOf(lifeSeed("sol-groove")));
    expect(a).not.toEqual(b);
    for (const p of [a, b]) {
      expect(Math.abs(p.lean)).toBeLessThan(0.07);
      expect(Math.abs(p.tilt)).toBeLessThan(0.07);
      expect(p.temperament).toBeGreaterThanOrEqual(0);
      expect(p.temperament).toBeLessThanOrEqual(1);
    }
  });

  it("Körperpersönlichkeit folgt derselben Identität wie der Look", () => {
    const seedFor = (avatarId: string, trackKey: string, artistId?: string, band = false) =>
      lifeSeed(lookSeed({ avatarId, artistId }, trackKey, band));
    const artist = seedFor("neon-pulse", "song-1", "artist-1");
    const crew = seedFor("neon-pulse", "song-1");
    const nextSongCrew = seedFor("neon-pulse", "song-2");

    expect(seedFor("luna-flow", "song-2", "artist-1")).toBe(artist);
    expect(seedFor("neon-pulse", "song-1")).toBe(crew);
    expect(nextSongCrew).not.toBe(crew);
    expect(postureOf(nextSongCrew)).not.toEqual(postureOf(crew));
    expect(seedFor("neon-pulse", "song-2", undefined, true)).toBe(seedFor("neon-pulse", "song-1", undefined, true));
  });

  it("Mimik reagiert ohne Uhrzustand auf Freude und Spannung", () => {
    const calm = expressionAt(lifeSeed("aurora-synth"), 12_000, 0.2, 0, 0);
    const joy = expressionAt(lifeSeed("aurora-synth"), 12_000, 0.9, 1, 0);
    const tension = expressionAt(lifeSeed("aurora-synth"), 12_000, 0.9, 0, 1);

    expect(joy.smile).toBeGreaterThan(calm.smile);
    expect(joy.widen).toBeGreaterThan(calm.widen);
    expect(tension.squint).toBeGreaterThan(calm.squint);
    expect(tension.widen).toBeGreaterThan(calm.widen);
    expect(expressionAt(lifeSeed("aurora-synth"), 12_000, 0.9, 1, 0)).toEqual(joy);
  });

  it("Jubeln beim Höhepunkt: die ganze Crew, leicht versetzt – der Lead nicht", () => {
    const k = c.climaxes[0]!;
    expect(k).toBeDefined();
    const at = (id: string, beats: number) => reactionAt(c, id, k.atMs + beats * c.beatMs, lifeSeed(id)).jubeln;
    for (const id of crew) expect(Math.max(...[1, 2, 3].map((b) => at(id, b)))).toBeGreaterThan(0.9);
    expect(at(lead, 2)).toBe(0);
    // nicht alle im selben Bild gleich weit
    if (crew.length > 1) expect(new Set(crew.map((id) => at(id, 0.6).toFixed(3))).size).toBeGreaterThan(1);
    // danach wieder ruhig
    for (const id of crew) expect(at(id, 14)).toBe(0);
  });

  it("Jubeln in Fassungen: jede Figur je Moment eigen (Arme hoch, Faust, V), fest über den ganzen Jubel", () => {
    const k = c.climaxes[0]!;
    for (const id of crew) {
      const seed = lifeSeed(id);
      const kinds = new Set(
        [1, 2, 3, 4]
          .map((b) => reactionAt(c, id, k.atMs + b * c.beatMs, seed))
          .flatMap((r) => (r.jubeln > 0 ? [r.jubelArt] : [])),
      );
      expect(kinds).toEqual(new Set([cheerKind(c, id, k.atMs)]));
    }
    // ohne Jubel keine Fassung
    expect(reactionAt(c, crew[0]!, k.atMs + 14 * c.beatMs, lifeSeed(crew[0]!)).jubelArt).toBeUndefined();
    // über Figuren und Momente kommen alle Fassungen vor, gleiche Eingabe gibt gleiche Fassung
    const seen = new Set(["a", "b", "c", "d"].flatMap((id) => [1_000, 20_000, 40_000, 60_000].map((ms) => cheerKind(c, id, ms))));
    expect(seen).toEqual(new Set(CHEER_KINDS));
    expect(cheerKind(c, "a", 1_000)).toBe(cheerKind(c, "a", 1_000));
  });

  it("jeder Jubel im ganzen Song trägt eine Fassung (Höhepunkt und Refrain)", () => {
    let cheers = 0;
    for (const id of crew) {
      const seed = lifeSeed(id);
      for (let t = 0; t < c.durationMs; t += c.beatMs / 2) {
        const r = reactionAt(c, id, t, seed);
        if (r.jubeln > 0) {
          cheers++;
          expect(CHEER_KINDS).toContain(r.jubelArt);
        } else expect(r.jubelArt).toBeUndefined();
      }
    }
    expect(cheers).toBeGreaterThan(0);
  });

  it("Jubeln mit Springen: ein Sprung je Schlag, gelandet auf dem Schlag, Höhe mit der Stärke des Jubels", () => {
    const hop = (jubeln: number, t: number) => cheerHopAt({ jubeln, zuwenden: 0, jubelArt: "sprung" }, t, c.beatMs);
    expect(hop(1, c.beatMs / 2)).toBeCloseTo(CHEER_HOP, 9);
    expect(hop(1, 3 * c.beatMs)).toBeCloseTo(0, 9);
    expect(hop(0.5, c.beatMs / 2)).toBeCloseTo(CHEER_HOP / 2, 9);
    expect(cheerHopAt({ jubeln: 1, zuwenden: 0, jubelArt: "arme" }, c.beatMs / 2, c.beatMs)).toBe(0);
    expect(cheerHopAt({ jubeln: 0, zuwenden: 0 }, c.beatMs / 2, c.beatMs)).toBe(0);
    // mit gehörtem Taktbeginn: gelandet auf dessen Schlägen, nicht auf denen ab Songbeginn
    const anchor = 0.3 * c.beatMs;
    const r = { jubeln: 1, zuwenden: 0, jubelArt: "sprung" as const };
    expect(cheerHopAt(r, anchor + 2 * c.beatMs, c.beatMs, anchor)).toBeCloseTo(0, 9);
    expect(cheerHopAt(r, 2 * c.beatMs, c.beatMs, anchor)).toBeGreaterThan(0.05);
  });

  it("Zuwenden zum Sänger beim Vorrefrain-Einsatz", () => {
    const pre = c.phrases.find((p, i) => p.section === "prechorus" && c.phrases[i - 1]?.section !== "prechorus");
    if (!pre) return;
    const id = crew[0]!;
    expect(reactionAt(c, id, pre.startMs + c.beatMs * 3, lifeSeed(id)).zuwenden).toBeGreaterThan(0.9);
  });

  it("Lead beginnt die gemeinsame Bewegung, die Gruppe folgt ein, zwei Schläge später", () => {
    let checked = 0;
    c.phrases.forEach((p, i) => {
      const prev = c.phrases[i - 1];
      // mit Wechseln in der Phrase (Move.then) zählt der Teil, der am Ende der Phrase davor lief
      if (!p.sync || !prev || lastPart(prev.moves[lead]!).clip === p.moves[lead]!.clip) return;
      for (const id of crew) {
        const m = p.moves[id]!;
        if (!m.followBeats || lastPart(prev.moves[id]!).clip === m.clip) continue;
        expect([1, 2]).toContain(m.followBeats);
        // kurz nach Phrasenbeginn: Lead schon im Wechsel, die Figur noch ganz im alten Clip
        const t = p.startMs + c.beatMs * 0.5;
        const mine = layersAt(c, id, t);
        expect(mine).toHaveLength(1);
        expect(mine[0]!.clip).toBe(lastPart(prev.moves[id]!).clip);
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(0);
  });

  it("Gewichtsverlagerung nur während eines Clipwechsels", () => {
    const i = c.phrases.findIndex((p, k) => k > 0 && lastPart(c.phrases[k - 1]!.moves[lead]!).clip !== p.moves[lead]!.clip);
    const p = c.phrases[i]!;
    expect(weightShiftAt(c, lead, p.startMs + c.beatMs * 0.5)).toBeGreaterThan(0.5);
    expect(weightShiftAt(c, lead, p.startMs + c.beatMs * 6)).toBe(0);
  });
});

describe("Kostüme nach Genre (lib/avatars/looks.ts)", () => {
  it("Crew trägt, was zum Genre passt; ohne Stil bleibt der Look wie bisher", async () => {
    const { lookFor, lookStyle } = await import("@/lib/avatars/looks");
    const seeds = Array.from({ length: 400 }, (_, i) => `crew:figur${i}:song`);
    const share = (style: ReturnType<typeof lookStyle> | undefined, pred: (l: ReturnType<typeof lookFor>) => boolean) =>
      seeds.filter((s) => pred(lookFor(s, style))).length / seeds.length;
    const cowboy = (l: ReturnType<typeof lookFor>) => l.hat === "cowboyhut";
    const cap = (l: ReturnType<typeof lookFor>) => l.hat === "basecap";
    const phones = (l: ReturnType<typeof lookFor>) => l.headphones;
    expect(share(lookStyle(["country"]), cowboy)).toBeGreaterThan(share(undefined, cowboy) * 3);
    expect(share(lookStyle(["hip hop"]), cap)).toBeGreaterThan(share(undefined, cap) * 2);
    expect(share(lookStyle(["techno"]), phones)).toBeGreaterThan(share(undefined, phones) * 2);
    // Grundstil = bisherige Verteilung (Künstler sehen aus wie immer)
    expect(lookFor("kuenstler:abc")).toEqual(lookFor("kuenstler:abc", lookStyle(["unbekannt"])));
  });
});
