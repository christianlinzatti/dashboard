import { avatarForArtist } from "@/lib/avatars/casting";
import type { Vec2 } from "@/lib/dance/formations";
import type { EveningPhase } from "@/lib/show/evening";
import type { SongStatic } from "@/lib/song-context/schema";
import type { LaserWriting } from "@/lib/stage/typen";
import type { SectionKind } from "@/lib/song-context/basis";

/**
 * Gastauftritt (seltener Moment): bei Songs ohne Feature kommt zum letzten Refrain eine Künstlerin oder ein Künstler
 * aus „ähnliche Künstler“ auf die Bühne – bevorzugt jemand, den die Hörhistorie noch nicht kennt („Neu für dich“ von
 * Deezer), sonst aus Last.fm. Der Gast geht im Takt davor von rechts auf die Bühne, tanzt den Refrain synchron mit dem
 * Lead (dieselben Clips, an seiner Seite), sein Name steht auf der LED-Wand, die Menge jubelt. Nach dem Refrain geht
 * er wieder ab.
 *
 * Nur in Steigerung und Höhepunkt (der Opener und damit alle Demos bleiben unverändert). Wer der Gast ist, steht erst
 * fest, wenn die ähnlichen Künstler geladen sind – der Plan legt nur das Zeitfenster fest; ohne Daten heißt er
 * „Special Guest“.
 */
export type Gast = {
  /** ab hier geht der Gast auf die Bühne (ein Takt vor dem letzten Refrain) */
  inMs: number;
  /** am Platz: Einsatz des letzten Refrains */
  onMs: number;
  /** Ende des Refrains: er geht wieder ab */
  offMs: number;
  /** ganz weg */
  outMs: number;
};

const PHASES: readonly EveningPhase[] = ["steigerung", "hoehepunkt"];
/** so selten: Anteil der Songs in diesen Phasen (je Song fest) */
export const GAST_CHANCE = 0.12;
/** von hier (rechts außerhalb der Bühne) kommt der Gast */
export const GAST_FROM_X = 6.5;
/** Platz neben dem Lead (rechts, einen Schritt vor der Reihe) */
export const GAST_OFFSET: Vec2 = [0.85, 0.35];
/** ohne ähnliche Künstler */
export const GAST_FALLBACK = "Special Guest";
/** Farbe von Namensschild und Leuchtstreifen */
export const GAST_COLOR = "#ffd166";

type PhraseLike = { section: SectionKind; startMs: number; endMs: number };

/** Zeitfenster im Song (letzter Refrain) – null, wenn es nicht passt; `force` (Demo) übergeht Phase, Zufall und Feature */
export function planGast(
  phrases: readonly PhraseLike[],
  barMs: number,
  durationMs: number,
  { phase, roll, feature, force }: { phase?: EveningPhase; roll: number; feature: boolean; force?: boolean },
): Gast | null {
  if (!force && (feature || !phase || !PHASES.includes(phase) || roll >= GAST_CHANCE)) return null;
  let last = -1;
  for (let i = phrases.length - 1; i >= 0; i--)
    if (phrases[i]!.section === "chorus") {
      last = i;
      break;
    }
  if (last < 0) return null;
  let first = last;
  while (first > 0 && phrases[first - 1]!.section === "chorus") first--;
  const onMs = phrases[first]!.startMs;
  const offMs = phrases[last]!.endMs;
  const inMs = onMs - barMs;
  const outMs = offMs + barMs;
  // Abgang der Band (zwei Takte vor Schluss) bleibt frei
  if (inMs < 0 || outMs > durationMs - 3 * barMs || offMs - onMs < 4 * barMs) return null;
  return { inMs, onMs, offMs, outMs };
}

export type GastState = {
  phase: "kommt" | "da" | "geht";
  /** Weg 0..1 (kommt: zum Platz, geht: von dort weg), da: 1 */
  u: number;
};

/** Zustand zur Songzeit t, null außerhalb */
export function gastAt(g: Gast | null | undefined, t: number): GastState | null {
  if (!g || t < g.inMs || t >= g.outMs) return null;
  if (t < g.onMs) return { phase: "kommt", u: (t - g.inMs) / (g.onMs - g.inMs) };
  if (t < g.offMs) return { phase: "da", u: 1 };
  return { phase: "geht", u: (t - g.offMs) / (g.outMs - g.offMs) };
}

/** ms seit dem Einsatz des Gasts (Blitz und Jubel, `withSurgeFlash`), sonst null */
export function gastArrivedMs(c: { gast?: Gast | null }, t: number): number | null {
  return c.gast && t >= c.gast.onMs ? t - c.gast.onMs : null;
}

/** Laser schreiben den Namen des Gasts: über seinen Gang auf die Bühne, zum Einsatz voll, dann zwei Takte bis aus */
export function gastLaserAt(c: { gast?: Gast | null; barMs: number; beatMs: number }, t: number): LaserWriting | null {
  const g = c.gast;
  if (!g || t < g.inMs) return null;
  const holdEnd = g.onMs + c.barMs;
  const end = holdEnd + 2 * c.beatMs;
  if (t >= end) return null;
  return {
    text: "gast",
    draw: Math.min(1, (t - g.inMs) / (g.onMs - g.inMs)),
    level: t < holdEnd ? 1 : 1 - (t - holdEnd) / (end - holdEnd),
  };
}

/**
 * Wer kommt: zuerst „Neu für dich“ (Deezer, noch unbekannt), dann ähnliche Künstler (Last.fm) – nie jemand, der im
 * Song schon steht. Figur über die Besetzung (`avatarForArtist`), nicht doppelt auf der Bühne.
 */
export function gastFor(song: SongStatic, taken: ReadonlySet<string>): { name: string; avatarId: string } {
  const own = new Set(song.artists.map((a) => a.name.toLowerCase()));
  const name =
    [...(song.discover ?? []).map((a) => a.name), ...(song.user?.similar ?? [])].find((n) => n && !own.has(n.toLowerCase())) ??
    GAST_FALLBACK;
  return { name, avatarId: avatarForArtist(`gast:${name}`, song.music.genres, taken) };
}

/**
 * Lage des Gasts aus der des Leads (Drehbühne: der Platz dreht mit) und dem Weg. `side` −1: von links an die linke Seite
 * des Leads (der Fan aus der Geschichte im Publikum, lib/show/fan-geschichte.ts)
 */
export function gastSpot(
  s: GastState,
  lead: Vec2,
  stageAngle: number,
  side: 1 | -1 = 1,
): { pos: Vec2; heading: number; walking: boolean; meters: number } {
  const c = Math.cos(stageAngle);
  const sn = Math.sin(stageAngle);
  const ox = GAST_OFFSET[0] * side;
  // Drehung um die Hochachse wie rotateOnStage (x' = x cos + z sin, z' = −x sin + z cos)
  const off: Vec2 = [ox * c + GAST_OFFSET[1] * sn, -ox * sn + GAST_OFFSET[1] * c];
  const home: Vec2 = [lead[0] + off[0], lead[1] + off[1]];
  const from: Vec2 = [GAST_FROM_X * side, home[1]];
  const dist = Math.hypot(home[0] - from[0], home[1] - from[1]);
  if (s.phase === "da") return { pos: home, heading: 0, walking: false, meters: 0 };
  const k = s.phase === "kommt" ? s.u : 1 - s.u;
  const pos: Vec2 = [from[0] + (home[0] - from[0]) * k, from[1] + (home[1] - from[1]) * k];
  // in Gehrichtung; kurz vor dem Platz zum Publikum drehen
  const dir = s.phase === "kommt" ? Math.atan2(home[0] - from[0], home[1] - from[1]) : Math.atan2(from[0] - home[0], 0);
  const turn = s.phase === "kommt" ? Math.min(1, (1 - s.u) / 0.15) : Math.min(1, s.u / 0.15);
  return { pos, heading: dir * turn, walking: true, meters: dist * s.u };
}
