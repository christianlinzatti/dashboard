"use client";

import { useEffect } from "react";
import { songContext } from "@/lib/song-context/store";
import { settings, SETTINGS_KEY } from "@/lib/settings";
import { installTelemetry, report } from "@/lib/live/telemetry";
import { perf } from "@/lib/stage/perf";
import { perfMessage } from "@/lib/live/perf-samples";
import { stageInfo } from "@/lib/stage/stage-info";
import { markFrame } from "@/lib/live/frame-clock";
import { useSettingsSync } from "../settings/useSettingsSync";
import { useEveningTracker } from "../live/useEveningTracker";
import { useNeueVersion } from "../live/useNeueVersion";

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
            { fps: avg, minFps: Math.min(...seen), quality, theme },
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
    const loop = () => {
      const s = songContext.getState();
      markFrame();
      if (!s.frozen) s.tick(performance.now());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Spannungsbogen des Abends aufzeichnen (Zugabe, Höhepunkt …) – unabhängig von der 3D-Bühne
  useEveningTracker();
}
