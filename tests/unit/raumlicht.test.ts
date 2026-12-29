import { afterEach, describe, expect, it, vi } from "vitest";
import { lightMessage } from "@/lib/bridge/client";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { blitzAt, withBild } from "@/lib/stage/bild-licht";
import { withPause } from "@/lib/stage/licht-momente";
import { lightsAt } from "@/lib/stage/lights";
import { raumSignal } from "@/lib/stage/raumlicht";
import type { LightFrame } from "@/lib/stage/typen";
import { LampController, type Lamp } from "../../bridge/controller.ts";
import { lightMessage as serverSchema } from "../../bridge/server.ts";

const mit = (bild: string): SongStatic => {
  vi.stubGlobal("window", { location: { search: `?songbild=${bild}` } });
  return structuredClone(fixtures.neonlicht!);
};
afterEach(() => vi.unstubAllGlobals());
const WAND = { wand: true, himmel: [] };

const c = planChoreography(fixtures.neonlicht!, 124);
const strophe = c.phrases.find((p) => p.section === "verse")!;
const licht = (song: SongStatic, t: number, blitzen = true): LightFrame =>
  withBild(
    lightsAt(fixtures.neonlicht!, c, 4, {
      t,
      anchorMs: null,
      dropMs: null,
      energy: 0.5,
      micActive: false,
      strobeAllowed: blitzen,
    }),
    song,
    c,
    { t, bpm: 124, blitzen, anteil: 1, flaeche: WAND },
  );

const LAMPEN: Lamp[] = [
  { name: "Strip", ip: "10.0.0.1", role: "puls" },
  { name: "Wand", ip: "10.0.0.2", role: "akzent" },
  { name: "Tisch", ip: "10.0.0.3", role: "grund" },
];
type Rgb = { r: number; g: number; b: number };
/** spielt eine Strecke mit 20 Nachrichten je Sekunde durch die echte Bridge und liefert den Zustand der Lampen zu jeder */
function spiele(song: SongStatic, vonMs: number, bisMs: number, blitzen = true) {
  let befehle = 0;
  const lampen = new LampController(LAMPEN, () => void befehle++);
  const verlauf: { t: number; farbe: Rgb[]; hell: number[] }[] = [];
  for (let t = vonMs; t < bisMs; t += 50) {
    const m = serverSchema.parse(JSON.parse(lightMessage({ signal: raumSignal(licht(song, t, blitzen)) }, true)));
    lampen.apply(m.signal, m.lamps, t);
    const st = lampen.status().lamps.map((l) => l.state!);
    verlauf.push({ t, farbe: st.map((s) => s.color), hell: st.map((s) => s.brightness) });
  }
  return { verlauf, befehle };
}
const weiss = (f: Rgb) => Math.min(f.r, f.g, f.b);

describe("Lampen im Raum zum Wandbild", () => {
  const von = strophe.startMs + 2 * c.barMs;
  const bis = von + 8 * c.barMs;

  it("ohne Schein und beim Lauflicht bleibt das Signal unverändert", () => {
    const ohne = licht(mit("0"), von);
    expect(raumSignal(ohne)).toBe(ohne.signal);
    const g = licht(mit("stadt,gewitter"), von);
    const lauf = { ...g, signal: { ...g.signal, chase: 0.4 } };
    expect(raumSignal(lauf)).toBe(lauf.signal);
  });

  it("bei jedem Blitz leuchten alle Lampen fast weiß auf, dazwischen sind sie farbig und dunkler", () => {
    const { verlauf } = spiele(mit("stadt,gewitter"), von, bis);
    const einschlaege = verlauf.filter((v, i) => i && blitzAt(c, v.t, true).hell > blitzAt(c, verlauf[i - 1]!.t, true).hell);
    expect(einschlaege.length).toBeGreaterThan(2);
    for (const e of einschlaege) {
      // die Bridge schaltet je Lampe höchstens alle 100 ms
      const kurz = verlauf.filter((v) => v.t >= e.t && v.t <= e.t + 100);
      for (const i of [0, 1, 2]) expect(Math.max(...kurz.map((v) => weiss(v.farbe[i]!)))).toBeGreaterThan(190);
      expect(Math.max(...kurz.map((v) => v.hell[0]!))).toBeGreaterThanOrEqual(95);
      expect(Math.max(...kurz.map((v) => v.hell[2]!))).toBe(45); // Grundlampen bleiben gedimmt
      const danach = verlauf.find((v) => v.t >= e.t + 1500)!;
      expect(weiss(danach.farbe[0]!)).toBeLessThan(170);
      expect(danach.hell[2]!).toBeLessThan(35);
    }
  });

  it("ohne Stroboskop bleibt es beim sanften Wetterleuchten", () => {
    const hart = spiele(mit("stadt,gewitter"), von, bis).verlauf;
    const sanft = spiele(mit("stadt,gewitter"), von, bis, false).verlauf;
    const max = (v: typeof hart) => Math.max(...v.map((x) => weiss(x.farbe[2]!)));
    expect(max(sanft)).toBeLessThan(max(hart) - 20);
    const sprung = (v: typeof hart) => Math.max(...v.map((x, i) => (i ? x.hell[1]! - v[i - 1]!.hell[1]! : 0)));
    expect(sprung(sanft)).toBeLessThan(sprung(hart));
  });

  it("Raketen färben die Lampen in ihrer Farbe", () => {
    const { verlauf } = spiele(mit("stadt,feuerwerk"), von, bis);
    const tisch = verlauf.map((v) => v.farbe[2]!);
    const gold = tisch.filter((f) => f.r > f.b + 60 && f.g > f.b);
    const blau = tisch.filter((f) => f.b > f.r + 40 && f.g > 150);
    expect(gold.length).toBeGreaterThan(3);
    expect(blau.length).toBeGreaterThan(3);
  });

  it("bei Feuer flackern auch die ruhigen Lampen, ohne die Bridge zu überfluten", () => {
    const feuer = spiele(mit("wald,feuer"), von, bis);
    const stufen = new Set(feuer.verlauf.map((v) => v.hell[2]!));
    expect(stufen.size).toBeGreaterThanOrEqual(4);
    const sonne = spiele(mit("strand,sonne"), von, bis);
    expect(new Set(sonne.verlauf.map((v) => v.hell[2]!)).size).toBeLessThan(stufen.size);
    // 3 Lampen: Farbe und Helligkeit, höchstens zehnmal je Sekunde – im Mittel weit darunter
    for (const b of ["stadt,gewitter", "stadt,feuerwerk", "wald,feuer"])
      expect(spiele(mit(b), von, bis).befehle / 3 / ((bis - von) / 1000)).toBeLessThan(12);
  });

  it("im Break und im Dunkeln bleiben die Blitze aus", () => {
    const start = strophe.startMs + 4 * c.barMs + 5;
    const g = licht(mit("stadt,gewitter"), start);
    expect(g.bild!.raum.hell).toBeGreaterThan(0.9);
    expect(raumSignal(withPause(g, 1)).brightness).toBeLessThan(0.2);
    const dunkel = withBild({ ...g, blackout: 1 }, mit("stadt,gewitter"), c, {
      t: start,
      bpm: 124,
      blitzen: true,
      anteil: 1,
      flaeche: WAND,
    });
    expect(dunkel.bild!.raum.hell).toBe(0);
    expect(dunkel.bild!.level).toBe(0);
  });
});
