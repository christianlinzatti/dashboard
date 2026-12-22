import type { CameraPreset } from "@/lib/dance/plan";

/**
 * Handschrift je Song für Kamera und Licht (KONZEPT Stufe 19): statt dass die Kamera nur am Abschnitt hängt und sich
 * von Song zu Song wiederholt, wählt jeder Song einen Stil – innerhalb des Songs stimmig, der nächste meidet die Handschrift
 * der letzten Songs (Gedächtnis des Abends, `lib/stage/setlist.ts`).
 *
 * - **ruhig:** lange Einstellungen, Kran und Totale, kein Schnitt innerhalb der Phrase; Licht in einer Farbe, offene
 *   Gobos und langsames Rad
 * - **dokumentarisch:** Handkamera aus der ersten Reihe, über die Köpfe, von der Seite; Breakup-Gobos wie Licht durch Dunst
 * - **wild:** Untersicht, Kreisfahrt, Nahaufnahmen und Schnitte schon in ruhigeren Phrasen; Speichen und Punktkranz,
 *   das Rad dreht schneller
 */
export const HANDSCHRIFTEN = ["ruhig", "dokumentarisch", "wild"] as const;
export type Handschrift = (typeof HANDSCHRIFTEN)[number];

/** Gewicht der Einstellungen je Handschrift (ohne Eintrag: 1) – gewählt wird weiter aus denen des Abschnitts */
export const HANDSCHRIFT_CAMERAS: Record<Handschrift, Partial<Record<CameraPreset, number>>> = {
  ruhig: { kran: 4, totale: 3, zoom: 3, halbnah: 2, vogel: 2, kreisfahrt: 0.3, untersicht: 0.4, nah: 0.5 },
  dokumentarisch: { seite: 3, nah: 2, halbnah: 2, totale: 0.6, vogel: 0.3, kran: 0.5, kreisfahrt: 0.5 },
  wild: { untersicht: 4, kreisfahrt: 3, nah: 2, seite: 2, totale: 0.4, zoom: 0.4, kran: 0.5 },
};

/** Wie oft statt der Totale über die Köpfe gefilmt wird (Refrain, Instrumental); ohne Handschrift 0,4 */
export const UEBERKOPF_CHANCE: Record<Handschrift, number> = { ruhig: 0.2, dokumentarisch: 0.75, wild: 0.4 };

/** Wie oft eine Strophe aus der ersten Reihe gefilmt wird (Handkamera); ohne Handschrift 0,6 */
export const FAN_CHANCE: Record<Handschrift, number> = { ruhig: 0.2, dokumentarisch: 0.9, wild: 0.6 };

/** Ab welcher Energie innerhalb einer Phrase geschnitten wird (ruhig: nie); ohne Handschrift 2 */
export const CUT_FROM_ENERGY: Record<Handschrift, number> = { ruhig: Infinity, dokumentarisch: 2, wild: 1 };

/** Gobo (0 offen, 1 Speichen, 2 Punktkranz, 3 Breakup) und Drehung je Lichtszene; fehlt eine Szene, gilt der Standard */
export type GoboSet = Partial<Record<string, { gobo: 0 | 1 | 2 | 3; spin: number }>>;

export const HANDSCHRIFT_GOBOS: Record<Handschrift, GoboSet> = {
  ruhig: {
    refrain: { gobo: 0, spin: 0 },
    drop: { gobo: 1, spin: 0.12 },
    instrumental: { gobo: 3, spin: 0.06 },
    bridge: { gobo: 0, spin: 0 },
  },
  dokumentarisch: {
    refrain: { gobo: 3, spin: 0.12 },
    drop: { gobo: 3, spin: 0.25 },
    instrumental: { gobo: 3, spin: 0.1 },
    strophe: { gobo: 3, spin: 0.03 },
  },
  wild: {
    refrain: { gobo: 2, spin: 0.4 },
    drop: { gobo: 1, spin: 0.6 },
    instrumental: { gobo: 1, spin: 0.3 },
    bridge: { gobo: 3, spin: 0.08 },
  },
};

/** Ruhig: alle Köpfe in derselben Farbe (kein Wechsel von Kopf zu Kopf) */
export const monochrome = (h: Handschrift | undefined) => h === "ruhig";

/**
 * Handschrift eines Songs: der erste Song des Abends (ohne Gedächtnis – auch Demos und Screenshots) zeigt die Kamera und
 * das Licht wie bisher; sonst eine, die keiner der letzten Songs hatte – gewichtet danach, wie gut sie zum Song passt
 * (`handschriftPasst` in lib/stage/licht-stil.ts)
 */
export function chooseHandschrift(
  first: boolean,
  avoid: ReadonlySet<string> | undefined,
  r: { weighted<T>(xs: ReadonlyArray<readonly [T, number]>): T },
  fit?: Record<Handschrift, number>,
): Handschrift | undefined {
  if (first && !avoid?.size) return undefined;
  const options = HANDSCHRIFTEN.filter((h) => !avoid?.has(h));
  return r.weighted((options.length ? options : HANDSCHRIFTEN).map((h) => [h, fit?.[h] ?? 1] as const));
}
