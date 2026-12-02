"use client";

import { useFrame } from "@react-three/fiber";
import { phraseIndexAt } from "@/lib/dance/evaluate";
import type { Choreography } from "@/lib/dance/plan";
import { songContext } from "@/lib/song-context/store";
import { adaptive, pendingDue } from "@/lib/stage/resolution";

/** Phrase und Song zum Zeitpunkt eines Beschlusses (für den aufgeschobenen Qualitätswechsel) */
export function pendingStamp(choreo: Choreography, trackKey: string) {
  return { phrase: phraseIndexAt(choreo, songContext.getState().positionMs), track: trackKey, at: performance.now() };
}

/**
 * Vollzieht einen beschlossenen Qualitätswechsel erst an der nächsten Abschnittsgrenze (oder beim Songwechsel bzw. nach
 * der Höchstwartezeit, siehe `pendingDue` in lib/stage/resolution.ts). Je Bild nur ein Vergleich, solange nichts wartet.
 */
export function QualityGate({ choreo, trackKey }: { choreo: Choreography; trackKey: string }) {
  useFrame(() => {
    const p = adaptive.getState().pending;
    if (!p) return;
    const phrase = phraseIndexAt(choreo, songContext.getState().positionMs);
    if (!pendingDue(p, phrase, trackKey, performance.now())) return;
    adaptive.setState({ quality: p.quality, ceiling: p.ceiling, climbed: p.climbed, pending: null });
  });
  return null;
}
