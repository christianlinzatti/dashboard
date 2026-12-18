/**
 * Stadion-Tafeln: große Einblendungen auf der LED-Wand wie auf der Anzeigetafel im Stadion – rein aus Plan und Songzeit.
 *
 * - **Sprechchor** im Warten des Vorspanns: die Silben des Künstlernamens erscheinen mit dem Ruf der Menge („MI-“,
 *   „MI-RA!“), jede blitzt auf ihrem Schlag.
 * - **Songtitel** zum Einsatz: zwei Takte Titel und Künstler, dann übernimmt wieder die Wand.
 * - **Countdown** vor dem Einsatz nach einem bekannten Break: „3“, „2“, „1“ zum Zählen der Menge (`countdownAt`).
 * - **Antwort** beim Call-and-Response: das Wort, das die Menge zurückruft (`lib/stage/rufe.ts`).
 *
 * Vorrang bei Überschneidung: Countdown, Antwort, Sprechchor, Titel.
 */
import { countdownAt } from "@/lib/dance/pauses";
import type { Choreography } from "@/lib/dance/plan";
import type { SongStatic } from "@/lib/song-context/schema";
import { RUF_HOLD_MS, RUF_LEAD_MS } from "./rufe";
import type { NameSyllable } from "./name-calls";
import { chantName, vorspannChant } from "./vorspann-show";

export type TafelKind = "countdown" | "ruf" | "chor" | "titel";
export type Tafel = {
  kind: TafelKind;
  /** große Zeile */
  text: string;
  /** kleine Zeile darüber (nur beim Titel: der Künstler) */
  sub?: string;
  /** Deckkraft 0..1 */
  amount: number;
  /** Aufblitzen auf dem Schlag 0..1 */
  pulse: number;
};

type TafelPlan = Pick<Choreography, "vorspann" | "barMs" | "beatMs" | "knownPauses" | "rufe">;
type TafelSong = Pick<SongStatic, "artists"> & { track: Pick<SongStatic["track"], "title"> } & {
  lyrics?: Pick<NonNullable<SongStatic["lyrics"]>, "lines"> | null;
};

/** so lange (Takte) steht der Titel nach dem Einsatz */
export const TITEL_BARS = 2;
/** Blende rein (ms) */
const FADE_IN_MS = 200;
/** Abklingen des Aufblitzens (ms) */
const PULSE_MS = 180;

const upper = (s: string) => s.toLocaleUpperCase("de-DE");
const flash = (since: number) => (since >= 0 ? Math.exp(-since / PULSE_MS) : 0);
const ramp = (t: number, from: number, to: number, fadeOut: number) =>
  Math.max(0, Math.min(1, (t - from) / FADE_IN_MS, (to - t) / fadeOut));

/** Text der Antwort: die Antwort-Wörter ohne Klammern und Satzzeichen, mit Ausrufezeichen */
export function rufText(song: TafelSong, lineIdx: number, words: readonly number[]): string | null {
  const timed = (song.lyrics?.lines[lineIdx]?.words ?? []).filter((w) => w.text.trim());
  const text = words
    .map((i) => timed[i]?.text.replace(/[^\p{L}\p{N}'’-]/gu, "") ?? "")
    .filter(Boolean)
    .join(" ");
  return text ? `${upper(text)}!` : null;
}

/** Silben des Sprechchors je Plan und Name – die Tafel fragt in jedem Bild, der Plan ändert sich nur mit dem Song */
const chantCache = new WeakMap<object, { name: string | undefined; syl: NameSyllable[] }>();
function chantOf(c: TafelPlan, name: string | undefined): NameSyllable[] {
  const hit = chantCache.get(c);
  if (hit && hit.name === name) return hit.syl;
  const syl = vorspannChant(c, name);
  chantCache.set(c, { name, syl });
  return syl;
}

function chorAt(c: TafelPlan, song: TafelSong, t: number): Tafel | null {
  const syl = chantOf(c, chantName(song));
  const end = c.vorspann?.dunkelMs ?? 0;
  if (!syl.length || t < syl[0]!.atMs - FADE_IN_MS || t >= end) return null;
  // ein Ruf je Takt: die bisher gerufenen Silben des letzten Rufs (bis zum nächsten bleibt er ganz stehen)
  const before = syl.filter((s) => s.atMs <= t);
  const bar = before.length ? Math.floor(before.at(-1)!.atMs / c.barMs) : -1;
  const shown = before.length ? before.filter((s) => Math.floor(s.atMs / c.barMs) === bar) : [syl[0]!];
  const last = shown.at(-1)!;
  return {
    kind: "chor",
    text: shown.map((s) => upper(s.text)).join("-") + (last.last ? "!" : "-"),
    amount: ramp(t, syl[0]!.atMs - FADE_IN_MS, end, c.beatMs / 2),
    pulse: flash(t - last.atMs),
  };
}

function titelAt(c: TafelPlan, song: TafelSong, t: number): Tafel | null {
  const from = c.vorspann?.einsatzMs ?? 0;
  const to = from + TITEL_BARS * c.barMs;
  if (t < from || t >= to || !song.track.title.trim()) return null;
  return {
    kind: "titel",
    text: upper(song.track.title),
    ...(song.artists[0]?.name && { sub: upper(song.artists[0].name) }),
    amount: ramp(t, from, to, c.beatMs),
    pulse: flash(t - from),
  };
}

function rufTafelAt(c: TafelPlan, song: TafelSong, t: number): Tafel | null {
  for (const r of c.rufe ?? []) {
    const from = r.startMs - RUF_LEAD_MS;
    const to = r.endMs + RUF_HOLD_MS;
    if (t < from || t >= to) continue;
    const text = rufText(song, r.lineIdx, r.words);
    if (!text) continue;
    return { kind: "ruf", text, amount: ramp(t, from, to, RUF_HOLD_MS), pulse: flash(t - r.startMs) };
  }
  return null;
}

/** Was die Tafel zur Songzeit zeigt; null, wenn die Wand ihr eigenes Bild zeigt */
export function tafelAt(c: TafelPlan, song: TafelSong, t: number): Tafel | null {
  const count = countdownAt(c.knownPauses, t, c.beatMs);
  if (count) return { kind: "countdown", text: String(count.count), amount: 1, pulse: Math.exp(-count.phase * 4) };
  return rufTafelAt(c, song, t) ?? chorAt(c, song, t) ?? titelAt(c, song, t);
}
