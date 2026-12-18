/**
 * Was im Warten des Vorspanns (lib/stage/vorspann.ts) auf der dunklen Bühne und in der Menge passiert – rein aus Plan
 * und Songzeit, für Bild und Ton gleich:
 *
 * - **Roadie** (ab drei Takten Warten): kommt von der Seite an die Bühnenmitte, klopft zweimal ans Mikrofon („Check,
 *   eins, zwei“), zeigt dem Mischpult den Daumen und geht ab, während die Menge zu rufen beginnt.
 * - **Sprechchor:** in den letzten zwei Takten des Wartens (ohne Roadie ab dem zweiten) ruft die Menge den Künstlernamen
 *   im Takt („Mi-ra!“), auf jede Silbe eine Faust in die Luft; Schlag 4 bleibt frei fürs Klatschen.
 */
import type { Choreography } from "@/lib/dance/plan";
import { nameSyllables, type NameSyllable } from "./name-calls";

/** Silben des Sprechchors in Schlägen (die letzte gedehnt wie beim „Zu-ga-be!“) */
const CHANT_LAST_BEATS = 1.3;
const CHANT_BEATS = 0.7;

type Grid = Pick<Choreography, "vorspann" | "barMs" | "beatMs">;

/** Takte des Wartens (0 ohne Vorspann) */
const wartenBars = (c: Grid) => (c.vorspann ? Math.round(c.vorspann.dunkelMs / c.barMs) : 0);

/**
 * Sprechchor mit dem Künstlernamen im Warten: in jedem Takt ab `chantStartBar` bis zum Dunkel die Silben auf die
 * Schläge 1, 2 (und 3). Erst ab zwei Takten Warten (sonst ist kein Platz); ohne rufbaren Namen nichts.
 */
export function vorspannChant(c: Grid, name: string | undefined): NameSyllable[] {
  const bars = wartenBars(c);
  if (bars < 2 || !name) return [];
  const syl = nameSyllables(name);
  if (!syl.length) return [];
  const out: NameSyllable[] = [];
  for (let bar = roadieWindow(c) ? bars - 2 : 1; bar < bars; bar++) {
    syl.forEach((s, i) => {
      const last = i === syl.length - 1;
      out.push({
        ...s,
        atMs: bar * c.barMs + i * c.beatMs,
        durMs: (last ? CHANT_LAST_BEATS : CHANT_BEATS) * c.beatMs,
        last,
      });
    });
  }
  return out;
}

/** Name, den die Menge ruft: der (erste) Künstler des Songs */
export const chantName = (song: { artists: ReadonlyArray<{ name: string }> }): string | undefined => song.artists[0]?.name;

/** Bühnenseite, von der der Roadie kommt (x), und wo er das Mikrofon prüft (vorn, etwas neben der Mitte) */
export const ROADIE_FROM_X = -5.6;
export const ROADIE_MIC: readonly [number, number] = [-0.9, 1.4];
/** Anteil seiner Zeit vor dem Sprechchor, die der Weg hin dauert (der Rest ist der Check) */
const ROADIE_IN = 0.45;
/** Anteil des ersten Rufer-Takts, in dem er abgeht */
const ROADIE_OUT = 0.9;
/** Schrittlänge (m) für die Beinbewegung */
export const ROADIE_STRIDE = 1.1;
/** so lang (ms) muss die Zeit vor dem Sprechchor mindestens sein, sonst rennt er nur */
export const ROADIE_MIN_MS = 2500;

export type RoadieState = {
  x: number;
  z: number;
  /** Blickrichtung (Rad um Y, 0 = zum Publikum) */
  yaw: number;
  /** zurückgelegter Weg (m) – Beine und Wippen */
  walked: number;
  /** geht gerade (Beine schwingen) */
  walking: boolean;
  phase: "hin" | "pruefen" | "zurueck";
  /** Mikrofon am Mund 0..1 (rechter Arm hoch) */
  mic: number;
  /** Klopfen 0..1 (linke Hand ans Mikrofon, kurze Stöße) */
  tap: number;
  /** Daumen hoch zum Mischpult 0..1 (linker Arm gestreckt) */
  thumb: number;
};

/** Zeiten (Songzeit) des Mikrofon-Checks: zwei Klopfer auf die Schläge, dann „Check, eins, zwei“ */
export type MicCheck = { taps: number[]; words: Array<{ text: string; atMs: number; durMs: number }>; thumbMs: number };

/** Zeitfenster des Roadies: hin, Check bis zum Beginn des Sprechchors (zwei Takte vor dem Dunkel), dann ab */
function roadieWindow(c: Grid) {
  const bars = wartenBars(c);
  const pre = (bars - 2) * c.barMs;
  if (bars < 3 || pre < ROADIE_MIN_MS) return null;
  return { inEnd: pre * ROADIE_IN, checkEnd: pre, outEnd: pre + ROADIE_OUT * c.barMs };
}

/** Mikrofon-Check des Roadies (null ohne Roadie) */
export function micCheckOf(c: Grid): MicCheck | null {
  const win = roadieWindow(c);
  if (!win) return null;
  const len = win.checkEnd - win.inEnd;
  const step = Math.min(c.beatMs / 2, len / 8);
  const t0 = win.inEnd + step;
  const taps = [t0, t0 + step];
  const w0 = t0 + 2.5 * step;
  const words = ["Check", "eins", "zwei"].map((text, i) => ({ text, atMs: w0 + i * step * 1.2, durMs: step * 0.9 }));
  return { taps, words, thumbMs: w0 + 3.6 * step };
}

const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

/** Roadie zur Songzeit (null, wenn er nicht auf der Bühne ist) */
export function roadieAt(c: Grid, t: number): RoadieState | null {
  const win = roadieWindow(c);
  const check = micCheckOf(c);
  if (!win || !check || t < 0 || t >= win.outEnd) return null;
  const [mx, mz] = ROADIE_MIC;
  const dist = Math.hypot(mx - ROADIE_FROM_X, mz);
  const at = (u: number): [number, number] => [ROADIE_FROM_X + (mx - ROADIE_FROM_X) * u, mz];
  if (t < win.inEnd) {
    const u = ease(t / win.inEnd);
    const [x, z] = at(u);
    // kurz vor dem Ziel dreht er sich zum Publikum
    return {
      x,
      z,
      yaw: (Math.PI / 2) * (1 - ease((u - 0.8) / 0.2)),
      walked: dist * u,
      walking: true,
      phase: "hin",
      mic: ease((u - 0.85) / 0.15),
      tap: 0,
      thumb: 0,
    };
  }
  if (t < win.checkEnd) {
    const tap = Math.max(0, ...check.taps.map((s) => (t >= s && t < s + 120 ? 1 - (t - s) / 120 : 0)));
    const nearTap = t < check.taps[1]! + 200 ? 1 : 0;
    const thumb = t >= check.thumbMs ? ease((t - check.thumbMs) / 200) : 0;
    // Mikrofon bis nach dem letzten Wort am Mund, dann sinkt es
    const lastWord = check.words.at(-1)!;
    const mic = 1 - ease((t - (lastWord.atMs + lastWord.durMs)) / 250);
    return { x: mx, z: mz, yaw: 0, walked: dist, walking: false, phase: "pruefen", mic, tap: nearTap * (0.5 + 0.5 * tap), thumb };
  }
  const u = ease((t - win.checkEnd) / (win.outEnd - win.checkEnd));
  const [x, z] = at(1 - u);
  return {
    x,
    z,
    yaw: -(Math.PI / 2) * ease(u / 0.2),
    walked: dist * (1 + u),
    walking: true,
    phase: "zurueck",
    mic: 0,
    tap: 0,
    // den Daumen behält er beim Umdrehen noch oben
    thumb: 1 - ease(u / 0.35),
  };
}
