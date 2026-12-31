import type { Choreography } from "@/lib/dance/typen";
import type { LaserWriting, LightFrame } from "@/lib/stage/typen";
import { EXIT_BARS } from "@/lib/dance/zeit";
import { smooth, SPARK_HEART_FROM, SPARK_HEART_SHUT, sparkPulseAt } from "@/lib/stage/laser-funken";
import { besideWriting, type Seg } from "@/lib/stage/laser-figuren";

/**
 * Der Name des Leads aus Laserlicht: schreiben, rahmen, zusammenziehen auf einen Punkt.
 */

/** Name des Leads zum Schluss: so lange (Schläge) blendet er vor dem Songende aus */
const LEAD_NAME_FADE_BEATS = 2;

/** … in so vielen Schlägen ist er geschrieben (danach bleibt Zeit für Rahmen, Fächer und das lange Finale) */
const LEAD_NAME_DRAW_BEATS = 2;

/**
 * Zum Schlussakkord (Abgang: Winken und Verbeugung) schreiben die Laser den Namen des Leads auf die Rückwand – in zwei
 * Schlägen, während die Menge die Namen ruft; er steht bis kurz vor Schluss und blendet über zwei Schläge aus. Danach
 * ziehen sie einen Rahmen um ihn (`frame`, `leadFrameSegs`, ab FRAME_FROM_BEATS vor Schluss), der hell aufblitzt, sobald
 * er sich schließt (`flash`, gut vier Schläge vor Schluss); danach fächern die Strahlen zum Applaus weit übers Publikum
 * (`fan`) und schwenken langsam von links nach rechts (`sweep`); zum letzten Ton fallen sie auf einen Punkt im
 * Publikum zusammen und erlöschen (`collapse`, `out`).
 */
export function laserLeadAt(
  c: Pick<Choreography, "durationMs" | "beatMs" | "barMs" | "nahtlos">,
  t: number,
): LaserWriting | null {
  const end = c.durationMs ?? 0;
  const start = end - EXIT_BARS * c.barMs;
  if (!end || c.nahtlos || t < start || t >= end) return null;
  const fade = LEAD_NAME_FADE_BEATS * c.beatMs;
  const flashAt = leadFlashMs(c);
  return {
    text: "lead",
    draw: Math.min(1, (t - start) / (LEAD_NAME_DRAW_BEATS * c.beatMs)),
    level: Math.min(1, (end - t) / fade),
    frame: Math.max(0, Math.min(1, (t - (end - FRAME_FROM_BEATS * c.beatMs)) / (FRAME_DRAW_BEATS * c.beatMs))),
    flash: t < flashAt ? 0 : Math.exp(-(t - flashAt) / FRAME_FLASH_MS),
    fan: leadFanAt(flashAt, t),
    sweep: leadSweepAt(flashAt, end - COLLAPSE_BEATS * c.beatMs, t),
    ...leadCollapseAt(c, t),
  };
}

/** Zum letzten Ton: so viele Schläge vor Schluss beginnen die Strahlen zusammenzufallen, in so vielen sind sie beisammen */
export const COLLAPSE_BEATS = 3.5;

export const COLLAPSE_DRAW_BEATS = 0.3;

/** … so viel dunkler wird der Lichtfleck, sobald das Funken-Herz darüber steht */
const SPOT_HEART_DIM = 0.5;

/** So weit (m) um den Treffpunkt leuchten die Hände der Menge im Lichtfleck mit */
export const SPOT_HAND_RADIUS = 5.5;

/**
 * Zum letzten Ton fallen alle Strahlen auf einen Punkt mitten im Publikum zusammen (`collapse` 0..1, weich) und
 * erlöschen danach bis zum Songende (`out` 0..1); am Treffpunkt glimmt ein Lichtfleck (`spot` 0..1), der zum Herzschlag
 * der Funken weiß aufblitzt (`pulse` 0..1)
 */
function leadCollapseAt(
  c: Pick<Choreography, "durationMs" | "beatMs">,
  t: number,
): { collapse: number; out: number; spot: number; collapseMs: number | null; windowMs: number; pulse: number } {
  const end = c.durationMs ?? 0;
  const from = end - COLLAPSE_BEATS * c.beatMs;
  const draw = COLLAPSE_DRAW_BEATS * c.beatMs;
  const u = Math.max(0, Math.min(1, (t - from) / draw));
  const out = Math.max(0, Math.min(1, (t - from - draw) / (end - from - draw)));
  const collapse = u * u * (3 - 2 * u);
  // der Fleck flammt auf, sobald die Strahlen beisammen sind, und verglimmt etwas schneller als sie
  return {
    collapse,
    out,
    // … und tritt zurück, während sich die Funken darüber zum Herz sammeln (sonst überstrahlt er es im langen Finale)
    spot:
      collapse *
      collapse *
      (1 - out) ** 1.5 *
      (1 - SPOT_HEART_DIM * smooth((SPARK_HEART_FROM + SPARK_HEART_SHUT) / 2, SPARK_HEART_SHUT, (t - from) / (end - from))),
    collapseMs: t >= from && end ? t - from : null,
    windowMs: end - from,
    // Herzschlag der Funken: der Fleck darunter blitzt mit (`sparkPulseAt`)
    pulse: t >= from && t < end ? sparkPulseAt((t - from) / (end - from)) : 0,
  };
}

/** Der Rahmen blitzt auf, sobald er sich schließt (Songzeit): zwei Schläge vor Schluss */
export function leadFlashMs(c: Pick<Choreography, "durationMs" | "beatMs" | "barMs">): number {
  return (c.durationMs ?? 0) - (FRAME_FROM_BEATS - FRAME_DRAW_BEATS) * c.beatMs;
}

/**
 * Schwenk des Fächers: steht beim Öffnen links (−1) und zieht bis `endMs` (dann fallen die Strahlen zusammen) weich
 * nach rechts (1) über die Menge
 */
export function leadSweepAt(flashAt: number, endMs: number, t: number): number {
  const open = flashAt + FAN_AFTER_MS + FAN_OPEN_MS;
  const u = Math.max(0, Math.min(1, (t - open) / Math.max(endMs - open, 1)));
  return -1 + 2 * u * u * (3 - 2 * u);
}

/** Fächer zum Applaus: so lange (ms) nach dem Aufblitzen setzt er ein, in so vielen ms ist er ganz offen */
export const FAN_AFTER_MS = 90;

export const FAN_OPEN_MS = 260;

/**
 * Lage der Strahlen im Fächer (rad, Drehung an der Traverse): `tilt` nach vorn übers Publikum (der Strahl zeigt
 * sonst senkrecht nach unten), `spread` seitlich für den äußersten Strahl (die anderen gleichmäßig dazwischen)
 */
export const LASER_FAN = { tilt: 1.2, spread: 1.05, sweep: 0.4 } as const;

/** Wie weit die Strahlen nach dem Aufblitzen (`flashAt`, Songzeit) übers Publikum gefächert sind: 0..1, weich */
export function leadFanAt(flashAt: number, t: number): number {
  const u = Math.max(0, Math.min(1, (t - flashAt - FAN_AFTER_MS) / FAN_OPEN_MS));
  return u * u * (3 - 2 * u);
}

/** Aufblitzen des Rahmens, sobald er sich schließt: klingt mit dieser Zeitkonstante ab (ms) */
export const FRAME_FLASH_MS = 220;

/** Rahmen um den Namen: so viele Schläge vor Songende begonnen, in so vielen gezeichnet; so viel Luft (m) um Schrift und „!“ */
export const FRAME_FROM_BEATS = 6.5;

export const FRAME_DRAW_BEATS = 1.5;

export const FRAME_PAD_X = 0.25;

export const FRAME_PAD_Y = 0.15;

/**
 * Zum Songende umrahmen die Laser den Namen des Leads: ein Rechteck um die Schrift (Mitte im Ursprung, `width` ×
 * `height` m) und, wenn es dasteht, das Ausrufezeichen rechts dahinter (bis `bangRight` m rechts der Mitte).
 * Linienzug in Metern, oben links begonnen, im Uhrzeigersinn.
 */
export function leadFrameSegs(width: number, height: number, bangRight: number | null): Seg[] {
  const left = -width / 2 - FRAME_PAD_X;
  const right = Math.max(width / 2, bangRight ?? -Infinity) + FRAME_PAD_X;
  const half = height / 2 + FRAME_PAD_Y;
  return [
    [left, half, right, half],
    [right, half, right, -half],
    [right, -half, left, -half],
    [left, -half, left, half],
  ];
}

/** Laser schreiben den Titel: an, ohne Drehung, so hell wie der Titel (über dem, was der Refrain ohnehin zeigt) */
export function withLaserTitle(lf: LightFrame, title: LaserWriting | null): LightFrame {
  if (!title) return lf;
  return {
    ...lf,
    lasers: {
      ...lf.lasers,
      on: true,
      rotation: 0,
      intensity: Math.max(lf.lasers.intensity, title.level),
      // Stern über dem Gerufenen und Ausrufezeichen bleiben neben dem Namen des Leads stehen
      figure: besideWriting(lf.lasers.figure?.digit) ? lf.lasers.figure! : null,
      title,
    },
  };
}
