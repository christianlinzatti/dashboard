"use client";

import { useEffect } from "react";
import { songContext } from "@/lib/song-context/store";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";

/** Booklet-Fotos des Albums (Cover Art Archive) für die ruhigen Teile auf der LED-Wand */
export const bookletSource: SourceDef<ResponseOf<typeof api.booklet>> = {
  status: "booklet",
  label: "Cover Art Archive",
  needed: (song) => !song.booklet && !!song.album.name,
  // erst nach den Band-Infos: beide fragen MusicBrainz, und dort zählt jede Anfrage je Sekunde
  ready: (song) => {
    const st = song.status.info?.state;
    return st === "ok" || st === "missing" || st === "error" ? true : 12_000;
  },
  trigger: (s) => s.song?.status.info?.state ?? "",
  load: (song, signal) =>
    callApi(api.booklet, {
      source: "booklet",
      query: { artist: song.artists[0]!.name, album: song.album.name },
      init: { signal },
    }),
  apply: ({ bilder }) =>
    bilder.length
      ? { state: "ok", provider: "coverartarchive", detail: `${bilder.length} Fotos`, patch: { booklet: bilder } }
      : { state: "missing", provider: "coverartarchive" },
  retryDelays: [45_000],
};

export function useBookletLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, bookletSource) : undefined), [enabled]);
}
