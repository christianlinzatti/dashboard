"use client";

import { useEffect } from "react";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { api, LIST_SEP, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

const discoverQuery = (song: SongStatic) => ({
  isrc: song.track.isrc!,
  names: song.artists.map((a) => a.name).join(LIST_SEP),
});

/**
 * „Neu für dich“ als Quelle: verwandte Künstler (Deezer), die du noch nicht hörst oder denen du nicht folgst.
 * Optional – ohne ISRC oder bei Fehlern bleibt die Karte weg, die Kurzdiagnose nennt den Grund.
 */
export const discoverSource: SourceDef<ResponseOf<typeof api.freshArtists>> = {
  status: "discover",
  label: "Neu für dich",
  needed: (song) => !!song.track.isrc && !song.discover,
  load: (song, signal) => callApi(api.freshArtists, { source: "entdecken", query: discoverQuery(song), init: { signal } }),
  apply: ({ artists }) =>
    artists.length
      ? { state: "ok", provider: "deezer", detail: artists.map((a) => a.name).join(", "), patch: { discover: artists } }
      : { state: "missing", provider: "deezer", patch: { discover: [] } },
};

/** Lädt zu jedem neuen Song verwandte Künstler, die du noch nicht kennst. */
export function useDiscoverLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, discoverSource) : undefined), [enabled]);
}
