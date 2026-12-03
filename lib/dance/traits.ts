import data from "./clip-traits.json";

/**
 * Gemessene Eigenschaften der Tanz-Clips (`npm run clips:analyze`, scripts/mixamo/analyze.ts): Qualitätsprobleme und
 * Bewegungsart. Eingebaute Clips (Dance_*) sind nicht gemessen – sie gelten als in Ordnung.
 */
export type ClipTraits = {
  issues: string[];
  slide: number;
  tags: { armsUp: number; jump: number; turn: number; travel: number; bounce: number; reach: number; floor: boolean };
};

export const CLIP_TRAITS = data.clips as Record<string, ClipTraits>;

/** Clip taugt für die Choreografie (keine gemessenen Probleme wie rutschende Füße, springende Schleifennaht) */
export const clipOk = (id: string) => !(CLIP_TRAITS[id]?.issues.length ?? 0);
