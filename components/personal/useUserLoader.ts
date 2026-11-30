"use client";

import { useEffect } from "react";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { fetchValidated } from "@/lib/net/validated";
import { userResponseSchema } from "@/lib/net/responses";

const SEP = "\u001f";

export function personalUrl(song: SongStatic) {
  return `/api/personal?${new URLSearchParams({
    trackId: song.track.spotifyId,
    title: song.track.title,
    ids: song.artists.map((a) => a.spotifyId).join(SEP),
    names: song.artists.map((a) => a.name).join(SEP),
  })}`;
}

/** Lädt Likes, Follows und Hörstatistik zu jedem neuen Song. */
export function useUserLoader(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let ctrl: AbortController | undefined;
    const unsub = songContext.subscribe(
      (s) => s.song?.trackKey,
      async (key) => {
        const song = songContext.getState().song;
        if (!key || !song || song.user) return;
        ctrl?.abort();
        ctrl = new AbortController();
        // Persönliches ist optional: bei Fehlern bleibt es weg (die Kurzdiagnose nennt den Grund)
        const r = await fetchValidated(personalUrl(song), userResponseSchema, {
          source: "persoenlich",
          init: { signal: ctrl.signal },
        });
        if (songContext.getState().song?.trackKey !== key) return;
        if (r.ok) songContext.getState().mergeSong({ user: r.data.user, status: { user: { state: "ok" } } });
        else if (r.kind !== "abgebrochen")
          songContext.getState().mergeSong({ status: { user: { state: "error", detail: r.detail } } });
      },
      { fireImmediately: true },
    );
    return () => {
      unsub();
      ctrl?.abort();
    };
  }, [enabled]);
}
