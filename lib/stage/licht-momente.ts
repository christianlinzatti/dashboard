import type { LightFrame } from "@/lib/stage/typen";
import type { DayPhase } from "@/lib/stage/daylight";
import { daytimeTint, mixHex } from "@/lib/stage/time-of-day";
import type { Choreography } from "@/lib/dance/typen";
import { countdownAt } from "@/lib/dance/pauses";

/**
 * Kurze Eingriffe in ein fertiges Lichtbild: Tageslicht, Pause, Blitz, Countdown und Break.
 */

/**
 * Lichttemperatur nach Tageszeit (Einstellung „Bühne nach Tageszeit“): Scheinwerfer, Laser, LED-Wand und die Lampen
 * im Raum werden leicht in Richtung der Farbtemperatur getönt – kühl am Tag, golden am Abend. Danke-Licht und
 * Blackout bleiben unverändert. Ohne Phase: dasselbe Bild.
 */
export function withDaytime(f: LightFrame, phase: DayPhase | undefined): LightFrame {
  if (!phase || f.scene === "applaus") return f;
  const t = (c: string) => daytimeTint(c, phase);
  return {
    ...f,
    heads: f.heads.map((h) => ({ ...h, color: t(h.color) })),
    lasers: { ...f.lasers, color: t(f.lasers.color) },
    wall: { ...f.wall, colorA: t(f.wall.colorA), colorB: t(f.wall.colorB) },
    signal: { ...f.signal, base: t(f.signal.base), accent: t(f.signal.accent) },
  };
}

/** Schein des Wandbilds (lib/stage/bild-licht.ts) mit zurücknehmen, auf der Bühne und in den Lampen im Raum */
export const bildMal = (b: LightFrame["bild"], k: number): LightFrame["bild"] =>
  b && { ...b, level: b.level * k, raum: { ...b.raum, hell: b.raum.hell * k } };

/** Im Break bleibt von den Moving Heads, der Wand und den Lampen nur so viel (der Rest dunkel, der Spot trägt) */
export const PAUSE_REST = 0.12;

/**
 * Licht im Break (lib/dance/pauses.ts): die Musik bricht weg, die Bühne mit ihr – Moving Heads, Wand und externe
 * Lampen fast aus, kein Laser, kein Strobe, kein Puls. Nur der Spot bleibt auf dem Lead (siehe `spotInPause`).
 * `hold` 0..1 wie im Tanz.
 */
export function withPause(lf: LightFrame, hold: number): LightFrame {
  if (hold <= 0) return lf;
  const k = 1 - (1 - PAUSE_REST) * Math.min(1, hold);
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: h.intensity * k })),
    lasers: { ...lf.lasers, on: lf.lasers.on && hold < 0.5, intensity: lf.lasers.intensity * k },
    strobe: 0,
    blinders: lf.blinders * k,
    wall: { ...lf.wall, level: lf.wall.level * k },
    signal: { ...lf.signal, brightness: lf.signal.brightness * k, pulse: lf.signal.pulse * k },
    bild: bildMal(lf.bild, k),
  };
}

/** Wiedereinsatz nach einer leisen Stelle: so viele Schläge lang klingt der Blitz der Strahler ab */
export const SURGE_FLASH_BEATS = 1.5;

/**
 * Wiedereinsatz (Mikrofon, s. `quietSurge` in audio-map.ts): Blinder und Moving Heads blitzen `sinceMs` nach dem
 * Einsatz einmal voll auf und klingen über anderthalb Schläge ab – ein einziges Aufleuchten, kein Strobe.
 */
export function withSurgeFlash(lf: LightFrame, sinceMs: number | null, beatMs: number): LightFrame {
  if (sinceMs === null || sinceMs < 0) return lf;
  const k = 1 - sinceMs / (SURGE_FLASH_BEATS * beatMs);
  if (k <= 0) return lf;
  const flash = k * k;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: Math.max(h.intensity, flash) })),
    blinders: Math.max(lf.blinders, flash),
    signal: { ...lf.signal, brightness: Math.max(lf.signal.brightness, flash) },
    surge: flash,
  };
}

const WHITE = "#ffffff";

/** Countdown im Break: so schnell klingt der weiße Blitz der LED-Wand zur „Eins“ ab (Anteil eines Schlags je e-tel) */
const COUNT_FLASH_DECAY = 0.2;

/** Weißer Blitz der LED-Wand zur „Eins“ des Countdowns in einem bekannten Break (0..1), sonst 0 */
export function countdownFlash(c: Pick<Choreography, "knownPauses" | "beatMs">, t: number): number {
  const count = countdownAt(c.knownPauses, t, c.beatMs);
  return count?.count === 1 ? Math.exp(-count.phase / COUNT_FLASH_DECAY) : 0;
}

/**
 * LED-Wand blitzt zur „Eins“ weiß auf: beide Farben in Richtung Weiß, voll hell – nach `withPause`, damit der Blitz
 * im dunklen Break zu sehen ist. Externe Lampen blitzen mit.
 */
export function withCountdownFlash(lf: LightFrame, flash: number): LightFrame {
  if (flash <= 0.001) return lf;
  return {
    ...lf,
    wall: {
      ...lf.wall,
      colorA: mixHex(lf.wall.colorA, WHITE, flash),
      colorB: mixHex(lf.wall.colorB, WHITE, flash),
      level: Math.max(lf.wall.level, flash),
    },
    signal: { ...lf.signal, brightness: Math.max(lf.signal.brightness, flash) },
  };
}

/** Break-Schwenk: so lange (Schläge) reißen die Strahler nach dem Einsatz auseinander, so weit darüber hinaus */
export const BREAK_BURST_BEATS = 1;

const BREAK_BURST_SPREAD = 0.6;

const BREAK_BURST_TILT = 0.35;

/** Zurück aus der Mitte: so schnell (Anteil eines Schlags) */
const BREAK_RELEASE_BEATS = 0.25;

/** Mitte der Bühne: dorthin neigen sich die Strahler (wie beim Abgang, transition.ts) */
const GATHER_TILT = 0.3;

/**
 * Strahler im bekannten Break (Song-Gedächtnis, ab zwei Schlägen): über den ganzen Break fahren sie langsam auf die
 * Bühnenmitte zusammen (`gather` 0..1), zum Einsatz reißen sie in einer Viertel-Schlag auseinander, schießen über ihre
 * Plätze hinaus und federn über einen Schlag zurück (`burst` 1..0)
 */
export function breakSweepAt(c: Pick<Choreography, "knownPauses" | "beatMs">, t: number): { gather: number; burst: number } {
  for (const p of c.knownPauses ?? []) {
    if (p.endMs - p.startMs < 2 * c.beatMs) continue;
    if (t >= p.startMs && t < p.endMs) {
      const u = (t - p.startMs) / (p.endMs - p.startMs);
      return { gather: u * u * (3 - 2 * u), burst: 0 };
    }
    const since = t - p.endMs;
    if (since >= 0 && since < BREAK_BURST_BEATS * c.beatMs) {
      const b = 1 - since / (BREAK_BURST_BEATS * c.beatMs);
      return { gather: Math.max(0, 1 - since / (BREAK_RELEASE_BEATS * c.beatMs)), burst: b * b };
    }
  }
  return { gather: 0, burst: 0 };
}

/** Strahler nach `breakSweepAt` schwenken: zur Mitte zusammen (Schwenk 0, leicht geneigt) bzw. weit auseinander */
export function withBreakSweep(lf: LightFrame, { gather, burst }: { gather: number; burst: number }): LightFrame {
  if (gather <= 0.001 && burst <= 0.001) return lf;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({
      ...h,
      pan: h.pan * (1 - gather) * (1 + BREAK_BURST_SPREAD * burst),
      tilt: h.tilt + (GATHER_TILT - h.tilt) * gather + BREAK_BURST_TILT * burst,
    })),
  };
}
