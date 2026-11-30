"use client";

import { useEffect } from "react";
import { songContext } from "@/lib/song-context/store";
import { fetchValidated } from "@/lib/net/validated";
import { tempoResponseSchema } from "@/lib/net/responses";

/**
 * Lädt zu jedem neuen Song einen Tempo-Startwert (Deezer über die ISRC). Tanz und Licht nutzen ihn,
 * bis das Mikrofon das Tempo selbst sicher erkannt hat; ohne Mikrofon bleibt er das Tempo des Songs.
 */
export function useTempoLoader(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let ctrl: AbortController | undefined;
    const unsub = songContext.subscribe(
      (s) => s.song?.trackKey,
      async (key) => {
        const song = songContext.getState().song;
        if (!key || !song?.track.isrc || song.music.bpmHint) return;
        ctrl?.abort();
        ctrl = new AbortController();
        // Startwert ist optional: bei Fehlern tanzt die Bühne im geschätzten Tempo
        const q = new URLSearchParams({ isrc: song.track.isrc, durationMs: String(song.track.durationMs) });
        const r = await fetchValidated(`/api/tempo?${q}`, tempoResponseSchema, {
          source: "tempo",
          init: { signal: ctrl.signal },
        });
        const s = songContext.getState();
        if (!r.ok || !r.data.bpm || s.song?.trackKey !== key) return;
        s.mergeSong({ music: { ...s.song.music, bpmHint: r.data.bpm } });
        if (!s.live.tempoLocked) s.setLive({ bpm: r.data.bpm });
      },
      { fireImmediately: true },
    );
    return () => {
      unsub();
      ctrl?.abort();
    };
  }, [enabled]);
}
