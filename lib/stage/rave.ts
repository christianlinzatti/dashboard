import { easeInOut } from "@/lib/dance/formations";
import type { LightFrame } from "@/lib/stage/typen";

/**
 * Techno-Momente (KONZEPT Stufe 24): was im Club rund um den Drop passiert.
 *
 * - **Laserdecke**: Bis zu acht Takte vor dem Drop wird es dunkel. Ein flacher Laserfächer legt sich als Decke aus Licht und Nebel über die
 *   Menge und steigt bis zum Drop.
 * - **Lichttunnel**: Mit dem Drop leuchten Tore aus Lichtröhren von der Bühne bis hinter die Menge auf und laufen acht Takte lang im Schlag.
 *   Jede Röhre leuchtet höchstens einmal je Schlag auf – kein Stroboskop.
 *
 * Gezeichnet in components/stage/crowd/Rave.tsx, ohne echtes Licht. Nur an den Plan angehängt.
 */
export type Rave = {
  /** Beginn der Laserdecke; gleich `dropMs`, wenn davor kein Platz für sie ist */
  startMs: number;
  dropMs: number;
  /** Ende des Lichttunnels */
  endMs: number;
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

/** Drops eines Songs: der erste große Einsatz und das Finale, dazu bekannte Drops aus dem Song-Gedächtnis */
export function planRave(
  phrases: readonly PhraseLike[],
  climaxes: ReadonlyArray<{ atMs: number; finale: boolean }>,
  bekannt: readonly number[],
  barMs: number,
  busy: readonly Window[] = [],
): Rave[] {
  const frei = (a: number, b: number) => !busy.some((w) => w && w.startMs < b && w.endMs > a);
  const drops: number[] = [];
  for (const ms of [...climaxes.filter((k, i) => i === 0 || k.finale).map((k) => k.atMs), ...bekannt])
    if (drops.length < MAX && !drops.some((d) => Math.abs(d - ms) < (DECKE_BARS + TUNNEL_BARS) * barMs)) drops.push(ms);
  const ende = phrases.at(-1)?.endMs ?? 0;
  return drops
    .sort((a, b) => a - b)
    .map((dropMs) => {
      // wo es laut ist, wird es nicht dunkel: erst nach der letzten Phrase mit voller Energie
      const laut = phrases.findLast((p) => p.energy >= 3 && p.startMs < dropMs - 1)?.endMs ?? 0;
      const ab = Math.max(dropMs - DECKE_BARS * barMs, laut, 2 * barMs);
      const passt = dropMs - ab >= DECKE_MIN * barMs - 1 && frei(ab, dropMs);
      return { startMs: passt ? ab : dropMs, dropMs, endMs: Math.min(ende, dropMs + TUNNEL_BARS * barMs) };
    })
    .filter((r) => r.endMs > r.dropMs && frei(r.dropMs, r.endMs));
}

type MitRave = { rave?: readonly Rave[]; barMs: number; beatMs: number };
const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));

export type RaveStand = {
  /** Laserdecke: Helligkeit und wie hoch sie steht (je 0..1) */
  decke: number;
  hoehe: number;
  /** Lichttunnel: Helligkeit 0..1 und Beginn, ab dem die Muster zählen */
  tunnel: number;
  abMs: number;
};

/** Stand zur Songzeit t; `gehoertMs`: letzter Drop, auch ein gerade per Mikrofon gehörter. Null ohne Techno oder außerhalb. */
export function raveAt(c: MitRave, t: number, gehoertMs: number | null = null): RaveStand | null {
  if (!c.rave) return null;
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
    };
  }
  const [abMs, endMs] = r
    ? [r.dropMs, r.endMs]
    : gehoertMs !== null
      ? [gehoertMs, gehoertMs + TUNNEL_GEHOERT * barMs]
      : [Infinity, Infinity];
  if (t < abMs || t >= endMs) return null;
  return { decke: 0, hoehe: 0, tunnel: Math.min(weich((t - abMs) / 80), weich((endMs - t) / barMs)), abMs };
}

/** Kamera in der Menge: sobald die Decke steht, noch einmal kurz bevor es losgeht, und nach dem ersten Takt des Drops in den Tunnel */
export const raveShotAt = (c: MitRave, t: number): boolean =>
  !!c.rave?.some(
    (r) =>
      (r.startMs < r.dropMs && t >= r.startMs + c.barMs && t < r.startMs + 3 * c.barMs) ||
      (r.dropMs - r.startMs > 6 * c.barMs && t >= r.dropMs - 3 * c.barMs && t < r.dropMs - c.barMs) ||
      (t >= r.dropMs + c.barMs && t < Math.min(r.dropMs + 4 * c.barMs, r.endMs)),
  );

/** So viel bleibt unter der Laserdecke von Scheinwerfern, Wand und Lampen im Raum */
const REST = 0.22;
/** … im Aufbau zum Drop mehr: dort flackern sie immer schneller */
const REST_AUFBAU = 0.55;

/** Licht im Breakdown: fast dunkel, viel Nebel, nur die Decke leuchtet */
export function withRave(lf: LightFrame, c: MitRave, t: number): LightFrame {
  const decke = raveAt(c, t)?.decke ?? 0;
  if (decke <= 0) return lf;
  const k = 1 - (1 - (lf.scene === "aufbau" ? REST_AUFBAU : REST)) * decke;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: h.intensity * k })),
    // die Bühnenlaser ruhen, solange sie nicht gerade etwas zeichnen
    lasers: lf.lasers.figure || lf.lasers.title ? lf.lasers : { ...lf.lasers, on: false },
    wall: { ...lf.wall, level: lf.wall.level * k },
    fog: Math.max(lf.fog, 0.9 * decke),
    signal: { ...lf.signal, brightness: lf.signal.brightness * k },
  };
}

/** Demo und Sichtprüfung: ?rave=1 – Laserdecke und Lichttunnel in jedem Song */
export function forcedRave(search: string | undefined = typeof location === "undefined" ? undefined : location.search): boolean {
  return !!search && new URLSearchParams(search).get("rave") === "1";
}
