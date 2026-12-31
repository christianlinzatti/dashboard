import type { CastMember } from "@/lib/song-context/schema";
import type { SectionKind } from "@/lib/song-context/basis";
import { CLIP_TRAITS } from "@/lib/dance/traits";
import { mixamoById } from "@/lib/dance/mixamo";
import type { Takt } from "@/lib/song-context/takt";

/**
 * Welcher Clip passt: Körpergröße der Bewegung, Songabschnitt und Steigerung zum Refrain.
 */

/** Größte Figur einer Auswahl (Weite, Arme oben, Sprünge – `clipSize`), bei Gleichstand die erste */
export function biggest(clips: readonly string[]): string {
  return clips.reduce((a, b) => (clipSize(b) > clipSize(a) ? b : a));
}

/** Schneller als das (Vielfaches der Aufnahme) wirkt ein aufgenommener Tanz gehetzt */
const GEHETZT = 1.55;

/**
 * Liefe dieser Tanz zu diesem Song gehetzt? Dann tanzt ihn die Figur auf jeden zweiten Schlag: im Takt, aber etwa so schnell wie aufgenommen.
 * Nur Aufnahmen – die eingebauten und selbst gebauten Tänze bleiben auch bei 190 BPM meist im Rahmen (gemessen an Händen und Füßen).
 */
export function gehetzt(clip: string, timeScale: number, takt: Takt): boolean {
  // im Walzer liefe das halbe Tempo über den Takt hinweg
  if (takt === 3) return false;
  const aufnahme = mixamoById.get(clip)?.detectedBpm;
  return !!aufnahme && (timeScale * 120) / aufnahme > GEHETZT;
}

export function rankOf(c: CastMember) {
  return c.role === "lead" ? 0 : c.role === "feature" ? 1 : 2;
}

/**
 * Wie gut ein Clip zum Songabschnitt passt (Faktor für die Auswahl), aus der gemessenen Bewegungsart
 * (lib/dance/traits.ts): Strophe zurückhaltend, Vorrefrain mittel, Refrain groß (Arme hoch, Sprünge), Bridge ruhig oder
 * mit Drehung. Bodenakrobatik nur zu Hip-Hop/Breakbeat; weit wandernde Clips sprengen die Formation. Nicht gemessene
 * (eingebaute) Clips: neutral.
 */
export function sectionFit(clip: string, kind: SectionKind, genres: readonly string[] = []): number {
  const t = CLIP_TRAITS[clip]?.tags;
  if (!t) return 1;
  const size = clipSize(clip);
  let f = 1;
  if (kind === "verse" || kind === "intro" || kind === "outro") f = 1.4 - size;
  else if (kind === "prechorus") f = 1.2 - Math.abs(size - 0.5);
  else if (kind === "chorus") f = 0.6 + size + t.armsUp * 0.4;
  else if (kind === "bridge") f = 1.1 - size * 0.6 + Math.min(t.turn, 3) * 0.15;
  return fitPenalties(clip, f, genres);
}

/** Größe der Bewegung 0..~1,2: Weite der Hände, Arme oben, Sprünge, Wippen (nicht gemessen: mittel) */
export function clipSize(clip: string): number {
  const t = CLIP_TRAITS[clip]?.tags;
  if (!t) return 0.5;
  return Math.min(1.2, t.reach / 4 + t.armsUp * 0.5 + t.jump * 0.6 + t.bounce * 2);
}

/** Anlauf am Ende des Vorrefrains: eine Stufe größer als der Vorrefrain (0,5), noch nicht ganz Refrain */
export const ANLAUF_SIZE = 0.8;

/** Anlauf: mindestens so viel größer als der Tanz davor */
const ANLAUF_STEP = 0.2;

/**
 * Wie gut ein Clip zum Anlauf passt, wenn bisher ein Clip der Größe from lief: nahe an ANLAUF_SIZE bzw. eine Stufe über
 * dem bisherigen, Arme gehen schon hoch
 */
export function rampFit(clip: string, from = 0.5, genres: readonly string[] = []): number {
  const t = CLIP_TRAITS[clip]?.tags;
  if (!t) return 1;
  const target = Math.max(ANLAUF_SIZE, from + ANLAUF_STEP);
  return fitPenalties(clip, 1.2 - Math.abs(clipSize(clip) - target) + t.armsUp * 0.2, genres);
}

function fitPenalties(clip: string, f: number, genres: readonly string[]): number {
  const t = CLIP_TRAITS[clip]?.tags;
  if (t?.floor && !genres.some((g) => /hip ?hop|break|rap/i.test(g))) f *= 0.1;
  if (t && t.travel > 0.9) f *= 0.5;
  return Math.max(0.05, f);
}
