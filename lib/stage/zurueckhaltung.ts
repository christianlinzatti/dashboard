import type { Layer } from "@/lib/dance/evaluate";

/**
 * Automatische Zurückhaltung (KONZEPT Stufe 20): ist die Beat-Erkennung unsicher, werden Licht und Tanz ruhiger,
 * statt sichtbar neben dem Schlag zu liegen. Das Tempo zeigt sich im Bild nur als Energie, nie als Zahl.
 *
 * Sicherheit 0..1 aus dem, was die Bühne über den Schlag weiß:
 * - ohne Mikrofon: ein bekanntes Tempo (Deezer oder Song-Gedächtnis) gilt als sicher, sonst tanzt die Bühne in einem
 *   geschätzten Tempo (unsicher); genauso in den ersten Sekunden, in denen das Mikrofon noch horcht
 * - mit Mikrofon: eingerastetes Tempo (`TempoLock`) oder der gehörte Schlag im bekannten Tempo (`SchlagOhr`) und die Sicherheit des Beat-Trackers (`bpmConfidence`)
 *
 * Daraus die Ruhe 0..1 (0 = wie bisher): sie dämpft den Lichtpuls, lässt die Köpfe gleiten statt auf jedem Schlag
 * zu springen, nimmt das Stroboskop weg und blendet die Tänzer anteilig in die Ruhehaltung (wippen statt tanzen).
 * Demos (bekanntes Tempo, ohne Mikrofon) bleiben unverändert.
 */
type BeatWissen = {
  micActive: boolean;
  tempoLocked: boolean;
  /** Raster des gehörten Schlags (null: noch nicht sicher) */
  gridAnchorMs: number | null;
  /** Sicherheit des Beat-Trackers 0..1 (geglättet) */
  bpmConfidence: number;
  /** das Mikrofon hat noch zu wenig vom Song gehört */
  horcht: boolean;
  /** Tempo aus einer Quelle bekannt (Deezer, Song-Gedächtnis) */
  tempoKnown: boolean;
};

/** ohne Mikrofon und ohne bekanntes Tempo: geschätzt */
export const SICHERHEIT_GESCHAETZT = 0.5;
/** Beat-Tracker: darunter gilt der Schlag als unsicher, darüber als sicher */
const CONF_LOW = 0.15;
const CONF_HIGH = 0.45;
/** ab dieser Sicherheit keine Zurückhaltung; darunter wächst die Ruhe bis `RUHE_FULL_AT` auf 1 */
const RUHE_FROM = 0.85;
const RUHE_FULL_AT = 0.25;
/** so viel der Tanz höchstens in die Ruhehaltung geht (die Figuren bleiben lebendig) */
export const RUHE_TANZ = 0.6;
/** Glättung der Ruhe (s): kein Flackern, wenn die Sicherheit kurz schwankt */
export const RUHE_TAU_S = 1.5;
/** ab dieser Ruhe springen die Köpfe nicht mehr auf dem Schlag, und kein Stroboskop */
export const RUHE_GLEITEN = 0.5;
export const RUHE_KEIN_STROBE = 0.3;

const smooth = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

export function beatSicherheit(w: BeatWissen): number {
  if (!w.micActive || w.horcht) return w.tempoKnown ? 1 : SICHERHEIT_GESCHAETZT;
  const conf = smooth(CONF_LOW, CONF_HIGH, w.bpmConfidence);
  if (w.tempoLocked || w.gridAnchorMs !== null) return 0.6 + 0.4 * conf;
  return (w.tempoKnown ? 0.45 : 0.25) + 0.35 * conf;
}

/** Ruhe 0..1 aus der Sicherheit (0 = volle Show) */
export function ruheAus(sicherheit: number): number {
  return Math.min(1, Math.max(0, (RUHE_FROM - sicherheit) / (RUHE_FROM - RUHE_FULL_AT)));
}

/** Ruhe zeitlich geglättet (Bild für Bild), steigt und fällt gleich schnell */
export function ruheNach(prev: number, ziel: number, dtS: number): number {
  return prev + (ziel - prev) * Math.min(1, Math.max(0, dtS) / RUHE_TAU_S);
}

/** Tanz-Ebenen anteilig in die Ruhehaltung blenden */
export function ruhigerTanz(layers: Layer[], ruhe: number, idle: Layer): Layer[] {
  const r = RUHE_TANZ * Math.min(1, Math.max(0, ruhe));
  if (r <= 0 || !layers.length) return layers;
  const out = layers.map((l) => ({ ...l, weight: l.weight * (1 - r) }));
  // ruht die Figur schon (gleicher Clip): nur das Gewicht dazu, sonst setzte die zweite Ebene die erste außer Kraft
  const same = out.find((l) => l.clip === idle.clip && !l.mirror);
  if (same) same.weight += r;
  else out.push({ ...idle, weight: r });
  return out;
}
