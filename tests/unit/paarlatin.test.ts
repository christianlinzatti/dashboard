import { describe, expect, it } from "vitest";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import type { Rolle } from "@/lib/stage/paarfigur";
import { CHACHA, chachaBogen } from "@/lib/stage/paarchacha";
import { BACHATA, bachataBogen, SALSA, salsaBogen } from "@/lib/stage/paarsalsa";
import { forcedPaartanz, PAAR_ARTEN, paarArtOf, paarAt } from "@/lib/stage/paartanz";
import { imRaum } from "../../scripts/eigene-taenze/paarfuesse";
import { paarbachata, paarchacha, paarsalsa } from "../../scripts/eigene-taenze/taenze-paarsalsa";

const mit = (trackKey: string, genres: string[], bpmHint: number): SongStatic => ({
  ...fixtures.funkenflug!,
  trackKey,
  music: { ...fixtures.funkenflug!.music, genres, bpmHint },
});
const plan = (song: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(song, song.music.bpmHint ?? 120, opts);
const weit = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ROLLEN: Rolle[] = [1, -1];

const TAENZE = [
  { art: "salsa", genre: "salsa", bpm: 180, figur: SALSA, bogen: salsaBogen, pose: paarsalsa, schnell: false },
  { art: "bachata", genre: "bachata", bpm: 126, figur: BACHATA, bogen: bachataBogen, pose: paarbachata, schnell: false },
  { art: "chacha", genre: "latin pop", bpm: 120, figur: CHACHA, bogen: chachaBogen, pose: paarchacha, schnell: true },
] as const;

describe("Salsa, Bachata und Cha-Cha-Cha zu zweit", () => {
  it("jede Musik bekommt ihren Tanz", () => {
    for (const g of ["salsa", "salsa romántica", "Mambo", "timba", "son cubano", "guaracha"])
      expect(paarArtOf([g], 240_000 / 95, false), g).toBe("salsa");
    for (const g of ["bachata", "bachata dominicana", "Bachata urbana"]) expect(paarArtOf([g], 2000, false), g).toBe("bachata");
    // wer beides ist, zählt als Bachata: ihr Tipp auf der Vier fällt sofort auf
    expect(paarArtOf(["salsa", "bachata"], 2000, false)).toBe("bachata");
    for (const g of ["reggaeton", "cumbia", "merengue", "samba"]) expect(paarArtOf([g], 2000, false), g).toBeUndefined();
    for (const g of ["latin pop", "Cha-Cha-Cha", "cha cha", "Pop Latino"]) expect(paarArtOf([g], 2000, false), g).toBe("chacha");
    // zu langsam, zu schnell – und was nach Reggaeton klingt, bekommt keinen Cha-Cha-Cha
    for (const bpm of [92, 150]) expect(paarArtOf(["latin pop"], 240_000 / bpm, false), `${bpm}`).toBeUndefined();
    expect(paarArtOf(["latin pop", "reggaeton"], 2000, false)).toBeUndefined();
    expect(paarArtOf(["latin pop", "salsa"], 2000, false)).toBe("salsa");
    expect(paarArtOf(["salsa"], 2000, true)).toBeUndefined();
    expect(paarArtOf(["bachata"], 240_000 / 180, false)).toBeUndefined();
  });

  it("Demos zeigen sie nur auf Wunsch, der übrige Plan bleibt gleich", () => {
    const ohne = (x: ReturnType<typeof plan>) => ({
      ...x,
      paartanz: undefined,
      gruppen: undefined,
      pits: undefined,
      eigenheiten: undefined,
    });
    for (const { art } of TAENZE) {
      expect(forcedPaartanz(`?paartanz=${art}`)).toBe(art);
      for (const s of Object.values(fixtures)) expect(ohne(plan(s, { paartanz: art }))).toEqual(ohne(plan(s)));
      expect(plan(fixtures.funkenflug!, { paartanz: art }).paartanz?.art).toBe(art);
    }
  });

  for (const { art, genre, bpm, figur, bogen, pose, schnell } of TAENZE)
    describe(art, () => {
      const songs = Array.from({ length: 60 }, (_, i) => plan(mit(`s${i}`, [genre], bpm)));
      const c = plan(mit("s", [genre], bpm), { paartanz: true });
      const k = c.paartanz!;
      const beat = (n: number) => k.startMs + n * c.beatMs;
      const [fuehrt, folgt] = k.paare[0]!.ids;

      it("in vier von fünf Songs, je Rolle ein Clip", () => {
        const anteil = songs.filter((x) => x.paartanz?.art === art).length / songs.length;
        expect(anteil).toBeGreaterThan(0.62);
        expect(anteil).toBeLessThan(0.97);
        const { eng } = PAAR_ARTEN[art].clips;
        expect([fuehrt, folgt].map((id) => layersAt(c, id, beat(4)).map((l) => l.clip))).toEqual(eng.map((x) => [x]));
        expect(mixamoIdsIn(c)).toEqual(expect.arrayContaining([...eng]));
      });

      it("einmal um den Lead herum, ohne Ruck; wer sich abwendet, dreht sich unter dem Arm", () => {
        for (const id of [fuehrt, folgt]) {
          const s = (n: number) => paarAt(c, beat(n))!.figuren[id]!;
          expect(weit(s(0).ort, s(32).ort)).toBeLessThan(1e-6);
          for (let n = 0; n < 32; n += 0.05) expect(weit(s(n).ort, s(n + 0.05).ort), `Schlag ${n}`).toBeLessThan(0.1);
        }
        let gedreht = 0;
        for (let n = 0; n <= 32; n += 0.25) {
          const { [fuehrt]: a, [folgt]: b } = paarAt(c, beat(n))!.figuren;
          expect(weit(a!.ort, b!.ort)).toBeGreaterThan(0.59);
          expect(weit(a!.ort, b!.ort)).toBeLessThan(0.74);
          const zu = Math.atan2(a!.ort[0] - b!.ort[0], a!.ort[1] - b!.ort[1]);
          if (Math.cos(b!.blick - zu) > 0.5) continue;
          gedreht++;
          expect(bogen(n), `Schlag ${n}`).toBeGreaterThan(0.95);
        }
        expect(gedreht).toBeGreaterThan(8);
        // am Schluss zieht das Paar vorn vorbei: von oben verschwände es hinter dem Text
        expect([25, 29, 31].map((n) => shotAt(c, beat(n)))).toEqual(["totale", "seite", "seite"]);
      });

      it("die Füße landen auf dem Schlag, nichts rutscht, einer steht immer", () => {
        const summe = (m: "weg" | "dreh" | "solo" | "auf") =>
          figur.schritte.reduce((s, x) => s + ((x as { [k in typeof m]?: number })[m] ?? 0), 0);
        expect(summe("weg")).toBeCloseTo(180, 9);
        expect(summe("dreh") % 360).toBeCloseTo(0, 9);
        expect(summe("solo")).toBeCloseTo(360, 9);
        expect(summe("auf")).toBeCloseTo(0, 9);
        for (const rolle of ROLLEN)
          for (const abstand of Object.values(figur.abstand)) {
            const fuesse = (b: number) => imRaum(figur, pose(b, abstand, rolle), b, abstand, rolle);
            for (let b = 0; b < figur.schlaege; b += 0.05) {
              const [vor, nach] = [fuesse(b), fuesse(b + 0.02)];
              expect(Math.min(...vor.map((f) => f.y)), `Schlag ${b}`).toBeLessThan(1e-6);
              vor.forEach((f, i) => {
                if (f.y > 1e-9 || nach[i]!.y > 1e-9) return;
                expect(Math.hypot(f.x - nach[i]!.x, f.z - nach[i]!.z), `Schlag ${b}`).toBeLessThan(1e-6);
              });
            }
            for (const { at, fuss, tipp } of figur.schritte) {
              const eigen = rolle > 0 ? fuss : fuss === "Left" ? "Right" : "Left";
              const y = pose(at, abstand, rolle).fuesse[eigen].y!;
              if (tipp) expect(y, `Tipp ${at}`).toBeGreaterThan(0.03);
              else expect(y, `Schritt ${at}`).toBeLessThan(1e-6);
            }
          }
      });

      it("die Hüfte rollt über das tragende Bein, die Schultern bleiben ruhig", () => {
        for (const rolle of ROLLEN)
          for (const { at, fuss, tipp } of figur.schritte) {
            if (tipp) continue;
            const { huefte, rumpf, brust, hals } = pose(at + (schnell ? 0.25 : 0.5), figur.abstand.eng, rolle);
            const seite = (fuss === "Left" ? 1 : -1) * rolle;
            expect(seite * huefte!.neigung![2]!, `${art} ${at}`).toBeGreaterThan(0.1);
            const oben = huefte!.neigung![2]! + rumpf![2]! + brust![2]! + (hals?.[2] ?? 0);
            expect(Math.abs(oben), `${art} ${at}`).toBeLessThan(0.05);
          }
      });
    });

  it("Cha-Cha-Cha: zwei, drei, dann drei schnelle Schritte auf vier, und, eins – immer der andere Fuß", () => {
    expect(CHACHA.schritte.map((s) => s.at % 4)).toEqual([0, ...Array(4).fill([1, 2, 3, 3.5, 0]).flat()].slice(0, 20));
    CHACHA.schritte.forEach((s, i) => expect(CHACHA.schritte[(i + 1) % 20]!.fuss, `${s.at}`).not.toBe(s.fuss));
  });

  it("Salsa hält auf der Vier und der Acht, Bachata tippt dort", () => {
    expect(SALSA.schritte.map((s) => s.at)).toEqual([0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14]);
    expect(BACHATA.schritte.filter((s) => s.tipp).map((s) => s.at)).toEqual([3, 7, 11, 15]);
    // der Fuß, der getippt hat, geht als Nächstes weiter
    BACHATA.schritte.forEach((s, i) => s.tipp && expect(BACHATA.schritte[(i + 1) % 16]!.fuss).toBe(s.fuss));
  });
});
