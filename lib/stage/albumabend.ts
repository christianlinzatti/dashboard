import { EXIT_BARS } from "@/lib/dance/zeit";
import type { Choreography } from "@/lib/dance/typen";
import { albumAbend, programmStore, standAus, type ProgrammSicht } from "@/lib/playlists/programm";
import { cleanTitle } from "@/lib/lyrics/text";
import { halbzeitTafelAt } from "./halbzeit";
import { originalTafelAt } from "./original";
import { tafelAt, type Tafel } from "./tafel";
import type { SongStatic } from "@/lib/song-context/schema";

/**
 * Titelliste des Albums auf der LED-Wand (KONZEPT Stufe 21, „Album am Stück“): läuft ein Album der Reihe nach, zeigt die
 * Wand am Ende jedes Songs, was schon gespielt ist – der laufende Titel wird dabei abgehakt – und was noch kommt.
 */
type AlbumZeile = { nr: number; titel: string; stand: "fertig" | "jetzt" | "kommt" };
type AlbumListe = { name: string; zeilen: AlbumZeile[] };

/** so viele Titel stehen auf der Wand: mehr wären aus der Entfernung nicht zu lesen */
export const ALBUM_ZEILEN = 5;
/** so früh vor dem Ende (Takte) erscheint die Liste höchstens bzw. mindestens; dazwischen entscheidet das Outro */
export const LISTE_MAX_BARS = 10;
export const LISTE_MIN_BARS = 6;
/** so viele Takte vor dem Ende kommt der Haken */
export const HAKEN_BARS = 4;
const BLENDE_MS = 400;

/** Ausschnitt um den laufenden Titel; null ohne Albumabend oder bei einem Wunsch dazwischen */
export function albumListe(s: ProgrammSicht, trackKey: string): AlbumListe | null {
  if (!s.programm || s.trackKey !== trackKey || s.platz < 0 || !albumAbend(s)) return null;
  const { songs, name } = s.programm;
  const ab = Math.max(0, Math.min(s.platz - 2, songs.length - ALBUM_ZEILEN));
  return {
    name,
    zeilen: songs.slice(ab, ab + ALBUM_ZEILEN).map((x, i) => ({
      nr: ab + i + 1,
      titel: cleanTitle(x.title),
      stand: ab + i < s.platz ? "fertig" : ab + i === s.platz ? "jetzt" : "kommt",
    })),
  };
}

/** Letzter Song des Albumabends: großes Finale, egal wie die Stimmung steht */
export const albumFinale = (s: ProgrammSicht, trackKey: string | undefined) =>
  !!trackKey && s.trackKey === trackKey && albumAbend(s) && !!standAus(s)?.letzter;

/**
 * Deckkraft der Liste und ob der laufende Titel schon abgehakt ist; null: nicht zu sehen. Vor dem Abgang räumt sie die
 * Wand – dort schreiben dann die Laser den Künstlernamen (`laserLeadAt`).
 */
export function albumTafelAt(
  c: Pick<Choreography, "phrases" | "durationMs" | "barMs">,
  t: number,
): { amount: number; abgehakt: boolean } | null {
  const vorEnde = (bars: number) => c.durationMs - bars * c.barMs;
  const outro = c.phrases.find((p) => p.section === "outro")?.startMs ?? c.durationMs;
  const from = Math.max(vorEnde(LISTE_MAX_BARS), Math.min(outro, vorEnde(LISTE_MIN_BARS)));
  const to = vorEnde(EXIT_BARS);
  if (t < from || t >= to) return null;
  return { amount: Math.min(1, (t - from) / BLENDE_MS, (to - t) / BLENDE_MS), abgehakt: t >= vorEnde(HAKEN_BARS) };
}

const MITMACHEN: ReadonlySet<Tafel["kind"]> = new Set(["ohoho", "balken", "graffiti"]);

/** Was die Tafel zeigt: Einblendungen zum Song (lib/stage/tafel.ts) gehen vor, sonst das Original einer Coverversion, am Ende die Titelliste */
export function wandTafelAt(
  c: Choreography,
  song: Parameters<typeof tafelAt>[1] & Pick<SongStatic, "original">,
  t: number,
  offsetMs = 0,
  wegMs = 0,
): Tafel | null {
  const zumSong = tafelAt(c, song, t, offsetMs, wegMs);
  // zur Halbzeit eines Konzerts gehört ihr die Wand, nur der Countdown geht vor
  const halbzeit = zumSong?.kind === "countdown" ? null : halbzeitTafelAt(c, programmStore.getState(), t);
  if (halbzeit) return halbzeit;
  // was man lesen will, wird nicht von den Rufen der Menge abgeschnitten
  const mitmachen = !!zumSong && MITMACHEN.has(zumSong.kind);
  const tafel = (mitmachen && originalTafelAt(c, song, t)) || (zumSong ?? originalTafelAt(c, song, t));
  if (tafel) return tafel;
  const album = albumTafelAt(c, t);
  const liste = album && albumListe(programmStore.getState(), c.trackKey);
  if (!liste) return null;
  const zeilen = liste.zeilen.map((z) => (z.stand === "jetzt" && album.abgehakt ? { ...z, stand: "fertig" as const } : z));
  return { kind: "album", text: liste.name, liste: zeilen, amount: album.amount, pulse: 0 };
}
