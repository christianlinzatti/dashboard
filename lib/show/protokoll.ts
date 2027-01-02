import type { EveningPhase } from "@/lib/show/evening";

/**
 * Einträge im Protokoll des Abends: Songs und Showmomente. Geschrieben von `recapStore` (recap.ts), ausgewertet von
 * momente.ts.
 */

/** Seltene Momente der Bühne: je Abend höchstens einmal */
export const SELTENE = ["stromausfall", "kostuem", "gast", "publikumsbad", "leuchtanzug", "duell", "rudern"] as const;

export type SeltenerMoment = (typeof SELTENE)[number];

export type MomentArt =
  SeltenerMoment | "fan" | "akustik" | "kreistanz" | "polonaise" | "linedance" | "paartanz" | "arminarm" | "cypher" | "markiert";

/** Moment im Protokoll: Uhrzeit (Unix-ms) und Stelle im Song */
export type LogMoment = { art: MomentArt; at: number; ms: number };

/** Ein gespielter Song */
export type LogEntry = {
  trackKey: string;
  title: string;
  artist: string;
  coverUrl?: string;
  durationMs: number;
  /** Start (Unix-ms) */
  at: number;
  phase?: EveningPhase;
  liked?: boolean;
  finished?: boolean;
  /** Stimmungspegel des Publikums zu Songbeginn (0..1, `lib/show/stimmung.ts`) */
  stimmung?: number;
  /** ähnliche Künstler zum Lead (Last.fm, sonst „Neu für dich“ von Deezer) – daraus Tipps für den nächsten Abend */
  similar?: string[];
  /** auf der Karte „Neu für dich“ gezeigt */
  shown?: string[];
  /** davon entdeckt: gefolgt oder in die Warteschlange gelegt */
  discovered?: string[];
  /** seltene und von Hand markierte Showmomente (lib/show/momente.ts) */
  momente?: LogMoment[];
};
