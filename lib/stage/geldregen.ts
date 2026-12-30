import { easeInOut } from "@/lib/dance/formations";
import type { SectionKind } from "@/lib/song-context/basis";

/**
 * Geldregen (KONZEPT Stufe 24, „Rap-Momente“): Im vorletzten Refrain eines Rapsongs schießen zwei Kanonen an der Bühnenkante vier Takte
 * lang Scheine hoch über die Menge. Sie trudeln herunter, alle greifen danach. Es sind Fantasiescheine: grünes Papier, goldener Stern.
 *
 * Gezeichnet in components/stage/crowd/Geldregen.tsx. Kein Zufall außer `roll`, nur an den Plan angehängt.
 */
export type Geldregen = {
  startMs: number;
  /** bis hier schießen die Kanonen */
  schussMs: number;
  /** hier liegt der letzte Schein */
  endMs: number;
};

const CHANCE = 0.6;
/** erst wird gemosht (lib/stage/pits.ts), dann regnet es */
const AB_BARS = 2;
const SCHUSS_BARS = 4;
/** so lange (ms) ist ein Schein in der Luft und liegt danach auf den Köpfen */
export const SCHEIN_MS = 9000;

type PhraseLike = { section: SectionKind; startMs: number; endMs: number };
type Window = { startMs: number; endMs: number } | null | undefined | false;

export function planGeldregen(
  phrases: readonly PhraseLike[],
  barMs: number,
  { roll, force, busy = [] }: { roll: number; force?: boolean; busy?: readonly Window[] },
): Geldregen | null {
  if (!force && roll >= CHANCE) return null;
  const einsaetze = phrases.filter((p, i) => p.section === "chorus" && phrases[i - 1]?.section !== "chorus");
  // den letzten Refrain hat das Finale; der einzige muss reichen
  const p = einsaetze.at(einsaetze.length > 1 ? -2 : -1);
  if (!p) return null;
  const startMs = p.startMs + AB_BARS * barMs;
  const schussMs = startMs + SCHUSS_BARS * barMs;
  if (busy.some((b) => b && b.startMs < schussMs && b.endMs > startMs)) return null;
  return { startMs, schussMs, endMs: schussMs + SCHEIN_MS };
}

type MitGeldregen = { geldregen?: Geldregen; barMs: number };

/** Wie dicht es zur Songzeit t regnet (0..1) – so viele Hände greifen danach */
export function geldregenAt(c: MitGeldregen, t: number): number {
  const g = c.geldregen;
  if (!g || t <= g.startMs || t >= g.endMs) return 0;
  const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));
  // die ersten Scheine kommen nach gut einer Sekunde unten an; am Ende liegen die meisten schon
  return Math.min(weich((t - g.startMs) / 1200), weich((g.endMs - SCHEIN_MS / 2 - t) / 2500));
}

/** Kamera: zwei Takte lang über die Köpfe, sobald die Luft voll ist */
export const geldregenShotAt = (c: MitGeldregen, t: number): boolean =>
  !!c.geldregen && t >= c.geldregen.startMs + c.barMs / 2 && t < c.geldregen.startMs + 3 * c.barMs;

/** Demo und Sichtprüfung: ?rap=1 erzwingt Cypher, Geldregen und „Alle runter!“ */
export function forcedRap(search: string | undefined = typeof location === "undefined" ? undefined : location.search): boolean {
  return !!search && new URLSearchParams(search).get("rap") === "1";
}
