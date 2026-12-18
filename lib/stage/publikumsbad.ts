import { easeInOut, type Vec2 } from "@/lib/dance/formations";
import type { EveningPhase } from "@/lib/show/evening";
import type { SectionKind } from "@/lib/song-context/schema";
import { HEAD_Y } from "./crowd-props";

/**
 * Sänger geht ins Publikum (seltener Moment): in der letzten Bridge vor dem Schlussrefrain geht der Lead an die
 * Bühnenkante, dreht der Menge den Rücken zu und lässt sich rückwärts hineinfallen. Die Menge fängt ihn auf und trägt
 * ihn auf Händen ein Stück hinaus und zurück (wie die Crowdsurfer), die Security hilft ihm wieder auf die Bühne, und
 * zum Refrain-Einsatz steht er wieder auf seinem Platz. Die Kamera folgt ihm mit der Handkamera.
 *
 * Nur in Steigerung und Höhepunkt (der Opener und damit alle Demos bleiben unverändert), nicht bei Features (der
 * Duett-Dialog hat Vorrang) und nicht, wenn Mitsing-Moment oder Kostümwechsel schon in der Bridge liegen. Alles
 * zustandslos aus der Songzeit; Positionen in Weltkoordinaten (die Menge dreht sich nicht mit der Drehbühne).
 */
export type Publikumsbad = {
  /** Gang an die Bühnenkante */
  startMs: number;
  /** an der Kante: rückwärts fallen lassen */
  edgeMs: number;
  /** die Menge hat ihn aufgefangen: getragen werden */
  landMs: number;
  /** die Security hilft ihm zurück auf die Bühne … */
  climbMs: number;
  /** … und er geht zurück auf seinen Platz */
  upMs: number;
  endMs: number;
};

const PHASES: readonly EveningPhase[] = ["steigerung", "hoehepunkt"];
/** so selten: Anteil der Songs in diesen Phasen (je Song fest) */
export const BAD_CHANCE = 0.12;
/** mindestens so lang muss die Bridge sein (Takte): hin, fallen, mindestens zwei Takte getragen, hoch, zurück */
export const BAD_MIN_BRIDGE_BARS = 6;

/** Absprungpunkt an der Bühnenkante (neben dem Laufsteg) */
export const BAD_EDGE: Vec2 = [1.6, 3.9];
/** Füße beim Auffangen, am weitesten draußen, beim Zurückbringen (der Körper liegt von dort zum Publikum hin) */
export const BAD_LAND: Vec2 = [1.7, 4.9];
export const BAD_OUT: Vec2 = [2.6, 7.4];
export const BAD_BACK: Vec2 = [1.2, 4.9];
/** so hoch liegt er auf den Händen (über dem Bühnenboden; die Menge steht tiefer, ihre Köpfe bei HEAD_Y) */
export const BAD_SURF_Y = HEAD_Y + 0.68;
/** so hoch geht der Bogen beim Fallen über die Liegehöhe hinaus */
const FALL_ARC = 0.35;

type PhraseLike = { section: SectionKind; startMs: number; endMs: number };
type Window = { startMs: number; endMs: number };

/** Publikumsbad in der letzten Bridge – null, wenn es nicht passt; `force` (Demo) übergeht Phase, Zufall und Feature */
export function planPublikumsbad(
  phrases: readonly PhraseLike[],
  barMs: number,
  beatMs: number,
  {
    phase,
    roll,
    feature,
    busy = [],
    force,
  }: { phase?: EveningPhase; roll: number; feature?: boolean; busy?: readonly (Window | null | undefined)[]; force?: boolean },
): Publikumsbad | null {
  if (!force && (!phase || !PHASES.includes(phase) || roll >= BAD_CHANCE || feature)) return null;
  let last = -1;
  phrases.forEach((p, i) => {
    if (p.section === "bridge" && phrases[i - 1]?.section !== "bridge") last = i;
  });
  if (last < 0) return null;
  let endMs = phrases[last]!.endMs;
  for (let k = last + 1; phrases[k]?.section === "bridge"; k++) endMs = phrases[k]!.endMs;
  const startMs = phrases[last]!.startMs;
  if (endMs - startMs < BAD_MIN_BRIDGE_BARS * barMs - 1e-6) return null;
  if (busy.some((w) => w && w.startMs < endMs && w.endMs > startMs)) return null;
  const edgeMs = startMs + barMs;
  const upMs = endMs - barMs;
  return { startMs, edgeMs, landMs: edgeMs + 2 * beatMs, climbMs: upMs - barMs, upMs, endMs };
}

export type BadState = {
  /** Füße (Welt, x/z) */
  pos: Vec2;
  /** Höhe über dem Bühnenboden */
  y: number;
  /** Blickrichtung in der Welt (0 = zum Publikum, π = zur Bühne) */
  heading: number;
  /** 0 = steht, 1 = liegt rücklings (Kopf zum Publikum) */
  lie: number;
  /** beim Gehen: zurückgelegter Weg (m) für den Gehen-Clip, sonst null */
  walked: number | null;
};

const lerp2 = (a: Vec2, b: Vec2, w: number): Vec2 => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
const dist = (a: Vec2, b: Vec2) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Winkel von a nach b mischen (kürzester Weg) */
const mixAngle = (a: number, b: number, w: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * w;
const walkDir = (from: Vec2, to: Vec2) => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** Weg der Füße über der Menge (u = 0..1): hinaus, dann zurück zur Kante, leicht schaukelnd */
export function carryPoint(u: number): Vec2 {
  const [a, b, w] = u < 0.5 ? [BAD_LAND, BAD_OUT, easeInOut(u * 2)] : [BAD_OUT, BAD_BACK, easeInOut((u - 0.5) * 2)];
  const p = lerp2(a, b, w);
  return [p[0] + 0.18 * Math.sin(u * Math.PI * 3), p[1]];
}

/** Wo der Lead gerade ist (null außerhalb); `home` = sein Platz auf der Bühne (Welt) */
export function publikumsbadAt(b: Publikumsbad | null | undefined, t: number, home: Vec2): BadState | null {
  if (!b || t < b.startMs || t >= b.endMs) return null;
  if (t < b.edgeMs) {
    // an die Kante gehen, am Ende umdrehen (Rücken zur Menge)
    const u = (t - b.startMs) / (b.edgeMs - b.startMs);
    const w = easeInOut(Math.min(u / 0.8, 1));
    const turn = easeInOut(clamp01((u - 0.7) / 0.3));
    return {
      pos: lerp2(home, BAD_EDGE, w),
      y: 0,
      heading: mixAngle(walkDir(home, BAD_EDGE), Math.PI, turn),
      lie: 0,
      walked: dist(home, BAD_EDGE) * w,
    };
  }
  if (t < b.landMs) {
    // rückwärts fallen lassen: im Bogen hinab auf die Hände
    const u = easeInOut((t - b.edgeMs) / (b.landMs - b.edgeMs));
    return {
      pos: lerp2(BAD_EDGE, BAD_LAND, u),
      y: BAD_SURF_Y * u + FALL_ARC * Math.sin(Math.PI * u),
      heading: Math.PI,
      lie: u,
      walked: null,
    };
  }
  if (t < b.climbMs) {
    // getragen: hinaus und zurück, die Hände darunter wippen ihn
    const u = (t - b.landMs) / (b.climbMs - b.landMs);
    return { pos: carryPoint(u), y: BAD_SURF_Y + 0.06 * Math.sin(t / 170), heading: Math.PI, lie: 1, walked: null };
  }
  if (t < b.upMs) {
    // die Security hilft hoch: aufrichten und auf die Kante
    const u = easeInOut((t - b.climbMs) / (b.upMs - b.climbMs));
    return { pos: lerp2(BAD_BACK, BAD_EDGE, u), y: BAD_SURF_Y * (1 - u), heading: Math.PI, lie: 1 - u, walked: null };
  }
  // zurück auf den Platz, am Ende wieder zum Publikum
  const u = (t - b.upMs) / (b.endMs - b.upMs);
  const w = easeInOut(Math.min(u / 0.8, 1));
  const turn = easeInOut(clamp01((u - 0.75) / 0.25));
  return {
    pos: lerp2(BAD_EDGE, home, w),
    y: 0,
    heading: mixAngle(walkDir(BAD_EDGE, home), 0, turn),
    lie: 0,
    walked: dist(home, BAD_EDGE) * (1 + w),
  };
}

/** Wird der Lead gerade über der Menge getragen (Fallen bis Hochhelfen)? Anteil 0..1 für Publikum und Kamera */
export function carriedAt(c: { publikumsbad?: Publikumsbad | null }, t: number): boolean {
  const b = c.publikumsbad;
  return !!b && t >= b.edgeMs && t < b.upMs;
}

/** Hände der Menge 0..1: zum Auffangen hoch, solange er getragen wird, danach über einen Takt wieder runter */
export function badHandsAt(c: { publikumsbad?: Publikumsbad | null; barMs: number }, t: number): number {
  const b = c.publikumsbad;
  if (!b || t < b.edgeMs - c.barMs || t >= b.upMs + c.barMs) return 0;
  if (t < b.edgeMs) return easeInOut((t - (b.edgeMs - c.barMs)) / c.barMs);
  if (t < b.upMs) return 1;
  return 1 - easeInOut((t - b.upMs) / c.barMs);
}

/** ms seit dem Auffangen (Blitz und Jubel, `withSurgeFlash`), sonst null */
export function badLandedMs(c: { publikumsbad?: Publikumsbad | null }, t: number): number | null {
  const b = c.publikumsbad;
  return b && t >= b.landMs ? t - b.landMs : null;
}
