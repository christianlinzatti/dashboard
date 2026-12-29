import type { LightFrame } from "@/lib/stage/typen";
import { mixHex } from "./time-of-day";

/**
 * Lichtsignal für die Lampen im Raum (Pi-Bridge): wie das der Bühne, dazu der Schein des Wandbilds (lib/stage/bild-licht.ts) – Blitze lassen
 * alle Lampen kurz aufleuchten, Raketen in ihrer Farbe, bei Feuer flackern sie.
 *
 * Nur dafür: Nebel, Laser und Menge lesen `signal` direkt und bekommen den Schein als echtes Licht. Alles steckt in Farbe, Helligkeit und
 * Puls, die jede Bridge kennt – auf dem Pi muss also nichts aktualisiert werden.
 */
export function raumSignal({ signal, bild }: Pick<LightFrame, "signal" | "bild">): LightFrame["signal"] {
  // das Lauflicht zum großen Einsatz geht vor
  if (!bild || signal.chase >= 0) return signal;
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
