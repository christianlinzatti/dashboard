import { hash } from "@/lib/avatars/casting";
import { rgbToHsl } from "@/lib/palette/extract";
import { songtypOf } from "@/lib/song-context/charakter";
import { djRemix } from "@/lib/song-context/remix";
import { instrumenteOf, type Instrumente } from "@/lib/song-context/instrumente";
import type { SongStatic } from "@/lib/song-context/schema";
import type { GoboSet } from "./handschrift";
import { COOL_WHITE, isElectronic, WARM_WHITE } from "./head-motion";
import { mixHex } from "./time-of-day";
import type { Songtyp } from "@/lib/song-context/basis";
import type { Handschrift } from "@/lib/dance/typen";

/**
 * Licht nach Künstler und Album (KONZEPT Stufe 20): woher die Lampen ihre Farben nehmen, wie sie sich bewegen und welche
 * Muster sie werfen, folgt dem Genre des Künstlers, der Zeit des Albums und seinem Cover.
 *
 * - **Genre:** Rock in Albumfarbe gegen Glühlicht mit Breakup, Elektronik mit Gegenfarbe und kaltem Weiß, Hip-Hop in zwei
 *   Farben mit langsamen Bewegungen, Soul und Jazz warm und gleitend, Akustisches fast nur Glühlicht, Pop in allen
 *   Farben des Covers (wie bisher)
 * - **Zeit:** vor 1980 Glühlicht-Ton, 1980–1992 Neon (Magenta und Cyan)
 * - **Cover:** Schwarz-Weiß-Cover leuchten weiß mit einer Akzentfarbe
 * - **Künstler:** wie sich die Farben auf die Lampenreihe verteilen, ist je Künstler fest – an jedem Abend, in jedem Song
 */
export const LICHT_FAMILIEN = ["pop", "rock", "elektronik", "hiphop", "seele", "akustik"] as const;
type LichtFamilie = (typeof LICHT_FAMILIEN)[number];
const LICHT_AEREN = ["gluehlicht", "neon"] as const;
type LichtAera = (typeof LICHT_AEREN)[number];
/** Verteilung zweier Farben auf die Lampen: abwechselnd, linke gegen rechte Hälfte, Mitte gegen außen */
export const LICHT_MUSTER = ["wechsel", "haelften", "mitte"] as const;
type LichtMuster = (typeof LICHT_MUSTER)[number];

export type LichtStil = { familie: LichtFamilie; aera?: LichtAera; muster: LichtMuster };

/** Bewegung und Gobos je Familie: `tempo` streckt die Zeit je Bewegung, `gleiten` nie auf dem Schlag springen */
export const FAMILIE: Record<LichtFamilie, { tempo: number; weite: number; gleiten?: true; gobos: GoboSet }> = {
  pop: { tempo: 1, weite: 1, gobos: {} },
  rock: {
    tempo: 1,
    weite: 1,
    gobos: { refrain: { gobo: 3, spin: 0.2 }, drop: { gobo: 1, spin: 0.4 }, instrumental: { gobo: 3, spin: 0.12 } },
  },
  elektronik: {
    tempo: 1,
    weite: 1.15,
    gobos: { refrain: { gobo: 1, spin: 0.35 }, drop: { gobo: 2, spin: 0.5 }, instrumental: { gobo: 1, spin: 0.3 } },
  },
  hiphop: {
    tempo: 2,
    weite: 0.85,
    gobos: { refrain: { gobo: 0, spin: 0 }, drop: { gobo: 2, spin: 0.2 }, instrumental: { gobo: 0, spin: 0 } },
  },
  seele: {
    tempo: 2,
    weite: 0.8,
    gleiten: true,
    gobos: { refrain: { gobo: 3, spin: 0.05 }, drop: { gobo: 3, spin: 0.1 }, instrumental: { gobo: 3, spin: 0.04 } },
  },
  akustik: {
    tempo: 2,
    weite: 0.6,
    gleiten: true,
    gobos: { refrain: { gobo: 0, spin: 0 }, drop: { gobo: 3, spin: 0.08 }, instrumental: { gobo: 0, spin: 0 } },
  },
};

const REGELN: ReadonlyArray<readonly [(g: string) => boolean, LichtFamilie]> = [
  [(g) => /hip.?hop|\brap\b|\btrap\b|drill|grime|phonk/i.test(g), "hiphop"],
  [(g) => isElectronic([g]), "elektronik"],
  [(g) => /metal|rock|punk|grunge|hardcore|\bemo\b|shoegaze/i.test(g), "rock"],
  [(g) => /soul|r&b|\brnb\b|funk|jazz|blues|gospel|reggae|bossa|swing/i.test(g), "seele"],
  [(g) => /folk|acoustic|akustik|singer.?songwriter|liedermacher|country|classical|klassik|ambient|piano/i.test(g), "akustik"],
  [(g) => /pop|schlager|disco/i.test(g), "pop"],
];

/** Familie aus Genres: das erste, das passt, entscheidet (die Quellen nennen das wichtigste zuerst) */
export function lichtFamilie(genres: readonly string[]): LichtFamilie {
  for (const g of genres) for (const [test, f] of REGELN) if (test(g)) return f;
  return "pop";
}

/** Zeit des Albums aus dem Erscheinungsdatum (JJJJ oder JJJJ-MM-TT); ab 1993 ohne eigenen Ton */
export function lichtAera(releaseDate: string | undefined): LichtAera | undefined {
  const year = Number(/^\d{4}/.exec(releaseDate ?? "")?.[0]);
  if (!year || year < 1900) return undefined;
  return year < 1980 ? "gluehlicht" : year <= 1992 ? "neon" : undefined;
}

/** Songtypen mit festem Licht; die übrigen folgen dem Genre des Künstlers */
const TYP_LICHT: Partial<Record<Songtyp, LichtFamilie>> = {
  ballade: "seele",
  akustik: "akustik",
  metal: "rock",
  hiphop: "hiphop",
  techno: "elektronik",
  disco: "pop",
  schlager: "pop",
};

/**
 * Pop nach seinen Instrumenten: Klavier oder Gitarre allein leuchten wie Akustisches, reiner Synthesizer-Pop wie
 * Elektronik. Andere Genres haben schon ihr eigenes Licht.
 */
export function lichtNachInstrumenten(familie: LichtFamilie, inst: Instrumente | undefined): LichtFamilie {
  if (familie !== "pop" || !inst?.liste.length) return familie;
  if (inst.liste.every((i) => i === "klavier" || i === "gitarre")) return "akustik";
  return inst.liste.includes("synth") && inst.liste.every((i) => i === "synth" || i === "schlagzeug") ? "elektronik" : familie;
}

const cache = new WeakMap<SongStatic, LichtStil>();

/** Licht-Stil eines Songs: Remixe wie Elektronik, sonst zuerst die Genres des Leads (der Künstler prägt), dann die des Songs */
export function lichtStilOf(song: SongStatic): LichtStil {
  const known = cache.get(song);
  if (known) return known;
  const lead = song.artists[0];
  const typ = songtypOf(song);
  const stil: LichtStil = {
    familie:
      (djRemix(song) ? "elektronik" : typ && TYP_LICHT[typ]) ??
      lichtNachInstrumenten(
        lichtFamilie([...(lead?.genres ?? []), ...song.music.genres, ...(song.show?.genres ?? [])]),
        instrumenteOf(song),
      ),
    aera: lichtAera(song.track.releaseDate),
    muster: LICHT_MUSTER[hash(`licht:${lead?.spotifyId ?? song.trackKey}`) % LICHT_MUSTER.length]!,
  };
  cache.set(song, stil);
  return stil;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
/** Unter dieser Sättigung der Hauptfarbe gilt das Cover als schwarz-weiß */
const GRAU = 0.12;
const istGrau = (hex: string) => rgbToHsl(...rgb(hex)).s < GRAU;

/** Bernstein (Soul, Jazz) und Neonfarben (Achtziger) */
const BERNSTEIN = "#ffa640";
export const NEON = ["#ff3fc8", "#2fe0ff"] as const;
/** Schwarz-Weiß-Cover: leicht kühles Weiß */
const COVER_WEISS = "#eef1ff";

/** Farbe gegenüber im Farbkreis, gleich hell (Kanäle an Minimum und Maximum gespiegelt) */
export function gegenfarbe(hex: string): string {
  const c = rgb(hex);
  const sum = Math.max(...c) + Math.min(...c);
  return `#${c.map((v) => (sum - v).toString(16).padStart(2, "0")).join("")}`;
}

/** Farben der Lampen im Wechsel von Takt zu Takt (mindestens zwei) */
export function lichtFarben(
  stil: LichtStil,
  pal: { dominant: string; accent: string },
  artistColors: readonly string[] = [],
): string[] {
  const { accent, dominant } = pal;
  const base = istGrau(dominant)
    ? [COVER_WEISS, accent]
    : {
        pop: () => [accent, dominant, ...artistColors],
        rock: () => [accent, mixHex(dominant, WARM_WHITE, 0.6)],
        elektronik: () => [accent, mixHex(dominant, gegenfarbe(accent), 0.6), dominant, mixHex(accent, COOL_WHITE, 0.6)],
        hiphop: () => [dominant, accent],
        seele: () => [mixHex(accent, BERNSTEIN, 0.4), mixHex(dominant, BERNSTEIN, 0.4)],
        akustik: () => [mixHex(accent, WARM_WHITE, 0.6), mixHex(dominant, WARM_WHITE, 0.4)],
      }[stil.familie]();
  if (stil.aera === "gluehlicht") return base.map((c) => mixHex(c, WARM_WHITE, 0.35));
  if (stil.aera === "neon") return base.map((c, i) => mixHex(c, NEON[i % 2]!, 0.4));
  return base;
}

/** Trägt Lampe `i` von `n` die Taktfarbe (sonst die zweite)? */
export function ersteFarbe(muster: LichtMuster, i: number, n: number): boolean {
  const center = i - (n - 1) / 2;
  if (muster === "haelften") return center < 0;
  if (muster === "mitte") return Math.abs(center) < n / 4;
  return i % 2 === 0;
}

/**
 * Wie gut eine Handschrift (lib/stage/handschrift.ts) zum Song passt: Balladen und Akustisches lieber lange Einstellungen,
 * Rock dokumentarisch, Elektronik wild – der Zufall bleibt, nur die Gewichte verschieben sich.
 */
export function handschriftPasst(song: SongStatic): Record<Handschrift, number> {
  const { familie } = lichtStilOf(song);
  const mood = song.show?.mood ?? song.music.mood;
  const calm = mood === "ruhig" || familie === "akustik";
  return {
    ruhig: calm ? 4 : mood === "energetisch" ? 0.5 : 1,
    dokumentarisch: familie === "rock" || familie === "hiphop" ? 2 : 1.3,
    wild: calm ? 0.25 : familie === "elektronik" ? 2.5 : 1,
  };
}

/** Demos: Licht-Stil aus der Adresse (`?licht=rock`, `?aera=neon`, `?muster=mitte`) */
export function forcedLichtStil(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Partial<LichtStil> | undefined {
  const q = new URLSearchParams(search ?? "");
  const familie = LICHT_FAMILIEN.find((x) => x === q.get("licht"));
  const aera = LICHT_AEREN.find((x) => x === q.get("aera"));
  const muster = LICHT_MUSTER.find((x) => x === q.get("muster"));
  if (!familie && !aera && !muster) return undefined;
  return { ...(familie && { familie }), ...(aera && { aera }), ...(muster && { muster }) };
}
