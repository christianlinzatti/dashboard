/**
 * Musikalische Überraschung: Breaks (die Musik bricht mitten im Song weg) aus der Audioanalyse. Bekannte Breaks aus dem
 * Song-Gedächtnis treffen die Bühne punktgenau – alle frieren mit dem letzten Ton ein und setzen mit der Rückkehr
 * wieder ein. Ein unerwarteter, live gehörter Break wirkt sofort, nur um die Erkennungsdauer verspätet. Rein aus
 * Songzeit und Messung, ohne Zustand.
 */
export type KnownPause = { startMs: number; endMs: number };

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
