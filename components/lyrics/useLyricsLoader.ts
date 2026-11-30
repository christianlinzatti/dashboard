"use client";

import { useEffect } from "react";
import { songContext } from "@/lib/song-context/store";
import type { SongStatic } from "@/lib/song-context/schema";
import type { LyricsResponse } from "@/lib/lyrics/service";
import { api, LIST_SEP, type QueryOf, type ResponseOf } from "@/lib/api/contracts";
import { apiUrl, callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

/** Anfrage an /api/lyrics (Vertrag: lib/api/contracts.ts) */
function lyricsQuery(song: SongStatic): QueryOf<typeof api.lyrics> {
  return {
    trackKey: song.trackKey,
    spotifyId: song.track.spotifyId,
    title: song.track.title,
    artists: song.artists.map((a) => a.name).join(LIST_SEP),
    artistIds: song.artists.map((a) => a.spotifyId).join(LIST_SEP),
    album: song.album.name,
    durationMs: song.track.durationMs,
    isrc: song.track.isrc,
  };
}

export const lyricsUrl = (song: SongStatic) => apiUrl(api.lyrics, lyricsQuery(song));

/** Abstände der Neuversuche nach vorübergehenden Fehlern (Netz weg, alle Provider im Timeout). */
export const RETRY_DELAYS_MS = [10_000, 30_000, 90_000];

/** true, wenn das Ergebnis nur wegen vorübergehender Fehler leer ist (dann später erneut versuchen). */
export function isTransientMiss(body: Pick<LyricsResponse, "lyrics" | "attempts" | "instrumental">) {
  return !body.lyrics && !body.instrumental && body.attempts.some((a) => a.outcome === "error" || a.outcome === "timeout");
}

/** Lyrics als Quelle des gemeinsamen Laders (lib/song-context/source-loader.ts) */
export const lyricsSource: SourceDef<ResponseOf<typeof api.lyrics>> = {
  status: "lyrics",
  label: "Lyrics-Dienst",
  needed: (song) => !song.lyrics && song.status.lyrics?.state === "idle",
  load: (song, signal) => callApi(api.lyrics, { source: "lyrics", query: lyricsQuery(song), init: { signal } }),
  apply: (body) => {
    const tried = body.attempts.map((a) => `${a.provider}: ${a.outcome}`).join(", ");
    if (isTransientMiss(body))
      return { state: "missing", detail: `Lyrics-Quellen nicht erreichbar (${tried})`, retry: "vorübergehend" };
    if (body.lyrics) return { state: "ok", patch: { lyrics: body.lyrics }, provider: body.lyrics.provider, detail: tried };
    return { state: "missing", detail: body.instrumental ? "Instrumental" : `Keine Lyrics gefunden (${tried})` };
  },
  retryDelays: RETRY_DELAYS_MS,
};

/** Lädt bei jedem Songwechsel die Lyrics und reichert den Song-Kontext an (mit Neuversuchen). */
export function useLyricsLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, lyricsSource) : undefined), [enabled]);
}
