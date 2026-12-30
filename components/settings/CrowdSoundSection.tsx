"use client";

import { useEffect, useRef, useState } from "react";
import { playApplause } from "@/lib/live/crowd-sound";
import { type Gemurmel, starteGemurmel } from "@/lib/live/gemurmel";
import { probeMitruf } from "@/lib/live/mitruf-ton";
import { settings, useSettings } from "@/lib/settings";
import { Karte } from "../ui/bausteine";
import { knopf, wahl } from "../ui/stil";

/** so lange klingt das Gemurmel beim Probehören */
const PROBE_MS = 8000;

/** Publikumsgeräusche: Applaus am Songende und Zugabe-Klatschen, Gemurmel in der Pause aus dem Browser (im Konto gespeichert) */
export function CrowdSoundSection() {
  // Geräte-Einstellungen erst laden – sonst würde „An“ die übrigen (Qualität, Strobo …) mit Standardwerten überschreiben
  useEffect(() => settings.getState().hydrate(), []);
  const on = useSettings((s) => s.crowdSound);
  const set = useSettings((s) => s.set);
  // Probehören: der Saal plaudert ein paar Sekunden
  const klang = useRef<Gemurmel | null>(null);
  const [plaudert, setPlaudert] = useState(false);
  useEffect(() => {
    if (!plaudert) return;
    klang.current = starteGemurmel();
    klang.current?.pegel(1);
    const ende = setTimeout(() => setPlaudert(false), PROBE_MS);
    return () => {
      clearTimeout(ende);
      klang.current?.stopp();
    };
  }, [plaudert]);
  return (
    <Karte id="publikum" titel="Publikumsgeräusche" testId="crowd-sound-settings">
      <p className="text-white/70">
        Leiser Applaus mit Jubel und Pfiffen, wenn die Band sich am Songende verbeugt, und rhythmisches Klatschen vor einer Zugabe
        – direkt aus dem Browser, Spotify bleibt unverändert. Mit Mikrofon hört die Menge nach dem Song auf euren Applaus:
        Klatscht ihr, jubelt sie mit; klatscht ihr laut weiter, ruft sie „Zugabe!“, und der nächste Song wird die Zugabe. Haltet
        ihr die Musik an, plaudert der Saal ein paar Minuten leise, bis sie weitergeht. Bei Rap und Deutschrock antwortet die
        Menge auch während des Songs und singt mit, „Hey! Hey!“ ruft sie nur mit Mikrofon; bei Techno jubelt sie zum Drop.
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
          ▶ Applaus
        </button>
        <button type="button" className={knopf()} onClick={() => probeMitruf()} data-testid="mitruf-probe">
          ▶ Menge ruft
        </button>
        <button type="button" className={knopf()} onClick={() => setPlaudert((p) => !p)} data-testid="gemurmel-probe">
          {plaudert ? "■ Stopp" : "▶ Pause im Saal"}
        </button>
      </div>
      <p className="text-sm text-white/50">Gilt auf allen Geräten (im Konto gespeichert).</p>
    </Karte>
  );
}
