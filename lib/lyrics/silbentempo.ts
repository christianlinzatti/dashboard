import type { Lyrics } from "@/lib/song-context/schema";
import { syllables } from "./text";

/**
 * Silbentempo: wie schnell eine Zeile gesungen oder gerappt ist – und wo ein Rapper doppelt so schnell wird („Doubletime“).
 *
 * Gemessen an rund 150 Songs mit echten Zeiten: Rap liegt meist bei 4 bis 6 Silben je Sekunde, Doubletime bei 8 bis 11. Ein fester Wert
 * allein reicht nicht (manche rappen den ganzen Song so), ein Vielfaches allein auch nicht (schneller als ein langsamer Song ist vieles).
 * Zeilenzeiten genügen: gezählt werden ganze Passagen, da fällt eine kurze Atempause kaum ins Gewicht.
 */
/** mindestens so viele Silben je Sekunde … */
const SCHNELL = 7.5;
/** … und so viel Mal so schnell wie der Song sonst */
const FAKTOR = 1.35;
/** schneller rappt niemand – dann stimmen die Zeiten nicht */
const UNMOEGLICH = 14;
/** einzelne flinke Zeilen gibt es in jedem Rapsong, erst ab so einer Länge ist es ein Moment (ms) */
export const PASSAGE_MIN_MS = 4000;
/** so viel Luft darf zwischen zwei Zeilen einer Passage liegen (ms) */
const LUECKE_MS = 900;
/** kürzere Zeilen („Yeah!“) sagen nichts über das Tempo */
const MIN_SILBEN = 4;
/** aus weniger Zeilen lässt sich nicht sagen, wie schnell der Song sonst ist */
const MIN_ZEILEN = 8;

type Zeile = { startMs: number; endMs: number; silben: number };
export type Passage = { startMs: number; endMs: number; vonZeile: number; bisZeile: number; jeSekunde: number };

const silbenIn = (text: string) =>
  text
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w))
    .reduce((n, w) => n + syllables(w), 0);

function zeilenOf({ lines, quality }: Pick<Lyrics, "lines" | "quality">): Zeile[] {
  return lines.map((l, i) => {
    const words = quality === "word" ? l.words : undefined;
    const startMs = words?.[0]?.startMs ?? l.startMs;
    const endMs = words?.at(-1)?.endMs ?? Math.min(l.endMs, lines[i + 1]?.startMs ?? Infinity);
    return { startMs, endMs: Math.max(endMs, startMs + 1), silben: silbenIn(l.text) };
  });
}

const tempo = (silben: number, ms: number) => (1000 * silben) / ms;

/** Passagen, in denen deutlich schneller gerappt wird als im Rest des Songs (Lyrics-Zeit); ohne Zeiten keine */
export function schnellePassagen(lyrics: Pick<Lyrics, "lines" | "quality"> | undefined): Passage[] {
  if (!lyrics || lyrics.quality === "plain") return [];
  const zeilen = zeilenOf(lyrics);
  const je = zeilen.map((z) => tempo(z.silben, z.endMs - z.startMs));
  const zaehlt = je.filter((v, i) => zeilen[i]!.silben >= MIN_SILBEN && v <= UNMOEGLICH).sort((a, b) => a - b);
  if (zaehlt.length < MIN_ZEILEN) return [];
  const ab = Math.max(SCHNELL, FAKTOR * zaehlt[Math.floor((zaehlt.length - 1) / 2)]!);
  const schnell = (i: number) => je[i]! >= ab && je[i]! <= UNMOEGLICH;
  const out: Passage[] = [];
  for (let i = 0; i < zeilen.length; i++) {
    if (!schnell(i)) continue;
    let bis = i;
    let silben = zeilen[i]!.silben;
    let [endMs, jeSekunde] = [zeilen[i]!.endMs, je[i]!];
    for (let j = i + 1; j < zeilen.length; j++) {
      const z = zeilen[j]!;
      if (z.startMs - zeilen[j - 1]!.endMs >= LUECKE_MS || !(schnell(j) || z.silben < MIN_SILBEN)) break;
      silben += z.silben;
      const gesamt = tempo(silben, z.endMs - zeilen[i]!.startMs);
      // mit den Pausen zusammen muss es schnell bleiben
      if (gesamt < 0.9 * ab) break;
      if (schnell(j)) [bis, endMs, jeSekunde] = [j, z.endMs, gesamt];
    }
    const startMs = zeilen[i]!.startMs;
    if (endMs - startMs >= PASSAGE_MIN_MS) out.push({ startMs, endMs, vonZeile: i, bisZeile: bis, jeSekunde });
    i = bis;
  }
  return out;
}
