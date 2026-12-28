import { describe, expect, it } from "vitest";
import { rasterMs } from "@/lib/audio/lock";
import { timeScaleFor } from "@/lib/avatars/catalog";
import { accentAt, accentPlan } from "@/lib/dance/accents";
import { moveParts } from "@/lib/dance/bewegung";
import { ENTRANCE_CLIPS, IDLE_CLIP, WAVE_CLIP } from "@/lib/dance/clips";
import { mixamoById, mixamoForEnergy } from "@/lib/dance/mixamo";
import { planChoreography } from "@/lib/dance/plan";
import { backingClapAt } from "@/lib/dance/reactions";
import { STYLES } from "@/lib/dance/style";
import { taktVon } from "@/lib/dance/zeit";
import { sanitizeBrief, showBriefSchema } from "@/lib/show/brief";
import { waveSnapshot } from "@/lib/show/gaeste-lichter";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { taktOf } from "@/lib/song-context/takt";
import { climaxAt } from "@/lib/stage/climax";
import { crowdKindsAt } from "@/lib/stage/crowd";
import { grooveAt } from "@/lib/stage/groove";
import { drumHits, drumSticks, hihatPedal, kickPedal } from "@/lib/stage/musiker/schlagzeug";
import { keysAt } from "@/lib/stage/musiker/tasten";
import { chordIndexAt } from "@/lib/stage/musiker/saiten";
import type { Landung } from "../../scripts/eigene-taenze/hilfen";
import { EIGENE_TAENZE } from "../../scripts/eigene-taenze/taenze";
import { KLATSCHEN, WALZER, WALZER_SCHLAEGE, WIEGEN } from "../../scripts/eigene-taenze/taenze-walzer";

const lied = (title: string, genres: string[] = [], show?: { genres: string[]; dreiviertel?: boolean }) => ({
  track: { title },
  music: { genres },
  show,
});
const alsWalzer = (s: SongStatic): SongStatic => ({ ...s, music: { ...s.music, genres: ["walzer"] } });
const walzer = Object.entries(fixtures).map(([name, s]) => [name, alsWalzer(s)] as const);
const plan = (s: SongStatic, opts = {}) => planChoreography(s, s.music.bpmHint ?? 120, opts);
const WALZER_CLIPS = EIGENE_TAENZE.map((t) => t.id).filter((id) => id.startsWith("Eigen_Walzer"));

describe("Taktart (lib/song-context/takt.ts)", () => {
  it.each([
    "Kaiserwalzer, Op. 437",
    "An der schönen blauen Donau (Walzer)",
    "Tennessee Waltz",
    "Waltz #2 (XO)",
    "Valse sentimentale",
    "Steirischer Ländler",
  ])("%s ist ein Walzer", (title) => expect(taktOf(lied(title), "")).toBe(3));

  it.each(["Neonlicht", "Valseuses", "Interval Service", "Valhalla"])("%s nicht", (title) =>
    expect(taktOf(lied(title), "")).toBe(4),
  );

  it("Genre Walzer – aber nicht für Marsch und Polka desselben Komponisten", () => {
    expect(taktOf(lied("Wiener Blut", ["klassik", "wiener walzer"]), "")).toBe(3);
    expect(taktOf(lied("Radetzkymarsch", ["waltz"]), "")).toBe(4);
    expect(taktOf(lied("Tritsch-Tratsch-Polka", ["waltz"]), "")).toBe(4);
  });

  it("die KI-Regie kennt den Song, Rap und Remix bleiben im Viervierteltakt", () => {
    expect(taktOf(lied("Piano Man", ["pop"], { genres: ["pop rock"], dreiviertel: true }), "")).toBe(3);
    expect(taktOf(lied("Piano Man", ["pop"], { genres: ["pop rock"], dreiviertel: false }), "")).toBe(4);
    expect(taktOf(lied("Christoph Waltz", ["deutschrap"]), "")).toBe(4);
    expect(taktOf(lied("Kaiserwalzer (PNAU Remix)"), "")).toBe(4);
    expect(taktOf(lied("Neonlicht"), "?takt=3")).toBe(3);
  });

  it("KI-Brief: ältere ohne Taktart gelten weiter, neue tragen sie", () => {
    const alt = { stage: "jazz", mood: "ruhig", genres: ["folk"], motto: "Ein Abend", sections: [] };
    expect(sanitizeBrief(alt)?.dreiviertel).toBeUndefined();
    expect(sanitizeBrief({ ...alt, dreiviertel: true })?.dreiviertel).toBe(true);
    expect(showBriefSchema.safeParse({ ...alt, announcements: {} }).success).toBe(false);
  });

  it.each([
    [180, 1.5],
    [90, 0.75],
    [210, 1.75],
    // nur die Eins gemessen: ein Schlag je Takt
    [60, 1.5],
  ])("Tempo %i: jeder Schlag bleibt ein Schritt", (bpm, faktor) => {
    expect(timeScaleFor(bpm, 3)).toBeCloseTo(faktor);
    expect(rasterMs(bpm, 3)).toBeCloseTo(500 / faktor);
  });
});

describe("Walzer im Tanzplan", () => {
  it.each(walzer)("%s: drei Schläge je Takt, nur Walzertänze, jeder beginnt auf einer Eins", (_, song) => {
    const c = plan(song);
    expect(taktVon(c)).toBe(3);
    const gesten = new Set<string>([IDLE_CLIP, WAVE_CLIP, ...ENTRANCE_CLIPS]);
    for (const p of c.phrases)
      for (const m of Object.values(p.moves))
        for (const { part } of moveParts(m, p.startMs, p.endMs)) {
          if (gesten.has(part.clip)) continue;
          expect(WALZER_CLIPS).toContain(part.clip);
          expect(Math.abs(part.offsetBeats % 3), `${p.moment} ${part.clip}`).toBe(0);
          expect(part.half).toBeUndefined();
        }
  });

  it("kein halbes Tempo, auch nicht in der Bridge – sonst läge die Eins des Tanzes auf der Drei", () => {
    const halbe = (genres: string[]) =>
      Array.from({ length: 12 }, (_, i) => {
        const s = fixtures.neonlicht!;
        const c = plan({ ...s, trackKey: `lied-${i}`, music: { ...s.music, genres } });
        return c.phrases.some((p) =>
          Object.values(p.moves).some((m) => moveParts(m, p.startMs, p.endMs).some((x) => x.part.half)),
        );
      });
    expect(halbe(["walzer"])).not.toContain(true);
    expect(halbe(["pop"])).toContain(true);
  });

  it("Tänze in Vierern kommen nicht, auch nicht erzwungen", () => {
    for (const [name, song] of walzer) {
      const c = plan(song, { kreistanz: true, polonaise: true, linedance: true });
      expect([c.kreistanz, c.polonaise, c.linedance], name).toEqual([undefined, undefined, undefined]);
    }
    expect(plan(fixtures.funkenflug!, { linedance: true }).linedance).toBeDefined();
  });

  it("im Viervierteltakt tanzt niemand Walzer", () => {
    for (const e of [0, 1, 2, 3] as const) {
      expect(mixamoForEnergy(e, ["walzer", "pop"]).filter((c) => mixamoById.get(c)!.stil)).toEqual([]);
      expect(mixamoForEnergy(e, ["pop"], "walzer").length).toBeGreaterThanOrEqual(2);
    }
    for (const s of Object.values(fixtures)) expect(taktVon(plan(s))).toBe(4);
  });

  it("ein ganzer Walzer nutzt alle fünf Tänze", () => {
    const getanzt = new Set(
      walzer.flatMap(([, s]) =>
        plan(s).phrases.flatMap((p) =>
          Object.values(p.moves).flatMap((m) => moveParts(m, p.startMs, p.endMs).map((x) => x.part.clip)),
        ),
      ),
    );
    expect(WALZER_CLIPS).toHaveLength(5);
    for (const id of WALZER_CLIPS) expect(getanzt, id).toContain(id);
  });
});

describe("Walzer auf der Bühne", () => {
  const c = plan(alsWalzer(fixtures.neonlicht!));
  const p = c.phrases.find((x) => x.section === "chorus")!;
  // erste Eins im Raster nach dem Einsatz, zwei Takte weiter (ohne Becken und Fill)
  const eins = (Math.ceil(p.startMs / c.barMs) + 2) * c.barMs;
  const auf = (schlag: number) => eins + schlag * c.beatMs + 0.01;

  it("Schlagzeug: Bassdrum auf der Eins, Snare auf Zwei und Drei, die Stöcke treffen im selben Moment", () => {
    for (const s of [0, 1, 2, 3, 4, 5]) {
      const [h, eine] = [drumHits(c, auf(s)), s % 3 === 0];
      expect(h.kick > 0.9, `Bassdrum ${s}`).toBe(eine);
      expect(h.snare > 0.9, `Snare ${s}`).toBe(!eine);
      expect(kickPedal(c, auf(s)) > 0.9, `Pedal ${s}`).toBe(eine);
      if (!eine) expect(drumSticks(c, auf(s)).links.lift, `Stock ${s}`).toBeLessThan(0.05);
      // die Hi-Hat öffnet kurz vor Zwei und Drei
      expect(hihatPedal(c, auf(s) - c.beatMs / 4) < 0.5, `Hi-Hat ${s}`).toBe(!eine);
    }
  });

  it("Keyboard: Basston auf der Eins, Akkord auf Zwei und Drei; Gitarre wechselt alle zwei Takte", () => {
    const tasten = [0, 1, 2].map((s) => keysAt(c, auf(s)).zones.filter(Boolean).length);
    expect(tasten).toEqual([1, 3, 3]);
    expect(keysAt(c, auf(1)).zones).toEqual(keysAt(c, auf(0)).zones.map((z) => !z));
    expect([0, 5, 6, 12].map((b) => chordIndexAt(b, 3))).toEqual([0, 0, 1, 2]);
  });

  it("Countdown zählt 3, 2, 1", () => {
    const k = c.climaxes!.find((x) => x.countdown)!;
    expect([0.5, 1.5, 2.5].map((b) => climaxAt(c.climaxes!, k.atMs - c.barMs + b * c.beatMs, c.barMs)?.countdown)).toEqual([
      3, 2, 1,
    ]);
  });

  it("Figuren sind auf der Eins am schwersten und wiegen je Takt zu einer Seite", () => {
    const squash = [0, 1, 2].map((s) => grooveAt(c, auf(s)).squash);
    expect(squash[0]).toBeGreaterThan(2 * squash[1]!);
    expect(squash[1]).toBeCloseTo(squash[2]!, 3);
    const seite = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5].map((s) => Math.sign(grooveAt(c, auf(s)).sway));
    expect(new Set(seite.slice(0, 3)).size).toBe(1);
    expect(seite.slice(3)).toEqual(seite.slice(0, 3).map((x) => -x));
  });

  it("Akzente liegen im Takt, Sänger klatschen auf Zwei und Drei, das Publikum hüpft nicht", () => {
    // auch das Muster, das im geraden Takt auf der Vier sitzt
    const muster = new Set<string>();
    for (const [, song] of walzer) {
      const w = plan(song);
      w.phrases.forEach((x, i) => {
        const a = accentPlan(w, i);
        if (!a) return;
        muster.add(a.pattern.join());
        let da = false;
        for (let t = x.startMs; t < x.endMs; t += 50) da ||= !!accentAt(w, 0, t, 0, Object.values(STYLES)[0]!);
        expect(da, `${x.section} ${a.pattern.join()}`).toBe(true);
      });
    }
    expect(muster).toContain("3,3.5");
    expect([0, 1, 2].map((s) => backingClapAt(c, auf(s))! < 0.01)).toEqual([false, true, true]);
    for (const x of c.phrases) expect(crowdKindsAt(c, x.startMs + 1).jump).toBe(2);
  });

  it("Handys der Gäste leuchten im Raster der Bühne", () => {
    const now = 1_000_000;
    const gaeste = ["a", "b"].map((id) => ({ id, on: true, at: now, since: now }));
    expect(waveSnapshot(gaeste as never, now, 180, null, 3)!.beatMs).toBeCloseTo(
      planChoreography(alsWalzer(fixtures.neonlicht!), 180).beatMs,
    );
  });
});

describe("Walzerschritte", () => {
  it.each([
    ["Eigen_Walzer", WALZER, 0.75],
    ["Eigen_WalzerWiegen", WIEGEN, 0.75],
    ["Eigen_WalzerKlatschen", KLATSCHEN, 0.75],
  ] as [string, readonly Landung[], number][])(
    "%s: jeder Fuß landet auf dem Schlag und steht dann still",
    (id, schritte, dauer) => {
      const { pose, schlaege } = EIGENE_TAENZE.find((t) => t.id === id)!;
      expect(schlaege).toBe(WALZER_SCHLAEGE);
      // auf jeder Eins ein Schritt, im zweiten Takt mit dem anderen Fuß
      expect([0, 3].map((at) => schritte.find((s) => s.at === at)?.fuss)).toEqual(["Left", "Right"]);
      for (const s of schritte) {
        const da = pose(s.at).fuesse[s.fuss];
        expect(Math.hypot(da.x - s.x, da.z - s.z), `${s.fuss} ${s.at}`).toBeLessThan(1e-6);
        const naechster = schritte.filter((x) => x.fuss === s.fuss).map((x) => ((x.at - s.at + 5.999) % 6) + 0.001);
        const frei = Math.min(...naechster) - dauer;
        for (let b = 0; b < frei; b += 0.1) {
          const steht = pose((s.at + b) % 6).fuesse[s.fuss];
          expect(Math.hypot(steht.x - s.x, steht.z - s.z), `${s.fuss} ${s.at + b}`).toBeLessThan(1e-6);
        }
      }
    },
  );

  it("auf der Eins unten, auf Zwei und Drei auf den Ballen", () => {
    for (const id of ["Eigen_Walzer", "Eigen_WalzerWiegen", "Eigen_WalzerDrehung"]) {
      const { pose } = EIGENE_TAENZE.find((t) => t.id === id)!;
      for (const takt of [0, 3]) expect(pose(takt + 2).huefte.y - pose(takt).huefte.y, id).toBeGreaterThan(0.06);
    }
  });

  it("Drehung: einmal herum in zwei Takten, der stehende Fuß dreht nicht mit", () => {
    const { pose } = EIGENE_TAENZE.find((t) => t.id === "Eigen_WalzerDrehung")!;
    expect(pose(5.999).huefte.neigung[1]).toBeCloseTo(2 * Math.PI, 1);
    const [a, b] = [pose(0.1).fuesse.Left, pose(1.1).fuesse.Left];
    expect([a.x, a.z, a.aus]).toEqual([b.x, b.z, b.aus]);
  });
});
