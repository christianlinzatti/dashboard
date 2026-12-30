"use client";

import { useEffect } from "react";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { api, LIST_SEP, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";
import { loadDiscoverMemory, noteCandidates, pickDiscover, saveDiscoverMemory } from "@/lib/discover/memory";
import { kontoFuerSong, nochNeu } from "@/lib/personal/listenbrainz-konto";
import { settings } from "@/lib/settings";

/** aus so vielen wählt das Gedächtnis die drei für die Karte: weiter hinten in der Liste klingt es weniger ähnlich */
const AUSWAHL = 6;
/** die Karte kommt erst am Songende: lieber auf deine Hörhistorie warten als jemanden zeigen, den du kennst */
const GEDULD_MS = 30_000;

const discoverQuery = (song: SongStatic) => ({
  isrc: song.track.isrc!,
  names: song.artists.map((a) => a.name).join(LIST_SEP),
});

/**
 * „Neu für dich“ als Quelle: verwandte Künstler (Deezer), die du noch nicht hörst (Spotify, ListenBrainz) und denen du nicht folgst.
 * Optional – ohne ISRC, bei Fehlern oder in den Einstellungen abgeschaltet bleibt die Karte weg.
 */
const discoverSource: SourceDef<ResponseOf<typeof api.freshArtists>> = {
  status: "discover",
  label: "Neu für dich",
  needed: (song) => settings.getState().discover && !!song.track.isrc && !song.discover,
  load: async (song, signal) => {
    const [r, konto] = await Promise.all([
      callApi(api.freshArtists, { source: "entdecken", query: discoverQuery(song), init: { signal } }),
      kontoFuerSong(settings.getState().listenbrainz, GEDULD_MS),
    ]);
    return r.ok ? { ...r, data: { artists: nochNeu(r.data.artists, konto, AUSWAHL) } } : r;
  },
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
