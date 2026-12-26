import { OUTFITS } from "@/lib/avatars/outfits";
import type { EveningPhase } from "@/lib/show/evening";
import type { CastMember } from "@/lib/song-context/schema";
import type { LightFrame, CrowdFrame } from "@/lib/stage/typen";
import type { SectionKind } from "@/lib/song-context/basis";

/**
 * Kostümwechsel (seltener Moment): zu Beginn der Bridge geht für zwei Takte alles aus – im Dunkeln zieht sich die
 * Crew um. Danach steht der Sänger im neuen Look auf der Bühne (anderes Outfit, lib/avatars/outfits.ts), Crew und
 * Band haben passend mitgewechselt; ein Blitz der Strahler, die Menge jubelt. Gäste-Sänger behalten ihr Outfit.
 *
 * Nur in Steigerung und Höhepunkt (der Opener und damit alle Demos bleiben unverändert), nur mit einer Bridge von
 * mindestens vier Takten.
 */
export type Kostuem = { startMs: number; swapMs: number; endMs: number; outfit: string };

const PHASES: readonly EveningPhase[] = ["steigerung", "hoehepunkt"];
/** so selten: Anteil der Songs in diesen Phasen (je Song fest) */
export const KOSTUEM_CHANCE = 0.12;
/** so lange ist es dunkel (Takte) */
export const KOSTUEM_DARK_BARS = 2;
/** mindestens so lang muss die Bridge sein (Takte) */
const KOSTUEM_MIN_BRIDGE_BARS = 4;
/** so dunkel wird das Bild (HTML-Schleier) – fast schwarz, nur Handys und Armbänder */
export const KOSTUEM_VEIL = 0.9;

type PhraseLike = { section: SectionKind; startMs: number; endMs: number };

/** Neues Outfit: ein anderes als bisher, je Song fest (`pick` 0..1) */
export function nextOutfit(current: string | undefined, pick: number): string {
  const options = OUTFITS.filter((o) => o.id !== current);
  return options[Math.floor(pick * options.length) % options.length]!.id;
}

/** Kostümwechsel im Song (erste Bridge) – null, wenn es nicht passt; `force` (Demo) übergeht Phase und Zufall */
export function planKostuem(
  phrases: readonly PhraseLike[],
  barMs: number,
  leadOutfit: string | undefined,
  { phase, roll, pick, force }: { phase?: EveningPhase; roll: number; pick: number; force?: boolean },
): Kostuem | null {
  if (!force && (!phase || !PHASES.includes(phase) || roll >= KOSTUEM_CHANCE)) return null;
  const i = phrases.findIndex((p) => p.section === "bridge");
  if (i < 0) return null;
  let endBridge = phrases[i]!.endMs;
  for (let k = i + 1; phrases[k]?.section === "bridge"; k++) endBridge = phrases[k]!.endMs;
  const startMs = phrases[i]!.startMs;
  if (endBridge - startMs < KOSTUEM_MIN_BRIDGE_BARS * barMs - 1e-6) return null;
  const endMs = startMs + KOSTUEM_DARK_BARS * barMs;
  return { startMs, swapMs: (startMs + endMs) / 2, endMs, outfit: nextOutfit(leadOutfit, pick) };
}

/** Dunkel 0..1 zur Songzeit t (über einen halben Schlag hinein, mit dem Einsatz schlagartig hell); null außerhalb */
export function kostuemDarkAt(c: { kostuem?: Kostuem | null; beatMs: number }, t: number): number | null {
  const k = c.kostuem;
  if (!k || t < k.startMs || t >= k.endMs) return null;
  return Math.min(1, (t - k.startMs) / (c.beatMs / 2));
}

/** Ab hier tragen Lead, Crew und Band den neuen Look */
export const kostuemSwapped = (c: { kostuem?: Kostuem | null }, t: number) => !!c.kostuem && t >= c.kostuem.swapMs;

/** ms seit dem Ende des Dunkels (Auftritt im neuen Look: Blitz und Jubel, `withSurgeFlash`), sonst null */
export function kostuemBackMs(c: { kostuem?: Kostuem | null }, t: number): number | null {
  const k = c.kostuem;
  return k && t >= k.endMs ? t - k.endMs : null;
}

/** Besetzung im neuen Look: Lead und Crew (ohne eigenen Künstler) bekommen das neue Outfit; Gäste behalten ihres */
export function dressForKostuem<T extends Pick<CastMember, "role" | "outfit" | "artistId">>(
  cast: readonly T[],
  outfit: string,
): T[] {
  const lead = cast.find((c) => c.role === "lead") ?? cast[0];
  return cast.map((c) => (c === lead || !c.artistId ? { ...c, outfit } : c));
}

/** Licht im Dunkel: alles aus, Schleier fast schwarz */
export function kostuemLights(lf: LightFrame, dark: number | null): LightFrame {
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
    blackout: Math.max(lf.blackout, KOSTUEM_VEIL * dark),
    wall: { ...lf.wall, level: lf.wall.level * k },
    signal: { ...lf.signal, brightness: lf.signal.brightness * k, pulse: 0, chase: -1 },
  };
}

/** Publikum im Dunkel: gespannt – Hände hoch, Handys an, kein Springen */
export function kostuemCrowd(frame: CrowdFrame, dark: number): CrowdFrame {
  const mix = (a: number, b: number) => a + (b - a) * dark;
  return {
    ...frame,
    hands: mix(frame.hands, 0.7),
    phones: mix(frame.phones, 0.7),
    jump: mix(frame.jump, 0),
    sway: mix(frame.sway, 0.2),
    clap: mix(frame.clap, 0),
    mosh: mix(frame.mosh, 0),
  };
}
