"use client";

import { useEffect } from "react";
import { loadMixamo } from "@/lib/dance/mixamo-loader";
import { forcedPause, PAUSE_AB_MS, pauseStore } from "@/lib/show/pause";
import { songContext } from "@/lib/song-context/store";
import { UMBAU_CLIPS } from "@/lib/stage/umbaupause";

/**
 * Merkt sich, seit wann die Musik steht (lib/show/pause.ts). Nur live – Demos zeigen die Pause mit `?pause=<ms>`.
 * Die Bewegungen der Pause (Reden, Winken, Trinken …) lädt sie erst jetzt: sie gehören zu keinem Song.
 */
export function usePause(live: boolean) {
  useEffect(() => {
    const store = pauseStore.getState();
    const fest = forcedPause();
    if (!live) {
      if (fest === null) return;
      store.beginnt(performance.now() - fest);
      if (fest >= PAUSE_AB_MS) store.laeuft();
      return () => store.vorbei();
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pruefe = () => {
      const { song, playback, frozen } = songContext.getState();
      const steht = !!song && !frozen && !playback.isPlaying;
      if (steht === (pauseStore.getState().seit !== null)) return;
      clearTimeout(timer);
      if (!steht) return store.vorbei();
      store.beginnt(performance.now());
      timer = setTimeout(() => {
        store.laeuft();
        void loadMixamo(UMBAU_CLIPS);
      }, PAUSE_AB_MS);
    };
    pruefe();
    const off = songContext.subscribe(pruefe);
    return () => {
      off();
      clearTimeout(timer);
      store.vorbei();
    };
  }, [live]);
}
