"use client";

import { useEffect } from "react";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { api, LIST_SEP, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";
import { loadDiscoverMemory, noteCandidates, pickDiscover, saveDiscoverMemory } from "@/lib/discover/memory";
import { settings } from "@/lib/settings";

const discoverQuery = (song: SongStatic) => ({
  isrc: song.track.isrc!,
  names: song.artists.map((a) => a.name).join(LIST_SEP),
});

/**
 * „Neu für dich“ als Quelle: verwandte Künstler (Deezer), die du noch nicht hörst oder denen du nicht folgst.
 * Optional – ohne ISRC, bei Fehlern oder in den Einstellungen abgeschaltet bleibt die Karte weg.
 */
export const discoverSource: SourceDef<ResponseOf<typeof api.freshArtists>> = {
  status: "discover",
  label: "Neu für dich",
  needed: (song) => settings.getState().discover && !!song.track.isrc && !song.discover,
  load: (song, signal) => callApi(api.freshArtists, { source: "entdecken", query: discoverQuery(song), init: { signal } }),
  apply: ({ artists }) => {
    if (!artists.length) return { state: "missing", provider: "deezer", patch: { discover: [] } };
    // drei aus bis zu sechs: Abwechslung über den Abend, öfter Verwandte zuerst
    const now = Date.now();
    const mem = loadDiscoverMemory();
    const chosen = pickDiscover(artists, mem, now);
    saveDiscoverMemory(
      noteCandidates(
        mem,
        artists.map((a) => a.name),
        now,
      ),
    );
    return { state: "ok", provider: "deezer", detail: chosen.map((a) => a.name).join(", "), patch: { discover: chosen } };
  },
};

/** Lädt zu jedem neuen Song verwandte Künstler, die du noch nicht kennst. */
export function useDiscoverLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, discoverSource) : undefined), [enabled]);
  // abgeschaltet: Karte, Ticker-Tipp und Alexa-Antwort des laufenden Songs sofort leeren
  useEffect(
    () =>
      settings.subscribe((s, prev) => {
        if (prev.discover && !s.discover && songContext.getState().song?.discover?.length)
          songContext.getState().mergeSong({ discover: [] });
      }),
    [],
  );
}
