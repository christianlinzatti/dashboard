"use client";

import { useEffect } from "react";
import { wunschStore } from "@/lib/live/wuensche";
import { songContext } from "@/lib/song-context/store";

/** Wunschliste des Abends (lib/live/wuensche.ts): nach einem Neustart laden, und beginnt ein gewünschter Song, abhaken */
export function useWunschliste(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    wunschStore.getState().hydrate();
    const pruefen = () => {
      const { song } = songContext.getState();
      if (song) wunschStore.getState().gestartet(song);
    };
    pruefen();
    return songContext.events.on("trackChanged", pruefen);
  }, [enabled]);
}
