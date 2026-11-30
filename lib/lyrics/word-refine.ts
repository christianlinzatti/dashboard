import type { LyricLine, LyricWord } from "@/lib/song-context/schema";

/**
 * Geschätzte Wort-Timings verfeinern (Mikrofon): Liefert der Provider nur Zeilen-Timing, verteilt das Dashboard die
 * Zeile nach Silben auf die Wörter (lib/lyrics/word-timing.ts) – das liegt oft daneben. Während eine Zeile läuft,
 * hört das Mikrofon die Silben-Einsätze (Anstiege im Stimmpegel); danach rücken die Wortanfänge zu nahen Einsätzen.
 * Gemerkt je Song und Zeile, gemittelt über mehrere Durchgänge – ab dem zweiten Hören sitzen die Wörter genauer.
 */

/** so weit darf ein Wortanfang höchstens wandern */
export const MAX_SHIFT_MS = 220;
/** Mindestabstand zweier Wortanfänge */
export const MIN_WORD_MS = 80;

/**
 * Silben-Einsätze im Stimmpegel (0..1): ein deutlicher Anstieg gegenüber dem Tiefpunkt seit dem letzten Einsatz,
 * höchstens alle `minGapMs`.
 */
export class SyllableOnsets {
  private low = 1;
  private last = -Infinity;
  constructor(
    private readonly rise = 0.12,
    private readonly floor = 0.2,
    private readonly minGapMs = 140,
  ) {}

  push(level: number, t: number): boolean {
    this.low = Math.min(this.low, level);
    if (level >= this.floor && level - this.low >= this.rise && t - this.last >= this.minGapMs) {
      this.last = t;
      this.low = level;
      return true;
    }
    return false;
  }
}

/**
 * Wortanfänge einer Zeile an gehörte Einsätze (Lyrics-Zeit) anpassen. Das erste Wort bleibt (Zeilenanfang ist schon
 * durch den Versatz abgeglichen); jedes weitere rückt zum nächsten Einsatz im Fenster, ohne die Reihenfolge zu
 * verletzen. `matched` = wie viele Wörter einen Einsatz gefunden haben.
 */
export function refineStarts(
  words: readonly Pick<LyricWord, "startMs" | "endMs">[],
  onsets: readonly number[],
  maxShiftMs = MAX_SHIFT_MS,
): { starts: number[]; matched: number } {
  const starts = words.map((w) => w.startMs);
  let matched = 0;
  for (let i = 1; i < words.length; i++) {
    const w = words[i]!;
    const lo = starts[i - 1]! + MIN_WORD_MS;
    const hi = i + 1 < words.length ? words[i + 1]!.startMs - MIN_WORD_MS : w.endMs;
    let best: number | null = null;
    for (const o of onsets) {
      if (Math.abs(o - w.startMs) > maxShiftMs || o < lo || o > hi) continue;
      if (best === null || Math.abs(o - w.startMs) < Math.abs(best - w.startMs)) best = o;
    }
    if (best !== null) {
      starts[i] = Math.round(best);
      matched++;
    } else starts[i] = Math.max(w.startMs, lo);
  }
  return { starts, matched };
}

/** Neue Messung mit der gemerkten mitteln (ruhiger, ein Ausreißer zieht nicht alles weg) */
export function blendStarts(prev: readonly number[] | undefined, next: readonly number[]): number[] {
  if (!prev || prev.length !== next.length) return [...next];
  return next.map((n, i) => Math.round((prev[i]! + n) / 2));
}

/** Gemerkte Wortanfänge auf die Zeilen anwenden (nur wo Wortzahl und Reihenfolge passen); Enden schließen an */
export function applyRefinements(lines: readonly LyricLine[], refined: Readonly<Record<string, number[]>>): LyricLine[] {
  return lines.map((line, li) => {
    const starts = refined[li];
    const words = line.words;
    if (!starts || !words || starts.length !== words.length) return line;
    const ok = starts.every((s, i) => s >= line.startMs - MAX_SHIFT_MS && s <= line.endMs && (i === 0 || s > starts[i - 1]!));
    if (!ok) return line;
    return {
      ...line,
      words: words.map((w, i) => {
        const start = starts[i]!;
        const next = starts[i + 1];
        const end =
          next !== undefined
            ? Math.max(start + 60, Math.min(w.endMs - w.startMs + start, next - 30))
            : Math.max(w.endMs, start + 60);
        return { ...w, startMs: start, endMs: end };
      }),
    };
  });
}

/** Lohnt sich die Messung? Mindestens die Hälfte der Wörter (ab dem zweiten) braucht einen Einsatz */
export const goodEnough = (matched: number, wordCount: number) =>
  wordCount >= 3 && matched >= Math.max(2, Math.ceil((wordCount - 1) / 2));

// --- Speicher im Browser (je Gerät; Lautsprecher und Mikrofon sind gerätespezifisch) ---
const KEY = "ss_wortzeiten";
const MAX_SONGS = 40;
type Store = Record<string, { at: number; lines: Record<string, number[]> }>;

function read(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    return raw && typeof raw === "object" ? (raw as Store) : {};
  } catch {
    return {};
  }
}

export function loadRefinements(trackKey: string): Record<string, number[]> {
  return read()[trackKey]?.lines ?? {};
}

export function saveRefinement(trackKey: string, lineIdx: number, starts: number[], now = Date.now()) {
  const all = read();
  const entry = all[trackKey] ?? { at: now, lines: {} };
  entry.lines[lineIdx] = blendStarts(entry.lines[lineIdx], starts);
  entry.at = now;
  all[trackKey] = entry;
  const keep = Object.entries(all)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, MAX_SONGS);
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep)));
  } catch {
    /* voll oder privat: dann eben nicht */
  }
}
