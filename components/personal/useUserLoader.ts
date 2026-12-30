"use client";

import { useEffect } from "react";
import type { SongStatic, UserInfo } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { api, LIST_SEP, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { kontoFuerSong, listenbrainzKonto, mitListenbrainz, type Konto } from "@/lib/personal/listenbrainz-konto";
import { settings, useSettings } from "@/lib/settings";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

const personalQuery = (song: SongStatic) => ({
  trackId: song.track.spotifyId,
  title: song.track.title,
  ids: song.artists.map((a) => a.spotifyId).join(LIST_SEP),
  names: song.artists.map((a) => a.name).join(LIST_SEP),
});

const ergaenzt = (user: UserInfo, song: SongStatic, konto: Konto | null) =>
  mitListenbrainz(
    user,
    { title: song.track.title, artists: song.artists.map((a) => ({ id: a.spotifyId, name: a.name })) },
    konto,
  );

/** ListenBrainz war langsamer, als der Song warten wollte: Hörzahlen und Herz nachtragen, solange er noch läuft */
async function nachtragen(song: SongStatic, bisher: Konto | null) {
  const konto = await listenbrainzKonto(settings.getState().listenbrainz);
  const jetzt = songContext.getState().song;
  if (konto && konto !== bisher && jetzt?.user && jetzt.trackKey === song.trackKey)
    songContext.getState().mergeSong({ user: ergaenzt(jetzt.user, jetzt, konto) });
}

/** Likes, Follows und Hörstatistik als Quelle (optional: bei Fehlern bleibt es weg, die Kurzdiagnose nennt den Grund) */
const userSource: SourceDef<ResponseOf<typeof api.personal> & { konto: Konto | null }> = {
  status: "user",
  label: "Persönliches",
  needed: (song) => !song.user,
  load: async (song, signal) => {
    const [r, konto] = await Promise.all([
      callApi(api.personal, { source: "persoenlich", query: personalQuery(song), init: { signal } }),
      kontoFuerSong(settings.getState().listenbrainz),
    ]);
    return r.ok ? { ...r, data: { ...r.data, konto } } : r;
  },
  apply: ({ user, konto }, song) => {
    void nachtragen(song, konto);
    return { state: "ok", patch: { user: ergaenzt(user, song, konto) } };
  },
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
