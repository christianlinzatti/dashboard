import type { EveningPhase } from "@/lib/show/evening";
import type { SectionKind } from "@/lib/song-context/schema";
import type { LightFrame } from "./lights";

/**
 * Stromausfall (seltener Moment): mitten in der zweiten Strophe flackert die Bühne und geht aus – Licht, LED-Wand und
 * Laser. Die Tänzer hören auf zu tanzen und warten, die Menge singt im Schein der Handys weiter. Zum Refrain-Einsatz
 * kommt alles mit einem Schlag zurück (Blitz der Strahler, Jubel). Die Musik läuft weiter, aus ist nur die Bühne.
 *
 * Nur in der Mitte des Abends (Steigerung, Höhepunkt), nur bei Gesang im Ausfall und einem Refrain direkt danach.
 */
export type Stromausfall = { startMs: number; endMs: number };

/** Phasen des Abends mit Stromausfall (der Opener und die Zugabe bleiben verschont – auch alle Demos) */
const PHASES: readonly EveningPhase[] = ["steigerung", "hoehepunkt"];
/** so selten: Anteil der Songs in diesen Phasen (je Song fest) */
export const STROMAUSFALL_CHANCE = 0.12;
/** so lang ist die Bühne dunkel: mindestens / höchstens (Takte) */
export const STROMAUSFALL_MIN_BARS = 4;
export const STROMAUSFALL_MAX_BARS = 8;
/** so dunkel wird das Bild (HTML-Schleier, wie im dunklen Takt des Vorspanns – die Handys leuchten durch) */
export const STROMAUSFALL_VEIL = 0.6;
/** Flackern im ersten Schlag: in diesen Abschnitten (Anteil des Schlags) brennt das Licht noch einmal */
const FLICKER: readonly [number, number][] = [
  [0.18, 0.3],
  [0.45, 0.52],
];

type PhraseLike = { section: SectionKind; startMs: number; endMs: number };
type Lines = { lines: readonly { startMs: number; endMs: number }[] } | null | undefined;

/** Abschnitte als zusammenhängende Läufe gleicher Art */
function runs(phrases: readonly PhraseLike[]) {
  const out: { section: SectionKind; startMs: number; endMs: number }[] = [];
  for (const p of phrases) {
    const last = out.at(-1);
    if (last && last.section === p.section) last.endMs = p.endMs;
    else out.push({ section: p.section, startMs: p.startMs, endMs: p.endMs });
  }
  return out;
}

/**
 * Stromausfall im Song: ab der Mitte der zweiten Strophe (höchstens STROMAUSFALL_MAX_BARS Takte) bis zum Refrain-Einsatz
 * danach (ein Vorrefrain dazwischen bleibt dunkel). `roll` 0..1 ist der Zufall des Songs; `force` (Demo) übergeht
 * Phase und Zufall. Null, wenn es nicht passt.
 */
export function planStromausfall(
  phrases: readonly PhraseLike[],
  barMs: number,
  lyrics: Lines,
  { phase, roll, force }: { phase?: EveningPhase; roll: number; force?: boolean },
): Stromausfall | null {
  if (!force && (!phase || !PHASES.includes(phase) || roll >= STROMAUSFALL_CHANCE)) return null;
  const r = runs(phrases);
  const verses = r.flatMap((x, i) => (x.section === "verse" ? [i] : []));
  const vi = verses[1];
  if (vi === undefined) return null;
  const verse = r[vi]!;
  const next = r[vi + 1]?.section === "prechorus" ? r[vi + 2] : r[vi + 1];
  if (next?.section !== "chorus") return null;
  const endMs = next.startMs;
  const bars = Math.floor((verse.endMs - verse.startMs) / barMs + 1e-6);
  const mid = verse.startMs + Math.floor(bars / 2) * barMs;
  const startMs = Math.max(mid, endMs - STROMAUSFALL_MAX_BARS * barMs);
  if (endMs - startMs < STROMAUSFALL_MIN_BARS * barMs - 1e-6) return null;
  const sung = lyrics?.lines.some((l) => l.endMs > startMs && l.startMs < endMs);
  return sung ? { startMs, endMs } : null;
}

export type StromausfallState = {
  /** 0..1 wie weit die Bühne aus ist (im ersten Schlag flackert sie) */
  off: number;
  /** ms seit dem Ausfall */
  sinceMs: number;
};

/** Zustand zur Songzeit t: null außerhalb des Ausfalls */
export function stromausfallAt(c: { stromausfall?: Stromausfall | null; beatMs: number }, t: number): StromausfallState | null {
  const s = c.stromausfall;
  if (!s || t < s.startMs || t >= s.endMs) return null;
  const sinceMs = t - s.startMs;
  const u = sinceMs / c.beatMs;
  const lit = u < 1 && FLICKER.some(([a, b]) => u >= a && u < b);
  return { off: lit ? 0 : 1, sinceMs };
}

/** Tänzer: so weit stehen sie still (über einen Schlag zur Ruhe, beim Einsatz sofort zurück im Tanz) */
export function stromausfallRest(c: { stromausfall?: Stromausfall | null; beatMs: number }, t: number): number {
  const s = c.stromausfall;
  if (!s || t < s.startMs || t >= s.endMs) return 0;
  return Math.min(1, (t - s.startMs) / c.beatMs);
}

/**
 * ms seit dem Ende des Ausfalls (Refrain-Einsatz), sonst null: dort blitzen Strahler und Blinder einmal voll auf –
 * derselbe Blitz wie beim Wiedereinsatz nach einer leisen Stelle (`withSurgeFlash`), die Menge jubelt dazu
 */
export function stromausfallBackMs(c: { stromausfall?: Stromausfall | null }, t: number): number | null {
  const s = c.stromausfall;
  return s && t >= s.endMs ? t - s.endMs : null;
}

/** Licht im Ausfall: Strahler, Laser, Wand und Raumlicht aus, ein Schleier über dem Bild */
export function stromausfallLights(
  lf: LightFrame,
  c: { stromausfall?: Stromausfall | null; beatMs: number },
  t: number,
): LightFrame {
  const st = stromausfallAt(c, t);
  if (!st || st.off <= 0) return lf;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: 0 })),
    lasers: { ...lf.lasers, on: false, intensity: 0, figure: null, title: null },
    strobe: 0,
    blinders: 0,
    countdown: null,
    backlight: 0,
    blackout: Math.max(lf.blackout, STROMAUSFALL_VEIL),
    wall: { ...lf.wall, level: 0 },
    signal: { ...lf.signal, brightness: 0.02, pulse: 0, chase: -1 },
  };
}
