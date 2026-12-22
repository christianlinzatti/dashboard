import type { ArcState } from "./show-arc";

/**
 * Erster Refrain, letzter Refrain, Zugabe auf einen Blick (KONZEPT Stufe 20): jeder Refrain hat sein eigenes Gesicht,
 * nicht nur eine etwas andere Helligkeit.
 *
 * - **erster:** eine Farbe (die Farbe des Takts auf allen Lampen), noch nicht das ganze Rig; noch springen nicht alle
 * - **weiterer:** zwei Farben im Wechsel, wie bisher
 * - **letzter:** das Finale – auf jeder „1“ ein Weißblitz über alle Lampen, alle Hände oben, alle springen
 * - **zugabe:** der letzte Refrain des Zugabe-Songs – goldenes Licht, Handys hoch, alle singen mit
 *
 * Dazu drei Fassungen des Ausklangs (Outro) je Song: Verglimmen (alles langsam herunter), Spot (nur die Mitte bleibt,
 * warmweiß auf den Lead) und Glut (alle Lampen tief orange, schwach). Kein Zufall aus dem Planer (Hash des Songs).
 */
export type RefrainArt = "erster" | "weiterer" | "letzter" | "zugabe";

export function refrainArtOf(arc: ArcState, encore: boolean): RefrainArt | null {
  if (arc.step === "finale") return encore ? "zugabe" : "letzter";
  if (arc.step === "refrain") return arc.chorus <= 0 ? "erster" : "weiterer";
  return null;
}

/** Gold der Zugabe und wie stark es die Lampenfarbe überdeckt */
export const ZUGABE_GOLD = "#ffbf3f";
export const ZUGABE_GOLD_MIX = 0.65;
/** Weißblitz im letzten Refrain: Anteil Weiß auf der „1“, klingt über so viele Schläge ab */
export const FINALE_WHITE = 0.7;
export const FINALE_WHITE_BEATS = 0.5;

/** Weißblitz (0..1) zur Schlagposition im Takt (0 = „1“) */
export function finaleWhite(beatInBar: number): number {
  return beatInBar >= 0 && beatInBar < FINALE_WHITE_BEATS ? (1 - beatInBar / FINALE_WHITE_BEATS) ** 2 : 0;
}

export const AUSKLANG_FASSUNGEN = ["verglimmen", "spot", "glut"] as const;
export type Ausklang = (typeof AUSKLANG_FASSUNGEN)[number];
export const AUSKLANG_SPOT = "#ffe2b0";
export const AUSKLANG_GLUT = "#ff5a1f";

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

let forced: Ausklang | null | undefined;
/** Demos: Fassung aus der Adresse (`?ausklang=glut`) */
export function forcedAusklang(search?: string): Ausklang | null {
  if (search !== undefined) {
    const v = new URLSearchParams(search).get("ausklang");
    return AUSKLANG_FASSUNGEN.includes(v as Ausklang) ? (v as Ausklang) : null;
  }
  if (forced === undefined) forced = typeof location === "undefined" ? null : forcedAusklang(location.search);
  return forced;
}

/** Fassung des Ausklangs je Song */
export function ausklangOf(trackKey: string): Ausklang {
  return forcedAusklang() ?? AUSKLANG_FASSUNGEN[hash(`${trackKey}:ausklang`) % AUSKLANG_FASSUNGEN.length]!;
}

/** Im ersten Refrain springen höchstens so viele (der Rest hört noch zu) */
export const ERSTER_JUMP = 0.5;

type Menge = { hands: number; jump: number; phones: number; sway: number };

/**
 * Menge nach dem Gesicht des Refrains: im ersten springen noch nicht alle, im letzten alle Hände oben und alle
 * springen, in der Zugabe Handys hoch und alle wiegen sich (singen mit)
 */
export function refrainCrowd<F extends Menge>(f: F, art: RefrainArt | null): F {
  switch (art) {
    case "erster":
      return { ...f, jump: Math.min(f.jump, ERSTER_JUMP) };
    case "letzter":
      return { ...f, hands: Math.max(f.hands, 0.95), jump: Math.max(f.jump, 0.85) };
    case "zugabe":
      return { ...f, hands: Math.max(f.hands, 0.9), phones: Math.max(f.phones, 0.8), sway: Math.max(f.sway, 0.6) };
    default:
      return f;
  }
}
