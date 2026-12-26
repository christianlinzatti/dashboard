import type { Struktur } from "@/lib/song-memory/struktur";
import type { LyricLine, SongStatic } from "./schema";
import type { Section } from "@/lib/song-context/basis";

/**
 * Abschnitte des Songs: aus den Lyrics, und wo die nichts hergeben, aus den Wiederholungen im Klang (Song-Gedächtnis,
 * lib/song-memory/struktur.ts).
 */

const KEINE: Section[] = [];
/** Ein Refrain über mehr als diesen Anteil ist keiner: die Lyrics hatten keine Pausen, an denen man trennen könnte */
const MAX_REFRAIN = 0.7;
/** So viel eines Teils muss ohne Gesang sein, damit er als Instrumentalteil gilt */
const OHNE_GESANG = 0.85;

/** Haben die Lyrics einen brauchbaren Refrain? */
function hatRefrain(sections: readonly Section[], durationMs: number): boolean {
  const ms = sections.reduce((s, x) => s + (x.kind === "chorus" ? x.endMs - x.startMs : 0), 0);
  return ms > 0 && ms <= MAX_REFRAIN * durationMs;
}

/** Aufbau aus dem Klang; wo laut Lyrics niemand singt, wird aus der Strophe ein Instrumentalteil */
function mitGesang(struktur: Struktur, lines: readonly LyricLine[]): Section[] {
  return struktur.sections.map((s) => {
    if (s.kind !== "verse" && s.kind !== "bridge") return s;
    const gesungen = lines.reduce((sum, l) => sum + Math.max(0, Math.min(s.endMs, l.endMs) - Math.max(s.startMs, l.startMs)), 0);
    return gesungen <= (1 - OHNE_GESANG) * (s.endMs - s.startMs) ? { ...s, kind: "instrumental" as const } : s;
  });
}

/**
 * Synchrone Lyrics ohne erkennbaren Refrain bekommen den Aufbau aus dem Klang – so wissen auch Leuchtschrift,
 * Schrift-Effekte und Mitsing-Momente, wo der Refrain ist. Sonst bleibt der Song unverändert (dasselbe Objekt).
 */
export function mitStruktur<T extends Pick<SongStatic, "lyrics" | "memory" | "track">>(song: T): T {
  const { lyrics, memory, track } = song;
  if (!memory?.struktur || !lyrics?.lines.length || lyrics.quality === "plain") return song;
  if (hatRefrain(lyrics.sections, track.durationMs)) return song;
  return { ...song, lyrics: { ...lyrics, sections: mitGesang(memory.struktur, lyrics.lines) } };
}

/** Abschnitte für Bühne und Oberfläche; leer = nichts bekannt (die Bühne schätzt dann nach Energie oder Länge) */
export function abschnitteOf(song: Pick<SongStatic, "lyrics" | "memory"> | null | undefined): Section[] {
  if (song?.lyrics?.sections.length) return song.lyrics.sections;
  return song?.memory?.struktur?.sections ?? KEINE;
}

/** Woher die Bühne den Aufbau kennt (Diagnose) */
export function aufbauQuelle(
  song: Pick<SongStatic, "lyrics" | "memory" | "track">,
): "Lyrics" | "Klang" | "Energie" | "geschätzt" {
  const struktur = song.memory?.struktur;
  if (song.lyrics?.sections.length)
    return struktur && song.lyrics.sections.map((s) => s.startMs).join() === struktur.sections.map((s) => s.startMs).join()
      ? "Klang"
      : "Lyrics";
  return struktur ? "Klang" : song.memory?.energy ? "Energie" : "geschätzt";
}

/** Demo und Sichtprüfung: ?struktur=1 – der Demo-Song ohne Lyrics, sein Aufbau kommt aus dem Song-Gedächtnis */
export function forcedStruktur<T extends SongStatic>(
  song: T,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): T {
  const v = search ? new URLSearchParams(search).get("struktur") : null;
  if (v !== "1" || !song.lyrics?.sections.length) return song;
  const { lyrics, ...rest } = song;
  const memory = { drops: [], plays: 1, ...song.memory, struktur: { sections: lyrics.sections, sicher: 1 } };
  return { ...rest, memory } as unknown as T;
}
