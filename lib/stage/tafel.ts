/**
 * Stadion-Tafeln: große Einblendungen auf der LED-Wand wie auf der Anzeigetafel im Stadion – rein aus Plan und Songzeit.
 *
 * - **Sprechchor** im Warten des Vorspanns: die Silben des Künstlernamens erscheinen mit dem Ruf der Menge („MI-“,
 *   „MI-RA!“), jede blitzt auf ihrem Schlag.
 * - **Songtitel** zum Einsatz: zwei Takte Titel und Künstler, dann übernimmt wieder die Wand.
 * - **Countdown** vor dem Einsatz nach einem bekannten Break: „3“, „2“, „1“ zum Zählen der Menge (`countdownAt`).
 * - **Antwort** beim Call-and-Response: das Wort, das die Menge zurückruft (`lib/stage/rufe.ts`).
 * - **Songzeile** in der Bridge: der Text gehört zum Bühnenbild – die Wörter leuchten auf der Wand auf, während sie
 *   gesungen werden. Die letzte Zeile des Songs bleibt danach noch kurz stehen und verglimmt (nicht, wenn die Wand
 *   gleich danach weiterspielt, also nur bei Zeilen ab dem letzten Refrain).
 * - **Mitmachen:** „Ohoho“ zum Mitsingen, Balken bis zum Drop, „HEY!“ und „OHH!“ im Rap (`lib/stage/wand-rufe.ts`).
 * - **Eröffnung** eines Abends in einer Musikrichtung: sein Name, danach erst der Titel (`lib/stage/eroeffnung.ts`), am Ende des letzten Songs noch einmal (`lib/stage/abendfinale.ts`).
 *
 * Vorrang bei Überschneidung: Countdown, Finale des Abends, Antwort, Sprechchor, Eröffnung, Titel, Mitmachen, Songzeile.
 */
import { countdownAt } from "@/lib/dance/pauses";
import type { Choreography } from "@/lib/dance/typen";
import type { LyricLine, SongStatic } from "@/lib/song-context/schema";
import { finaleTafelAt } from "./abendfinale";
import { eroeffnungsTafelAt, titelAbMs } from "./eroeffnung";
import { MAX_SIGN_CHARS, signWords } from "./chorus-sign";
import { RUF_HOLD_MS, RUF_LEAD_MS } from "./rufe";
import type { NameSyllable } from "./name-calls";
import { chantName, vorspannChant } from "./vorspann-show";
import { einzaehlenAt } from "./uebergabe";
import { mitmachTafelAt } from "./wand-rufe";

type TafelKind =
  | "countdown"
  | "ruf"
  | "chor"
  | "titel"
  | "zeile"
  | "werbung"
  | "album"
  | "original"
  | "ohoho"
  | "balken"
  | "graffiti"
  | "abend"
  | "halbzeit";
export type Tafel = {
  kind: TafelKind;
  /** große Zeile */
  text: string;
  /** kleine Zeile darüber (beim Titel der Künstler) */
  sub?: string;
  /** kleine Zeile darunter (Original: Titel und Jahr) */
  fuss?: string;
  /** Songzeile, „Ohoho“: alle Wörter bzw. Silben und wie viele davon schon leuchten */
  words?: string[];
  lit?: number;
  /** Titelliste des Albums (lib/stage/albumabend.ts) */
  liste?: readonly { nr: number; titel: string; stand: "fertig" | "jetzt" | "kommt" }[];
  /** Balken bis zum Drop: so viele leuchten schon */
  balken?: { voll: number; von: number };
  /** Graffiti (Rufe im Rap): nach links (−1) oder rechts (1) gekippt */
  kippt?: number;
  /** Name des Abends (lib/stage/eroeffnung.ts), `stand`: wie weit er entstanden ist (0..1) */
  abend?: { art: "graffiti" | "stahl"; zeilen: readonly [string, string]; stand: number; kopf?: string };
  /** Halbzeit (lib/stage/halbzeit.ts): so weit (0..1) ist der Balken gefüllt, diese Songs kommen als Nächstes */
  halbzeit?: { anteil: number; danach: readonly { titel: string; kuenstler: string }[] };
  /** Deckkraft 0..1 */
  amount: number;
  /** Aufblitzen auf dem Schlag 0..1 */
  pulse: number;
};

type TafelPlan = Pick<
  Choreography,
  "vorspann" | "barMs" | "beatMs" | "knownPauses" | "rufe" | "mitrufe" | "staging" | "durationMs" | "nahtlos" | "uebergabe"
>;
type TafelSong = Pick<SongStatic, "artists"> & { track: Pick<SongStatic["track"], "title"> } & {
  lyrics?: Pick<NonNullable<SongStatic["lyrics"]>, "lines" | "sections" | "quality"> | null;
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
  const from = titelAbMs(c);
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

/** so lange (Takte) steht die letzte Zeile des Songs nach */
export const LETZTE_ZEILE_BARS = 2;
/** Ausblenden einer Bridge-Zeile (ms) */
const ZEILE_FADE_MS = 500;

function zeileTafel(line: LyricLine, t: number, amount: number): Tafel | null {
  const words = signWords(line);
  const text = words.map((w) => upper(w.text)).join(" ");
  if (!text || text.length > MAX_SIGN_CHARS || amount <= 0) return null;
  const lit = words.filter((w) => w.startMs <= t).length;
  return { kind: "zeile", text, words: words.map((w) => upper(w.text)), lit, amount, pulse: 0 };
}

/** Songzeile auf der Wand, `t` = Lyrics-Zeit (um die Verschiebung der Lyrics korrigiert) */
function zeileAt(c: TafelPlan, song: TafelSong, t: number): Tafel | null {
  const l = song.lyrics;
  if (!l || l.quality === "plain") return null;
  const i = l.lines.findLastIndex((x) => x.startMs <= t);
  const line = l.lines[i];
  if (!line) return null;
  const next = l.lines[i + 1];
  const inBridge = l.sections.some((s) => s.kind === "bridge" && s.startMs <= line.startMs && line.startMs < s.endMs);
  if (inBridge) {
    const to = Math.min(line.endMs + ZEILE_FADE_MS, next?.startMs ?? Infinity);
    return t < to ? zeileTafel(line, t, ramp(t, line.startMs, to, ZEILE_FADE_MS)) : null;
  }
  const lastChorus = l.sections.findLast((s) => s.kind === "chorus");
  if (next || !lastChorus || line.startMs < lastChorus.startMs) return null;
  const to = line.endMs + LETZTE_ZEILE_BARS * c.barMs;
  return t >= line.endMs && t < to ? zeileTafel(line, t, ramp(t, line.endMs, to, c.barMs)) : null;
}

/**
 * Was die Tafel zur Planzeit zeigt (lib/dance/planuhr.ts; `wegMs`: Songzeit minus Planzeit, `offsetMs`: Verschiebung der Lyrics); null, wenn
 * die Wand ihr eigenes Bild zeigt. Was dem Gesang folgt, gilt zur Songzeit.
 */
export function tafelAt(c: TafelPlan, song: TafelSong, t: number, offsetMs = 0, wegMs = 0): Tafel | null {
  const count = countdownAt(c.knownPauses, t, c.beatMs);
  if (count) return { kind: "countdown", text: String(count.count), amount: 1, pulse: Math.exp(-count.phase * 4) };
  // der Schlagzeuger zählt ein (lib/stage/uebergabe.ts)
  const zahl = einzaehlenAt(c, t);
  if (zahl) return { kind: "countdown", text: String(zahl.zahl), amount: 1, pulse: Math.exp(-zahl.seit * 4) };
  return (
    finaleTafelAt(c, t) ??
    rufTafelAt(c, song, t + wegMs) ??
    chorAt(c, song, t) ??
    eroeffnungsTafelAt(c, t) ??
    titelAt(c, song, t) ??
    mitmachTafelAt(c, t, offsetMs - wegMs) ??
    zeileAt(c, song, t + wegMs - offsetMs)
  );
}
