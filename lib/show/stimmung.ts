import { isBigNight, type EveningEntry, type EveningPhase } from "./evening";

/**
 * Stimmungspegel des Publikums über den Abend (0..1): ein Wert, der mit jedem Song wächst oder fällt – rein aus dem,
 * was vorher lief (Abend-Gedächtnis, lib/stage/setlist.ts), und während eines Songs fest.
 *
 * - **steigt** mit energiereichen Songs, Lieblingssongs (Like), Lieblingskünstlern, Mitsing-Momenten, Jubel von der
 *   Fernbedienung, Applaus im Raum (Mikrofon, nach dem Song) und Zugabe-Rufen
 * - **sinkt** bei übersprungenen Songs (die Menge murmelt), in langen Pausen zwischen zwei Songs und ganz leicht mit
 *   jedem ruhigen Song
 * - kehrt mit jedem Song ein Stück zur Mitte zurück (Begeisterung hält nicht ewig, Frust auch nicht)
 *
 * Der Abend beginnt mit voller Halle und guter Erwartung (`STIMMUNG_START`, der Vorspann zeigt das Warten). Auf diesem
 * Pegel sieht die Bühne aus wie immer – darüber springen mehr Leute und die Rufe werden lauter, darunter lichten sich
 * die Reihen und das große Programm (Konfetti/Feuerwerk beim ersten Refrain) muss man sich erst wieder verdienen.
 */
export const STIMMUNG_START = 0.6;
/** Rückkehr zur Mitte je Song (Anteil des Abstands) */
const SETTLE = 0.15;
/** ab diesem Pegel gibt es das große Programm von Höhepunkt und Zugabe */
export const BIG_NIGHT_MIN = 0.45;
/** unter diesem Pegel lichten sich die Reihen; beim Pegel 0 steht noch dieser Anteil */
export const THIN_BELOW = 0.45;
export const THIN_MIN_SHARE = 0.55;

/** Lieblingskünstler auf der Bühne */
export const FAVORITE_BONUS = 0.05;
/** Jubel von der Fernbedienung: je Gerät, höchstens so viele Geräte */
export const CHEER_BONUS = 0.02;
export const CHEER_MAX = 4;
/** Applaus im Raum nach dem Song: je gehörter Runde, höchstens so viele Runden */
export const ROOM_BONUS = 0.03;
export const ROOM_MAX = 3;
/** Pause zwischen zwei Songs: so lange kostet sie nichts (Song aussuchen, kurz etwas holen) … */
export const PAUSE_FREE_MS = 90_000;
/** … danach kühlt die Menge je Minute so weit ab, höchstens bis PAUSE_MAX */
export const PAUSE_PER_MIN = 0.03;
export const PAUSE_MAX = 0.15;

/** Abkühlen in einer Pause nach dem Song (≥ 0) */
export function pausePenalty(pauseMs: number | undefined): number {
  if (!pauseMs || pauseMs <= PAUSE_FREE_MS) return 0;
  return Math.min(PAUSE_MAX, (PAUSE_PER_MIN * (pauseMs - PAUSE_FREE_MS)) / 60_000);
}

/** Was ein gespielter (vorheriger) Song am Pegel ändert */
export function stimmungDelta(e: EveningEntry): number {
  let d = e.mood === "energetisch" ? 0.1 : e.mood === "ruhig" ? -0.02 : 0.03;
  if (e.liked) d += 0.08;
  if (e.favorite) d += FAVORITE_BONUS;
  if (e.singAlong) d += 0.04;
  d += CHEER_BONUS * Math.min(e.cheeredBy?.length ?? 0, CHEER_MAX);
  d += ROOM_BONUS * Math.min(e.roomRounds ?? 0, ROOM_MAX);
  if (e.encoreAsked) d += 0.1;
  // nicht bis zum Ende gespielt: übersprungen
  if (!e.finished) d -= 0.14;
  return d - pausePenalty(e.pauseAfterMs);
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Verlauf: Pegel vor dem ersten Song und nach jedem Song (Länge = Songs + 1); nur abgeschlossene Songs übergeben */
export function stimmungsKurve(entries: readonly EveningEntry[]): number[] {
  const out = [STIMMUNG_START];
  let level = STIMMUNG_START;
  entries.forEach((e) => {
    level = clamp(level + (STIMMUNG_START - level) * SETTLE + stimmungDelta(e));
    out.push(level);
  });
  return out;
}

/** Pegel zu Beginn des nächsten Songs (aus den Songs davor) */
export const stimmungNach = (before: readonly EveningEntry[]): number => stimmungsKurve(before).at(-1)!;

/** Anteil des Publikums, der noch da ist: voll ab THIN_BELOW, darunter bis THIN_MIN_SHARE */
export function crowdShare(level: number): number {
  if (level >= THIN_BELOW) return 1;
  return THIN_MIN_SHARE + ((1 - THIN_MIN_SHARE) * Math.max(0, level)) / THIN_BELOW;
}

/** Springen im Publikum: 1 beim Startpegel, bis 1,35 bei bester Stimmung, bis 0,6 bei schlechter */
export function jumpScale(level: number): number {
  return level >= STIMMUNG_START
    ? 1 + (0.35 * (level - STIMMUNG_START)) / (1 - STIMMUNG_START)
    : 0.6 + (0.4 * level) / STIMMUNG_START;
}

/** Lautstärke der Rufe und des Applauses: 1 beim Startpegel, 0,6 bis 1,3 */
export function cheerGain(level: number): number {
  return level >= STIMMUNG_START
    ? 1 + (0.3 * (level - STIMMUNG_START)) / (1 - STIMMUNG_START)
    : 0.6 + (0.4 * level) / STIMMUNG_START;
}

/** Großes Programm nur auf Höhepunkt und Zugabe – und nur, wenn die Stimmung es hergibt */
export const bigNightEarned = (phase: EveningPhase, level: number) => isBigNight(phase) && level >= BIG_NIGHT_MIN;

/** Pegel aus der Demo-Adresse (`?stimmung=0.2`), sonst undefined */
export function stimmungParam(v: string | undefined): number | undefined {
  const n = v === undefined || v === "" ? NaN : Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : undefined;
}
