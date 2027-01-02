import { stilleSeit, type KnownPause, type MitStille } from "@/lib/dance/pauses";
import { tanztHart } from "@/lib/dance/techno";
import type { CameraPreset, Choreography } from "@/lib/dance/typen";
import type { SongStatic } from "@/lib/song-context/schema";
import { trustedPauses } from "@/lib/song-memory/memory";
import type { CrowdFrame, LightFrame } from "@/lib/stage/typen";
import { bildMal } from "./licht-momente";

/**
 * Stille vor dem Kick (KONZEPT Stufe 26, Hardtekk und Hard Techno): Die Bassdrum reißt für ein, zwei Takte ab, oft steht eine Stimme
 * allein da, dann hämmert sie weiter. Gehört wird es in lib/audio/kick-stille.ts, gemerkt wie jeder Break im Song-Gedächtnis.
 *
 * - **Stille:** alle frieren ein (lib/dance/pauses.ts), das Licht geht aus bis auf den Verfolger auf dem Pult. Kein Countdown.
 * - **Kick:** die ganze Halle stampft los, Crew und Menge zwei Takte lang dasselbe.
 */

/** So lange (Schläge) stampfen danach alle */
export const STAMPF_BEATS = 8;
export const STAMPF_CLIP = "Eigen_TekkStampfen";
/** im Dunkeln bleibt von Strahlern, Wand und Lampen so viel */
export const STILLE_REST = 0.02;
/** … von leuchtenden Teilen der Bühne (`blackout`), und so dicht liegt die Abdunklung über dem Bild */
const STILLE_DUNKEL = 0.95;
const STILLE_SCHLEIER = 0.3;

/** Seit wann (ms) es wieder hämmert, solange alle stampfen, sonst null */
function stampfSeit(c: MitStille, t: number): number | null {
  if (!c.stille || stilleSeit(c, t) !== null) return null;
  const enden = [...(c.knownPauses ?? []).map((p) => p.endMs), c.gehoert?.stille?.bisMs ?? null];
  const seit = enden.flatMap((ms) => (ms !== null && t >= ms && t < ms + STAMPF_BEATS * c.beatMs ? [t - ms] : []));
  return seit.length ? Math.max(...seit) : null;
}

/** Wie sehr gerade alle stampfen (0..1): mit dem ersten Kick voll da, im letzten Schlag wieder hinaus */
export function stampfAt(c: MitStille, t: number): number {
  const seit = stampfSeit(c, t);
  return seit === null ? 0 : Math.min(1, seit / (0.25 * c.beatMs) + 0.5, STAMPF_BEATS - seit / c.beatMs);
}

/** Fürs Debug-Panel und am Canvas */
export const stilleText = (c: MitStille, t: number): string =>
  stilleSeit(c, t) !== null ? "still" : stampfSeit(c, t) !== null ? "alle stampfen" : "";

/** In der Stille über die Köpfe der Tänzer aufs helle Pult, zum Kick in die stampfende Menge */
export const stilleShotAt = (c: MitStille, t: number): CameraPreset | null =>
  stilleSeit(c, t) !== null ? "pult" : stampfSeit(c, t) !== null ? "tunnel" : null;

type Schicht = { clip: string; time: number; weight: number; mirror?: true };

/** Die Schritte der Crew nach dem ersten Kick über dem, was sie sonst tanzt; `zeit`: Clip-Zeit eines Tanzes, der dann beginnt */
export function mitStampfen(
  c: MitStille,
  layers: Schicht[],
  t: number,
  zeit: (abMs: number) => number,
  clips?: ReadonlySet<string>,
): Schicht[] {
  const w = clips && !clips.has(STAMPF_CLIP) ? 0 : stampfAt(c, t);
  if (w <= 0) return layers;
  const ab = t - stampfSeit(c, t)!;
  return [...layers.map((l) => ({ ...l, weight: l.weight * (1 - w) })), { clip: STAMPF_CLIP, time: zeit(ab), weight: w }].filter(
    (l) => l.weight > 1e-6,
  );
}

/** Menge: in der Stille auch Armbänder und Handys aus, danach springen alle, die Fäuste oben */
export function stilleMenge(c: MitStille, t: number, hold: number, f: CrowdFrame): CrowdFrame {
  if (c.stille && hold > 0)
    return { ...f, bands: f.bands * (1 - hold), phones: f.phones * (1 - hold), lighter: f.lighter * (1 - hold) };
  const w = stampfAt(c, t);
  const zu = (a: number, b: number) => a + (b - a) * w;
  return w <= 0
    ? f
    : { ...f, hands: zu(f.hands, 0.8), jump: zu(f.jump, 1), bands: zu(f.bands, 1), sway: zu(f.sway, 0), phones: zu(f.phones, 0) };
}

/** So schnell (ms je e-tel) klingt der eine Blitz der Blinder auf den ersten Kick ab, so lange blitzt daneben nichts anderes */
const BLITZ_MS = 300;
const BLITZ_ALLEIN_MS = 1000;

/** Licht: in der Stille alles aus (den Verfolger richtet der Director aufs Pult), mit dem ersten Kick leuchten die Blinder einmal in die Menge */
export function withStille(lf: LightFrame, c: MitStille, t: number, hold: number): LightFrame {
  const seit = hold > 0 ? null : stampfSeit(c, t);
  if (seit !== null && seit < BLITZ_ALLEIN_MS) return { ...lf, strobe: 0, blinders: Math.exp(-seit / BLITZ_MS) };
  if (!c.stille || hold <= 0) return lf;
  const k = 1 - (1 - STILLE_REST) * hold;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: h.intensity * k })),
    lasers: { ...lf.lasers, on: lf.lasers.on && hold < 0.5, intensity: lf.lasers.intensity * k },
    strobe: 0,
    blinders: lf.blinders * k,
    blackout: Math.max(lf.blackout, STILLE_DUNKEL * hold),
    // kein Licht von vorn: die Crew steht als Umriss vor dem Pult
    backlight: Math.max(lf.backlight ?? 0, hold),
    schleier: Math.max(lf.schleier ?? lf.blackout, STILLE_SCHLEIER * hold),
    wall: { ...lf.wall, level: lf.wall.level * k },
    signal: { ...lf.signal, brightness: lf.signal.brightness * k, pulse: 0, chase: -1 },
    bild: bildMal(lf.bild, k),
  };
}

/** Wohin der Verfolger in der Stille zeigt: aufs Pult, sonst (kein DJ auf der Bühne) bleibt er, wo er ist */
export const pultInStille = (
  c: MitStille,
  hold: number,
  band: { members: readonly { role: string; position: readonly [number, number] }[] } | null | undefined,
) => (c.stille && hold > 0 ? band?.members.find((m) => m.role === "dj")?.position : undefined);

/** So viel heller sind dann Verfolger und Leuchtstreifen des Pults */
export const pultHell = (c: Pick<Choreography, "stille">, hold: number) => (c.stille ? 1 + 2.5 * hold : 1);

/** Flammen, CO2 und Konfetti: in der Stille zündet nichts Neues, was schon läuft, läuft aus */
export function effekteInStille<T extends { startMs: number }>(c: MitStille, cues: T[], t: number): T[] {
  const seit = stilleSeit(c, t);
  return seit === null ? cues : cues.filter((q) => q.startMs < t - seit);
}

/** Breaks, die dieser Song schon kennt; im harten Techno bleibt es darin still (kein Countdown) */
export function pausenOf(song: SongStatic): KnownPause[] {
  const pausen = trustedPauses(song.memory);
  return hatStille(song) ? pausen.map((p) => ({ ...p, still: true as const })) : pausen;
}

export const hatStille = (song: SongStatic) => tanztHart(song, song.music.genres);

/** Was der Plan davon weiß */
export function planStille(
  song: SongStatic,
  c: Pick<Choreography, "phrases" | "barMs">,
): Pick<Choreography, "stille" | "knownPauses"> {
  if (!forcedStille()) return { knownPauses: pausenOf(song), ...(hatStille(song) && { stille: true as const }) };
  // zum Ansehen: in jedem lauten Teil ab acht Takten nach vier Takten eine, abwechselnd zwei und einen Takt lang
  const laut = c.phrases.filter((p) => p.energy >= 3 && p.endMs - p.startMs >= 7.5 * c.barMs);
  return {
    stille: true,
    knownPauses: laut.map((p, i) => {
      const startMs = p.startMs + 4 * c.barMs;
      return { startMs, endMs: startMs + (2 - (i % 2)) * c.barMs, still: true };
    }),
  };
}

/** Demo und Sichtprüfung: ?stille=1 */
export function forcedStille(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("stille") === "1";
}
