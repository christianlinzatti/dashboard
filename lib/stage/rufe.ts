import type { LyricLine } from "@/lib/song-context/schema";

/**
 * Call-and-Response im Refrain: der Sänger singt vor, das Publikum antwortet. Rein aus den Lyrics (Zeilen mit
 * Wort-Timing, nur im Refrain) – gleiche Lyrics, gleiche Rufe:
 *
 * - Ad-libs in Klammern: „Wir sind hier (hey!)“ – das Geklammerte ruft die Menge
 * - direkte Wiederholung: „Funkenflug, Funkenflug“ – der Sänger ruft, die Menge wiederholt
 * - Ausrufe wie „Oh“, „Hey“, „Yeah“, „Whoa“, die im Refrain mehrmals vorkommen
 *
 * Hintergrundstimmen (`line.background`) singt die Menge ohnehin mit (lib/dance/lipsync.ts) – sie zählen hier nicht.
 * Während einer Antwort hält der Lead das Mikrofon ins Publikum, die Menge reißt die Arme hoch und singt, die
 * Leuchtschrift hebt die Antwort-Wörter hervor.
 */
export type Ruf = {
  startMs: number;
  endMs: number;
  /** Zeile (Index in den Lyrics) und ihre Antwort-Wörter (Indizes in `line.words`) */
  lineIdx: number;
  words: number[];
};

/** so weit vorher hebt der Lead das Mikrofon, so lange danach hält er es noch hin (ms) */
export const RUF_LEAD_MS = 220;
export const RUF_HOLD_MS = 320;

const INTERJECTION = /^(o+h+|oh-oh|o+|he+y+|ho+|ye+a+h+|wo+a+h*|who+a+|e+h+|a+y+|na+|la+|wo+o+|ole|olé|yo+)$/;

/** Wort ohne Satzzeichen und Klammern, klein */
export const norm = (w: string) =>
  w
    .toLocaleLowerCase("de-DE")
    .replace(/[()[\]{}.,!?;:„“"'’«»…-]+$/g, "")
    .replace(/^[()[\]{}.,!?;:„“"'’«»…-]+/g, "");

const timed = (l: LyricLine) => (l.words ?? []).filter((w) => w.text.trim());

/** Antwort-Wörter einer Zeile (Indizes in den Wörtern mit Text); `shouts` = im Refrain mehrfach gerufene Ausrufe */
export function rufWords(line: LyricLine, shouts: ReadonlySet<string>): number[] {
  const words = timed(line);
  const out: number[] = [];
  let depth = 0;
  words.forEach((w, i) => {
    const text = w.text.trim();
    const opens = (text.match(/\(/g) ?? []).length;
    const inside = depth > 0 || opens > 0;
    depth = Math.max(0, depth + opens - (text.match(/\)/g) ?? []).length);
    const n = norm(text);
    if (!n) return;
    const repeat = i > 0 && norm(words[i - 1]!.text) === n && n.length > 1;
    if (inside || repeat || shouts.has(n)) out.push(i);
  });
  return out;
}

/** Ausrufe, die in den Refrain-Zeilen mindestens zweimal vorkommen */
function shoutsOf(lines: readonly LyricLine[]): Set<string> {
  const count = new Map<string, number>();
  for (const l of lines)
    for (const w of timed(l)) {
      const n = norm(w.text);
      if (INTERJECTION.test(n)) count.set(n, (count.get(n) ?? 0) + 1);
    }
  return new Set([...count].filter(([, k]) => k >= 2).map(([n]) => n));
}

/** Alle Antworten im Song (zusammenhängende Antwort-Wörter einer Zeile = ein Ruf) */
export function planRufe(lines: readonly LyricLine[], inChorus: (ms: number) => boolean): Ruf[] {
  const chorus = lines.map((l, i) => [l, i] as const).filter(([l]) => timed(l).length && inChorus(l.startMs));
  const shouts = shoutsOf(chorus.map(([l]) => l));
  const out: Ruf[] = [];
  for (const [line, lineIdx] of chorus) {
    const words = timed(line);
    const idx = rufWords(line, shouts);
    // Wörter, die die ganze Zeile ausmachen, sind kein Ruf (dann singt die Menge ohnehin alles mit)
    if (!idx.length || idx.length === words.length) continue;
    let group: number[] = [];
    const flush = () => {
      if (!group.length) return;
      out.push({ startMs: words[group[0]!]!.startMs, endMs: words[group.at(-1)!]!.endMs, lineIdx, words: group });
      group = [];
    };
    for (const i of idx) {
      if (group.length && i !== group.at(-1)! + 1) flush();
      group.push(i);
    }
    flush();
  }
  return out;
}

/** Wie weit gerade geantwortet wird (0..1): kurz vorher hoch, nach dem letzten Wort wieder runter */
export function rufAt(rufe: readonly Ruf[] | undefined, t: number): number {
  let best = 0;
  for (const r of rufe ?? []) {
    if (t < r.startMs - RUF_LEAD_MS) break;
    if (t >= r.endMs + RUF_HOLD_MS) continue;
    const up = Math.min(1, (t - (r.startMs - RUF_LEAD_MS)) / RUF_LEAD_MS);
    const down = t <= r.endMs ? 1 : 1 - (t - r.endMs) / RUF_HOLD_MS;
    best = Math.max(best, Math.min(up, down));
  }
  return best;
}

/** Antwort-Wörter einer Zeile (für die Leuchtschrift) */
export function rufWordsOf(rufe: readonly Ruf[] | undefined, lineIdx: number): Set<number> {
  return new Set((rufe ?? []).filter((r) => r.lineIdx === lineIdx).flatMap((r) => r.words));
}
