"use client";

import { useEffect } from "react";
import { darfNeuLaden, darfSofortNeuLaden, letzterVersuch, merkeVersuch, neueVersion } from "@/lib/live/neue-version";
import { gespraechLaeuft } from "@/lib/gespraech/store";
import { screenStore } from "@/lib/live/screen";
import { songContext } from "@/lib/song-context/store";

/** neue Fassung auf dem Server, gemeldet von den Antworten auf /api/now-playing */
let neu: string | null = null;
export const pruefeVersion = (res: Pick<Response, "headers">) => void (neu = neueVersion(res.headers));

const PRUEFEN_MS = 30_000;

function sitzung(): Storage | null {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
}

/** Ein Programmteil der alten Fassung fehlt (components/live/nachladbar.tsx): gibt es eine neue, sofort neu laden */
export function ladeNeuWennVeraltet() {
  const now = Date.now();
  const stand = { neu, bildschirmAus: screenStore.getState().manualOff };
  if (!neu || !darfSofortNeuLaden(stand, letzterVersuch(sitzung()), now)) return;
  if (merkeVersuch(sitzung(), neu, now)) location.reload();
}

/** Lädt die Seite in einer langen Pause neu, wenn eine neue Fassung veröffentlicht ist (lib/live/neue-version.ts). */
export function useNeueVersion(live: boolean) {
  useEffect(() => {
    if (!live) return;
    let ruhigSeit = Date.now();
    const beruehrt = () => void (ruhigSeit = Date.now());
    window.addEventListener("pointerdown", beruehrt);
    window.addEventListener("keydown", beruehrt);
    const id = setInterval(() => {
      const { song, playback } = songContext.getState();
      if ((song && playback.isPlaying) || gespraechLaeuft()) beruehrt();
      const stand = {
        neu,
        ruhigSeit,
        vollbild: !!document.fullscreenElement,
        bildschirmAus: screenStore.getState().manualOff,
      };
      const now = Date.now();
      if (!neu || !darfNeuLaden(stand, letzterVersuch(sitzung()), now)) return;
      if (merkeVersuch(sitzung(), neu, now)) location.reload();
    }, PRUEFEN_MS);
    return () => {
      window.removeEventListener("pointerdown", beruehrt);
      window.removeEventListener("keydown", beruehrt);
      clearInterval(id);
    };
  }, [live]);
}
