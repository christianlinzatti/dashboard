"use client";

import { useEffect } from "react";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { api, LIST_SEP, type ResponseOf } from "@/lib/api/contracts";
import { apiUrl, callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

const personalQuery = (song: SongStatic) => ({
  trackId: song.track.spotifyId,
  title: song.track.title,
  ids: song.artists.map((a) => a.spotifyId).join(LIST_SEP),
  names: song.artists.map((a) => a.name).join(LIST_SEP),
});

export const personalUrl = (song: SongStatic) => apiUrl(api.personal, personalQuery(song));

/** Likes, Follows und Hörstatistik als Quelle (optional: bei Fehlern bleibt es weg, die Kurzdiagnose nennt den Grund) */
export const userSource: SourceDef<ResponseOf<typeof api.personal>> = {
  status: "user",
  label: "Persönliches",
  needed: (song) => !song.user,
  load: (song, signal) => callApi(api.personal, { source: "persoenlich", query: personalQuery(song), init: { signal } }),
  apply: ({ user }) => ({ state: "ok", patch: { user } }),
};

/** Lädt Likes, Follows und Hörstatistik zu jedem neuen Song. */
export function useUserLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, userSource) : undefined), [enabled]);
}
