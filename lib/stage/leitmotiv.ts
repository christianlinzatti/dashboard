import type { Choreography } from "@/lib/dance/plan";
import { rng } from "@/lib/dance/rng";
import { showTime } from "./vorspann";

/**
 * Leitmotiv je Song (KONZEPT Stufe 20): eine Form, die durch den Song wandert – im Intro taucht sie klein als Umriss
 * auf der LED-Wand auf, im Refrain entfaltet sie sich (pulst im Takt, Echos laufen nach außen), im Finale (letzter
 * Refrain und Outro) kommt sie verwandelt zurück: gefüllt, größer, langsam drehend. Die Form folgt aus dem Startwert
 * des Songs (eigener Zufallsstrom, der Planer bleibt unberührt).
 */
export const leitmotivFormen = ["kreis", "raute", "dreieck", "stern", "bluete"] as const;
export type LeitmotivForm = (typeof leitmotivFormen)[number];
/** 0 Keim (Intro), 1 Entfaltung (Refrain), 2 Verwandlung (Finale) */
export type LeitmotivStufe = 0 | 1 | 2;
export type Leitmotiv = { form: LeitmotivForm; stufe: LeitmotivStufe; amount: number };

/** Ein- und Ausblenden je Abschnitt (Takte) */
export const LEITMOTIV_FADE_BARS = 1;

export function leitmotivForm(trackKey: string): LeitmotivForm {
  return rng(`${trackKey}:leitmotiv`).pick(leitmotivFormen);
}

type Strecke = { startMs: number; endMs: number; stufe: LeitmotivStufe };

/**
 * Wo das Motiv im Song steht: Intro (Keim), Refrains (Entfaltung), der letzte Refrain und das Outro danach
 * (Verwandlung). Ein Refrain aus mehreren Phrasen zählt als einer; hat der Song nur einen, entfaltet er das Motiv und
 * erst das Outro verwandelt es. Songs ohne Refrain (Instrumentals): die Instrumentalteile tragen es.
 */
export function leitmotivStrecken(c: Pick<Choreography, "phrases">): Strecke[] {
  const ps = c.phrases;
  const hasChorus = ps.some((p) => p.section === "chorus");
  const refrain = (i: number) => ps[i]?.section === (hasChorus ? "chorus" : "instrumental");
  // Nummer des Refrain-Blocks je Phrase (zusammenhängende Refrain-Phrasen = ein Block)
  const block: number[] = [];
  let blocks = 0;
  ps.forEach((_, i) => {
    if (refrain(i) && !refrain(i - 1)) blocks++;
    block.push(refrain(i) ? blocks : 0);
  });
  const lastRefrain = ps.findLastIndex((_, i) => refrain(i));
  const firstRefrain = ps.findIndex((_, i) => refrain(i));
  const out: Strecke[] = [];
  ps.forEach((p, i) => {
    let stufe: LeitmotivStufe | null = null;
    if (p.section === "intro" && (firstRefrain < 0 || i < firstRefrain)) stufe = 0;
    else if (block[i]) stufe = block[i] === blocks && blocks > 1 ? 2 : 1;
    else if (p.section === "outro" && i > lastRefrain) stufe = 2;
    if (stufe === null) return;
    const prev = out.at(-1);
    // aneinanderstoßende Phrasen derselben Stufe: eine Strecke (kein Aus- und Einblenden dazwischen)
    if (prev && prev.stufe === stufe && Math.abs(prev.endMs - p.startMs) < 1) prev.endMs = p.endMs;
    else out.push({ startMs: p.startMs, endMs: p.endMs, stufe });
  });
  return out;
}

/** Leitmotiv zur Songzeit (null: nicht zu sehen) – im Vorspann wartet es auf den Einsatz */
export function leitmotivAt(c: Choreography, t: number): Leitmotiv | null {
  if (showTime(c, t) < 0) return null;
  const s = leitmotivStrecken(c).find((x) => t >= x.startMs && t < x.endMs);
  if (!s) return null;
  const fade = LEITMOTIV_FADE_BARS * c.barMs;
  // das Finale bleibt bis zum Schluss stehen (das Licht blendet im Abgang ohnehin aus)
  const out = s.stufe === 2 ? 1 : Math.min(1, (s.endMs - t) / fade);
  const start = Math.max(s.startMs, c.vorspann?.einsatzMs ?? 0);
  const amount = Math.max(0, Math.min(1, (t - start) / fade, out));
  return amount > 0 ? { form: leitmotivForm(c.trackKey), stufe: s.stufe, amount } : null;
}

/** Demos: Form vorgeben (?leitmotiv=stern) */
export function forcedLeitmotiv(): LeitmotivForm | undefined {
  if (typeof window === "undefined") return undefined;
  const v = new URLSearchParams(window.location.search).get("leitmotiv");
  return leitmotivFormen.find((f) => f === v);
}
