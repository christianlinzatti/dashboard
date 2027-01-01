import { taktZeit } from "@/lib/dance/taktuhr";
import { climaxAt } from "@/lib/stage/climax";
import { showArcAt } from "@/lib/stage/show-arc";
import { phraseIndexAt, taktVon } from "@/lib/dance/zeit";
import type { Choreography } from "@/lib/dance/typen";
import { rng } from "./rng";
import type { StyleParams } from "./style";

/**
 * Akzente über dem Grundgroove: kurze Gesten auf betonten Schlägen – eine kleine Bewegungsgrammatik statt Zufall.
 *
 * - Je Phrase **ein Motiv** (Faust hoch, Zeigen, Arme kreuzen, Schulter-Pop) und **ein Muster** (2 und 4, nur die 1,
 *   oder die 4 und das „und“ danach), deterministisch aus Song und Phrase; nur jeden zweiten Takt (es soll auffallen,
 *   nicht stören). Ruhige Teile (Intro, Bridge, Outro) und Solo-Momente bleiben ohne.
 * - **Lead beginnt, die Gruppe greift auf:** die Crew macht dasselbe Motiv einen Schlag später (plus kleinem Versatz
 *   je Figur). Im freien Tanz antwortet sie mit der Gegenseite – Frage und Antwort statt Spiegelbild.
 * - **Mit Mikrofon** löst die gehörte Snare den Akzent aus statt des Musters (die Crew greift ihn ebenso auf).
 * - Größe nach Tanzstil der Figur (lib/dance/style.ts) und Spannungsbogen des Songs.
 */
type Motif = "faust" | "zeigen" | "kreuz" | "schulter";
export type Accent = { motif: Motif; amount: number; side: 1 | -1 };

const MOTIFS: Motif[] = ["faust", "zeigen", "kreuz", "schulter"];
/** Schläge im Takt (0 = die Eins), auf denen der Akzent sitzt */
const PATTERNS: number[][] = [[1, 3], [0], [3, 3.5]];

/** Hüllkurve eines Akzents (Schläge seit dem Akzent): schnell hinein, kurz halten, zurück */
function accentEnvelope(b: number): number {
  if (b < 0 || b > 0.9) return 0;
  if (b < 0.15) return b / 0.15;
  if (b < 0.35) return 1;
  return 1 - (b - 0.35) / 0.55;
}

/** Motiv und Muster einer Phrase (fest aus Song und Phrase); null = keine Akzente */
export function accentPlan(c: Choreography, i: number): { motif: Motif; pattern: number[]; side: 1 | -1 } | null {
  const p = c.phrases[i];
  if (!p || p.energy < 1 || p.moment === "solo") return null;
  if (p.section === "intro" || p.section === "bridge" || p.section === "outro") return null;
  const r = rng(`${c.trackKey}:akzent:${i}`);
  return { motif: r.pick(MOTIFS), pattern: r.pick(PATTERNS), side: r.next() < 0.5 ? 1 : -1 };
}

/**
 * Akzent einer Figur zur Songzeit. `rank` = Platz in der Rangfolge (0 = Lead), `seed` = Startwert der Figur,
 * `snareMs` = zuletzt gehörte Snare (nur mit Mikrofon), `offbeat` = Stil erlaubt Akzente auf dem „und“.
 */
export function accentAt(
  c: Choreography,
  rank: number,
  t: number,
  seed: number,
  style: StyleParams,
  snareMs: number | null = null,
): Accent | null {
  const i = phraseIndexAt(c, t);
  const plan = accentPlan(c, i);
  const p = c.phrases[i];
  if (!plan || !p || climaxAt(c.climaxes ?? [], t, c.barMs)?.phase === "blackout") return null;
  // die Crew greift einen Schlag später auf (plus bis zu einem Viertelschlag je Figur)
  const delay = rank === 0 ? 0 : 1 + seed * 0.25;
  const local = t - delay * c.beatMs;
  const answer = rank > 0 && !p.sync && p.moment !== "kanon";
  const side = (answer ? -plan.side : plan.side) as 1 | -1;
  const size = style.accent * (0.6 + 0.5 * showArcAt(c, t).level);
  let since: number | null = null;
  if (snareMs !== null) {
    // gehörte Snare: Akzent ab dem Schlag (Crew einen Schlag später)
    const b = (local - snareMs) / c.beatMs;
    if (b >= 0 && b <= 0.9) since = b;
  } else {
    const seit = taktZeit(c, local) - taktZeit(c, p.startMs);
    const bar = Math.floor(seit / c.barMs);
    if (bar % 2 === 1 && local >= p.startMs) {
      const inBar = (seit / c.beatMs) % taktVon(c);
      for (const wo of plan.pattern) {
        // im Walzer rückt die Vier auf die Drei
        const hit = wo >= taktVon(c) ? wo - 1 : wo;
        if (hit % 1 !== 0 && !style.offbeat) continue;
        const b = inBar - hit;
        if (b >= 0 && b <= 0.9) since = b;
      }
    }
  }
  if (since === null) return null;
  const amount = accentEnvelope(since) * size;
  return amount > 0.001 ? { motif: plan.motif, amount: Math.min(1.2, amount), side } : null;
}

/**
 * Innehalten vor dem großen Einsatz: im Blackout-Takt vor einem Countdown-Höhepunkt friert die Bewegung nach einem
 * halben Schlag ein (0..1, wie stark gehalten wird) – auf der Eins des Einsatzes geht es weiter.
 */
export function breakHoldAt(c: Choreography, t: number): number {
  const k = climaxAt(c.climaxes ?? [], t, c.barMs);
  if (k?.phase !== "blackout") return 0;
  return Math.min(1, Math.max(0, (k.beats - 0.25) / 0.5));
}
