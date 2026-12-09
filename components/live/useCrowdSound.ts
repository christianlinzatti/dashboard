"use client";

import { useEffect } from "react";
import { cheerAtS, eveningWarmth, nextBeatS, playApplause, playEncoreClapping } from "@/lib/live/crowd-sound";
import { settings } from "@/lib/settings";
import { crowdStyleFor } from "@/lib/stage/band";
import { before, eveningPhaseFor, setlistStore } from "@/lib/stage/setlist";
import { songContext } from "@/lib/song-context/store";

/** Applaus setzt so kurz vor Songende ein (Band winkt und verbeugt sich) */
export const APPLAUSE_BEFORE_END_MS = 4500;

/**
 * Publikumsgeräusche (Einstellung „Publikumsgeräusche“, Standard aus; nur live): Applaus zum Songende, rhythmisches
 * Klatschen zu Beginn einer Zugabe. Je Song höchstens einmal.
 */
export function useCrowdSound(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const applauded = new Set<string>();
    const encored = new Set<string>();
    return songContext.subscribe(
      (s) => Math.floor(s.positionMs / 250),
      () => {
        if (!settings.getState().crowdSound) return;
        const { song, positionMs, playback, live } = songContext.getState();
        if (!song || !playback.isPlaying) return;
        const left = song.track.durationMs - positionMs;
        const bpm = live.bpm > 0 ? live.bpm : (song.music.bpmHint ?? 120);
        if (left > 0 && left <= APPLAUSE_BEFORE_END_MS && !applauded.has(song.trackKey)) {
          applauded.add(song.trackKey);
          // der Jubel brandet zum letzten Schlag auf (wenn die Reihe die Hände hochreißt, s. curtainRaiseAt)
          // Ballade leiser und wärmer, Rock lauter mit mehr Pfiffen – wie das Publikum auf der Bühne
          // je weiter der Abend, desto lauter und mit mehr Rufen
          const songsBefore = before(setlistStore.getState().played, song.trackKey).filter((p) => p.finished).length;
          playApplause(6, {
            cheerAtS: cheerAtS(left, 60000 / bpm),
            style: crowdStyleFor(song),
            warmth: eveningWarmth(songsBefore),
          });
        }
        if (positionMs < 3000 && !encored.has(song.trackKey)) {
          encored.add(song.trackKey);
          const phase = eveningPhaseFor(setlistStore.getState().played, song.trackKey, song.music.mood);
          // im Tempo der Zugabe, auf ihren Schlag (Raster vom Mikrofon, sonst ab Songbeginn)
          if (phase === "zugabe") playEncoreClapping(6, { bpm, offsetS: nextBeatS(positionMs, bpm, live.gridAnchorMs ?? 0) });
        }
      },
    );
  }, [enabled]);
}
