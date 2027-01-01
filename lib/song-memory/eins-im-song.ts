import { abschnitteOf } from "@/lib/song-context/abschnitte";
import type { SongStatic } from "@/lib/song-context/schema";
import { taktOf } from "@/lib/song-context/takt";
import { andereEins, type Einsen, type GemerkteEinsen } from "./einsen";

/** So weit voraus (ms) zählt, ob sich am Plan etwas ändert */
const VORAUS_MS = 30_000;

/**
 * Im laufenden Song gehört (Songzeit `t`): was die Bühne sich merkt, damit sie ab dem nächsten Teil auf der Eins liegt. null = nichts zu
 * tun: Dreiertakt, aus einem früheren Abspielen schon bekannt, oder der nächste Teil bliebe, wo er ist.
 */
export function einsenImSong(
  song: Pick<SongStatic, "track" | "music" | "show" | "memory" | "lyrics">,
  neu: Einsen,
  t: number,
): GemerkteEinsen | null {
  const alt = song.memory?.eins;
  if (taktOf(song) !== 4 || (alt && alt.abMs === undefined)) return null;
  // ein Takt Luft: was gerade beginnt, bleibt
  const ab = t + 240_000 / neu.bpm;
  if (!alt) return { ...neu, seen: 1, abMs: ab };
  const ziel = abschnitteOf(song).find((s) => s.startMs > ab && s.startMs < t + VORAUS_MS)?.startMs ?? t + VORAUS_MS / 2;
  return andereEins(neu, alt, ziel) ? { ...alt, ...neu } : null;
}

/** Demo und Sichtprüfung: ?eins=1 … 3 – der Demo-Song, als lägen seine Takte so viele Schläge später */
export function forcedEinsen<T extends SongStatic>(
  song: T,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): T {
  const n = Number(search ? new URLSearchParams(search).get("eins") : 0);
  const bpm = song.music.bpmHint;
  if (!bpm || ![1, 2, 3].includes(n)) return song;
  return { ...song, memory: { drops: [], plays: 1, ...song.memory, eins: { stellen: [(n * 60_000) / bpm], bpm, seen: 1 } } };
}
