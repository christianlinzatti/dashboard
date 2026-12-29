import { describe, expect, it } from "vitest";
import { headingAt, layersAt, shotAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { planMomente } from "@/lib/show/momente";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { KREIS_CLIP, kreisAt, kreisBlick, kreisNachbarn, kreisPlaetze, mitteweg, RUNDE, seitweg } from "@/lib/stage/kreistanz";
import type { Kreistanz } from "@/lib/stage/kreistanz";
import { hoereTanz } from "@/lib/stage/gruppentanz";
import { planStaging } from "@/lib/stage/staging";
import { THEMES } from "@/lib/stage/themes";
import { EIGENE_TAENZE } from "../../scripts/eigene-taenze/taenze";

const plan = (song: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(song, song.music.bpmHint ?? 120, opts);
const mitGenre = (song: SongStatic, genre: string, trackKey = song.trackKey): SongStatic => ({
  ...song,
  trackKey,
  music: { ...song.music, genres: [genre] },
  artists: song.artists.map((a) => ({ ...a, genres: [genre] })),
});
const song = fixtures.funkenflug!;
const c = plan(song, { kreistanz: true });
const k = c.kreistanz!;
const beat = (n: number) => k.startMs + n * c.beatMs;
const base: Record<string, Vec2> = Object.fromEntries(c.order.map((id, i) => [id, [i * 5, 9] as Vec2]));
const weit = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("Kreistanz", () => {
  it("nur bei passender Musik, dort in den meisten Songs – in keiner Demo", () => {
    for (const [name, s] of Object.entries(fixtures)) expect(plan(s).kreistanz, name).toBeUndefined();
    const anteil = (genre: string) =>
      Array.from({ length: 80 }, (_, i) => plan(mitGenre(song, genre, `t${i}`))).filter((p) => p.kreistanz).length / 80;
    expect(anteil("irish folk")).toBeGreaterThan(0.6);
    expect(anteil("irish folk")).toBeLessThan(0.9);
    expect(anteil("indie rock")).toBe(0);
  });

  it("erzwungen ändert sich sonst nichts am Plan (nur Zuschauergruppen und Pits weichen aus)", () => {
    expect({ ...c, kreistanz: undefined, gruppen: undefined, pits: undefined }).toEqual({
      ...plan(song),
      kreistanz: undefined,
      gruppen: undefined,
      pits: undefined,
    });
    expect(planMomente(c)).toContainEqual({ art: "kreistanz", ms: k.startMs });
    expect(mixamoIdsIn(c)).toContain(KREIS_CLIP);
    expect(mixamoIdsIn(plan(song))).not.toContain(KREIS_CLIP);
  });

  it("nicht neben dem Duell, nicht beim Durchatmen, nicht im letzten Refrain", () => {
    const duell = plan(song, { kreistanz: true, duell: true });
    if (duell.kreistanz) expect(duell.kreistanz.startMs).toBeGreaterThanOrEqual(duell.duell!.endMs);
    expect(plan(mitGenre(song, "folk"), { phase: "durchatmen" }).kreistanz).toBeUndefined();
    // Hoshizora hat nur einen Refrain – der ist der letzte und hat sein Finale
    expect(plan(fixtures.hoshizora!, { kreistanz: true }).kreistanz).toBeUndefined();
  });

  it("alle stehen gleich weit auseinander, schauen zur Mitte und haben dieselben Nachbarn", () => {
    const nachbarn = kreisNachbarn(k);
    for (let b = 0; b <= 2 * RUNDE; b += 0.5) {
      const p = kreisPlaetze(c, beat(b), base);
      const mitte = c.order.reduce<Vec2>((m, id) => [m[0] + p[id]![0] / 3, m[1] + p[id]![1] / 3], [0, 0]);
      for (const id of c.order) {
        const [links] = nachbarn[id]!;
        expect(nachbarn[links]![1]).toBe(id);
        expect(weit(p[id]!, p[links]!)).toBeCloseTo(weit(p[c.order[0]!]!, p[c.order[1]!]!), 5);
        const blick = kreisBlick(c, id, beat(b), 0.3);
        const zur = Math.atan2(mitte[0] - p[id]![0], mitte[1] - p[id]![1]);
        expect(Math.cos(blick - zur)).toBeCloseTo(1, 5);
        // wer links von mir steht, steht wirklich links (+x der Figur)
        const [dx, dz] = [p[links]![0] - p[id]![0], p[links]![1] - p[id]![1]];
        expect(dx * Math.cos(blick) - dz * Math.sin(blick)).toBeGreaterThan(0);
      }
    }
  });

  it("dreht sich nach links, geht zur Mitte und kehrt nach rechts an den Anfang zurück", () => {
    const p = (b: number) => kreisPlaetze(c, beat(b), base)[c.order[0]!]!;
    expect(weit(p(0), p(8))).toBeGreaterThan(0.8);
    expect(kreisAt(c, beat(12))!.hoch).toBeCloseTo(1);
    expect(kreisAt(c, beat(12))!.radius).toBeLessThan(kreisAt(c, beat(8))!.radius - 0.15);
    expect(weit(p(0), p(32))).toBeLessThan(1e-6);
    expect(kreisAt(c, beat(4))!.nachRechts).toBe(false);
    expect(kreisAt(c, beat(20))!.nachRechts).toBe(true);
    // Aufstellen und Auflösen ohne Sprung
    expect(kreisPlaetze(c, k.startMs - c.barMs, base)).toEqual(base);
    expect(kreisPlaetze(c, k.endMs + c.barMs, base)).toEqual(base);
    for (let t = k.startMs - c.barMs; t < k.endMs + c.barMs; t += 20)
      expect(weit(kreisPlaetze(c, t, base)[c.order[1]!]!, kreisPlaetze(c, t + 20, base)[c.order[1]!]!)).toBeLessThan(0.4);
    expect(headingAt(c, c.order[0]!, beat(4), 0)).toBe(0);
  });

  it("ein stehender Fuß rutscht nicht: Clip und Weg heben sich auf", () => {
    const pose = EIGENE_TAENZE.find((t) => t.id === KREIS_CLIP)!.pose;
    const ort = (s: "Left" | "Right", b: number) => {
      const f = pose(b).fuesse[s];
      return { x: f.x + seitweg(b), z: f.z + mitteweg(b - RUNDE / 2), y: f.y ?? 0 };
    };
    let steht = 0;
    for (const s of ["Left", "Right"] as const)
      for (let b = 0; b < RUNDE - 0.05; b += 0.05) {
        const [a, n] = [ort(s, b), ort(s, b + 0.05)];
        if (a.y > 1e-6 || n.y > 1e-6) continue;
        steht++;
        expect(Math.hypot(a.x - n.x, a.z - n.z), `${s} ${b}`).toBeLessThan(1e-6);
      }
    expect(steht).toBeGreaterThan(200);
  });

  it("alle tanzen dieselben Schritte, die Kamera zeigt den Kreis, der Lead bleibt vom Laufsteg", () => {
    for (const id of c.order) {
      expect(layersAt(c, id, beat(4))).toEqual([{ clip: KREIS_CLIP, time: expect.closeTo(2) as number, weight: 1 }]);
      expect(layersAt(c, id, beat(20))).toEqual([
        { clip: KREIS_CLIP, time: expect.closeTo(2) as number, weight: 1, mirror: true },
      ]);
    }
    expect(["vogel", "halbnah"]).toContain(shotAt(c, beat(16)));
    // ohne Band-Solo ginge der Lead im selben Instrumentalteil auf den Laufsteg
    const ohneSolo = { ...c, phrases: c.phrases.map((p) => ({ ...p, solo: undefined })) };
    const weg = (x: typeof c) => planStaging(x, THEMES.stadion, "auftakt", undefined).instrumentalRunway;
    expect(weg({ ...ohneSolo, kreistanz: undefined })).toBeTruthy();
    expect(weg(ohneSolo)).toBeNull();
  });
});

describe("Kreistanz mit Mikrofon", () => {
  /** je 20 ms ein Bild von `von` bis `bis`; gibt den Versatz am Ende zurück */
  const hoere = (x: typeof c, von: number, bis: number, anchor: (t: number) => number | null) => {
    for (let t = von; t <= bis; t += 20) hoereTanz(x.kreistanz, x, t, anchor(t));
    return x.kreistanz!.ohr?.versatz;
  };
  const neu = () => ({ ...c, kreistanz: { ...k, ohr: undefined } as Kreistanz });
  const vorher = k.startMs - 3 * c.barMs;

  it("die Schritte landen auf dem gehörten Schlag, auch wenn das Raster viele Schläge entfernt liegt", () => {
    for (const daneben of [90, -120, 200]) {
      const x = neu();
      const anchor = k.startMs + daneben - 40 * c.beatMs;
      expect(hoere(x, vorher, beat(4), () => anchor)).toBeCloseTo(daneben, 3);
      expect(kreisAt(x, beat(4) + daneben)!.zeit).toBeCloseTo(2, 5);
    }
  });

  it("schnelle Songs: ein Tanzschlag sind zwei Schläge, der nächste davon zählt", () => {
    const x = { ...neu(), bpm: 120_000 / c.beatMs };
    expect(hoere(x, vorher, beat(1), () => k.startMs + 7 * (c.beatMs / 2) + 30)).toBeCloseTo(30, 3);
  });

  it("wechselt das Raster im Kreis, rücken die Schritte langsam nach; ohne Schlag bleibt es dabei", () => {
    const x = neu();
    const raster = (t: number) => (t < beat(4) ? k.startMs + 100 : k.startMs - 60);
    let vor = 0;
    for (let t = vorher; t < beat(16); t += 20) {
      hoereTanz(x.kreistanz, x, t, raster(t));
      const v = x.kreistanz.ohr!.versatz;
      if (t > beat(1)) expect(Math.abs(v - vor)).toBeLessThan(2);
      vor = v;
    }
    expect(vor).toBeCloseTo(-60, 3);
    expect(hoere(x, beat(16), beat(20), () => null)).toBeCloseTo(-60, 3);
    // danach und ohne Mikrofon wieder nach Plan
    expect(hoere(x, k.endMs + 2 * c.barMs, k.endMs + 3 * c.barMs, () => null)).toBeUndefined();
  });
});
