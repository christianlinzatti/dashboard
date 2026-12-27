import { describe, expect, it } from "vitest";
import { avatars } from "@/lib/avatars/catalog";
import { SCHWAERME, verschwunden } from "@/lib/dance/eigenheit-teilchen";
import { EIGEN_BEATS, EIGENHEITEN, eigenheitAt, eigenheitOf, type Eigenheit } from "@/lib/dance/eigenheiten";
import { cameraAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { soloAt } from "@/lib/stage/musiker/schlagzeug";
import type { SongStatic } from "@/lib/song-context/schema";

const ARTEN = Object.keys(EIGENHEITEN) as Eigenheit[];
const MIT = avatars.map((a) => a.id).filter((id) => eigenheitOf(id));
const songs = Object.values(fixtures).map((f) => f!);
const plan = (s: SongStatic) => planChoreography(s, s.music.bpmHint ?? 120);
/** derselbe Song mit anderer Besetzung */
const mit = (s: SongStatic, ids: string[]): SongStatic => ({
  ...s,
  cast: s.cast.map((c, i) => ({ ...c, avatarId: ids[i % ids.length]! })),
});

describe("Eigenheiten der Figuren", () => {
  it("jede Art gehört mindestens einer Figur aus dem Katalog", () => {
    expect(new Set(MIT.map(eigenheitOf))).toEqual(new Set(ARTEN));
    expect(MIT.length).toBeGreaterThan(30);
  });

  it("ohne auffällige Figur bleibt der Plan, wie er war", () => {
    for (const s of songs) if (!s.cast.some((c) => eigenheitOf(c.avatarId))) expect(plan(s).eigenheiten).toBeUndefined();
  });

  it("höchstens zwei je Song, je Figur eine, mit Abstand und nicht neben anderen Momenten", () => {
    let gesamt = 0;
    for (const s of songs)
      for (let i = 0; i < MIT.length; i += 3) {
        const ids = [MIT[i]!, MIT[(i + 1) % MIT.length]!, MIT[(i + 2) % MIT.length]!];
        const c = plan(mit(s, ids));
        const es = c.eigenheiten ?? [];
        gesamt += es.length;
        expect(es.length).toBeLessThanOrEqual(2);
        expect(new Set(es.map((e) => e.id)).size).toBe(es.length);
        if (es.length === 2) expect(es[1]!.startMs - es[0]!.startMs).toBeGreaterThanOrEqual(8 * c.barMs - 1);
        for (const e of es) {
          expect(e.art).toBe(eigenheitOf(e.id));
          // die Kamera ist frei: kein Band-Solo, keine B-Bühne, kein anderer Moment mit eigener Einstellung
          for (const u of [0.05, 0.5, 0.95]) {
            const t = e.startMs + u * (e.endMs - e.startMs);
            expect(soloAt(c, t), `${s.trackKey} ${e.id}`).toBeNull();
            expect(shotAt(c, t), `${s.trackKey} ${e.id} ${t}`).toBe("figur");
          }
          for (const m of [c.singAlong, c.stromausfall, c.kostuem, c.leuchtanzug, c.kreistanz, c.polonaise, c.linedance])
            if (m) expect(e.endMs <= m.startMs || e.startMs >= m.endMs).toBe(true);
          // nicht, während sie singt
          const wer = s.cast.find((x, k) => x.role !== "backup" && ids[k % ids.length] === e.id)?.artistId;
          for (const l of s.lyrics?.lines ?? [])
            if (wer && l.agent && s.lyrics?.singers?.[l.agent] === wer)
              expect(e.endMs <= l.startMs || e.startMs >= l.endMs).toBe(true);
        }
      }
    expect(gesamt).toBeGreaterThan(songs.length * 5);
  });

  it("weicht dem Laufsteg und den Drohnen", () => {
    const e = { id: "einhorn", art: "regenbogen" as const, startMs: 10_000, endMs: 14_000 };
    const gang = { outStartMs: 12_000, backEndMs: 20_000 };
    expect(eigenheitAt({ eigenheiten: [e] }, 11_000)?.id).toBe("einhorn");
    for (const weg of ["runway", "instrumentalRunway", "akustik"])
      expect(eigenheitAt({ eigenheiten: [e], staging: { [weg]: gang } }, 11_000)).toBeNull();
    expect(eigenheitAt({ eigenheiten: [e], staging: { drones: { startMs: 9000, endMs: 11_000 } } }, 12_000)).toBeNull();
    expect(
      eigenheitAt({ eigenheiten: [e], staging: { runway: { outStartMs: 14_000, backEndMs: 20_000 } } }, 11_000),
    ).not.toBeNull();
  });

  it("die Kamera schneidet auf die Figur und danach wieder zurück", () => {
    const c = plan(mit(fixtures.instrumental!, ["dino-rex", "einhorn", "retro-bot"]));
    const e = c.eigenheiten![0]!;
    const mitte = (e.startMs + e.endMs) / 2;
    expect(shotAt(c, mitte)).toBe("figur");
    expect(shotAt(c, e.endMs + 1)).not.toBe("figur");
    // die Figur steht in der Bildmitte
    expect(cameraAt(c, mitte, [1.5, 0.4]).target[0]).toBeCloseTo(1.5, 1);
    expect(eigenheitAt(c, e.startMs - 1)).toBeNull();
    expect(eigenheitAt(c, e.startMs)!.amount).toBe(0);
    expect(eigenheitAt(c, mitte)).toMatchObject({ id: e.id, amount: 1 });
  });

  it.each(ARTEN)("%s: Teilchen sind sichtbar, bleiben bei der Figur und über dem Boden, springen nicht", (art) => {
    const s = SCHWAERME[art];
    const lies = (i: number, b: number) => {
      const o = { x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, a: 0 };
      s.bei(i, b, 1.8, o);
      return o;
    };
    let hell = 0;
    for (let b = 0; b < EIGEN_BEATS; b += 0.05) {
      let summe = 0;
      for (let i = 0; i < s.zahl; i++) {
        const [o, n] = [lies(i, b), lies(i, b + 0.01)];
        expect(Object.values(o).every(Number.isFinite)).toBe(true);
        expect(o.a).toBeGreaterThanOrEqual(0);
        expect(o.a).toBeLessThanOrEqual(1);
        summe += o.a;
        if (o.a < 0.02) continue;
        expect(o.y).toBeGreaterThanOrEqual(0);
        expect(Math.hypot(o.x, o.z)).toBeLessThan(3.2);
        if (n.a > 0.02) expect(Math.hypot(o.x - n.x, o.y - n.y, o.z - n.z)).toBeLessThan(0.05);
      }
      hell = Math.max(hell, summe / s.zahl);
    }
    expect(hell).toBeGreaterThan(0.2);
    // zu Beginn und am Ende ist nichts zu sehen (kein Aufblitzen beim Schnitt)
    for (const b of [0, EIGEN_BEATS - 1e-6])
      for (let i = 0; i < s.zahl; i++) expect(lies(i, b).a, `Schlag ${b}`).toBeLessThan(0.12);
  });

  it("nur im Rauch verschwindet die Figur, und sie kommt wieder", () => {
    expect(verschwunden("rauchbombe", 3)).toBe(true);
    for (const b of [0, 1.5, 5, 7.9]) expect(verschwunden("rauchbombe", b)).toBe(false);
    for (const a of ARTEN) if (a !== "rauchbombe") expect(verschwunden(a, 3)).toBe(false);
  });
});
