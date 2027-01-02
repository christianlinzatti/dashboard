/**
 * Musikalische Überraschung: Breaks (die Musik bricht mitten im Song weg) aus der Audioanalyse. Bekannte Breaks aus dem
 * Song-Gedächtnis treffen die Bühne punktgenau – alle frieren mit dem letzten Ton ein und setzen mit der Rückkehr
 * wieder ein. Ein unerwarteter, live gehörter Break wirkt sofort, nur um die Erkennungsdauer verspätet. Rein aus
 * Songzeit und Messung, ohne Zustand.
 */
/** `still`: im harten Techno – dort zählt niemand herunter (lib/stage/stille.ts) */
export type KnownPause = { startMs: number; endMs: number; still?: true };

/** Was `stilleSeit` vom Plan braucht */
export type MitStille = {
  stille?: true;
  knownPauses?: readonly KnownPause[];
  gehoert?: { stille?: { vonMs: number; bisMs: number | null } };
  beatMs: number;
};

/** Hardtekk, Stille vor dem Kick (lib/stage/stille.ts): seit wann (ms) die Bassdrum fehlt, sonst null */
export function stilleSeit(c: MitStille, t: number): number | null {
  if (!c.stille) return null;
  const p = c.knownPauses?.find((x) => t >= x.startMs && t < x.endMs);
  if (p) return t - p.startMs;
  const g = c.gehoert?.stille;
  return g && t >= g.vonMs && g.bisMs === null ? t - g.vonMs : null;
}

export type PauseState = {
  /** Songzeit, in der die Musik wegbrach */
  fromMs: number;
  /** Songzeit, ab der der Tanz steht (gehört: erst mit der Erkennung – sonst spränge die Pose zurück) */
  freezeMs: number;
  /** 0..1, wie stark gehalten wird (Groove, Akzente, Publikum) */
  hold: number;
  /** true: vorab bekannt (Gedächtnis), false: gerade gehört */
  known: boolean;
};

/** Einfrieren dauert so viele Schläge (bekannt: auf den Punkt; gehört: etwas weicher, die Erkennung kommt spät) */
const IN_KNOWN = 0.125;
const IN_LIVE = 0.25;
/** Ein live gehörter Break wird so viel später erkannt (Glättung der Energie, siehe useMicAnalysis) */
export const LIVE_DETECT_MS = 290;

export function pauseAt(
  known: readonly KnownPause[] | undefined,
  liveStartMs: number | null,
  t: number,
  beatMs: number,
): PauseState | null {
  const k = known?.find((p) => t >= p.startMs && t < p.endMs);
  if (k) return { fromMs: k.startMs, freezeMs: k.startMs, hold: Math.min(1, (t - k.startMs) / (IN_KNOWN * beatMs)), known: true };
  // live: ein Break, der schon als bekannter gelaufen ist, nicht doppelt (Gedächtnis endet, Messung hinkt nach)
  if (liveStartMs === null || t < liveStartMs) return null;
  if (known?.some((p) => Math.abs(p.startMs - liveStartMs) < 1000)) return null;
  const freezeMs = liveStartMs + LIVE_DETECT_MS;
  return { fromMs: liveStartMs, freezeMs, hold: Math.min(1, Math.max(0, t - freezeMs) / (IN_LIVE * beatMs)), known: false };
}

/** Tanzzeit im Break: der Clip steht auf dem Moment, in dem die Musik wegbrach */
export const frozenTime = (t: number, p: PauseState | null) => (p ? Math.min(t, p.freezeMs) : t);

/** Countdown vor dem Wiedereinsatz: nur in Breaks, die mindestens so viele Schläge lang sind (Platz für „3, 2, 1“) */
export const COUNTDOWN_MIN_BEATS = 4;

/**
 * Songzeiten (ms), zu denen die Menge vor einem bekannten Break-Ende „Drei, zwei, eins!“ zu zählen beginnt: drei
 * Schläge vor dem Einsatz, damit die „Eins“ auf dem letzten Schlag des Breaks liegt.
 */
export function countdownStarts(pauses: readonly KnownPause[] | undefined, beatMs: number): number[] {
  return (pauses ?? [])
    .filter((p) => !p.still && p.endMs - p.startMs >= COUNTDOWN_MIN_BEATS * beatMs)
    .map((p) => p.endMs - 3 * beatMs);
}

/** Countdown zur Songzeit t: welche Zahl gerade dran ist (3, 2, 1) und wie weit im Schlag (0..1), sonst null */
export function countdownAt(
  pauses: readonly KnownPause[] | undefined,
  t: number,
  beatMs: number,
): { count: 3 | 2 | 1; phase: number } | null {
  for (const p of pauses ?? []) {
    if (p.still || p.endMs - p.startMs < COUNTDOWN_MIN_BEATS * beatMs || t >= p.endMs) continue;
    // Schläge bis zum Einsatz: (2, 3] heißt „Drei“, (1, 2] „Zwei“, (0, 1] „Eins“
    const left = (p.endMs - t) / beatMs;
    if (left > 3) continue;
    const count = Math.max(1, Math.ceil(left - 1e-9)) as 3 | 2 | 1;
    return { count, phase: count - left };
  }
  return null;
}
