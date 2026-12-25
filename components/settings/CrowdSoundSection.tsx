"use client";

import { useEffect } from "react";
import { playApplause } from "@/lib/live/crowd-sound";
import { settings, useSettings } from "@/lib/settings";
import { Karte } from "../ui/bausteine";
import { knopf, wahl } from "../ui/stil";

/** Publikumsgeräusche: Applaus am Songende und Zugabe-Klatschen aus dem Browser (im Konto gespeichert) */
export function CrowdSoundSection() {
  // Geräte-Einstellungen erst laden – sonst würde „An“ die übrigen (Qualität, Strobo …) mit Standardwerten überschreiben
  useEffect(() => settings.getState().hydrate(), []);
  const on = useSettings((s) => s.crowdSound);
  const set = useSettings((s) => s.set);
  return (
    <Karte id="publikum" titel="Publikumsgeräusche" testId="crowd-sound-settings">
      <p className="text-white/70">
        Leiser Applaus mit Jubel und Pfiffen, wenn die Band sich am Songende verbeugt, und rhythmisches Klatschen vor einer Zugabe
        – direkt aus dem Browser, Spotify bleibt unverändert. Mit Mikrofon hört die Menge nach dem Song auf euren Applaus:
        Klatscht ihr, jubelt sie mit; klatscht ihr laut weiter, ruft sie „Zugabe!“, und der nächste Song wird die Zugabe.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={wahl(on)}
          aria-pressed={on}
          onClick={() => set({ crowdSound: true })}
          data-testid="crowd-sound-on"
        >
          An
        </button>
        <button type="button" className={wahl(!on)} aria-pressed={!on} onClick={() => set({ crowdSound: false })}>
          Aus
        </button>
        <button type="button" className={knopf()} onClick={() => playApplause(4)}>
          ▶ Probehören
        </button>
      </div>
      <p className="text-sm text-white/50">Gilt auf allen Geräten (im Konto gespeichert).</p>
    </Karte>
  );
}
