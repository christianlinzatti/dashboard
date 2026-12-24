"use client";

import { useEffect } from "react";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { api, LIST_SEP, type ResponseOf } from "@/lib/api/contracts";
import { apiUrl, callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

/** Ein Neuversuch nach einer Minute (Fehler oder Teilergebnis, z. B. Wikipedia drosselt) */
const RETRY_MS = 60_000;

const infoQuery = (song: SongStatic) => ({
  ids: song.artists.map((a) => a.spotifyId).join(LIST_SEP),
  names: song.artists.map((a) => a.name).join(LIST_SEP),
  title: song.track.title,
  ...(song.album.name ? { album: song.album.name } : {}),
});

export const infoUrl = (song: SongStatic) => apiUrl(api.info, infoQuery(song));

/** Band-Infos und Fotos als Quelle des gemeinsamen Laders */
export const infoSource: SourceDef<ResponseOf<typeof api.info>> = {
  status: "info",
  label: "Info-Dienst",
  needed: (song) => !song.info && song.status.info?.state === "idle",
  load: (song, signal) => callApi(api.info, { source: "info", query: infoQuery(song), init: { signal } }),
  apply: ({ info, complete, issues }) => {
    const found = Object.keys(info.artists).length > 0;
    // ausgefallene Quellen (z. B. Wikipedia drosselt) sichtbar machen – Kurzdiagnose in /debug
    return {
      state: found ? "ok" : "missing",
      provider: "musicbrainz",
      ...(found ? { patch: { info } } : {}),
      ...(issues.length ? { detail: `Quelle fehlt: ${issues.join(" · ")}` } : {}),
      ...(complete ? {} : { retry: "auffrischen" as const }),
    };
  },
  retryDelays: [RETRY_MS],
};

/** Lädt Band-Infos und Fotos nach jedem Songwechsel (mit einem Neuversuch). */
export function useInfoLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, infoSource) : undefined), [enabled]);
}
