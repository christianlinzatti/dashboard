"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useStore } from "zustand";
import { displayPower } from "@/lib/live/display-power";
import { forcedSoundcheck, SOUNDCHECK_AUS_MS, soundcheckStore } from "@/lib/show/soundcheck";
import { ErrorBoundary } from "../ErrorBoundary";
import { nachladbar } from "../live/nachladbar";
import { LeereHalle } from "./LeereHalle";

export const Soundcheck = nachladbar("Soundcheck", () => import("../soundcheck/Soundcheck").then((m) => m.default));

const nie = () => () => undefined;
const RUHIGE_BEWEGUNG = "(prefers-reduced-motion: reduce)";
const wenigerBewegung = (melde: () => void) => {
  const m = window.matchMedia(RUHIGE_BEWEGUNG);
  m.addEventListener("change", melde);
  return () => m.removeEventListener("change", melde);
};

/**
 * Hintergrund des Startbildschirms: die leere Halle – kurz nach der Musik oder einer Berührung in 3D mit Soundcheck
 * (lib/show/soundcheck.ts), sonst die Fassung ohne 3D. `erlaubt`: Spotify ist verbunden, es rollt kein Abspann;
 * `ruhig`: abgedunkelt, alles steht still.
 */
export function SoundcheckHalle({ erlaubt, ruhig }: { erlaubt: boolean; ruhig: boolean }) {
  const fest = useSyncExternalStore(nie, forcedSoundcheck, () => null);
  const ohneBewegung = useSyncExternalStore(
    wenigerBewegung,
    () => window.matchMedia(RUHIGE_BEWEGUNG).matches,
    () => true,
  );
  const seit = useStore(soundcheckStore, (s) => s.seit);
  const bis = useStore(soundcheckStore, (s) => s.bis);
  const bildschirmAn = useStore(displayPower, (s) => s.on);
  const laeuft = seit !== null && erlaubt && !ruhig && !ohneBewegung && bildschirmAn;
  const an = fest !== null || laeuft;
  // erst einblenden, wenn das erste Bild steht – bis dahin (und ohne WebGL) bleibt die einfache Halle zu sehen; mit der
  // Szene geht `bereit` wieder auf false
  const [bereit, setBereit] = useState(false);
  const [endet, setEndet] = useState(false);
  useEffect(() => {
    if (!an || fest !== null) return;
    const rest = Math.max(0, bis - performance.now());
    const aus = setTimeout(() => setEndet(true), rest);
    const weg = setTimeout(() => soundcheckStore.getState().vorbei(), rest + SOUNDCHECK_AUS_MS);
    return () => {
      clearTimeout(aus);
      clearTimeout(weg);
      // noch beim Ausblenden getippt: es geht weiter
      setEndet(false);
    };
  }, [an, bis, fest]);
  const sichtbar = an && bereit && !endet;
  return (
    <>
      <LeereHalle ruhig={ruhig || sichtbar} />
      {an && (
        <div
          className="pointer-events-none absolute -inset-[4vmin] -z-10 overflow-hidden transition-opacity"
          style={{ opacity: sichtbar ? 1 : 0, transitionDuration: `${fest !== null ? 0 : SOUNDCHECK_AUS_MS}ms` }}
          aria-hidden
          data-testid="soundcheck"
          data-sichtbar={sichtbar}
        >
          <ErrorBoundary label="Soundcheck" fallback={null} onError={() => setBereit(false)}>
            <Soundcheck seit={seit ?? 0} fest={fest} onBereit={setBereit} />
          </ErrorBoundary>
          {/* Schleier hinter dem Text in der Mitte */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgb(8_6_14/0.68)_0%,rgb(8_6_14/0.5)_35%,rgb(8_6_14/0)_75%)]" />
        </div>
      )}
    </>
  );
}

/**
 * Startet die Musik mitten im Soundcheck, geht das Saallicht aus: das Bild ist schlagartig dunkel und wird hell, sobald
 * die Bühne steht (`data-stage-ready`, app/globals.css) – spätestens nach acht Sekunden.
 */
export function SaallichtAus() {
  const dunkel = useStore(soundcheckStore, (s) => s.dunkel);
  if (!dunkel) return null;
  return (
    <div
      className="saallicht-aus pointer-events-none absolute inset-0 bg-black"
      aria-hidden
      data-testid="saallicht-aus"
      onAnimationEnd={() => soundcheckStore.getState().hell()}
    />
  );
}
