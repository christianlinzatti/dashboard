import type { EveningPhase } from "@/lib/show/evening";
import type { SectionKind } from "@/lib/song-context/schema";
import type { CrowdFrame } from "./crowd";
import type { LightFrame } from "./lights";

/**
 * Leuchtanzug (seltener Moment): zum zweiten Refrain geht das Licht aus – nur noch die Tänzer leuchten als Neon-
 * Strichfiguren, wie Crews in LED-Anzügen. Sie tanzen ihre Refrain-Moves weiter; nach LEUCHT_BARS Takten kommt das Licht
 * mit einem Schlag zurück (Blitz der Strahler, Jubel). Die Linien zeichnet `NeonSuits` über dem Dunkel-Schleier aus den
 * echten Knochen der Figuren.
 *
 * Nur in Steigerung und Höhepunkt (der Opener und damit alle Demos bleiben unverändert), nur mit mindestens zwei
 * Refrains und wenn kein anderer Moment (Stromausfall, Kostümwechsel, Publikumsbad, Gast, Mitsingen) dort liegt.
 */
export type Leuchtanzug = { startMs: number; endMs: number };

const PHASES: readonly EveningPhase[] = ["steigerung", "hoehepunkt"];
/** so selten: Anteil der Songs in diesen Phasen (je Song fest) */
export const LEUCHT_CHANCE = 0.12;
/** so lange tanzen die Neon-Figuren im Dunkeln (Takte) */
export const LEUCHT_BARS = 4;
/** so dunkel wird das Bild (HTML-Schleier) – fast schwarz, die Neon-Linien liegen darüber */
export const LEUCHT_VEIL = 0.94;
/** Neonfarben der Anzüge, reihum je Figur */
export const NEON_COLORS = ["#39ff14", "#ff2bd6", "#00e5ff", "#ffe600", "#ff7a00", "#b026ff"] as const;

/** Linien einer Strichfigur: Knochen-Paare (Namen wie im Ziel-Skelett, lib/dance/retarget.ts) */
export const NEON_BONES: readonly (readonly [string, string])[] = [
  ["Hips", "Spine"],
  ["Spine", "Chest"],
  ["Chest", "Neck"],
  ["Neck", "Head"],
  ["Chest", "LeftArm"],
  ["LeftArm", "LeftForeArm"],
  ["LeftForeArm", "LeftHand"],
  ["Chest", "RightArm"],
  ["RightArm", "RightForeArm"],
  ["RightForeArm", "RightHand"],
  ["Hips", "LeftUpLeg"],
  ["LeftUpLeg", "LeftLeg"],
  ["LeftLeg", "LeftFoot"],
  ["Hips", "RightUpLeg"],
  ["RightUpLeg", "RightLeg"],
  ["RightLeg", "RightFoot"],
];

type PhraseLike = { section: SectionKind; startMs: number; endMs: number };
type Window = { startMs: number; endMs: number } | null | undefined;

/**
 * Leuchtanzug im Song: die ersten LEUCHT_BARS Takte des zweiten Refrains. `roll` 0..1 ist der Zufall des Songs (eigener
 * Strom); `force` (Demo) übergeht Phase und Zufall. Null, wenn es nicht passt.
 */
export function planLeuchtanzug(
  phrases: readonly PhraseLike[],
  barMs: number,
  { phase, roll, force, busy = [] }: { phase?: EveningPhase; roll: number; force?: boolean; busy?: readonly Window[] },
): Leuchtanzug | null {
  if (!force && (!phase || !PHASES.includes(phase) || roll >= LEUCHT_CHANCE)) return null;
  // Refrain-Läufe (aufeinanderfolgende Refrain-Phrasen zählen als einer)
  const runs: { startMs: number; endMs: number }[] = [];
  let prev: SectionKind | undefined;
  for (const p of phrases) {
    if (p.section === "chorus") {
      if (prev === "chorus") runs.at(-1)!.endMs = p.endMs;
      else runs.push({ startMs: p.startMs, endMs: p.endMs });
    }
    prev = p.section;
  }
  const chorus = runs[1];
  if (!chorus || chorus.endMs - chorus.startMs < LEUCHT_BARS * barMs - 1e-6) return null;
  const out = { startMs: chorus.startMs, endMs: chorus.startMs + LEUCHT_BARS * barMs };
  const clash = busy.some((b) => b && b.startMs < out.endMs + barMs && b.endMs > out.startMs - barMs);
  return clash ? null : out;
}

/** Dunkel 0..1 zur Songzeit t (über einen halben Schlag hinein, zum Ende schlagartig hell); null außerhalb */
export function leuchtDarkAt(c: { leuchtanzug?: Leuchtanzug | null; beatMs: number }, t: number): number | null {
  const l = c.leuchtanzug;
  if (!l || t < l.startMs || t >= l.endMs) return null;
  return Math.min(1, (t - l.startMs) / (c.beatMs / 2));
}

/** ms seit dem Ende (Licht zurück: Blitz und Jubel, `withSurgeFlash`), sonst null */
export function leuchtBackMs(c: { leuchtanzug?: Leuchtanzug | null }, t: number): number | null {
  const l = c.leuchtanzug;
  return l && t >= l.endMs ? t - l.endMs : null;
}

/** Licht im Leuchtanzug-Moment: alles aus, Schleier fast schwarz */
export function leuchtLights(lf: LightFrame, dark: number | null): LightFrame {
  if (dark === null) return lf;
  const k = 1 - dark;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: h.intensity * k })),
    lasers: { ...lf.lasers, on: lf.lasers.on && dark < 0.5, intensity: lf.lasers.intensity * k, figure: null, title: null },
    strobe: 0,
    blinders: 0,
    countdown: null,
    backlight: 0,
    blackout: Math.max(lf.blackout, LEUCHT_VEIL * dark),
    wall: { ...lf.wall, level: lf.wall.level * k },
    signal: { ...lf.signal, brightness: lf.signal.brightness * k, pulse: 0, chase: -1 },
  };
}

/** Publikum im Dunkel: staunend – Hände hoch, Handys an, im Takt wiegen statt springen */
export function leuchtCrowd(frame: CrowdFrame, dark: number): CrowdFrame {
  const mix = (a: number, b: number) => a + (b - a) * dark;
  return {
    ...frame,
    hands: mix(frame.hands, 0.8),
    phones: mix(frame.phones, 0.6),
    jump: mix(frame.jump, 0),
    sway: mix(frame.sway, 0.6),
    clap: mix(frame.clap, 0),
    mosh: mix(frame.mosh, 0),
  };
}

/** Demo und Sichtprüfung: ?leuchtanzug=1 */
export function forcedLeuchtanzug(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("leuchtanzug") === "1";
}
