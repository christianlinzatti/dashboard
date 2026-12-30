import { hash } from "@/lib/avatars/casting";
import { lineSegments, type MouthSegment } from "@/lib/dance/lipsync";
import type { Choreography } from "@/lib/dance/typen";
import type { Ton } from "@/lib/show/ton";
import { planZwischenrufe } from "@/lib/show/zwischenrufe";
import type { LyricLine, SongStatic } from "@/lib/song-context/schema";
import type { NameSyllable } from "@/lib/stage/name-calls";

/**
 * Die Menge ist während des Songs zu hören (KONZEPT Stufe 24, Einstellung „Publikumsgeräusche“): Sie antwortet auf den Sänger, ruft „Hey!“
 * auf den Schlag und singt mit. Was sie wann tut, steht hier – rein aus Tanzplan und Songtext; gespielt wird es in `mitruf-ton.ts`.
 *
 * - **Rap:** Antworten auf die Ad-libs im Refrain, Jubel auf die Zwischenrufe, „Hey! Hey!“ nach dem Sprung in den Moshkreis und im Cypher,
 *   in der Strophe ein kurzes „Ohh!“, „Ey!“ oder „Wuh!“ nach der Punchline
 * - **Deutschrock:** Antworten und Jubel, dazu der Mitsing-Chor, wenn die Menge allein singt und wenn die Crew Arm in Arm steht; spielt die
 *   Band nach dem Refrain ohne Gesang weiter, ein tiefes „Ohoho“
 * - **Techno:** Pfeifen und Johlen, das bis zum Drop anschwillt, dort Jubel, danach Trillerpfeifen im Takt
 */
export type Silbe = { startMs: number; durMs: number; vowel: NameSyllable["vowel"] };
export type Mitruf =
  /** `triller`: dazu eine lange Trillerpfeife */
  | { art: "jubel"; startMs: number; triller?: true }
  /** ein Takt „Hey!“ – auf jeden Schlag oder nur auf Zwei und Vier; braucht den gehörten Schlag */
  | { art: "hey"; startMs: number; endMs: number; jeden: 1 | 2 }
  /** zwei Takte „O-ho-ho“ bzw. ein Takt Trillerpfeife; brauchen den gehörten Schlag */
  | { art: "oho"; startMs: number; endMs: number }
  | { art: "pfeife"; startMs: number; endMs: number }
  /** schwillt an und bricht am Ende (Drop) ab */
  | { art: "spannung"; startMs: number; endMs: number }
  /** kurze Reaktion einzelner Leute auf eine Zeile, in Lyrics-Zeit */
  | { art: "reaktion"; startMs: number; endMs: number; vowel: Silbe["vowel"] }
  /** Worte aus dem Songtext, in Lyrics-Zeit (`playback.offsetMs` kommt beim Abspielen dazu) */
  | { art: "ruf" | "chor"; startMs: number; endMs: number; silben: Silbe[] };

/** nach dem Sprung in den Kreis bzw. aus der Hocke wird so lange gerufen */
const HEY_BARS = 4;
/** der Jubel setzt einen Moment nach dem Signal ein */
const REAKTION_MS = 120;
/** eine Zeile gehört zum Mitsingen, wenn sie höchstens so viel vor dem Moment beginnt */
const ZEILE_VOR_MS = 400;

/** Techno: so viele Takte vor dem Drop fängt das Johlen an; danach zwei Takte Luft, dann pfeift es in jedem zweiten Takt */
const SPANNUNG_BARS = 4;
const PFEIFE_AB = 2;
const PFEIFE_BARS = 8;
/** Deutschrock: die Band spielt zwei Takte allein, dann höchstens viermal „Ohoho“ – nicht mehr in den letzten Sekunden (Applaus) */
const OHO_AB = 2;
const OHO_BARS = 2;
const OHO_MAL = 4;
const ENDE_FREI_MS = 8000;
/** Rap: höchstens eine Reaktion je so vielen Zeilen, und nur in einer Atempause des Rappers */
const ZEILEN_JE_REAKTION = 4;
const ATEMPAUSE_MS = 300;
const REAKTIONEN = [
  { vowel: "o", durMs: 520 },
  { vowel: "e", durMs: 240 },
  { vowel: "u", durMs: 420 },
] as const;

const vokal = ({ open, round }: Pick<MouthSegment, "open" | "round">): Silbe["vowel"] =>
  round >= 0.9 ? (open > 0.6 ? "o" : "u") : open >= 0.7 ? "a" : "e";

function silbenOf(line: LyricLine): Silbe[] {
  return lineSegments(line).map((s) => ({ startMs: s.startMs, durMs: s.endMs - s.startMs, vowel: vokal(s) }));
}

const worte = (art: "ruf" | "chor", silben: Silbe[]): Mitruf[] => {
  const letzte = silben.at(-1);
  return letzte ? [{ art, startMs: silben[0]!.startMs, endMs: letzte.startMs + letzte.durMs, silben }] : [];
};

/** Techno: anschwellen, Jubel, Trillerpfeifen – je Drop */
function rave({ dropMs, endMs }: { dropMs: number; endMs: number }, barMs: number): Mitruf[] {
  const out: Mitruf[] = [{ art: "jubel", startMs: dropMs + REAKTION_MS, triller: true }];
  const ab = Math.max(0, dropMs - SPANNUNG_BARS * barMs);
  if (dropMs - ab > barMs) out.push({ art: "spannung", startMs: ab, endMs: dropMs });
  for (let i = PFEIFE_AB; i < PFEIFE_AB + PFEIFE_BARS; i += 2) {
    const startMs = dropMs + i * barMs;
    if (startMs + barMs <= endMs + 1) out.push({ art: "pfeife", startMs, endMs: startMs + barMs });
  }
  return out;
}

/** Deutschrock: wo die Band nach einem Refrain ohne Gesang weiterspielt – das erste und das letzte Mal im Song */
function ohoho(c: Plan, lines: readonly LyricLine[]): Mitruf[] {
  const ende = (c.phrases.at(-1)?.endMs ?? 0) - ENDE_FREI_MS;
  const stellen = c.phrases.flatMap((p, i): Mitruf[][] => {
    if ((p.section !== "instrumental" && p.section !== "outro") || c.phrases[i - 1]?.section !== "chorus") return [];
    let bisIdx = i;
    while (c.phrases[bisIdx + 1]?.section === p.section) bisIdx++;
    const bis = Math.min(c.phrases[bisIdx]!.endMs + 1, ende);
    const mal: Mitruf[] = [];
    for (let k = 0; k < OHO_MAL; k++) {
      const startMs = p.startMs + (OHO_AB + k * OHO_BARS) * c.barMs;
      const endMs = startMs + OHO_BARS * c.barMs;
      if (endMs > bis || lines.some((l) => l.startMs < endMs + ZEILE_VOR_MS && l.endMs > startMs)) break;
      mal.push({ art: "oho", startMs, endMs });
    }
    // einmal allein klänge wie ein Versehen
    return mal.length > 1 ? [mal] : [];
  });
  return [...new Set([stellen[0], stellen.at(-1)])].flatMap((s) => s ?? []);
}

/** Rap: in der Strophe reagieren ein paar Leute auf die Zeile, nach der der Rapper am längsten Luft holt – dort sitzt die Punchline */
function reaktionen(c: Plan, lines: readonly LyricLine[]): Mitruf[] {
  const out: Mitruf[] = [];
  const inStrophe = (ms: number) => c.phrases.some((p) => p.section === "verse" && ms >= p.startMs && ms < p.endMs);
  let seit = 0;
  let beste: { endMs: number; luft: number } | null = null;
  lines.forEach((l, i) => {
    if (!inStrophe(l.startMs)) {
      seit = 0;
      beste = null;
      return;
    }
    seit++;
    const endMs = l.words?.at(-1)?.endMs ?? l.endMs;
    const luft = (lines[i + 1]?.startMs ?? Infinity) - endMs;
    // die erste Zeile einer Gruppe baut nur auf
    if (seit > 1 && luft >= ATEMPAUSE_MS && luft > (beste?.luft ?? 0)) beste = { endMs, luft };
    if (seit < ZEILEN_JE_REAKTION) return;
    if (beste) {
      const r = REAKTIONEN[(hash(`${c.trackKey}:reaktion`) + out.length) % REAKTIONEN.length]!;
      const startMs = beste.endMs + REAKTION_MS / 2;
      out.push({ art: "reaktion", startMs, endMs: startMs + r.durMs, vowel: r.vowel });
    }
    seit = 0;
    beste = null;
  });
  return out;
}

type Plan = Pick<
  Choreography,
  "trackKey" | "barMs" | "phrases" | "crowdStyle" | "pits" | "cypher" | "arminarm" | "rave" | "singAlong" | "rufe"
>;

export function planMitrufe(c: Plan, song: Pick<SongStatic, "lyrics">, ton: Ton | null): Mitruf[] {
  if (!ton) return [];
  const jubel = (ms: number): Mitruf => ({ art: "jubel", startMs: ms + REAKTION_MS });
  const sortiert = (l: Mitruf[]) => l.sort((a, b) => a.startMs - b.startMs);
  if (ton === "techno") return sortiert((c.rave ?? []).flatMap((r) => rave(r, c.barMs)));

  const out: Mitruf[] = [];
  // geschätzte Wortzeiten taugen auch: ein Chor aus Hunderten ist nie genau
  const lines = song.lyrics && /^word/.test(song.lyrics.quality) ? song.lyrics.lines : [];
  const chor = ton === "deutschrock" ? [c.singAlong, c.arminarm].flatMap((w) => w ?? []) : [];
  const imChor = (ms: number) => chor.some((w) => ms >= w.startMs - ZEILE_VOR_MS && ms < w.endMs - ZEILE_VOR_MS);
  for (const l of lines) if (imChor(l.startMs)) out.push(...worte("chor", silbenOf(l)));
  for (const r of c.rufe ?? []) {
    const line = lines[r.lineIdx];
    if (!line || imChor(line.startMs)) continue;
    const words = (line.words ?? []).filter((w) => w.text.trim()).filter((_, i) => r.words.includes(i));
    if (words.length) out.push(...worte("ruf", silbenOf({ ...line, words, transliteration: undefined })));
  }

  for (const z of planZwischenrufe(c, ton)) if (z.antwort) out.push(jubel(z.endMs));
  const hey = (von: number, bis: number, jeden: 1 | 2) => {
    for (let ms = von; ms < bis - 1; ms += c.barMs) out.push({ art: "hey", startMs: ms, endMs: ms + c.barMs, jeden });
  };
  for (const p of c.pits ?? []) {
    if (p.art === "circle") continue;
    out.push(jubel(p.sprungMs));
    if (ton === "rap") hey(p.sprungMs, p.sprungMs + HEY_BARS * c.barMs, 1);
  }
  if (ton === "rap" && c.cypher) hey(c.cypher.startMs, c.cypher.endMs, 2);
  // in ruhigen Songs bleibt es beim Mitsingen; ohne Songtext weiß niemand, wo gesungen wird
  if (c.crowdStyle !== "ballade") {
    if (ton === "deutschrock" && song.lyrics && song.lyrics.quality !== "plain") out.push(...ohoho(c, song.lyrics.lines));
    if (ton === "rap") {
      const laut = out.filter((m) => m.art === "hey");
      out.push(...reaktionen(c, lines).filter((r) => !laut.some((h) => r.startMs < h.endMs && r.startMs >= h.startMs)));
    }
  }
  return sortiert(out);
}

/** so lange zeigt das Debug-Panel einen Jubel an */
const JUBEL_MS = 2000;
const TUT = {
  jubel: "jubelt",
  hey: "ruft „Hey!“ (nur mit Mikrofon)",
  ruf: "antwortet dem Sänger",
  chor: "singt mit",
  oho: "singt „Ohoho“ (nur mit Mikrofon)",
  pfeife: "Trillerpfeifen (nur mit Mikrofon)",
  spannung: "johlt und pfeift bis zum Drop",
  reaktion: "reagiert auf die Punchline",
};

/** Was die Menge gerade hören lässt (leer: nichts) – fürs Debug-Panel */
export function mitrufText(plan: readonly Mitruf[], t: number): string {
  const m = plan.findLast((x) => t >= x.startMs && t < (x.art === "jubel" ? x.startMs + JUBEL_MS : x.endMs));
  return m ? TUT[m.art] : "";
}

/** Der Schlag, der dem Taktbeginn `startMs` auf dem gehörten Raster am nächsten liegt */
const ersterSchlag = (startMs: number, schlagMs: number, ankerMs: number) =>
  ankerMs + Math.ceil((startMs - schlagMs / 2 - ankerMs) / schlagMs) * schlagMs;

/** Töne [Schlag, Länge in Schlägen]: „O-ho-hooo, o-ho-ho“ über zwei Takte, die Trillerpfeife über einen */
const OHO: readonly (readonly [number, number])[] = [
  [0, 0.9],
  [1, 0.9],
  [2, 1.8],
  [4, 0.9],
  [5, 0.9],
  [6, 1.6],
];
const PFEIFE: readonly (readonly [number, number])[] = [
  [0, 0.6],
  [1, 0.6],
  [2, 0.3],
  [2.5, 0.3],
  [3, 0.6],
];

/** Einsatz auf dem gehörten Raster: Beginn und Länge jedes Tons (Songzeit, ms). Leer, wenn der Takt nicht vier Schläge hat. */
export function tonZeiten(m: Extract<Mitruf, { art: "oho" | "pfeife" }>, schlagMs: number, ankerMs: number) {
  const [muster, schlaege] = m.art === "oho" ? [OHO, 8] : [PFEIFE, 4];
  if (!(schlagMs > 0) || Math.round((m.endMs - m.startMs) / schlagMs) !== schlaege) return [];
  const ab = ersterSchlag(m.startMs, schlagMs, ankerMs);
  return muster.map(([s, l]) => ({ ms: ab + s * schlagMs, durMs: l * schlagMs }));
}

/**
 * Zeiten der „Hey!“ in einem Takt, auf dem gehörten Raster (`ankerMs` + k · `schlagMs`). Gezählt wird ab dem nächsten Schlag am Taktbeginn;
 * bei `jeden` = 2 sind Zwei und Vier dran, wie das Klatschen der Crew im Cypher.
 */
export function heyZeiten(
  { startMs, endMs, jeden }: { startMs: number; endMs: number; jeden: 1 | 2 },
  schlagMs: number,
  ankerMs: number,
): number[] {
  if (!(schlagMs > 0)) return [];
  const ab = ersterSchlag(startMs, schlagMs, ankerMs);
  const n = Math.round((endMs - startMs) / schlagMs);
  return Array.from({ length: n }, (_, i) => i)
    .filter((i) => jeden === 1 || i % 2 === 1)
    .map((i) => ab + i * schlagMs);
}
