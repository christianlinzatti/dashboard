import { describe, expect, it } from "vitest";
import { shotAt } from "@/lib/dance/evaluate";
import { soloBlickAt } from "@/lib/dance/blicke";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { crowdAt } from "@/lib/stage/crowd";
import {
  ACAPPELLA_KOPF,
  bandRuht,
  BREAKDOWN_KOPF,
  crowdWithDynamik,
  dynamikAt,
  dynamikErlaubt,
  dynamikSchritt,
  effekteInDynamik,
  fillAt,
  forcedDynamik,
  gehoertShotAt,
  haltZeit,
  hoereDynamik,
  rueckkehrMs,
  volleDynamik,
  withDynamik,
  withFill,
} from "@/lib/stage/dynamik";
import { lightsAt } from "@/lib/stage/lights";
import { soloAt } from "@/lib/stage/musiker/schlagzeug";

const song = fixtures.funkenflug!;
const plan = () => planChoreography(song, song.music.bpmHint ?? 132);
const BEAT = 500;
const licht = (t: number) => {
  const c = plan();
  return lightsAt(song, c, 6, { t, anchorMs: null, dropMs: null, energy: 0.6, micActive: true, strobeAllowed: true });
};

describe("Live-Dynamik auf der Bühne (lib/stage/dynamik.ts)", () => {
  it("Abschnitte beginnen und enden zur Songzeit, der nächste schließt an", () => {
    const a = dynamikSchritt(null, "breakdown", 1000)!;
    expect(a).toEqual({ art: "breakdown", seitMs: 1000, bisMs: null });
    // läuft weiter: dasselbe Objekt (kein unnötiges Schreiben in den Store)
    expect(dynamikSchritt(a, "breakdown", 1500)).toBe(a);
    const b = dynamikSchritt(a, "acappella", 3000)!;
    expect(b).toEqual({ art: "acappella", seitMs: 3000, bisMs: null, aus: "breakdown", vonMs: 1000 });
    const c = dynamikSchritt(b, null, 9000)!;
    expect(c.bisMs).toBe(9000);
    expect(dynamikSchritt(c, null, 9500)).toBe(c);
    // und zurück: die Stelle begann immer noch mit dem ersten Breakdown
    expect(dynamikSchritt(b, "breakdown", 5000)!.vonMs).toBe(1000);
    expect(dynamikSchritt(null, null, 9500)).toBeNull();
  });

  it("wächst weich hinein, geht schnell hinaus und gilt nach dem Zurückspulen nicht", () => {
    const d = { art: "breakdown" as const, seitMs: 10_000, bisMs: 20_000 };
    expect(dynamikAt(d, 9000, BEAT)).toBeNull();
    expect(dynamikAt(d, 10_375, BEAT)!.breakdown).toBeCloseTo(0.5);
    expect(dynamikAt(d, 15_000, BEAT)!.breakdown).toBe(1);
    expect(dynamikAt(d, 20_300, BEAT)).toBeNull();
    // Breakdown → A cappella: zusammen immer voll, das Licht geht dazwischen nicht wieder an
    const w = dynamikAt({ art: "acappella", seitMs: 10_000, bisMs: null, aus: "breakdown" }, 10_300, BEAT)!;
    expect(w.breakdown + w.acappella).toBeCloseTo(1);
  });

  it("Licht: im Breakdown gedämpft, a cappella fast aus, ohne Laser und Blitze", () => {
    const lf = licht(47_000);
    const b = withDynamik(lf, volleDynamik("breakdown"));
    const a = withDynamik(lf, volleDynamik("acappella"));
    expect(b.heads[0]!.intensity).toBeCloseTo(lf.heads[0]!.intensity * BREAKDOWN_KOPF);
    expect(a.heads[0]!.intensity).toBeCloseTo(lf.heads[0]!.intensity * ACAPPELLA_KOPF);
    for (const x of [a, b]) {
      expect(x.lasers.on).toBe(false);
      expect(x.strobe).toBe(0);
      expect(x.wall.level).toBeLessThan(lf.wall.level);
    }
    // ohne Gehörtes, im Solo und im Blackout bleibt der Plan
    expect(withDynamik(lf, null)).toBe(lf);
    expect(withDynamik(lf, volleDynamik("solo"))).toBe(lf);
    const dunkel = { ...lf, blackout: 0.5 };
    expect(withDynamik(dunkel, volleDynamik("breakdown"))).toBe(dunkel);
  });

  it("Effekte: in der ruhigen Stelle zündet nichts Neues, Laufendes läuft aus", () => {
    const d = { ...volleDynamik("breakdown")!, seitMs: 5000, vonMs: 4000 };
    const cues = [{ startMs: 3000 }, { startMs: 4500 }];
    expect(effekteInDynamik(cues, d)).toEqual([{ startMs: 3000 }]);
    expect(effekteInDynamik(cues, volleDynamik("solo"))).toBe(cues);
    expect(effekteInDynamik(cues, undefined)).toBe(cues);
  });

  it("Menge: wiegt sich im Breakdown, leuchtet a cappella nur mit den Handys", () => {
    const voll = { ...crowdAt(plan(), 47_000), hands: 0.9, jump: 1, phones: 0.1, bands: 1, clap: 1 };
    const b = crowdWithDynamik(voll, volleDynamik("breakdown"));
    expect(b.jump).toBe(0);
    expect(b.hands).toBeLessThanOrEqual(0.3);
    const a = crowdWithDynamik(voll, volleDynamik("acappella"));
    expect(a.phones).toBeGreaterThan(0.8);
    expect(a.clap).toBe(0);
    expect(crowdWithDynamik(voll, null)).toBe(voll);
  });

  it("Band: im Breakdown ruhen Schlagzeug und Bass, a cappella alle", () => {
    expect(bandRuht(volleDynamik("breakdown"), "schlagzeug")).toBe(1);
    expect(bandRuht(volleDynamik("breakdown"), "keyboard")).toBe(0);
    expect(bandRuht(volleDynamik("acappella"), "gitarre")).toBe(1);
    expect(bandRuht(undefined, "bass")).toBe(0);
    // der Clip bleibt in der Haltung vom Beginn stehen und findet auf dem kürzeren Weg zurück
    expect(haltZeit(20.5, 10.2, 4, 0)).toBe(20.5);
    expect(haltZeit(20.5, 10.2, 4, 1) % 4).toBeCloseTo(10.2 % 4);
    for (const w of [0.25, 0.5, 1]) expect(Math.abs(haltZeit(20.5, 10.2, 4, w) - 20.5)).toBeLessThanOrEqual(2);
  });

  it("Solo: der Solist der Band tritt vor, Kamera und Blicke gehen mit; ein geplantes Melodie-Solo bleibt", () => {
    const c = plan();
    const rollen = ["schlagzeug", "gitarre", "bass"] as const;
    const strophe = c.phrases.find((p) => p.section === "verse" && !p.solo)!;
    const t = strophe.startMs + c.barMs;
    expect(soloAt(c, t)).toBeNull();
    hoereDynamik(c, { ...volleDynamik("solo")!, seitMs: t - 2 * c.beatMs }, rollen, false, t);
    expect(soloAt(c, t)).toEqual({ role: "gitarre", w: 1 });
    expect(shotAt(c, t)).toBe("nah");
    expect(soloBlickAt(c, t, 0)).toBeGreaterThan(0.5);
    hoereDynamik(c, null, rollen, false, t);
    expect(soloAt(c, t)).toBeNull();
    // Techno: niemand außer dem DJ – niemand tritt vor
    hoereDynamik(c, volleDynamik("solo"), ["dj"], false, t);
    expect(soloAt(c, t)).toBeNull();

    const geplant = c.phrases.find((p) => p.solo === "gitarre")!;
    const s = (geplant.startMs + geplant.endMs) / 2;
    hoereDynamik(c, volleDynamik("solo"), rollen, false, s);
    expect(c.gehoert).toBeUndefined();
    // … aber ein gehörtes Schlagzeug-Solo geht vor
    hoereDynamik(c, volleDynamik("schlagzeugsolo"), rollen, false, s);
    expect(soloAt(c, s)?.role).toBe("schlagzeug");
  });

  it("Kamera a cappella: zwei Takte nah, dann über die Köpfe", () => {
    const c = { barMs: 2000, gehoert: { stimmeMs: 10_000 } };
    expect(gehoertShotAt(c, 11_000)).toBe("nah");
    expect(gehoertShotAt(c, 14_500)).toBe("ueberkopf");
    expect(gehoertShotAt({ barMs: 2000 }, 11_000)).toBeNull();
  });

  it("Rückkehr des Grooves leuchtet auf – nicht nach kurzen Stellen und nicht zusätzlich zum Drop", () => {
    const d = { art: "breakdown" as const, seitMs: 10_000, bisMs: 20_000 };
    expect(rueckkehrMs(d, null, 2000)).toBe(20_000);
    expect(rueckkehrMs(d, 20_400, 2000)).toBeNull();
    expect(rueckkehrMs({ ...d, bisMs: 11_000 }, null, 2000)).toBeNull();
    expect(rueckkehrMs({ ...d, bisMs: null }, null, 2000)).toBeNull();
    expect(rueckkehrMs({ ...d, art: "solo" }, null, 2000)).toBeNull();
  });

  it("Fill: Blick zum Schlagzeuger, Nicken und Licht mit dem Becken danach", () => {
    expect(fillAt(null, null, 1000, BEAT)).toBeNull();
    expect(fillAt(1000, 800, 1500, BEAT)).toEqual({ blick: 1, nick: 0, schlag: 0 });
    const eins = fillAt(1000, 2000, 2100, BEAT)!;
    expect(eins.nick).toBeGreaterThan(0.5);
    expect(eins.schlag).toBeGreaterThan(0.5);
    expect(fillAt(1000, 2000, 2600, BEAT)).toBeNull();
    expect(fillAt(1000, null, 1000 + 4.1 * BEAT, BEAT)).toBeNull();
    const lf = licht(47_000);
    expect(withFill(lf, { blick: 1, nick: 0, schlag: 1 }).heads.every((h) => h.intensity === 1)).toBe(true);
    expect(withFill(lf, null)).toBe(lf);
  });

  it("eigene Momente der Show gehen vor (Vorspann, Schluss)", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    expect(dynamikErlaubt(c, 1000)).toBe(false);
    expect(dynamikErlaubt(c, 60_000)).toBe(true);
    expect(dynamikErlaubt(c, c.durationMs - c.barMs)).toBe(false);
  });

  it("?dynamik=… nur mit bekannten Werten", () => {
    expect(forcedDynamik("?dynamik=acappella")).toBe("acappella");
    expect(forcedDynamik("?dynamik=fill")).toBe("fill");
    expect(forcedDynamik("?dynamik=seitMs")).toBeNull();
    // geerbte Namen von Object.prototype sind keine Arten
    for (const v of ["toString", "constructor", "__proto__"]) expect(forcedDynamik(`?dynamik=${v}`)).toBeNull();
    expect(forcedDynamik("")).toBeNull();
    expect(volleDynamik("fill")).toBeNull();
  });
});
