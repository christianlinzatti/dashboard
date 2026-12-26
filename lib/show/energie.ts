import type { Energy } from "@/lib/dance/clips";
import { abschnitteOf } from "@/lib/song-context/abschnitte";
import type { SongStatic } from "@/lib/song-context/schema";
import { ENERGY_BIN_MS } from "@/lib/song-memory/energy-sections";
import { briefFor, energyLevel } from "./brief";
import type { Section, SectionKind } from "@/lib/song-context/basis";

/**
 * Energie des Songs: je Abschnitt geplant (danach tanzt und leuchtet die Bühne) und als Anzeige in der Kopfzeile –
 * das Tempo steht im Bild nur als Energie, nie als Zahl (KONZEPT Stufe 20).
 */
const BASE_ENERGY: Record<SectionKind, Energy> = {
  intro: 0,
  verse: 1,
  prechorus: 2,
  chorus: 2,
  bridge: 1,
  instrumental: 2,
  outro: 0,
};

type Gestimmt = Pick<SongStatic, "music" | "show">;

/** Energie einer Abschnittsart nach Stimmung des Songs */
export function energyFor(kind: SectionKind, song: Gestimmt): Energy {
  // die Regie (KI) kennt den Song: ihre Energie je Abschnitt geht vor
  const directed = briefFor(song.show, kind);
  if (directed) return energyLevel(directed.energy);
  let e = BASE_ENERGY[kind] as number;
  if (song.music.mood === "energetisch" && kind !== "intro" && kind !== "outro") e++;
  if (song.music.mood === "ruhig") e--;
  return Math.min(Math.max(e, 0), 3) as Energy;
}

/** Energie des Abschnitts Nr. `index`: der Schlussrefrain liegt eine Stufe höher – außer die Regie gibt sie vor */
export function sectionEnergy(sections: readonly Pick<Section, "kind">[], index: number, song: Gestimmt): Energy {
  const { kind } = sections[index]!;
  const e = energyFor(kind, song);
  if (kind !== "chorus" || briefFor(song.show, kind)) return e;
  const refrains = sections.flatMap((s, i) => (s.kind === "chorus" ? [i] : []));
  return refrains.length > 1 && refrains.at(-1) === index ? (Math.min(3, e + 1) as Energy) : e;
}

/** Geplante Stufe → Anzeige 0..1 (voller Ausschlag nur auf dem Höhepunkt) */
const PEGEL: Record<Energy, number> = { 0: 0.2, 1: 0.45, 2: 0.7, 3: 1 };
/** Die Anzeige springt in Zehnteln: so zeichnet sie nur neu, wenn man es auch sieht */
const SCHRITTE = 10;

/** Verlauf aus dem Song-Gedächtnis zur Songzeit, zwischen den Messwerten interpoliert */
function gemerkt(energy: readonly number[], t: number): number {
  const x = Math.min(energy.length - 1, Math.max(0, t / ENERGY_BIN_MS - 0.5));
  const i = Math.floor(x);
  const a = energy[i]!;
  return (a + ((energy[i + 1] ?? a) - a) * (x - i)) / 100;
}

/**
 * Energie 0..1 zur Songzeit `t`, das Genaueste zuerst: gehört (Mikrofon), beim letzten Mal gemessen (Song-Gedächtnis),
 * geplant (Abschnitt), sonst der gemessene Klang (ReccoBeats) oder nur die Stimmung des Songs. Gerundet auf Zehntel.
 */
export function energieAt(
  song: Pick<SongStatic, "music" | "show" | "lyrics" | "memory">,
  live: { micActive: boolean; energy: number },
  t: number,
): number {
  return Math.round(Math.min(1, Math.max(0, roh(song, live, t))) * SCHRITTE) / SCHRITTE;
}

function roh(...[song, live, t]: Parameters<typeof energieAt>): number {
  if (live.micActive) return live.energy;
  if (song.memory?.energy?.length) return gemerkt(song.memory.energy, t);
  const sections = abschnitteOf(song);
  const i = sections.findLastIndex((s) => s.startMs <= t);
  if (i >= 0) return PEGEL[sectionEnergy(sections, i, song)];
  if (!sections.length && song.music.klang) return song.music.klang.energie;
  // vor dem ersten Abschnitt läuft das Intro; ohne bekannten Aufbau lieber gleichmäßig als geraten
  return PEGEL[energyFor(sections.length ? "intro" : "verse", song)];
}

/** In Worten (Vorlesen, Tooltip) */
export function energieWort(e: number): string {
  if (e <= 0.3) return "ruhig";
  if (e <= 0.6) return "mittel";
  return e <= 0.85 ? "hoch" : "Höhepunkt";
}
