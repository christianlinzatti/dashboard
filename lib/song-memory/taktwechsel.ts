import { abschnitteOf } from "@/lib/song-context/abschnitte";
import type { SongStatic } from "@/lib/song-context/schema";
import { taktOf } from "@/lib/song-context/takt";

/** So lange (ms) wartet die Crew höchstens auf den nächsten Abschnitt, bevor sie in den Walzer wechselt */
const WARTEN_MS = 25_000;
/** Bleibt weniger vom Song, lohnt der Wechsel nicht mehr – beim nächsten Mal weiß es das Song-Gedächtnis von Anfang an */
const REST_MS = 45_000;

type Song = Pick<SongStatic, "track" | "music" | "show" | "memory" | "lyrics">;

/** Der Song, wie ihn das Mikrofon hört: im Dreiertakt mit diesem Schlagtempo, getanzt ab der Songzeit `abMs` */
export const mitDreier = <T extends Song>(song: T, bpm: number, abMs?: number): T => ({
  ...song,
  music: { ...song.music, bpmHint: bpm },
  memory: { drops: [], plays: 0, ...song.memory, dreier: { bpm, seen: 1, ...(abMs !== undefined && { abMs }) } },
});

/** Zählt das Gehörte hier? Ein Marsch, ein Remix oder Hip-Hop bleibt im geraden Takt */
export const dreierPasst = (song: Song, bpm: number) => taktOf(mitDreier(song, bpm)) === 3;

/**
 * Mitten im Song erkannt: Songzeit, ab der die Crew Walzer tanzt – zum nächsten Abschnitt, damit der Wechsel wie gewollt
 * aussieht, sonst sofort. null = lohnt nicht mehr, oder der Takt ist schon bekannt.
 */
export function taktwechselAb(song: Song, t: number): number | null {
  if (taktOf(song) === 3) return null;
  const naechster = abschnitteOf(song).find((s) => s.startMs > t && s.startMs - t <= WARTEN_MS)?.startMs ?? t;
  return song.track.durationMs - naechster >= REST_MS ? naechster : null;
}
