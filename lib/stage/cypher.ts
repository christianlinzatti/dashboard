import { easeInOut, lerp2, type Vec2 } from "@/lib/dance/formations";
import {
  kurz,
  tanzFenster,
  tanzRand,
  tanzZeit,
  type Gruppentanz,
  type PhraseLike,
  type Window,
  type Zeitmass,
} from "./gruppentanz";

/**
 * Cypher (KONZEPT Stufe 24, „Rap-Momente“): Die Crew stellt sich acht Takte lang in einen Kreis, der zum Publikum offen ist. Alle zwei
 * Takte geht einer in die Mitte und zeigt, was er kann – erst im Stehen, dann am Boden, zuletzt der Lead. Die anderen schauen zu,
 * federn in den Knien und klatschen auf Zwei und Vier.
 *
 * Er liegt im Instrumentalteil oder in einer Strophe ab der zweiten: Dort steht sonst kein Moment an, und der Lead rappt vom Rand weiter.
 * Eigener Zufall, nur an den Plan angehängt.
 */
export type Cypher = Gruppentanz & {
  /** Plätze im Kreis von links nach rechts im Bild */
  kreis: readonly string[];
  /** wer der Reihe nach in die Mitte geht, und womit: zwei Clips zu je einem Takt */
  runden: ReadonlyArray<{ id: string; clips: readonly [string, string] }>;
};

/** am Rand: federn, auf Zwei und Vier klatschen */
export const RAND_CLIP = "Eigen_CypherRand";
const RAND_BEATS = 8;
const STEHEND = ["Eigen_Toprock", "Eigen_Shoot", "Eigen_TrapSprung", "Mixamo_BreakdanceUprock_2", "Mixamo_Breakdance"] as const;
const AM_BODEN = ["Mixamo_BreakdanceFreezes", "Mixamo_CrosslegFreeze", "Mixamo_BreakdanceFreezeVar1"] as const;
/** ab hier (s) geht es in diesen Aufnahmen an den Boden, davor wird nur angetanzt */
const AB: Record<string, number> = { Mixamo_BreakdanceFreezes: 1.6, Mixamo_BreakdanceFreezeVar1: 0.7 };
/** der Lead hat das Mikrofon in der Hand und bleibt auf den Beinen */
const LEAD = ["Eigen_CabbagePatch", "Eigen_Ansage"] as const;

const CHANCE = 0.65;
const BARS = 8;
const RUNDEN = 4;
/** eine Runde (Schläge): zwei Takte */
const RUNDE = 8;
/** Mitte und Radius des Kreises (m); er öffnet sich nach vorn */
const MITTE = [0, 0.35] as const;
const RADIUS = 1.5;
/** so weit (Rad, von hinten gemessen) reicht er auf jeder Seite nach vorn */
const BOGEN = 1.75;
/** so lange (Schläge) dauert der Weg in die Mitte, halb vor und halb nach dem Wechsel */
const WEG = 2.4;

const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));

export function planCypher(
  phrases: readonly PhraseLike[],
  barMs: number,
  {
    ids,
    zufall,
    force,
    busy = [],
  }: {
    /** der Lead zuerst */
    ids: readonly string[];
    zufall: { next(): number; pick<T>(liste: readonly T[]): T };
    force?: boolean;
    busy?: readonly Window[];
  },
): Cypher | null {
  const roll = zufall.next();
  if (ids.length < 3 || (!force && roll >= CHANCE)) return null;
  const w = tanzFenster(phrases, barMs, BARS, busy, { wo: "strophe" });
  if (!w) return null;
  const x = (id: string) => w.davor.positions[id]?.[0] ?? 0;
  const [lead, ...andere] = ids as [string, ...string[]];
  // jeder Tänzer zeigt etwas anderes
  const stehend = [...STEHEND];
  const boden = [...AM_BODEN];
  const nimm = (liste: string[]) => liste.splice(Math.floor(zufall.next() * liste.length), 1)[0]!;
  const runden = Array.from({ length: RUNDEN }, (_, i) =>
    i === RUNDEN - 1
      ? { id: lead, clips: LEAD }
      : { id: andere[i % andere.length]!, clips: [nimm(stehend), nimm(boden)] as const },
  );
  return { startMs: w.startMs, endMs: w.endMs, kreis: [...ids].sort((a, b) => x(a) - x(b)), runden };
}

type MitCypher = Zeitmass & { cypher?: Cypher };

type CypherStand = {
  /** wie weit alle im Kreis stehen (einen Takt hinein, einen hinaus) und wie weit die Schritte laufen (einen Schlag), je 0..1 */
  platz: number;
  tanz: number;
  /** Schläge seit Beginn */
  b: number;
  /** wie weit jeder in der Mitte steht 0..1 */
  mitte: Record<string, number>;
};

/** Cypher zur Songzeit t; null außerhalb */
function cypherAt(c: MitCypher, songMs: number): CypherStand | null {
  const k = c.cypher;
  const t = tanzZeit(k, c, songMs);
  if (!k || t === null) return null;
  const b = Math.max(0, Math.min(RUNDEN * RUNDE, (t - k.startMs) / c.beatMs));
  const mitte: Record<string, number> = Object.fromEntries(k.kreis.map((id) => [id, 0]));
  k.runden.forEach(({ id }, i) => {
    const rein = weich((b - i * RUNDE) / WEG + 0.5);
    const raus = weich(((i + 1) * RUNDE - b) / WEG + 0.5);
    mitte[id] = Math.max(mitte[id] ?? 0, Math.min(rein, raus));
  });
  return { platz: easeInOut(tanzRand(k, t, c.barMs)), tanz: easeInOut(tanzRand(k, t, c.beatMs)), b, mitte };
}

/** Mitte des Kreises, solange einer darin tanzt: dorthin leuchtet der Verfolger */
export function cypherMitteAt(c: MitCypher, t: number): [number, number] | null {
  return (cypherAt(c, t)?.tanz ?? 0) > 0.5 ? [...MITTE] : null;
}

/** Winkel auf dem Kreis (Rad, 0 = hinten, links im Bild negativ) */
function winkel(k: Cypher, id: string): number {
  const i = k.kreis.indexOf(id);
  return ((2 * i) / (k.kreis.length - 1) - 1) * BOGEN;
}

export function cypherPlaetze(c: MitCypher, t: number, base: Record<string, Vec2>): Record<string, Vec2> {
  const s = cypherAt(c, t);
  if (!s) return base;
  const out = { ...base };
  for (const id of c.cypher!.kreis) {
    const a = winkel(c.cypher!, id);
    const r = RADIUS * (1 - (s.mitte[id] ?? 0));
    if (base[id]) out[id] = lerp2(base[id], [MITTE[0] + r * Math.sin(a), MITTE[1] - r * Math.cos(a)], s.platz);
  }
  return out;
}

/** Am Rand schauen alle in die Mitte, in der Mitte zum Publikum */
export function cypherBlick(c: MitCypher, id: string, t: number, sonst: number): number {
  const s = cypherAt(c, t);
  if (!s || !c.cypher!.kreis.includes(id)) return sonst;
  const zurMitte = -winkel(c.cypher!, id) * (1 - (s.mitte[id] ?? 0));
  return sonst + kurz(zurMitte - sonst) * s.platz;
}

/** Schritte einer Figur mit Gewichten (zusammen `tanz`); null, wenn sie nicht mittanzt */
export function cypherSchritte(
  c: MitCypher,
  id: string,
  t: number,
): Array<{ clip: string; time: number; weight: number }> | null {
  const s = cypherAt(c, t);
  if (!s?.tanz || !c.cypher!.kreis.includes(id)) return null;
  const { b } = s;
  const teile = new Map<string, { clip: string; time: number; weight: number }>();
  let rest = 1;
  c.cypher!.runden.forEach((r, i) => {
    if (r.id !== id) return;
    const seit = b - i * RUNDE;
    // einen Schlag nach dem Wechsel tanzt er, einen davor steht er wieder auf; zur Hälfte geht es an den Boden
    const da = Math.min(weich(seit), weich(RUNDE + 0.5 - seit));
    if (da <= 0) return;
    const unten = weich(seit - RUNDE / 2 + 0.5);
    for (const [j, w] of [
      [0, 1 - unten],
      [1, unten],
    ] as const)
      if (w > 0)
        teile.set(`${i}:${j}`, {
          clip: r.clips[j],
          time: (AB[r.clips[j]] ?? 0) + Math.max(0, seit - (j * RUNDE) / 2) / 2,
          weight: da * w,
        });
    rest -= da;
  });
  if (rest > 0) teile.set("rand", { clip: RAND_CLIP, time: (b % RAND_BEATS) / 2, weight: rest });
  return [...teile.values()].map((l) => ({ ...l, weight: l.weight * s.tanz }));
}

export const cypherClips = (k: Cypher): string[] => [RAND_CLIP, ...new Set(k.runden.flatMap((r) => r.clips))];

/** Kamera: beim Aufstellen die ganze Bühne, dann von oben auf den Kreis, von unten auf den Tänzer, von der Seite, zuletzt nah am Lead */
export function cypherShotAt(c: MitCypher, t: number): "totale" | "vogel" | "untersicht" | "seite" | "halbnah" | null {
  const k = c.cypher;
  if (!k || t < k.startMs - c.barMs || t >= k.endMs) return null;
  const bars = (t - k.startMs) / c.barMs;
  return bars < 0 ? "totale" : bars < 2 ? "vogel" : bars < 4 ? "untersicht" : bars < 6 ? "seite" : "halbnah";
}
