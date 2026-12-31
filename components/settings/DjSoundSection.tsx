"use client";

import { useEffect, useRef } from "react";
import type { Ausgang } from "@/lib/live/crowd-sound";
import { verstumme } from "@/lib/live/mitruf-ton";
import { probePult } from "@/lib/live/pult-ton";
import { raumklang } from "@/lib/live/raumklang";
import { settings, useSettings } from "@/lib/settings";
import { THEMES } from "@/lib/stage/themes";
import { Karte } from "../ui/bausteine";
import { knopf, wahl } from "../ui/stil";

/** Probehören dort, wo es im Konzert zu hören ist */
const PROBEN = [
  ["scratch", "Cut mit Scratch", "hinterhof"],
  ["stoecke", "Stockschläge", "zeche"],
  ["anstieg", "Vor dem Drop", "hinterhof"],
  ["wirbel", "Trommelwirbel", "zeche"],
  ["bremse", "Gebremste Platte", "lagerhalle"],
] as const;

/** DJ-Geräusche zwischen zwei Songs (lib/live/pult-ton.ts), im Konto gespeichert */
export function DjSoundSection() {
  useEffect(() => settings.getState().hydrate(), []);
  const on = useSettings((s) => s.djSound);
  const set = useSettings((s) => s.set);
  // ein zweiter Tipp löst den ersten ab
  const klingt = useRef<Ausgang[]>([]);
  return (
    <Karte id="dj-geraeusche" titel="DJ-Geräusche" testId="dj-sound-settings">
      <p className="text-white/70">
        Geht der Abend ohne Pause weiter, ist das auch zu hören: Im Deutschrap scratcht der DJ und zieht die Platte zurück, im
        Deutschrock schlägt der Schlagzeuger die Stöcke aneinander. Vor Techno steigt ein Rauschen oder ein Trommelwirbel an, und
        aus dem Techno heraus bremst die Platte. Leise über dem Song – Spotify selbst bleibt unverändert. Scratch und Stöcke
        brauchen das Mikrofon, damit sie im Takt liegen.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={wahl(on)}
          aria-pressed={on}
          onClick={() => set({ djSound: true })}
          data-testid="dj-sound-on"
        >
          An
        </button>
        <button type="button" className={wahl(!on)} aria-pressed={!on} onClick={() => set({ djSound: false })}>
          Aus
        </button>
        {PROBEN.map(([art, name, buehne]) => (
          <button
            key={art}
            type="button"
            className={knopf()}
            data-testid={`dj-probe-${art}`}
            onClick={() => {
              klingt.current.forEach(verstumme);
              klingt.current = probePult(art, raumklang(buehne, THEMES[buehne].crowd));
            }}
          >
            ▶ {name}
          </button>
        ))}
      </div>
      <p className="text-sm text-white/50">Gilt auf allen Geräten (im Konto gespeichert).</p>
    </Karte>
  );
}
