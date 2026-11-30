"use client";

import { useEffect } from "react";
import { songContext } from "@/lib/song-context/store";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

/**
 * Tempo-Startwert (Deezer über die ISRC) als Quelle: Tanz und Licht nutzen ihn, bis das Mikrofon das Tempo selbst
 * sicher erkannt hat; ohne Mikrofon bleibt er das Tempo des Songs. Ohne Ergebnis tanzt die Bühne im geschätzten Tempo.
 */
export const tempoSource: SourceDef<ResponseOf<typeof api.tempo>> = {
  status: "tempo",
  label: "Tempo-Quelle",
  needed: (song) => !!song.track.isrc && !song.music.bpmHint,
  load: (song, signal) =>
    callApi(api.tempo, {
      source: "tempo",
      query: { isrc: song.track.isrc!, durationMs: song.track.durationMs },
      init: { signal },
    }),
  apply: ({ bpm }, song, state) => {
    if (!bpm) return { state: "missing", provider: "deezer" };
    if (!state.live.tempoLocked) state.setLive({ bpm });
    return { state: "ok", provider: "deezer", detail: `${bpm} BPM`, patch: { music: { ...song.music, bpmHint: bpm } } };
  },
};

export function useTempoLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, tempoSource) : undefined), [enabled]);
}
