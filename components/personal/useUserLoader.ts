"use client";

import { useEffect } from "react";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { api, LIST_SEP, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { kontoFuerSong, listenbrainzKonto, mitListenbrainz } from "@/lib/personal/listenbrainz-konto";
import { settings, useSettings } from "@/lib/settings";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

const personalQuery = (song: SongStatic) => ({
  trackId: song.track.spotifyId,
  title: song.track.title,
  ids: song.artists.map((a) => a.spotifyId).join(LIST_SEP),
  names: song.artists.map((a) => a.name).join(LIST_SEP),
});

/** Likes, Follows und Hörstatistik als Quelle (optional: bei Fehlern bleibt es weg, die Kurzdiagnose nennt den Grund) */
const userSource: SourceDef<ResponseOf<typeof api.personal>> = {
  status: "user",
  label: "Persönliches",
  needed: (song) => !song.user,
  load: async (song, signal) => {
    const [r, konto] = await Promise.all([
      callApi(api.personal, { source: "persoenlich", query: personalQuery(song), init: { signal } }),
      kontoFuerSong(settings.getState().listenbrainz),
    ]);
    if (!r.ok) return r;
    const artists = song.artists.map((a) => ({ id: a.spotifyId, name: a.name }));
    return { ...r, data: { user: mitListenbrainz(r.data.user, { title: song.track.title, artists }, konto) } };
  },
  apply: ({ user }) => ({ state: "ok", patch: { user } }),
};

/** Lädt Likes, Follows und Hörstatistik zu jedem neuen Song (Hörzahlen auch aus deinem ListenBrainz-Konto). */
export function useUserLoader(enabled: boolean) {
  const name = useSettings((s) => s.listenbrainz);
  // auf Vorrat holen: die Statistik ist groß, der erste Song soll nicht darauf warten
  useEffect(() => {
    if (enabled && name) void listenbrainzKonto(name);
  }, [enabled, name]);
  useEffect(() => (enabled ? startSourceLoader(songContext, userSource) : undefined), [enabled]);
}
