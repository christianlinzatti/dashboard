import type { Vec2 } from "@/lib/dance/formations";
import type { LyricLine, LyricWord, SongStatic } from "@/lib/song-context/schema";

/**
 * Lippensynchron aus den Lyrics: Jedes Wort wird an seinen Vokalen in Silben geteilt (oder nimmt die Silben mit
 * eigenem Timing), jede Silbe bekommt eine Mundform. Funktioniert ohne Mikrofon; mit Mikrofon moduliert die
 * gemessene Gesangslautstärke die Öffnung (im Avatar). Rein und deterministisch.
 */
export type Mouth = {
  /** 0 = geschlossen … 1 = weit offen */
  open: number;
  /** 0 = breit (e, i) … 1 = rund (o, u) */
  round: number;
};

export type MouthSegment = { startMs: number; endMs: number; open: number; round: number };

export const CLOSED: Mouth = { open: 0, round: 0 };

/** Mundform eines Vokals (erster Buchstabe der Vokalgruppe zählt) */
function shapeOf(vowel: string): Pick<Mouth, "open" | "round"> {
  const v = vowel.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()[0] ?? "a";
  switch (v) {
    case "a":
      return { open: 1, round: 0.2 };
    case "o":
      return { open: 0.8, round: 1 };
    case "u":
      return { open: 0.5, round: 1 };
    case "e":
      return { open: 0.65, round: 0 };
    case "i":
    case "y":
      return { open: 0.45, round: 0 };
    default:
      return { open: 0.6, round: 0.4 };
  }
}

const VOWELS = /[aeiouyäöüàáâãåæèéêëìíîïòóôõøùúûāēīōū]+/gi;

/** Silben eines Wortes: Vokalgruppen; ohne lateinische Vokale (z. B. Kana) jedes Zeichen eine Silbe */
export function syllablesOf(text: string): Array<Pick<Mouth, "open" | "round">> {
  const groups = text.match(VOWELS);
  if (groups?.length) return groups.map(shapeOf);
  const chars = [...text.replace(/[\s\p{P}]/gu, "")];
  return chars.length ? chars.map(() => ({ open: 0.7, round: 0.4 })) : [];
}

/** Mundbewegung eines Wortes: Silben mit eigenem Timing, sonst gleichmäßig über das Wort verteilt */
function wordSegments(w: LyricWord): MouthSegment[] {
  if (w.syllables?.length)
    return w.syllables.flatMap((s) => {
      const shape = syllablesOf(s.text)[0];
      return shape && s.endMs > s.startMs ? [{ startMs: s.startMs, endMs: s.endMs, ...shape }] : [];
    });
  const parts = syllablesOf(w.text);
  const dur = w.endMs - w.startMs;
  if (!parts.length || dur <= 0) return [];
  const slot = dur / parts.length;
  return parts.map((p, k) => ({ startMs: w.startMs + k * slot, endMs: w.startMs + (k + 1) * slot, ...p }));
}

/** Wörter einer Zeile: Umschrift mit Timing (z. B. Rōmaji) vor dem Original; ohne Wort-Timing nach Zeichenzahl verteilt */
function wordsOf(line: LyricLine): LyricWord[] {
  const timed = line.transliteration?.words?.length ? line.transliteration.words : line.words;
  if (timed?.length) return timed;
  const text = line.transliteration?.text ?? line.text;
  const words = text.split(/\s+/).filter(Boolean);
  const total = words.reduce((n, w) => n + w.length, 0) || 1;
  const dur = line.endMs - line.startMs;
  let t = line.startMs;
  return words.map((w) => {
    const d = (dur * w.length) / total;
    const out = { startMs: t, endMs: t + d, text: w };
    t += d;
    return out;
  });
}

export function lineSegments(line: LyricLine): MouthSegment[] {
  return wordsOf(line).flatMap(wordSegments);
}

/** Mundbewegung der Hintergrundstimme einer Zeile (TTML x-bg) */
export function backgroundSegments(line: LyricLine): MouthSegment[] {
  const bg = line.background;
  if (!bg) return [];
  return wordsOf({ startMs: line.startMs, endMs: line.endMs, text: bg.text, ...(bg.words ? { words: bg.words } : {}) }).flatMap(
    wordSegments,
  );
}

/** Wie weit die Crew die Hintergrundstimme mitsingt (Hauptstimme = 1, Refrain-Mitsingen = 0,45) */
export const BACKING_OPEN = 0.75;
/** Hat die Hintergrundstimme einen eigenen Sänger, singt er sie fast voll */
export const BACKING_OWN = 0.9;

/**
 * Wer die Hintergrundstimme einer Zeile singt: der Sänger, den sie selbst nennt (`background.agent`; Gruppe = alle
 * Sänger), sonst alle, die die Zeile nicht selbst singen.
 */
function backgroundVoices(
  line: LyricLine,
  lyrics: NonNullable<SongStatic["lyrics"]>,
  singers: string[],
  backing: string[],
  avatarOfArtist: (artistId: string | undefined) => string | undefined,
): string[] {
  const agent = line.background?.agent;
  if (!agent) return backing;
  if (lyrics.together?.includes(agent)) return singers.length ? singers : backing;
  const own = avatarOfArtist(lyrics.singers?.[agent]);
  return own ? [own] : backing;
}

/**
 * Mundbewegung je Avatar für den ganzen Song. Zeilen gehören dem Sänger ihres `agent` (Feature-Songs), sonst
 * dem Lead; gemeinsam gesungene Zeilen (`lyrics.together`) allen Sängern. Im Refrain singt die übrige Crew leiser mit.
 * Hintergrund- und Harmoniestimmen (`line.background`) singen alle, die die Zeile nicht selbst singen – mehrstimmig –,
 * oder der Sänger, den der Liedtext dafür nennt.
 */
export function lipsyncTracks(
  song: Pick<SongStatic, "lyrics" | "cast">,
  avatarOfArtist: (artistId: string | undefined) => string | undefined,
): Map<string, MouthSegment[]> {
  const out = new Map<string, MouthSegment[]>();
  const lyrics = song.lyrics;
  const lead = song.cast.find((c) => c.role === "lead")?.avatarId ?? song.cast[0]?.avatarId;
  if (!lyrics || !lead) return out;
  const chorus = (t: number) => lyrics.sections.some((s) => s.kind === "chorus" && t >= s.startMs && t < s.endMs);
  const push = (id: string, segs: MouthSegment[]) => out.set(id, [...(out.get(id) ?? []), ...segs]);
  // gemeinsam gesungene Zeilen (Unisono): alle zugeordneten Sänger singen voll
  const all = [...new Set(Object.values(lyrics.singers ?? {}).flatMap((id) => avatarOfArtist(id) ?? []))];
  for (const line of lyrics.lines) {
    const together = !!line.agent && !!lyrics.together?.includes(line.agent) && all.length > 0;
    const voices = together ? all : [(line.agent ? avatarOfArtist(lyrics.singers?.[line.agent]) : undefined) ?? lead];
    const segs = lineSegments(line);
    for (const v of voices) push(v, segs);
    const backing = song.cast.map((c) => c.avatarId).filter((id) => !voices.includes(id));
    const bg = backgroundSegments(line);
    const bgVoices = bg.length ? backgroundVoices(line, lyrics, all, backing, avatarOfArtist) : [];
    const apart = (a: MouthSegment[], b: MouthSegment[]) =>
      a.filter((s) => !b.some((x) => s.startMs < x.endMs && x.startMs < s.endMs));
    for (const id of bgVoices)
      // singt jemand auch die Hauptzeile, nur die Silben dazwischen (ein Mund kann nicht zweistimmig)
      push(id, scaled(voices.includes(id) ? apart(bg, segs) : bg, line.background?.agent ? BACKING_OWN : BACKING_OPEN));
    // im Refrain singt die übrige Crew leiser mit – wer die Hintergrundstimme singt, nur außerhalb davon
    if (chorus(line.startMs)) for (const id of backing) push(id, scaled(bgVoices.includes(id) ? apart(segs, bg) : segs, 0.45));
  }
  for (const segs of out.values()) segs.sort((a, b) => a.startMs - b.startMs);
  return out;
}

const scaled = (segs: MouthSegment[], k: number) => segs.map((s) => ({ ...s, open: s.open * k }));

/** So lange (ms) vor und nach der Hintergrundstimme geht die Hand hoch bzw. wieder runter */
const BACKING_RAMP_MS = 250;

/**
 * Wann jede Figur die Hintergrundstimme singt: Zeitfenster je Avatar (erste bis letzte Silbe einer Zeile), nach
 * denselben Regeln wie `lipsyncTracks` – für die Geste auf der Bühne (Hand ans Ohr bzw. Mikrofon an den Mund).
 */
export function backingWindows(
  song: Pick<SongStatic, "lyrics" | "cast">,
  avatarOfArtist: (artistId: string | undefined) => string | undefined,
): Map<string, Array<[number, number]>> {
  const out = new Map<string, Array<[number, number]>>();
  const lyrics = song.lyrics;
  const lead = song.cast.find((c) => c.role === "lead")?.avatarId ?? song.cast[0]?.avatarId;
  if (!lyrics || !lead) return out;
  const all = [...new Set(Object.values(lyrics.singers ?? {}).flatMap((id) => avatarOfArtist(id) ?? []))];
  for (const line of lyrics.lines) {
    const bg = backgroundSegments(line);
    if (!bg.length) continue;
    const together = !!line.agent && !!lyrics.together?.includes(line.agent) && all.length > 0;
    const voices = together ? all : [(line.agent ? avatarOfArtist(lyrics.singers?.[line.agent]) : undefined) ?? lead];
    const backing = song.cast.map((c) => c.avatarId).filter((id) => !voices.includes(id));
    for (const id of backgroundVoices(line, lyrics, all, backing, avatarOfArtist))
      out.set(id, [...(out.get(id) ?? []), [bg[0]!.startMs, bg.at(-1)!.endMs]]);
  }
  return out;
}

/** Wie weit die Hintergrund-Geste zur Zeit t steht (0..1): weich vor dem Einsatz hoch, nach dem Ende runter */
/** So laut singt das Publikum eine Hintergrundstimme mit (der Mitsing-Moment ist 1) */
export const CROWD_BACKING = 0.6;

/** Publikum singt die Hintergrundstimme mit: sobald irgendwer auf der Bühne sie singt (0..CROWD_BACKING) */
export function crowdBackingAt(windows: ReadonlyMap<string, ReadonlyArray<[number, number]>>, t: number): number {
  let best = 0;
  for (const w of windows.values()) best = Math.max(best, backingAt(w, t));
  return CROWD_BACKING * best;
}

export function backingAt(
  windows: ReadonlyArray<[number, number]> | undefined,
  t: number,
  rampMs: number = BACKING_RAMP_MS,
): number {
  let best = 0;
  for (const [a, b] of windows ?? []) {
    const u = Math.min((t - (a - rampMs)) / rampMs, (b + rampMs - t) / rampMs);
    if (u > best) best = Math.min(1, u);
  }
  return best;
}

/** So weit (m) rückt ein Sänger für seine Hintergrundstimme zur Hauptstimme; näher als `BACKING_KEEP` nie */
export const BACKING_STEP = 0.6;
export const BACKING_KEEP = 1.1;
/** Der Schritt dauert länger als die Geste (gehen statt rutschen) */
export const BACKING_STEP_MS = 700;

/**
 * Sänger mit eigener Hintergrundstimme rücken dafür ein Stück zur Hauptstimme (`focus`) – sanft hin und nach der Zeile
 * zurück. Nur Sänger (`singers`), die gerade nicht selbst die Hauptstimme singen; die Crew bleibt am Platz.
 */
export function backingPositions(
  positions: Record<string, Vec2>,
  windows: ReadonlyMap<string, ReadonlyArray<[number, number]>>,
  singers: ReadonlySet<string>,
  focus: string | undefined,
  t: number,
): Record<string, Vec2> {
  const to = focus ? positions[focus] : undefined;
  if (!to) return positions;
  let out: Record<string, Vec2> | null = null;
  for (const id of singers) {
    const p = positions[id];
    if (id === focus || !p) continue;
    const w = backingAt(windows.get(id), t, BACKING_STEP_MS);
    if (w <= 0) continue;
    const dx = to[0] - p[0];
    const dz = to[1] - p[1];
    const d = Math.hypot(dx, dz);
    const step = Math.min(BACKING_STEP, Math.max(0, d - BACKING_KEEP)) * (w * w * (3 - 2 * w));
    if (step <= 0) continue;
    out ??= { ...positions };
    out[id] = [p[0] + (dx / d) * step, p[1] + (dz / d) * step];
  }
  return out ?? positions;
}

/** Antwort: so weit (Anteil des Winkels) und so lange dreht sich die Hauptstimme zum Hintergrund-Sänger */
export const ANSWER_TURN = 0.4;
const ANSWER_IN_MS = 300;
const ANSWER_OUT_MS = 400;

/**
 * Drehung (rad) der Hauptstimme (`focus`), wenn ein anderer Sänger mit seiner Hintergrundstimme antwortet: zum Einsatz
 * kurz zu ihm hin (ein Schlag), dann wieder nach vorn. 0 für alle anderen und ohne Antwort.
 */
export function answerTurn(
  id: string,
  positions: Record<string, Vec2>,
  windows: ReadonlyMap<string, ReadonlyArray<[number, number]>>,
  singers: ReadonlySet<string>,
  focus: string | undefined,
  t: number,
  beatMs: number,
): number {
  const me = positions[id];
  if (id !== focus || !me) return 0;
  let best = 0;
  let angle = 0;
  for (const other of singers) {
    const at = positions[other];
    if (other === id || !at) continue;
    for (const [a] of windows.get(other) ?? []) {
      const w = Math.min(1, (t - (a - ANSWER_IN_MS)) / ANSWER_IN_MS, (a + beatMs + ANSWER_OUT_MS - t) / ANSWER_OUT_MS);
      if (w > best) {
        best = w;
        angle = Math.atan2(at[0] - me[0], at[1] - me[1]);
      }
    }
  }
  return best > 0 ? angle * ANSWER_TURN * (best * best * (3 - 2 * best)) : 0;
}

/** So weit (Anteil des Winkels) dreht sich ein Hintergrund-Sänger zur Hauptstimme – halb zum Publikum bleibt er offen */
export const BACKING_TURN = 0.6;

/**
 * Drehung (rad, 0 = Publikum) eines Sängers während seiner Hintergrundstimme: zur Hauptstimme (`focus`) hin, im selben
 * sanften Verlauf wie `backingPositions`. 0 für die Crew, die Hauptstimme selbst und außerhalb der Hintergrundstimme.
 */
export function backingTurn(
  id: string,
  positions: Record<string, Vec2>,
  windows: ReadonlyMap<string, ReadonlyArray<[number, number]>>,
  singers: ReadonlySet<string>,
  focus: string | undefined,
  t: number,
): number {
  const me = positions[id];
  const to = focus ? positions[focus] : undefined;
  if (!me || !to || id === focus || !singers.has(id)) return 0;
  const w = backingAt(windows.get(id), t, BACKING_STEP_MS);
  if (w <= 0) return 0;
  return Math.atan2(to[0] - me[0], to[1] - me[1]) * BACKING_TURN * (w * w * (3 - 2 * w));
}

/** Mund zur Zeit t: Silbe öffnet schnell, schließt zum Ende; zwischen den Silben fast zu. */
export function mouthAt(track: readonly MouthSegment[] | undefined, t: number): Mouth {
  if (!track?.length) return CLOSED;
  let lo = 0;
  let hi = track.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track[mid]!.startMs <= t) lo = mid;
    else hi = mid - 1;
  }
  const s = track[lo]!;
  if (t < s.startMs || t >= s.endMs) return CLOSED;
  const u = (t - s.startMs) / Math.max(s.endMs - s.startMs, 1);
  const env = Math.min(1, u / 0.2) * Math.min(1, (1 - u) / 0.35 + 0.15);
  return { open: s.open * Math.max(0, env), round: s.round };
}
