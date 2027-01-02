import type { Richtung } from "@/lib/playlists/richtung";
import { syllables } from "@/lib/lyrics/text";
import type { LyricLine, Lyrics, SongStatic } from "@/lib/song-context/schema";
import { musikAusTitel } from "@/lib/song-context/titel-richtung";

/** Zum Ansehen: derselbe Song als Remix einer Richtung, wie ihn der Titel verrät */
export const DEMO_REMIXE = ["Hardtekk", "Techno", "Hardstyle"] as const;

/**
 * Demo-Song zum Ansehen verändert: anderes Tempo (`?bpm=180`), andere Musikrichtung (`?richtung=deutschrock`), als „(Hardtekk Remix)“
 * (`?remix=hardtekk`), zweite Strophe doppelt so schnell gerappt (`?doubletime=1`)
 */
export type DemoAnders = { bpm?: number; richtung?: Richtung; remix?: (typeof DEMO_REMIXE)[number]; doubletime?: boolean };

/** So stehen die Richtungen bei echten Songs in der Genre-Liste */
const GENRES: Record<Richtung, string[]> = {
  techno: ["techno"],
  deutschrap: ["german hip hop", "rap"],
  hiphop: ["hip hop", "rap"],
  deutschrock: ["deutschrock", "rock"],
};

/** Tempo aus der Adresse: 60 bis 220 BPM, sonst das des Demo-Songs */
export function bpmParam(v: string | undefined): number | undefined {
  const n = Number(v);
  return n >= 60 && n <= 220 ? Math.round(n) : undefined;
}

/** Demo-Doubletime: so viele Silben je Sekunde, eine Zeile so lang (ms) */
const DEMO_SILBEN = 9;
const DEMO_ZEILE_MS = 2000;

/** Die zweite Hälfte der zweiten Strophe doppelt so schnell: dieselben Worte, dicht an dicht wiederholt */
function gerafft({ lines, sections }: Lyrics): LyricLine[] {
  const strophe = sections.filter((s) => s.kind === "verse")[1];
  const drin = lines.filter((l) => strophe && l.startMs >= (strophe.startMs + strophe.endMs) / 2 && l.startMs < strophe.endMs);
  const [erste, letzte] = [drin[0], drin.at(-1)];
  const worte = drin.flatMap((l) => l.text.split(/\s+/));
  if (!erste || !letzte) return lines;
  const neu: LyricLine[] = [];
  let n = 0;
  for (let ab = erste.startMs; ab + DEMO_ZEILE_MS <= letzte.endMs; ab += DEMO_ZEILE_MS) {
    const words: NonNullable<LyricLine["words"]> = [];
    for (let ms = ab; ms < ab + DEMO_ZEILE_MS - 150;) {
      const text = worte[n++ % worte.length]!;
      const endMs = ms + (1000 * syllables(text)) / DEMO_SILBEN;
      words.push({ text, startMs: Math.round(ms), endMs: Math.round(endMs) });
      ms = endMs;
    }
    neu.push({
      text: words.map((w) => w.text).join(" "),
      startMs: ab,
      endMs: words.at(-1)!.endMs,
      words,
      ...(erste.agent ? { agent: erste.agent } : {}),
    });
  }
  return lines.flatMap((l) => (l === erste ? neu : drin.includes(l) ? [] : [l]));
}

/**
 * Die Demos haben höchstens 132 BPM und kein Deutschrock ist dabei: so lässt sich jede Richtung in jedem Tempo ansehen. Zeiten von Lyrics und
 * Abschnitten bleiben, nur getanzt, gespielt und geleuchtet wird im neuen Takt. Mit Richtung immer ein energiegeladener Song, sonst
 * bliebe Abendrot eine Ballade. Ohne Angabe derselbe Song.
 */
export function demoAnders(song: SongStatic, { bpm, richtung, remix, doubletime }: DemoAnders): SongStatic {
  if (!bpm && !richtung && !remix && !doubletime) return song;
  const title = remix ? `${song.track.title} (${remix} Remix)` : song.track.title;
  return {
    ...song,
    ...(remix ? { track: { ...song.track, title } } : {}),
    music: {
      ...song.music,
      ...(bpm ? { bpmHint: bpm } : {}),
      ...(richtung ? { genres: GENRES[richtung], mood: "energetisch" as const } : {}),
      ...(remix ? musikAusTitel(title) : {}),
    },
    ...(doubletime && song.lyrics ? { lyrics: { ...song.lyrics, lines: gerafft(song.lyrics) } } : {}),
  };
}
