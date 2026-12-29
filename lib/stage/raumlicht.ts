import type { LightFrame } from "@/lib/stage/typen";
import { BENGALO_FARBE } from "./fankurve";
import { mixHex } from "./time-of-day";

/** so hell leuchten die Lampen im Raum zu den Bengalos in der Menge */
const BENGALO_RAUM = 0.8;

/**
 * Lichtsignal für die Lampen im Raum (Pi-Bridge): wie das der Bühne, dazu der Schein des Wandbilds (lib/stage/bild-licht.ts) – Blitze lassen
 * alle Lampen kurz aufleuchten, Raketen in ihrer Farbe, bei Feuer flackern sie. Brennen
 * Bengalos in der Menge (lib/stage/fankurve.ts), wird der Raum rot.
 *
 * Nur dafür: Nebel, Laser und Menge lesen `signal` direkt und bekommen den Schein als echtes Licht. Alles steckt in Farbe, Helligkeit und
 * Puls, die jede Bridge kennt – auf dem Pi muss also nichts aktualisiert werden.
 */
export function raumSignal(lf: Pick<LightFrame, "signal" | "bild" | "bengalo">): LightFrame["signal"] {
  const { signal, bengalo: rot = 0 } = lf;
  // das Lauflicht zum großen Einsatz geht vor
  if (signal.chase >= 0) return signal;
  const bild = rot > 0 ? { farbe: BENGALO_FARBE, raum: { hell: BENGALO_RAUM * rot, grund: 1 } } : lf.bild;
  if (!bild) return signal;
  // grobe Stufen: jede Änderung ist ein Befehl je Lampe, und Govee-Lampen verkraften nur wenige je Sekunde
  const hell = Math.ceil(bild.raum.hell * 8) / 8;
  // Farbe nur halb oder ganz, das Abklingen trägt schon die Helligkeit
  const u = Math.round(Math.min(1, 1.4 * hell) * 2) / 2;
  const zu = (farbe: string) => (u > 0 ? mixHex(farbe, bild.farbe, u) : farbe);
  return {
    ...signal,
    base: zu(signal.base),
    accent: zu(signal.accent),
    brightness: Math.max(signal.brightness * bild.raum.grund, hell),
    pulse: Math.max(signal.pulse, hell),
  };
}
