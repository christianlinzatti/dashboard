import type { Choreography } from "@/lib/dance/typen";
import { bandSaluteWindow } from "@/lib/dance/gestures";

/**
 * Kunststücke mit Stock und Plektrum: Wirbeln, Werfen, Fangen durch einen Fan.
 */

/** Stock wirbeln: so viele Umdrehungen, so viele Schläge vor dem Finale-Einsatz beginnt es, so lange hebt die Hand an */
export const TWIRL_TURNS = 2;

export const TWIRL_FROM_BEATS = 3;

export const TWIRL_RAMP_BEATS = 0.5;

/**
 * Zum Finale (Einsatz des letzten Refrains, `climaxes`) wirbelt der Schlagzeuger im Takt davor den rechten Stock durch
 * die Finger: ab drei Schlägen vor dem Einsatz hebt er die Hand, der Stock dreht sich zwei Mal um sie, einen halben
 * Schlag vor dem Einsatz ist er wieder gefangen – zum Einsatz schlägt er normal. `angle` Drehung (Rad), `amount` 0..1
 * wie weit die Hand gehoben ist; sonst null.
 */
export function stickTwirlAt(c: Pick<Choreography, "climaxes" | "beatMs">, t: number): { angle: number; amount: number } | null {
  const finale = (c.climaxes ?? []).find((x) => x.finale);
  if (!finale) return null;
  const b = (t - finale.atMs) / c.beatMs + TWIRL_FROM_BEATS;
  const span = TWIRL_FROM_BEATS - TWIRL_RAMP_BEATS;
  if (b <= 0 || b >= span) return null;
  const amount = Math.min(1, b / TWIRL_RAMP_BEATS, (span - b) / TWIRL_RAMP_BEATS);
  return { angle: (b / span) * TWIRL_TURNS * 2 * Math.PI, amount };
}

/**
 * Stockwurf: so viele Schläge vor dem Ende des Abschiedsgrußes lässt die Hand den Stock los, so viele Schläge fliegt er,
 * so oft überschlägt er sich, so hoch (m über der geraden Linie) steigt er
 */
export const THROW_BEFORE_BEATS = 1;

export const THROW_FLIGHT_BEATS = 3;

export const THROW_SPINS = 3;

export const THROW_APEX = 0.5;

/** Hier fängt ihn die Menge (Welt, m): vordere Reihen, etwas seitlich, in Höhe der gereckten Hände */
export const THROW_TARGET: readonly [number, number, number] = [1.4, 1.9, 6.4];

/**
 * Zum Schlussakkord wirft der Schlagzeuger den rechten Stock ins Publikum: aus den über dem Kopf gekreuzten Stöcken
 * des Abschiedsgrußes (`bandSaluteWindow`), einen Schlag bevor er die Arme senkt. `u` 0..1 Flug, `angle` Überschlag
 * (Rad, gelandet wieder aufrecht); `landed` gefangen, `heldMs` seitdem (dann hält ihn ein Fan hoch, `fanStickAt`).
 * Bis zum Songende, sonst null.
 */
export function stickThrowAt(
  c: Choreography,
  t: number,
  joins: boolean,
): { u: number; angle: number; landed: boolean; heldMs: number } | null {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return null;
  const from = win[1] - THROW_BEFORE_BEATS * c.beatMs;
  if (t < from) return null;
  const flight = THROW_FLIGHT_BEATS * c.beatMs;
  const u = Math.min(1, (t - from) / flight);
  return { u, angle: u * THROW_SPINS * 2 * Math.PI, landed: u >= 1, heldMs: Math.max(0, t - from - flight) };
}

/** Gefangener Stock: so schnell (ms) reckt der Fan ihn hoch, so hoch (m über dem Fangpunkt), so weit schwenkt er (Rad) */
export const FAN_RISE_MS = 300;

export const FAN_LIFT = 0.35;

export const FAN_SWAY = 0.35;

/**
 * Ein Fan in der ersten Reihe reckt den gefangenen Stock in die Luft: hebt ihn in 300 ms über den Kopf (`lift` m über
 * dem Fangpunkt) und schwenkt ihn im Takt hin und her (`sway` Rad um die Blickachse, ein Hin und Her über zwei
 * Schläge), aufrecht wie gefangen
 */
export function fanStickAt(heldMs: number, beatMs: number): { lift: number; sway: number } {
  const held = Math.max(0, heldMs);
  const rise = Math.min(1, held / FAN_RISE_MS);
  const eased = rise * rise * (3 - 2 * rise);
  return { lift: FAN_LIFT * eased, sway: FAN_SWAY * eased * Math.sin((Math.PI * held) / beatMs) };
}

/** Plektrum-Wurf: so viele Schläge nach Beginn des Abschiedsgrußes (Gitarre oben), so lange fliegt es, so oft dreht es sich */
export const PICK_AFTER_BEATS = 1;

export const PICK_FLIGHT_BEATS = 2.5;

export const PICK_SPINS = 4;

export const PICK_APEX = 0.3;

/** Hier fängt es die Menge (Welt, m): vordere Reihen links, vor dem Gitarristen */
export const PICK_TARGET: readonly [number, number, number] = [-0.6, 1.8, 6.2];

/** Der Bassist schnippt seins so viele Schläge später hinterher, rechts der Mitte in die vorderen Reihen */
export const BASS_PICK_LATER_BEATS = 1;

export const BASS_PICK_TARGET: readonly [number, number, number] = [0.8, 1.8, 6.2];

/**
 * Zum Schlussakkord schnippt der Gitarrist sein Plektrum ins Publikum: wenn er die Gitarre zum Abschiedsgruß hochreckt
 * (einen Schlag nach Beginn des Grußes), fliegt es aus der Anschlaghand und dreht sich dabei (`angle`, in seiner Ebene);
 * `u` 0..1 Flug. Der Bassist (`bass`) schnippt seins einen Schlag später hinterher. Gefangen oder außerhalb null (dann
 * ist es nicht zu sehen).
 */
export function pickThrowAt(c: Choreography, t: number, joins: boolean, bass = false): { u: number; angle: number } | null {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return null;
  const after = PICK_AFTER_BEATS + (bass ? BASS_PICK_LATER_BEATS : 0);
  const u = (t - win[0] - after * c.beatMs) / (PICK_FLIGHT_BEATS * c.beatMs);
  if (u < 0 || u >= 1) return null;
  return { u, angle: u * PICK_SPINS * 2 * Math.PI };
}

/** Flugbahn des Stocks: gerade von `from` nach `to`, darüber ein Bogen bis `apex` (m) in der Mitte */
export function stickFlight(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  apex: number,
  u: number,
): [number, number, number] {
  return [
    from[0] + (to[0] - from[0]) * u,
    from[1] + (to[1] - from[1]) * u + 4 * apex * u * (1 - u),
    from[2] + (to[2] - from[2]) * u,
  ];
}
