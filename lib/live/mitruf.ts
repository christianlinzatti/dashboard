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
 * - **Rap:** Antworten auf die Ad-libs im Refrain, Jubel auf die Zwischenrufe, „Hey! Hey!“ nach dem Sprung in den Moshkreis und im Cypher
 * - **Deutschrock:** Antworten und Jubel, dazu der Mitsing-Chor, wenn die Menge allein singt und wenn die Crew Arm in Arm steht
 * - **Techno:** nur Jubel, wenn der Drop kommt
 */
export type Silbe = { startMs: number; durMs: number; vowel: NameSyllable["vowel"] };
export type Mitruf =
  | { art: "jubel"; startMs: number }
  /** ein Takt „Hey!“ – auf jeden Schlag oder nur auf Zwei und Vier; braucht den gehörten Schlag */
  | { art: "hey"; startMs: number; endMs: number; jeden: 1 | 2 }
  /** Worte aus dem Songtext, in Lyrics-Zeit (`playback.offsetMs` kommt beim Abspielen dazu) */
  | { art: "ruf" | "chor"; startMs: number; endMs: number; silben: Silbe[] };

/** nach dem Sprung in den Kreis bzw. aus der Hocke wird so lange gerufen */
const HEY_BARS = 4;
/** der Jubel setzt einen Moment nach dem Signal ein */
const REAKTION_MS = 120;
/** eine Zeile gehört zum Mitsingen, wenn sie höchstens so viel vor dem Moment beginnt */
const ZEILE_VOR_MS = 400;

const vokal = ({ open, round }: Pick<MouthSegment, "open" | "round">): Silbe["vowel"] =>
  round >= 0.9 ? (open > 0.6 ? "o" : "u") : open >= 0.7 ? "a" : "e";

function silbenOf(line: LyricLine): Silbe[] {
  return lineSegments(line).map((s) => ({ startMs: s.startMs, durMs: s.endMs - s.startMs, vowel: vokal(s) }));
}

const worte = (art: "ruf" | "chor", silben: Silbe[]): Mitruf[] => {
  const letzte = silben.at(-1);
  return letzte ? [{ art, startMs: silben[0]!.startMs, endMs: letzte.startMs + letzte.durMs, silben }] : [];
};

type Plan = Pick<
  Choreography,
  "trackKey" | "barMs" | "phrases" | "crowdStyle" | "pits" | "cypher" | "arminarm" | "rave" | "singAlong" | "rufe"
>;

export function planMitrufe(c: Plan, song: Pick<SongStatic, "lyrics">, ton: Ton | null): Mitruf[] {
  if (!ton) return [];
  const jubel = (ms: number): Mitruf => ({ art: "jubel", startMs: ms + REAKTION_MS });
  if (ton === "techno") return (c.rave ?? []).map((r) => jubel(r.dropMs));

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
  return out.sort((a, b) => a.startMs - b.startMs);
}

/** so lange zeigt das Debug-Panel einen Jubel an */
const JUBEL_MS = 2000;
const TUT = { jubel: "jubelt", hey: "ruft „Hey!“ (nur mit Mikrofon)", ruf: "antwortet dem Sänger", chor: "singt mit" };

/** Was die Menge gerade hören lässt (leer: nichts) – fürs Debug-Panel */
export function mitrufText(plan: readonly Mitruf[], t: number): string {
  const m = plan.findLast((x) => t >= x.startMs && t < (x.art === "jubel" ? x.startMs + JUBEL_MS : x.endMs));
  return m ? TUT[m.art] : "";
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
  const erster = Math.ceil((startMs - schlagMs / 2 - ankerMs) / schlagMs);
  const n = Math.round((endMs - startMs) / schlagMs);
  return Array.from({ length: n }, (_, i) => i)
    .filter((i) => jeden === 1 || i % 2 === 1)
    .map((i) => ankerMs + (erster + i) * schlagMs);
}
