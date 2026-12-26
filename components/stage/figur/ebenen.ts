import { gastSpot } from "@/lib/stage/gastauftritt";
import { WALK_CLIP, walkTime, farewellOf, OFFSTAGE_X, type Layer } from "@/lib/dance/evaluate";
import { IDLE_CLIP } from "@/lib/dance/clips";
import type { Vec2 } from "@/lib/dance/formations";
import type { Choreography } from "@/lib/dance/typen";
import { exitAt, EXIT_BARS } from "@/lib/dance/zeit";
import { BAND_PUT_DOWN, bandMove, bandReturnSteps } from "@/lib/dance/gestures";
import { akustikGuitarWalk } from "@/lib/stage/akustik-gitarre";

/**
 * Clip-Ebenen für Gast und Band (Weg in die Reihe, Akustik-Moment, Zugabe).
 */

/** Gast: unterwegs gehen (kurz vor dem Platz in den Tanz des Leads überblenden), am Platz synchron mit dem Lead */
export function guestLayers(spot: ReturnType<typeof gastSpot> | null, lead: Layer[]): Layer[] {
  if (!spot) return [{ clip: IDLE_CLIP, time: 0, weight: 1 }];
  if (!spot.walking) return lead;
  return [{ clip: WALK_CLIP, time: walkTime(spot.meters), weight: 1 }];
}

export const minus = (a: Vec2, b: Vec2) => [a[0] - b[0], a[1] - b[1]] as const;

export const smoothstep = (x: number, a: number, b: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/**
 * Band zum Abgang (`walk` 0..1 aus `curtainCallAt`): erst das Instrument ablegen (vom Spiel-Clip in Ruhe), dann den
 * Weg `meters` in die Reihe gehen (Geh-Clip nach Strecke), dort wie die Crew winken und zur Verbeugung ruhig stehen.
 */
export function bandLayers(c: Choreography, t: number, play: Layer, walk: number, meters: number): Layer[] {
  if (walk <= 0) return [play];
  const exit = exitAt(c, t);
  const there: Layer =
    exit?.phase === "winken"
      ? { clip: farewellOf(c), time: (t - (c.durationMs - EXIT_BARS * c.barMs)) / 1000, weight: 1 }
      : { clip: IDLE_CLIP, time: t / 1000, weight: 1 };
  if (walk < BAND_PUT_DOWN) {
    const put = walk / BAND_PUT_DOWN;
    return [
      { ...play, weight: 1 - put },
      { clip: IDLE_CLIP, time: t / 1000, weight: put },
    ];
  }
  const move = bandMove(walk);
  if (move >= 1) return [there];
  const arrive = Math.max(0, (move - 0.85) / 0.15);
  const step: Layer = { clip: WALK_CLIP, time: walkTime(meters * move), weight: 1 - arrive };
  return arrive > 0 ? [step, { ...there, weight: arrive }] : [step];
}

/** Akustik-Moment: unterwegs gehen, draußen und am Platz spielen (`u` aus `akustikGuitarAt`) */
export function akustikGuitarLayers(play: Layer, u: number, meters: number): Layer[] {
  const w = akustikGuitarWalk(u);
  if (w <= 0.001) return [play];
  const step: Layer = { clip: WALK_CLIP, time: walkTime(meters), weight: w };
  return w >= 0.999 ? [step] : [step, { ...play, weight: 1 - w }];
}

/** Zugabe: von der Seite zurück an das Instrument (`u` aus `bandReturnAt`) – gehen, ankommen, Instrument aufnehmen */
export function bandReturnLayers(t: number, play: Layer, u: number, meters: number): Layer[] {
  const { move, pick } = bandReturnSteps(u);
  const rest: Layer = { clip: IDLE_CLIP, time: t / 1000, weight: 1 };
  if (move < 1) {
    const arrive = Math.max(0, (move - 0.85) / 0.15);
    const step: Layer = { clip: WALK_CLIP, time: walkTime(meters * move), weight: 1 - arrive };
    return arrive > 0 ? [step, { ...rest, weight: arrive }] : [step];
  }
  return pick >= 1
    ? [play]
    : [
        { ...rest, weight: 1 - pick },
        { ...play, weight: pick },
      ];
}

/** Zugabe: von hier (Bühnenseite, auf Höhe des eigenen Platzes) kommt der Musiker zurück */
export const offstageOf = (home: Vec2): Vec2 => [(home[0] < 0 ? -1 : 1) * OFFSTAGE_X, home[1]];
