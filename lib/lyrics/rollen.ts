import type { LyricLine, SongStatic } from "@/lib/song-context/schema";
import { planRufe, type Ruf } from "@/lib/stage/rufe";
import { markBackground } from "./director";

/**
 * Text-Hierarchie (KONZEPT Stufe 20): wer singt welches Wort? Rein aus den Lyrics, ohne Zustand.
 *
 * - **lead**: die Hauptstimme – groß, in der Farbe des Sängers
 * - **crew**: Hintergrundstimmen in Klammern – klein und kursiv, tritt zurück
 * - **menge**: Antworten beim Call-and-Response im Refrain (lib/stage/rufe.ts) – groß geschrieben in Gold, wie in der
 *   Leuchtschrift und auf der Stadion-Tafel
 *
 * Singen beide Sänger zusammen (Unisono), läuft die Zeile von der Farbe des einen in die des anderen.
 */
export type Rolle = "lead" | "crew" | "menge";

/** Farbe der Menge – dieselbe wie in Leuchtschrift und Stadion-Tafel */
export const MENGE_FARBE = "#ffc94d";

/** Rufe des Songs für die Lyrics-Anzeige (dieselbe Regel wie im Planer der Bühne) */
export function rufeOf(song: Pick<SongStatic, "lyrics"> | null): Ruf[] {
  const l = song?.lyrics;
  if (!l || l.quality === "plain") return [];
  const chorus = l.sections.filter((s) => s.kind === "chorus");
  return planRufe(l.lines, (ms) => chorus.some((s) => s.startMs <= ms && ms < s.endMs));
}

/** Rolle je Wort (gleiche Reihenfolge wie `line.words`; ohne Wort-Timing leer) */
export function wortRollen(line: LyricLine, lineIdx: number, rufe: readonly Ruf[]): Rolle[] {
  const menge = new Set(rufe.filter((r) => r.lineIdx === lineIdx).flatMap((r) => r.words));
  // die Rufe zählen nur Wörter mit Text
  let k = -1;
  return markBackground(line.words ?? []).map((w) => {
    if (!w.text.trim()) return "lead";
    k++;
    return menge.has(k) ? "menge" : w.bg ? "crew" : "lead";
  });
}

/** Wort, wie es in seiner Rolle dasteht: die Menge ruft in Großbuchstaben, ohne die Klammern der Vorlage */
export const wortText = (text: string, rolle: Rolle | undefined) =>
  rolle === "menge" ? text.replace(/[()]/g, "").toLocaleUpperCase("de-DE") : text;

/** Singen mehrere diese Zeile gemeinsam (Gruppe im Liedtext)? */
export const istGemeinsam = (song: Pick<SongStatic, "lyrics">, line: Pick<LyricLine, "agent">) =>
  !!line.agent && !!song.lyrics?.together?.includes(line.agent);

type FarbSong = Pick<SongStatic, "lyrics" | "artists" | "album">;

/** Farben einer Zeile: eine für den Sänger, zwei bei gemeinsam gesungenen Zeilen */
export function zeilenFarben(song: FarbSong, line: Pick<LyricLine, "agent">): string[] {
  const of = (id: string | undefined) => song.artists.find((a) => a.spotifyId === id)?.color;
  const singers = song.lyrics?.singers ?? {};
  if (istGemeinsam(song, line)) {
    const both = [...new Set(Object.values(singers))].flatMap((id) => of(id) ?? []).slice(0, 2);
    if (both.length === 2) return both;
  }
  return [of(line.agent ? singers[line.agent] : undefined) ?? song.album.palette.accent];
}

/** Farbe des i-ten von n Wörtern: Gold für die Menge, sonst Sängerfarbe bzw. Verlauf zwischen beiden */
export function wortFarbe(farben: readonly string[], i: number, n: number, rolle?: Rolle): string {
  if (rolle === "menge") return MENGE_FARBE;
  const [a, b] = farben;
  if (!b || n < 2) return a!;
  return `color-mix(in oklab, ${b} ${Math.round((100 * i) / (n - 1))}%, ${a})`;
}
