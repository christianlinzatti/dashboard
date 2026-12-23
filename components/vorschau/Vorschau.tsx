"use client";

import { useEffect, useState } from "react";
import { settings, useSettings } from "@/lib/settings";
import { songContext } from "@/lib/song-context/store";
import {
  faktFuer,
  VORSCHAU_BEREIT,
  VORSCHAU_DEMO,
  VORSCHAU_MOMENTE,
  vorschauSong,
  vorschauStandSchema,
  type VorschauStand,
} from "@/lib/vorschau";
import { Dashboard } from "../Dashboard";

const START: VorschauStand = { vorschau: "stand", moment: "refrain", stil: "gemischt", nr: 0 };

/** Bühne im Rahmen der Einstellungen: die Demo mit den Einstellungen dieses Geräts, eine Stelle in der Schleife */
export function Vorschau() {
  const [stand, setStand] = useState(START);
  const canvas = useSettings((s) => s.canvas);

  useEffect(() => {
    const hoeren = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      const d = vorschauStandSchema.safeParse(e.data);
      if (d.success) setStand(d.data);
    };
    window.addEventListener("message", hoeren);
    if (window.parent !== window) window.parent.postMessage(VORSCHAU_BEREIT, location.origin);
    return () => window.removeEventListener("message", hoeren);
  }, []);

  // läuft nach dem Laden der Demo (useDemoSong im Dashboard), auch wenn der Avatar-Stil den Song neu setzt
  const { moment, fakt, nr, stil } = stand;
  useEffect(() => {
    const { von, bis } = VORSCHAU_MOMENTE[moment];
    let runde = 0;
    const start = () => {
      const s = songContext.getState();
      if (!s.song) return;
      s.mergeSong(vorschauSong(s.song, faktFuer(settings.getState().ticker, fakt, runde++)));
      s.setPlayback({ isPlaying: true, positionMs: von, updatedAt: performance.now() });
      s.tick(performance.now());
    };
    start();
    const id = setInterval(() => {
      const { positionMs } = songContext.getState();
      if (positionMs >= bis || positionMs < von) start();
    }, 250);
    return () => clearInterval(id);
  }, [moment, fakt, nr, stil]);

  return (
    <Dashboard
      demo={VORSCHAU_DEMO}
      debug={false}
      avatarStyle={stil === "chibi" ? "chibi" : undefined}
      // Demos haben kein Spotify Canvas: ein Beispielbild zeigt, wo es zu sehen wäre
      canvasDemo={canvas === "aus" ? undefined : "/demo/canvas.svg"}
      canvasDemoOnStage={canvas === "buehne"}
    />
  );
}
