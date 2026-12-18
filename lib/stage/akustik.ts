import { easeInOut } from "@/lib/dance/formations";
import type { Choreography } from "@/lib/dance/plan";
import type { EveningPhase } from "@/lib/show/evening";
import type { CrowdFrame } from "./crowd";
import type { LightFrame } from "./lights";
import { blocksOf } from "./show-arc";
import type { RunwayPlan } from "./staging";

/**
 * Akustik-Moment auf der B-Bühne: bei einer Ballade geht der Sänger im ersten ruhigen Teil nach dem ersten Refrain
 * (zweite Strophe, Bridge oder Outro) über den Laufsteg auf die kleine Bühne mitten im Publikum und singt dort – nur ein
 * warmer Spot von oben auf ihn, die Bühne hinter ihm fast dunkel. Die Menge rückt zusammen: Handys und Feuerzeuge
 * hoch, alle wiegen sich; die Tänzer auf der Hauptbühne halten inne und schauen zu.
 *
 * Nur auf Bühnen mit Laufsteg (`RUNWAY_THEMES`) und nicht im Opener (der Abend beginnt laut – und alle Demos bleiben
 * unverändert). Gang hin und zurück wie beim Laufsteg im Finale (lib/stage/staging.ts).
 */

/** so lang muss der ruhige Teil mindestens sein: zwei Takte hin, vier draußen, zwei zurück */
export const AKUSTIK_MIN_BARS = 8;
/** so lange bleibt der Sänger höchstens draußen (lange Outros) */
export const AKUSTIK_MAX_BARS = 16;
/** so dunkel bleibt das Bild ringsum (HTML-Schleier) – der Spot leuchtet selbst und kommt dagegen an */
export const AKUSTIK_VEIL = 0.35;

const CALM = ["verse", "bridge", "outro"] as const;

/** nicht im Opener; ohne bekannte Phase (Live ohne Abend) auch nicht */
export const akustikFor = (phase: EveningPhase | null | undefined) => !!phase && phase !== "auftakt";

/** Gang auf die B-Bühne: Beginn des ruhigen Teils bis höchstens 16 Takte später (bzw. bis zu seinem Ende) */
export function planAkustik(c: Choreography, walkBars: number, exitStartMs: number): RunwayPlan | null {
  const blocks = blocksOf(c);
  const firstChorus = blocks.find((b) => b.section === "chorus");
  if (!firstChorus) return null;
  const b = blocks.find(
    (x) =>
      x.startMs >= firstChorus.endMs &&
      (CALM as readonly string[]).includes(x.section) &&
      x.endMs - x.startMs >= AKUSTIK_MIN_BARS * c.barMs - 1e-6,
  );
  if (!b) return null;
  const walk = walkBars * c.barMs;
  const backEndMs = Math.min(b.endMs, b.startMs + AKUSTIK_MAX_BARS * c.barMs, exitStartMs);
  const outEndMs = b.startMs + walk;
  const backStartMs = backEndMs - walk;
  if (backStartMs - outEndMs < (AKUSTIK_MIN_BARS - 2 * walkBars) * c.barMs - 1e-6) return null;
  return { outStartMs: b.startMs, outEndMs, backStartMs, backEndMs };
}

/**
 * Wie weit der Akustik-Moment gerade wirkt (0..1): über den Gang hinaus wird es ruhiger, solange der Sänger draußen
 * steht voll, auf dem Rückweg wieder lauter
 */
export function akustikAt(c: Pick<Choreography, "staging">, t: number): number {
  const a = c.staging?.akustik;
  if (!a || t < a.outStartMs || t >= a.backEndMs) return 0;
  if (t < a.outEndMs) return easeInOut((t - a.outStartMs) / (a.outEndMs - a.outStartMs));
  if (t < a.backStartMs) return 1;
  return 1 - easeInOut((t - a.backStartMs) / (a.backEndMs - a.backStartMs));
}

/** Licht: Strahler, Laser und Blitze aus, die Wand glimmt nur noch; der Spot auf der B-Bühne (`akustikSpot`) an */
export function akustikLights(lf: LightFrame, a: number): LightFrame {
  if (a <= 0) return lf;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: h.intensity * (1 - a) })),
    lasers: a >= 0.5 ? { ...lf.lasers, on: false, intensity: 0, figure: null, title: null } : lf.lasers,
    strobe: lf.strobe * (1 - a),
    blinders: lf.blinders * (1 - a),
    wall: { ...lf.wall, level: lf.wall.level * (1 - 0.85 * a) },
    blackout: Math.max(lf.blackout, AKUSTIK_VEIL * a),
    signal: { ...lf.signal, brightness: lf.signal.brightness * (1 - 0.7 * a), chase: a >= 0.5 ? -1 : lf.signal.chase },
    akustikSpot: a,
  };
}

/** Menge: Handys (bei Balladen Feuerzeuge) hoch, wiegen, kein Springen, Klatschen oder Crowdsurfen (Ziel zum Mischen) */
export const akustikCrowd = (f: CrowdFrame): CrowdFrame => ({
  ...f,
  hands: 0.15,
  jump: 0,
  phones: 0.85,
  sway: 1,
  mosh: 0,
  clap: 0,
  wave: 0,
  circle: 0,
  balls: 0,
  surf: 0,
});
