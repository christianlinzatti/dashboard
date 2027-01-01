import type { EveningPhase } from "@/lib/show/evening";
import type { LightFrame } from "@/lib/stage/typen";

/**
 * Bühnenbild im Intro späterer Songs (Steigerung, Höhepunkt, Durchatmen): Zwischen den Songs fährt die Lampen-Traverse
 * hoch – im Intro des nächsten senkt sie sich wieder ins Bild, dann gehen die Moving Heads von der Mitte nach außen
 * einer nach dem anderen auf den Schlag an, die LED-Wand fährt hoch, zuletzt kommen die Laser. Der erste Song hat
 * dafür den Vorspann (lib/stage/vorspann.ts), die Zugabe ihr Klatschen.
 */
export type Einrichten = { endMs: number };

/** Phasen des Abends mit Aufbau im Intro */
const PHASES: readonly EveningPhase[] = ["steigerung", "hoehepunkt", "durchatmen"];
/** so viele Takte höchstens (lange Intros: danach läuft das Licht normal) */
export const EINRICHTEN_MAX_BARS = 4;
/** mindestens so viele Takte Intro braucht der Aufbau */
const EINRICHTEN_MIN_BARS = 2;
/** so hoch (m) hängt die Traverse zu Beginn über ihrem Platz (bleibt unter dem Dach der Festivalbühne) */
export const RIG_LIFT = 1.0;
/** Anteile des Aufbaus: Traverse unten, Lampen an, Laser dazu */
const RIG_DOWN = 0.4;
const HEADS_FROM = 0.3;
const HEADS_TO = 0.85;
const LASERS_AT = 0.9;

/** Aufbau aus dem Intro (Songzeit seines Endes) – null für den ersten Song, die Zugabe und zu kurze Intros */
export function planEinrichten(
  phase: EveningPhase | undefined,
  introEndMs: number | undefined,
  barMs: number,
  auf?: ((t: number) => number) | null,
): Einrichten | null {
  if (!phase || !PHASES.includes(phase) || introEndMs === undefined) return null;
  const bars = Math.min(Math.floor(introEndMs / barMs + 1e-6), EINRICHTEN_MAX_BARS);
  if (bars < EINRICHTEN_MIN_BARS) return null;
  return { endMs: auf ? auf(bars * barMs) : bars * barMs };
}

/** Fortschritt 0..1 des Aufbaus (null außerhalb) */
export function einrichtenAt(c: { einrichten?: Einrichten }, t: number): number | null {
  const e = c.einrichten;
  return e && t >= 0 && t < e.endMs ? t / e.endMs : null;
}

const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

/** Rang der Lampe i von n: von der Mitte nach außen (links vor rechts) */
export function headRank(i: number, n: number): number {
  const order = Array.from({ length: n }, (_, k) => k).sort(
    (a, b) => Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2) || a - b,
  );
  return order.indexOf(i);
}

/**
 * Ab wann (Anteil des Aufbaus) die Lampe i brennt – auf den Schlag gerundet, damit sie im Takt angehen
 * (`beats` = Schläge im ganzen Aufbau)
 */
export function headOnAt(i: number, n: number, beats: number): number {
  const u = HEADS_FROM + ((HEADS_TO - HEADS_FROM) * headRank(i, n)) / Math.max(1, n - 1);
  return Math.round(u * beats) / beats;
}

/** Licht im Aufbau: Traverse senkt sich, Lampen gehen nacheinander an (kurz überhell), Wand und Laser zuletzt */
export function einrichtenLights(lf: LightFrame, u: number | null, beats: number): LightFrame {
  if (u === null) return lf;
  const n = lf.heads.length;
  return {
    ...lf,
    rig: lf.rig + RIG_LIFT * (1 - smooth(u / RIG_DOWN)),
    heads: lf.heads.map((h, i) => {
      const on = headOnAt(i, n, beats);
      if (u < on) return { ...h, intensity: 0 };
      // beim Einschalten kurz aufblitzen, über einen Schlag auf das normale Licht
      const since = (u - on) * beats;
      return { ...h, intensity: Math.min(1, h.intensity + Math.max(0, 1 - since) * 0.6) };
    }),
    lasers: u < LASERS_AT ? { ...lf.lasers, on: false, intensity: 0 } : lf.lasers,
    strobe: 0,
    blinders: 0,
    wall: { ...lf.wall, level: lf.wall.level * smooth((u - 0.15) / 0.75) },
  };
}
