"use client";

import { useEffect } from "react";
import { displayPower } from "@/lib/live/display-power";
import { gemurmelAb, gemurmelPegel, starteGemurmel, type Gemurmel } from "@/lib/live/gemurmel";
import { settings } from "@/lib/settings";
import { pauseStore } from "@/lib/show/pause";
import { songContext } from "@/lib/song-context/store";
import { setlistStore } from "@/lib/stage/setlist";
import { umbauMenge } from "@/lib/stage/umbaupause";
import { APPLAUSE } from "@/lib/stage/crowd";
import { roomFor, volumeFor } from "./useCrowdSound";

const TICK_MS = 250;

/**
 * Der Saal plaudert leise, solange die Musik steht (lib/live/gemurmel.ts): nur mit „Publikumsgeräusche“, nur live und
 * nur bei eingeschaltetem Bildschirm. Kommt die Musik zurück, verstummt er sofort.
 */
export function useGemurmel(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let klang: Gemurmel | null = null;
    const still = () => {
      klang?.stopp();
      klang = null;
    };
    const pruefe = () => {
      const { seit, aktiv } = pauseStore.getState();
      const { song, live } = songContext.getState();
      if (seit === null || !aktiv || !song || !settings.getState().crowdSound || !displayPower.getState().on) return still();
      const ms = performance.now() - seit;
      const mine = setlistStore.getState().played.findLast((p) => p.trackKey === song.trackKey);
      const ab = gemurmelAb({ micActive: live.micActive, finished: !!mine?.finished });
      // die Menge auf der Bühne macht eine La-Ola oder klatscht: dann wird es auch lauter
      const menge = umbauMenge(ms, APPLAUSE);
      const pegel = gemurmelPegel(ms, ab, Math.max(menge.wave, menge.clap));
      if (pegel <= 0) return still();
      klang ??= starteGemurmel({ volume: volumeFor(song.trackKey), room: roomFor(song.trackKey) });
      klang?.pegel(pegel);
    };
    const timer = setInterval(pruefe, TICK_MS);
    const off = pauseStore.subscribe(pruefe);
    return () => {
      clearInterval(timer);
      off();
      still();
    };
  }, [enabled]);
}
