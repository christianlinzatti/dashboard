"use client";

import { useEffect } from "react";
import { songContext } from "@/lib/song-context/store";
import { settings, SETTINGS_KEY } from "@/lib/settings";
import { installTelemetry, report } from "@/lib/live/telemetry";
import { perf } from "@/lib/stage/perf";
import { perfMessage } from "@/lib/live/perf-samples";
import { stageInfo } from "@/lib/stage/stage-info";
import { beobachteHaenger, haenger, type Lage } from "@/lib/stage/haenger";
import { markFrame } from "@/lib/live/frame-clock";
import { useSettingsSync } from "../settings/useSettingsSync";
import { useEveningTracker } from "../live/useEveningTracker";
import { useNeueVersion } from "../live/useNeueVersion";

/** Wo im Song und auf welcher Bühne – null, solange keine Musik läuft (Hänger zählen nur dann) */
function lageJetzt(): Lage | null {
  const { song, playback, positionMs, derived, frozen } = songContext.getState();
  if (!song || frozen || !playback.isPlaying) return null;
  return {
    trackKey: song.trackKey,
    titel: song.track.title,
    positionMs,
    abschnitt: derived.section,
    buehne: stageInfo.getState().current?.id ?? "",
    stufe: perf.getState().quality ?? "",
  };
}

/**
 * Laufzeit-Container des Kiosks: Frame-Schleife (Songzeit), Geräte-Einstellungen, Fehler- und Leistungsproben an den
 * Server, neue Fassungen und der Spannungsbogen des Abends. Unabhängig davon, ob gerade eine Bühne zu sehen ist.
 */
export function useKioskRuntime(live: boolean) {
  // Fehler und Leistungsproben an den Server melden (nur Live-Betrieb, nicht in Demos/Tests)
  useEffect(() => {
    if (!live) return;
    const uninstall = installTelemetry();
    // alle 2 s gemessene Bildraten sammeln (nur während Musik läuft): Mittel und schlechtester Wert je 5 Minuten
    let seen: number[] = [];
    const unsubscribe = perf.subscribe(({ fps }) => {
      if (fps !== null && songContext.getState().playback.isPlaying) seen.push(fps);
    });
    const sample = setInterval(() => {
      const { quality, resolution } = perf.getState();
      if (seen.length && quality) {
        const avg = Math.round(seen.reduce((s, x) => s + x, 0) / seen.length);
        const theme = stageInfo.getState().current?.id ?? "?";
        report(
          "info",
          "leistung",
          perfMessage(
            { fps: avg, minFps: Math.min(...seen), quality, theme, ...haenger.probe() },
            // Fenstergröße, Pixeldichte des Geräts und – falls gesenkt – die Auflösung der Bühne
            `${window.innerWidth}×${window.innerHeight} @${Math.round(window.devicePixelRatio * 100) / 100}x${
              (resolution ?? 100) < 100 ? `, Auflösung ${resolution} %` : ""
            }`,
          ),
        );
      }
      seen = [];
    }, 5 * 60_000);
    return () => {
      uninstall();
      unsubscribe();
      clearInterval(sample);
    };
  }, [live]);

  // Geräte-Einstellungen (Qualität, Strobe) einmalig aus dem Browser laden, danach mit dem Konto abgleichen
  // (nicht in Demos: Screenshots und Tests bleiben reproduzierbar)
  // … und wenn ein anderes Fenster dieses Browsers sie ändert (Vorschau in den Einstellungen)
  useEffect(() => {
    settings.getState().hydrate();
    const onStorage = (e: StorageEvent) => {
      if (e.key === SETTINGS_KEY) settings.getState().hydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useSettingsSync(live);
  // neue Fassung veröffentlicht: in der nächsten langen Pause neu laden
  useNeueVersion(live);

  // Frame-Schleife: Songzeit und abgeleitete Werte aktualisieren
  useEffect(() => {
    let raf = 0;
    const beobachtet = beobachteHaenger();
    const loop = () => {
      const von = performance.now();
      const s = songContext.getState();
      haenger.bild(von, lageJetzt());
      markFrame();
      if (!s.frozen) s.tick(performance.now());
      raf = requestAnimationFrame(loop);
      // erst nach dem, was React wegen der neuen Songzeit sofort neu zeichnet
      queueMicrotask(() => haenger.oberflaeche(von, performance.now()));
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      beobachtet();
    };
  }, []);

  // Spannungsbogen des Abends aufzeichnen (Zugabe, Höhepunkt …) – unabhängig von der 3D-Bühne
  useEveningTracker();
}
