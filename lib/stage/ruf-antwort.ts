import { hash } from "@/lib/avatars/casting";
import { easeInOut } from "@/lib/dance/formations";
import type { Choreography } from "@/lib/dance/typen";
import { ohohoAt, ohohoStueck } from "@/lib/stage/menge-rufe";

/**
 * Die Bühne antwortet auf die Rufe der Menge (lib/live/mitruf.ts, im Publikum: menge-rufe.ts; KONZEPT Stufe 24):
 *
 * - **„Ohoho“:** der Sänger hält zwei Takte lang das Mikrofon ins Publikum, dann schwenkt er zwei Takte mit; die Crew schwenkt durchgehend
 * - **Vor dem Drop:** der DJ holt die Menge hoch – jeden Takt heben beide Hände sich vom Pult, jedes Mal höher; zuletzt bleiben sie oben
 * - **Punchline:** der Rapper nickt zweimal, ein anderer fächelt sich Luft zu („heiß!“)
 */
type MitRufen = Pick<Choreography, "barMs" | "beatMs" | "mitrufe">;

const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));

/** „Ohoho“: wie weit das Mikrofon des Sängers in die Menge zeigt (0..1) – im Wechsel je zwei Takte */
export function ohohoMikroAt(c: MitRufen, t: number): number {
  const s = ohohoStueck(c, t);
  if (!s) return 0;
  const u = (t - s.startMs) % (4 * c.barMs);
  return Math.min(weich(u / c.beatMs), weich((2 * c.barMs - u) / c.beatMs), ohohoAt(c, t));
}

/** … und wie weit eine Figur die Arme mitschwenkt (0..1) */
export const ohohoArmeAt = (c: MitRufen, t: number, lead: boolean): number =>
  ohohoAt(c, t) * (1 - (lead ? ohohoMikroAt(c, t) : 0));

/** Seite der Arme (−1..1), im selben Schwung wie die Menge: ein Takt nach links, einer nach rechts */
export const ohohoSchwung = (beats: number, takt: number): number => Math.sin((Math.PI * beats) / (takt === 3 ? 3 : 2));

/** Vor dem Drop: wie weit der DJ die Hände vom Pult nimmt und wie hoch sie sind (je 0..1); null, wenn nichts ansteht */
export function djHolAt(c: MitRufen, t: number): { weit: number; hoch: number } | null {
  const m = c.mitrufe?.find((x) => x.art === "spannung" && t >= x.startMs && t < x.endMs + c.beatMs);
  if (m?.art !== "spannung") return null;
  const takte = Math.max(1, Math.round((m.endMs - m.startMs) / c.barMs));
  const bar = Math.min((t - m.startMs) / c.barMs, takte);
  const nr = Math.min(Math.floor(bar), takte - 1);
  const u = bar - nr;
  // jeder Takt endet höher als der davor; im letzten bleiben die Hände oben
  const ziel = 0.55 + (0.45 * (nr + 1)) / takte;
  const ab = nr < takte - 1 ? weich((1 - u) / 0.25) : 1;
  return {
    weit: Math.min(weich((t - m.startMs) / c.beatMs), weich((m.endMs + c.beatMs - t) / c.beatMs)),
    hoch: ziel * weich(u / 0.6) * ab,
  };
}

/** Punchline: so lange fächelt jemand (ms), so spät fängt er an */
const FAECHELN_MS = 1500;
const FAECHELN_AB = 250;
const NICKEN_MS = 900;

/**
 * Nach der Punchline: `nicken` = Kopf des Rappers (0..1, zweimal), `wer` fächelt sich mit der freien Hand Luft zu (`weit` 0..1).
 * `t` in Lyrics-Zeit, `order` wie im Plan (vorn der Rapper).
 */
export function punchlineAt(
  c: MitRufen,
  order: readonly string[],
  t: number,
): { nicken: number; wer: string | undefined; weit: number } | null {
  const m = c.mitrufe?.find((x) => x.art === "reaktion" && t >= x.startMs && t < x.startMs + FAECHELN_AB + FAECHELN_MS);
  if (!m) return null;
  const u = t - m.startMs;
  const andere = order.slice(1);
  return {
    nicken: u < NICKEN_MS ? Math.sin((2 * Math.PI * u) / NICKEN_MS) ** 2 : 0,
    wer: andere[hash(`faecheln:${Math.round(m.startMs)}`) % Math.max(1, andere.length)],
    weit: Math.min(weich((u - FAECHELN_AB) / 200), weich((FAECHELN_AB + FAECHELN_MS - u) / 250)),
  };
}
