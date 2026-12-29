import type { SectionKind } from "@/lib/song-context/basis";
import type { CrowdFrame } from "./typen";

/**
 * Publikum mit eigener Art statt der des Pop: Rap und Techno. Aus dem, was die Menge in diesem Teil sonst täte (auch auf Anweisung der
 * Regie), wird ihre Fassung davon.
 */
type Teil = { section: SectionKind; energy: number };

const laut = (p: Teil) => p.section === "chorus" || p.energy >= 3;

/**
 * Rap: schon in der Strophe wippen alle in den Knien, und ein Arm geht im Takt auf und ab; im Refrain wird gesprungen, bei voller
 * Energie gemosht. Ruhige Teile bleiben ein Lichtermeer.
 */
export function rapMenge(f: CrowdFrame, p: Teil): CrowdFrame {
  if (f.phones > 0.5) return f;
  const voll = laut(p);
  return {
    ...f,
    hands: Math.max(f.hands, voll ? 0.9 : p.energy >= 2 ? 0.6 : 0.35),
    jump: Math.max(f.jump, voll ? (p.energy >= 3 ? 1 : 0.8) : p.energy >= 2 ? 0.55 : 0.4),
    mosh: Math.max(f.mosh, p.energy >= 3 ? 0.7 : 0),
    phones: Math.min(f.phones, 0.15),
    sway: Math.min(f.sway, 0.2),
    clap: 0,
    wave: 0,
    balls: 0,
  };
}

/**
 * Techno: die Menge stampft durch, jeder für sich, kaum ein Handy, dunkle Armbänder; je lauter, desto mehr Hände in der Luft. Im Breakdown steht sie und
 * wiegt sich im Dunkeln. Gesprungen wird erst beim Drop (crowdAt).
 */
export function technoMenge(f: CrowdFrame, p: Teil): CrowdFrame {
  const eigen = { ...f, bands: f.bands * 0.35, bandMode: 1 as const, lighter: 0, clap: 0, wave: 0, mosh: 0, balls: 0, surf: 0 };
  if (f.phones > 0.5 || p.energy <= 0) return { ...eigen, hands: 0.12, jump: 0, phones: 0.12, sway: 0.8 };
  return {
    ...eigen,
    hands: laut(p) ? 0.8 : p.energy >= 2 ? 0.4 : 0.18,
    jump: laut(p) ? 0.8 : p.energy >= 2 ? 0.6 : 0.45,
    phones: 0.04,
    sway: 0.1,
  };
}
