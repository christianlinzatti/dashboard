import { easeInOut } from "@/lib/dance/formations";
import { LASERFIGUREN, type Laserfigur } from "@/lib/stage/laser-show";
import type { LightFrame } from "@/lib/stage/typen";
import { stilleSeit, type MitStille } from "@/lib/dance/pauses";

/**
 * Techno-Momente (KONZEPT Stufe 24): was im Club rund um den Drop passiert.
 *
 * - **Laserdecke**: Bis zu acht Takte vor dem Drop wird es dunkel. Ein flacher Laserfächer legt sich als Decke aus Licht und Nebel über die
 *   Menge und steigt bis zum Drop. In der Fabrikhalle senkt sich bei jedem zweiten Drop stattdessen die Decke aus Leuchtstäben
 *   (lib/stage/lichtdecke.ts) – dunkel wird es dabei genauso.
 * - **Lichttunnel**: Mit dem Drop leuchten Tore aus Lichtröhren von der Bühne bis hinter die Menge auf und laufen vier Takte lang im Schlag.
 *   Jede Röhre leuchtet höchstens einmal je Schlag auf – kein Stroboskop.
 * - **Laserfigur**: In der zweiten Hälfte des Drops übernehmen Laserstrahlen (lib/stage/laser-show.ts). Jeder Drop hat eine andere Figur, und
 *   seine Laserdecke kündigt sie schon an.
 *
 * Gezeichnet in components/stage/crowd/Rave.tsx, ohne echtes Licht. Nur an den Plan angehängt.
 */
export type Rave = {
  /** Beginn der Laserdecke; gleich `dropMs`, wenn davor kein Platz für sie ist */
  startMs: number;
  dropMs: number;
  /** Ende von Lichttunnel und Laserfigur */
  endMs: number;
  figur: Laserfigur;
  /** vor diesem Drop kommen die Leuchtstäbe herunter statt der Laserdecke (nur in der Fabrikhalle: `mitLichtdecke`) */
  staebe: boolean;
};

const DECKE_BARS = 8;
/** kürzer lohnt sich die Decke nicht */
const DECKE_MIN = 4;
const TUNNEL_BARS = 8;
/** nach einem gehörten Drop, den der Plan nicht kannte */
const TUNNEL_GEHOERT = 4;
const MAX = 3;

type PhraseLike = { energy: number; startMs: number; endMs: number };
type Window = { startMs: number; endMs: number } | null | undefined | false;

const figurNr = (n: number) => LASERFIGUREN[n % LASERFIGUREN.length]!;

/** Drops eines Songs: der erste große Einsatz und das Finale, dazu bekannte Drops aus dem Song-Gedächtnis */
export function planRave(
  phrases: readonly PhraseLike[],
  climaxes: ReadonlyArray<{ atMs: number; finale: boolean }>,
  bekannt: readonly number[],
  barMs: number,
  busy: readonly Window[] = [],
  /** erste Figur (Platz in der Liste) oder immer dieselbe */
  figur: number | Laserfigur = 0,
  /** beim ersten Drop die Leuchtstäbe, dann abwechselnd – oder immer */
  staebe: boolean | "immer" = false,
): Rave[] {
  const frei = (a: number, b: number) => !busy.some((w) => w && w.startMs < b && w.endMs > a);
  const drops: number[] = [];
  for (const ms of [...climaxes.filter((k, i) => i === 0 || k.finale).map((k) => k.atMs), ...bekannt])
    if (drops.length < MAX && !drops.some((d) => Math.abs(d - ms) < (DECKE_BARS + TUNNEL_BARS) * barMs)) drops.push(ms);
  const ende = phrases.at(-1)?.endMs ?? 0;
  return drops
    .sort((a, b) => a - b)
    .map((dropMs, i) => {
      // wo es laut ist, wird es nicht dunkel: erst nach der letzten Phrase mit voller Energie
      const laut = phrases.findLast((p) => p.energy >= 3 && p.startMs < dropMs - 1)?.endMs ?? 0;
      const ab = Math.max(dropMs - DECKE_BARS * barMs, laut, 2 * barMs);
      const passt = dropMs - ab >= DECKE_MIN * barMs - 1 && frei(ab, dropMs);
      return {
        startMs: passt ? ab : dropMs,
        dropMs,
        endMs: Math.min(ende, dropMs + TUNNEL_BARS * barMs),
        figur: typeof figur === "number" ? figurNr(figur + i) : figur,
        staebe: passt && (staebe === "immer" || (i % 2 === 0) === staebe),
      };
    })
    .filter((r) => r.endMs > r.dropMs && frei(r.dropMs, r.endMs));
}

type MitRave = { rave?: readonly Rave[]; barMs: number } & MitStille;
const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));

export type RaveStand = {
  /** Laserdecke: Helligkeit und wie hoch sie steht (je 0..1) */
  decke: number;
  hoehe: number;
  /** Lichttunnel: Helligkeit 0..1 und Beginn, ab dem die Muster zählen */
  tunnel: number;
  abMs: number;
  /** Figur der Laser, Helligkeit der Strahlen im Drop (0..1) und ihr Beginn */
  figur: Laserfigur;
  laser: number;
  laserAbMs: number;
  /** Leuchtstäbe statt Laserdecke, Beginn und Ende des Ganzen */
  staebe: boolean;
  vonMs: number;
  endMs: number;
};

/** Stand zur Songzeit t; `gehoertMs`: letzter Drop, auch ein gerade per Mikrofon gehörter. Null ohne Techno oder außerhalb. */
export function raveAt(c: MitRave, t: number, gehoertMs: number | null = null): RaveStand | null {
  // Stille vor dem Kick: auch Laser und Lichttunnel gehen aus
  if (!c.rave || stilleSeit(c, t) !== null) return null;
  const { barMs, beatMs } = c;
  const r = c.rave.find((x) => t >= x.startMs && t < x.endMs);
  if (r && t < r.dropMs) {
    const auf = weich((t - r.startMs) / (1.5 * barMs));
    // im letzten halben Schlag reißt sie ab: ein Atemzug Dunkel vor dem Drop
    return {
      decke: Math.min(auf, weich((r.dropMs - t) / (0.5 * beatMs))),
      hoehe: weich((t - r.startMs) / (r.dropMs - r.startMs)),
      tunnel: 0,
      abMs: r.dropMs,
      figur: r.figur,
      laser: 0,
      laserAbMs: r.dropMs,
      staebe: r.staebe,
      vonMs: r.startMs,
      endMs: r.endMs,
    };
  }
  const [abMs, endMs] = r
    ? [r.dropMs, r.endMs]
    : gehoertMs !== null
      ? [gehoertMs, gehoertMs + TUNNEL_GEHOERT * barMs]
      : [Infinity, Infinity];
  if (t < abMs || t >= endMs) return null;
  // auf halber Strecke lösen die Laser die Tore ab
  const laserAbMs = (abMs + endMs) / 2;
  return {
    decke: 0,
    hoehe: 0,
    tunnel: Math.min(weich((t - abMs) / 80), weich((laserAbMs - t) / beatMs)),
    abMs,
    // ein gehörter Drop steht nicht im Plan: jeder bekommt nach seiner Stelle im Song eine Figur
    figur: r?.figur ?? figurNr(Math.round(abMs / barMs)),
    laser: Math.min(weich((t - laserAbMs) / 80), weich((endMs - t) / barMs)),
    laserAbMs,
    staebe: !!r?.staebe,
    vonMs: abMs,
    endMs,
  };
}

/**
 * Kamera in der Menge: sobald die Decke steht, noch einmal kurz bevor es losgeht, nach dem ersten Takt des Drops in den Tunnel und nach dem
 * ersten der Laserfigur unter die Strahlen
 */
export const raveShotAt = (c: MitRave, t: number): boolean =>
  !!c.rave?.some(
    (r) =>
      (r.startMs < r.dropMs && t >= r.startMs + c.barMs && t < r.startMs + 3 * c.barMs) ||
      // die Leuchtstäbe: wie sie stillstehen und zum Drop hochschnellen
      (r.staebe && t >= r.dropMs - c.barMs && t < r.dropMs + c.barMs) ||
      (!r.staebe && r.dropMs - r.startMs > 6 * c.barMs && t >= r.dropMs - 3 * c.barMs && t < r.dropMs - c.barMs) ||
      (t >= r.dropMs + c.barMs && t < Math.min(r.dropMs + 4 * c.barMs, r.endMs)) ||
      (r.endMs - r.dropMs > 7 * c.barMs && t >= r.dropMs + 5 * c.barMs && t < r.dropMs + 7 * c.barMs),
  );

/** So viel bleibt unter der Laserdecke von Scheinwerfern, Wand und Lampen im Raum */
const REST = 0.22;
/** … im Aufbau zum Drop mehr: dort flackern sie immer schneller */
const REST_AUFBAU = 0.55;

/** Licht im Breakdown: fast dunkel, viel Nebel, nur die Decke leuchtet */
export function withRave(lf: LightFrame, c: MitRave, t: number): LightFrame {
  const stand = raveAt(c, t);
  // die Bühnenlaser ruhen, solange sie nicht gerade etwas zeichnen
  const lasers = lf.lasers.figure || lf.lasers.title ? lf.lasers : { ...lf.lasers, on: false };
  if (stand?.laser) return { ...lf, lasers, fog: Math.max(lf.fog, 0.7 * stand.laser) };
  const decke = stand?.decke ?? 0;
  if (decke <= 0) return lf;
  const k = 1 - (1 - (lf.scene === "aufbau" ? REST_AUFBAU : REST)) * decke;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: h.intensity * k })),
    lasers,
    wall: { ...lf.wall, level: lf.wall.level * k },
    fog: Math.max(lf.fog, 0.9 * decke),
    signal: { ...lf.signal, brightness: lf.signal.brightness * k },
  };
}

/** Demo und Sichtprüfung: ?rave=1 – Laserdecke und Lichttunnel in jedem Song */
export function forcedRave(search: string | undefined = typeof location === "undefined" ? undefined : location.search): boolean {
  return !!search && new URLSearchParams(search).get("rave") === "1";
}
