"use client";

import { useEffect } from "react";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { api, ISRC, type ResponseOf } from "@/lib/api/contracts";
import { apiUrl, callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

const isrcOf = (song: SongStatic) => {
  const isrc = song.track.isrc?.toUpperCase();
  return isrc && ISRC.test(isrc) ? isrc : null;
};

/** Adresse zum Vorladen; null ohne Aufnahme-Code */
export const originalUrl = (song: SongStatic) => {
  const isrc = isrcOf(song);
  return isrc && apiUrl(api.original, { isrc });
};

/** Coverversion: wer den Song im Original gespielt hat – MusicBrainz, sonst Genius (kommt mit den Band-Infos) */
export const originalSource: SourceDef<ResponseOf<typeof api.original>> = {
  status: "original",
  label: "MusicBrainz",
  needed: (song) => !song.original && !!isrcOf(song),
  // erst nach den Band-Infos: beide fragen MusicBrainz, und dort zählt jede Anfrage je Sekunde
  ready: (song) => (["ok", "missing", "error"].includes(song.status.info?.state ?? "") ? true : 12_000),
  trigger: (s) => s.song?.status.info?.state ?? "",
  load: (song, signal) => callApi(api.original, { source: "original", query: { isrc: isrcOf(song)! }, init: { signal } }),
  apply: ({ original, gestoert }, song, state) => {
    const o = original ?? song.info?.song?.original;
    if (!o)
      return {
        state: "missing",
        provider: "musicbrainz",
        ...(gestoert ? { detail: "MusicBrainz ausgelastet", retry: "auffrischen" as const } : {}),
      };
    return {
      state: "ok",
      provider: original ? "musicbrainz" : "genius",
      detail: `im Original von ${o.kuenstler}${o.jahr ? ` (${o.jahr})` : ""}`,
      patch: { original: { ...o, abMs: Math.max(0, state.positionMs) } },
    };
  },
  retryDelays: [45_000],
};

export function useOriginalLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, originalSource) : undefined), [enabled]);
}
