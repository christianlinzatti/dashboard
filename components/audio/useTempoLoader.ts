"use client";

import { useEffect } from "react";
import { klangText } from "@/lib/song-context/charakter";
import { songContext } from "@/lib/song-context/store";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

/**
 * Tempo-Startwert und Klang (Deezer und ReccoBeats über die ISRC) als Quelle. Tempo: Tanz und Licht nutzen ihn, bis das Mikrofon das Tempo selbst
 * sicher erkannt hat; ohne Mikrofon bleibt er das Tempo des Songs. Ohne Ergebnis tanzt die Bühne im geschätzten Tempo.
 */
export const tempoSource: SourceDef<ResponseOf<typeof api.tempo>> = {
  status: "tempo",
  label: "Tempo-Quelle",
  needed: (song) => !!song.track.isrc && (!song.music.bpmHint || !song.music.klang),
  load: (song, signal) =>
    callApi(api.tempo, {
      source: "tempo",
      query: { isrc: song.track.isrc!, durationMs: song.track.durationMs },
      init: { signal },
    }),
  apply: ({ bpm, source: provider = "deezer", klang }, song, state) => {
    if (!bpm && !klang) return { state: "missing", provider };
    // ein schon bekanntes Tempo (vom Mikrofon gemessen, Song-Gedächtnis) ist genauer
    const neu = song.music.bpmHint ? null : bpm;
    if (neu && !state.live.tempoLocked) state.setLive({ bpm: neu });
    const detail = [bpm && `${bpm} BPM`, klang && klangText(klang)].filter(Boolean).join(" · ");
    const music = { ...song.music, ...(neu ? { bpmHint: neu } : {}), ...(klang ? { klang } : {}) };
    return { state: bpm ? "ok" : "missing", provider, detail, patch: { music } };
  },
};

export function useTempoLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, tempoSource) : undefined), [enabled]);
}
