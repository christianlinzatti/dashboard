import { z } from "zod";
import { GENAUER } from "@/lib/audio/lock";
import type { Section } from "@/lib/song-context/basis";

/**
 * Die Eins im Takt: wo in einem Song die Takte beginnen, gehört vom Mikrofon (lib/audio/eins-ohr.ts).
 *
 * Ohne sie beginnt ein Teil dort, wo im Songtext seine erste Zeile steht – der Gesang setzt aber oft vor oder nach der Eins ein, und große
 * Moves, Lichtwechsel und Schnitte kamen im Takt, aber ein bis zwei Schläge daneben (gemessen an 45 Songs: nur in 31 von 100 Sekunden
 * richtig, geraten wären 25). Mit ihr rückt jeder Teil auf die nächste Eins, höchstens zwei Schläge weit.
 */
const ms = z
  .number()
  .nonnegative()
  .max(4 * 3600_000);
/** Alle paar Sekunden eine gehörte Eins (Songzeit, ms) und das Tempo dazu: so stört es nicht, wenn eine Band schneller wird */
export const einsenSchema = z.object({ stellen: z.array(ms).min(1).max(120), bpm: z.number().min(40).max(250) });
export type Einsen = z.infer<typeof einsenSchema>;
/** `abMs` nur im laufenden Song (nie gespeichert): erst danach richtet sich die Bühne nach ihr */
export const gemerkteEinsenSchema = einsenSchema.extend({ seen: z.number().int().positive(), abMs: z.number().optional() });
export type GemerkteEinsen = z.infer<typeof gemerkteEinsenSchema>;

/** so dicht (ms) werden Einsen gemerkt */
const JE_MS = 8000;
/** ab hier (Schläge) ist es eine andere Eins */
const ANDERE = 0.5;
/**
 * So weit (Takte) darf der Abstand zweier Einsen neben ganzen Takten liegen, damit er etwas über die Taktlänge sagt: knapp unter einem
 * Schlag, denn das Mikrofon rastet auch einmal zwei Prozent neben dem Tempo ein
 */
const GANZ = 0.2;

const gleichesTempo = (a: number, b: number) => Math.abs(a / b - 1) <= GENAUER;

/** Genaue Länge eines Takts (ms) aus den Abständen der Einsen – das Tempo ist nur auf ganze BPM bekannt */
function taktLaenge({ stellen, bpm }: Einsen): number {
  const grob = 240_000 / bpm;
  let weg = 0;
  let takte = 0;
  for (let i = 1; i < stellen.length; i++) {
    const d = stellen[i]! - stellen[i - 1]!;
    const n = Math.round(d / grob);
    if (!n || Math.abs(d / grob - n) > GANZ) continue;
    weg += d;
    takte += n;
  }
  return takte ? weg / takte : grob;
}

/** Eins, die `t` am nächsten liegt, von der nächsten gehörten aus gezählt */
function naechsteEins(e: Einsen, t: number): number {
  const takt = taktLaenge(e);
  const nah = e.stellen.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
  return nah + Math.round((t - nah) / takt) * takt;
}

/** Abstand (Schläge) von `t` zur nächsten Eins */
const daneben = (e: Einsen, t: number) => Math.abs(naechsteEins(e, t) - t) / (60_000 / e.bpm);

/** Nennen beide an der Songzeit `t` eine andere Eins? */
export const andereEins = (a: Einsen, b: Einsen, t: number) =>
  !gleichesTempo(a.bpm, b.bpm) || daneben(a, naechsteEins(b, t)) >= ANDERE;

/** Sammelt im laufenden Song die gehörten Einsen */
export class EinsenSammler {
  private je = new Map<number, number>();
  private bpm = 0;

  /** true: an einer neuen Stelle im Song */
  dazu(t: number, bpm: number): boolean {
    if (t < 0) return false;
    if (!gleichesTempo(bpm, this.bpm)) this.je.clear();
    this.bpm = bpm;
    const i = Math.floor(t / JE_MS);
    const neu = !this.je.has(i);
    this.je.set(i, Math.round(t));
    return neu;
  }

  /** null: noch keine gehört. Eine, der die davor und die danach widersprechen, hat sich verhört */
  einsen(): Einsen | null {
    const alle = [...this.je.values()].sort((a, b) => a - b);
    const einig = (a: number, b: number) => daneben({ stellen: [a], bpm: this.bpm }, b) < ANDERE;
    const stellen = alle.filter((t, i) => {
      const [davor, danach] = [alle[i - 1], alle[i + 1]];
      return davor === undefined || danach === undefined || einig(davor, t) || einig(t, danach) || !einig(davor, danach);
    });
    const e = { stellen: stellen.slice(0, 120), bpm: this.bpm };
    return einsenSchema.safeParse(e).success ? e : null;
  }
}

const STIMMEN_MAX = 6;

/** Messung einrechnen: dieselben Einsen bestätigen sich, andere nehmen eine Stimme weg; erst ohne Stimmen gelten die neuen */
export function mergeEinsen(alt: GemerkteEinsen | undefined, neu: Einsen | undefined): GemerkteEinsen | undefined {
  if (!neu || !alt) return neu ? { ...neu, seen: 1 } : alt;
  const gleich = neu.stellen.filter((t) => daneben(alt, t) < ANDERE).length;
  if (gleichesTempo(neu.bpm, alt.bpm) && gleich * 2 > neu.stellen.length) {
    const mehr = neu.stellen.length >= alt.stellen.length ? neu : alt;
    return { stellen: mehr.stellen, bpm: mehr.bpm, seen: Math.min(STIMMEN_MAX, alt.seen + 1) };
  }
  return alt.seen > 1 ? { ...alt, seen: alt.seen - 1 } : { ...neu, seen: 1 };
}

/**
 * Rückt eine Songzeit auf die nächste Eins (höchstens zwei Schläge); was schon läuft (`abMs`), bleibt, wo es ist.
 * null: keine bekannt, oder es wird in einem anderen Tempo getanzt.
 */
export function aufEins(e: GemerkteEinsen | undefined, bpm: number): ((t: number) => number) | null {
  if (!e || !gleichesTempo(e.bpm, bpm)) return null;
  return (t) => (t > (e.abMs ?? -Infinity) ? Math.round(naechsteEins(e, t)) : t);
}

/**
 * Abschnitte auf die Einsen rücken (`auf` aus `aufEins`). Der erste beginnt auf der letzten Eins vor dem Songanfang (bis zu einem Takt
 * unter null): So zählen Tänze, Licht und Kamera auch im Intro im Takt der Musik, ohne dass am Anfang etwas fehlt.
 */
export function abschnitteAufEins(sections: Section[], auf: (t: number) => number, barMs: number): Section[] {
  const ab: number[] = [];
  for (const { startMs } of sections) {
    const eins = auf(startMs);
    const t = !ab.length && startMs === 0 && eins > 0 ? auf(eins - barMs) : eins;
    // zwei Teile auf derselben Eins: der zweite einen Takt später, sonst bliebe vom ersten nichts
    ab.push(t !== startMs && t < (ab.at(-1) ?? -Infinity) + barMs / 2 ? auf(t + barMs) : t);
  }
  const ende = sections.at(-1)?.endMs ?? 0;
  const neu = sections.map((s, i) => ({ ...s, startMs: ab[i]!, endMs: ab[i + 1] ?? ende })).filter((s) => s.endMs > s.startMs);
  // vom ersten Teil bliebe nur ein Augenblick zu sehen: der zweite beginnt schon vor dem Songanfang
  const [erster, zweiter] = neu;
  if (!erster || !zweiter || erster.startMs === 0 || erster.endMs > barMs / 2) return neu;
  return [{ ...zweiter, startMs: erster.startMs }, ...neu.slice(2)];
}
