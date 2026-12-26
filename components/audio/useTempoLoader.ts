"use client";

import { useEffect } from "react";
import { klangText } from "@/lib/song-context/charakter";
import { tempoVorab } from "@/lib/song-memory/tempo";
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
  needed: (song) => !!song.track.isrc && (!song.music.bpmNetz || !song.music.klang),
  load: (song, signal) =>
    callApi(api.tempo, {
      source: "tempo",
      query: { isrc: song.track.isrc!, durationMs: song.track.durationMs },
      init: { signal },
    }),
  apply: ({ bpm, source: provider = "deezer", klang }, song, state) => {
    if (!bpm && !klang) return { state: "missing", provider };
    // mit dem Song-Gedächtnis abgleichen: eine passende Messung ist genauer, eine einzelne unpassende gilt nicht
    const { hint, start } = tempoVorab(bpm ?? undefined, song.memory);
    if (bpm && start && !state.live.tempoLocked) state.setLive({ bpm: start });
    const detail = [bpm && `${bpm} BPM`, klang && klangText(klang)].filter(Boolean).join(" · ");
    const music = { ...song.music, ...(bpm ? { bpmNetz: bpm, bpmHint: hint } : {}), ...(klang ? { klang } : {}) };
    return { state: bpm ? "ok" : "missing", provider, detail, patch: { music } };
  },
};

export function useTempoLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, tempoSource) : undefined), [enabled]);
}
