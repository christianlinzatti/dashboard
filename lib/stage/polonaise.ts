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
 * Polonaise (KONZEPT Stufe 19, „Lücken im Repertoire“): In Schlager- und Karnevalssongen zieht die Crew einmal im Song acht
 * Takte lang hintereinander über die Bühne, die Hände auf den Schultern des Vordermanns – drei Schritte, dann ein Kick zur
 * Seite. Der Lead führt sie einmal im Oval herum, am Ende steht jeder wieder dort, wo die Schlange begann.
 *
 * Der Weg (`gang`) und die Schritte des Clips `Eigen_Polonaise` (scripts/eigene-taenze) kommen aus derselben Rechnung,
 * damit die Füße nicht rutschen. Eigener Zufall, nur an den Plan angehängt.
 */
export type Polonaise = Gruppentanz & {
  /** die Schlange, der Lead voran */
  reihe: readonly string[];
  /** wohin sie vorn am Publikum entlang losgeht: 1 = nach rechts im Bild, −1 = nach links */
  richtung: 1 | -1;
};

export const POLONAISE_CLIP = "Eigen_Polonaise";
const STIL =
  /schlager|karneval|fasching|k(ö|oe)lsch|volksmusik|volkst(ü|ue)mlich|oktoberfest|mallorca|ballermann|apr[eè]s[ -]?ski|polonaise|conga/i;
/** Anteil der passenden Songs, je Song fest */
const CHANCE = 0.6;
const BARS = 8;
/** Drei Schritte und ein Kick (Schläge); nach zwei davon ist wieder derselbe Fuß dran – so lang ist der Clip */
const FIGUR = 4;
export const POLONAISE_SCHLAEGE = 2 * FIGUR;

/** Oval auf der Bühne: halbe Länge der Geraden, Halbkreise an den Enden, Mitte (m) – hinten bleibt Platz für die Band */
const GERADE = 1.25;
const BOGEN = 0.85;
const MITTE_Z = 0.3;
const RUND = 4 * GERADE + 2 * Math.PI * BOGEN;
/** Abstand zum Vordermann (m) */
const ABSTAND = 0.58;
/** Weg je Figur: nach acht Takten ist die Schlange einmal herum */
const JE_FIGUR = RUND / BARS;
/** wie stark der Zug beim Kick bremst 0..1 */
const BREMSE = 0.65;

/** Weg (m) nach b Schlägen: beim Kick auf Schlag 4, 8 … wird die Schlange langsam, dazwischen schneller */
export const gang = (b: number) => (JE_FIGUR / FIGUR) * (b - ((BREMSE * 2) / Math.PI) * (Math.sin((Math.PI * (b - 3)) / 2) - 1));

/** Polonaise im Song; `roll` 0..1 ist der Zufall des Songs, `force` (Demo) übergeht Musikrichtung und Zufall */
export function planPolonaise(
  phrases: readonly PhraseLike[],
  barMs: number,
  {
    ids,
    genres,
    ruhig,
    roll,
    force,
    busy = [],
  }: {
    ids: readonly string[];
    genres: readonly string[];
    /** Ballade oder Durchatmen */
    ruhig?: boolean;
    roll: number;
    force?: boolean;
    busy?: readonly Window[];
  },
): Polonaise | null {
  if (ids.length < 3 || (!force && (ruhig || roll >= CHANCE || !genres.some((g) => STIL.test(g))))) return null;
  const w = tanzFenster(phrases, barMs, BARS, busy);
  if (!w) return null;
  // zu der Seite, auf der der Lead schon steht; dahinter reiht sich ein, wer am nächsten ist
  const x = (id: string) => w.davor.positions[id]?.[0] ?? 0;
  const [lead, ...andere] = ids;
  const mitte = andere.reduce((s, id) => s + x(id), 0) / andere.length;
  const richtung = x(lead!) < mitte - 0.05 ? -1 : 1;
  return {
    startMs: w.startMs,
    endMs: w.endMs,
    richtung,
    reihe: [lead!, ...andere.sort((a, b) => richtung * (x(b) - x(a)))],
  };
}

type MitPolonaise = Zeitmass & { polonaise?: Polonaise };

/** Ort und Blickrichtung (rotation.y) auf dem Oval nach s Metern; 0 ist vorn in der Mitte, zuerst geht es nach rechts */
function oval(s: number): { ort: Vec2; blick: number } {
  const bogen = Math.PI * BOGEN;
  let r = (((s + GERADE) % RUND) + RUND) % RUND;
  if (r < 2 * GERADE) return { ort: [r - GERADE, MITTE_Z + BOGEN], blick: Math.PI / 2 };
  r -= 2 * GERADE;
  if (r < bogen) {
    const a = r / BOGEN;
    return { ort: [GERADE + BOGEN * Math.sin(a), MITTE_Z + BOGEN * Math.cos(a)], blick: Math.PI / 2 + a };
  }
  r -= bogen;
  if (r < 2 * GERADE) return { ort: [GERADE - r, MITTE_Z - BOGEN], blick: -Math.PI / 2 };
  const a = (r - 2 * GERADE) / BOGEN;
  return { ort: [-GERADE - BOGEN * Math.sin(a), MITTE_Z - BOGEN * Math.cos(a)], blick: a - Math.PI / 2 };
}

type PolonaiseState = {
  /** wie weit alle in der Schlange stehen 0..1 (einen Takt hinein, einen hinaus) */
  platz: number;
  /** wie weit die Schritte laufen 0..1 (einen Schlag) – und die Hände auf den Schultern liegen */
  tanz: number;
  /** Zeit im Clip (s) */
  zeit: number;
  /** Platz und Blickrichtung je Figur */
  schlange: Record<string, { ort: Vec2; blick: number }>;
};

/** Polonaise zur Songzeit t; null außerhalb */
export function polonaiseAt(c: MitPolonaise, songMs: number): PolonaiseState | null {
  const k = c.polonaise;
  const t = tanzZeit(k, c, songMs);
  if (!k || t === null) return null;
  const b = Math.max(0, Math.min(BARS * FIGUR, (t - k.startMs) / c.beatMs));
  // die Schlange steht zu Beginn mittig vor dem Publikum
  const lead = ((k.reihe.length - 1) / 2) * ABSTAND + gang(b);
  const schlange = Object.fromEntries(
    k.reihe.map((id, i) => {
      const { ort, blick } = oval(lead - i * ABSTAND);
      return [id, { ort: [k.richtung * ort[0], ort[1]] as Vec2, blick: k.richtung * blick }];
    }),
  );
  return {
    platz: easeInOut(tanzRand(k, t, c.barMs)),
    tanz: easeInOut(tanzRand(k, t, c.beatMs)),
    zeit: (b % POLONAISE_SCHLAEGE) / 2,
    schlange,
  };
}

/** Plätze (Bühnenraum) in der Schlange – ersetzt alle anderen Aufstellungen, solange sie läuft */
export function polonaisePlaetze(c: MitPolonaise, t: number, base: Record<string, Vec2>): Record<string, Vec2> {
  const s = polonaiseAt(c, t);
  if (!s) return base;
  const out = { ...base };
  for (const [id, { ort }] of Object.entries(s.schlange)) if (base[id]) out[id] = lerp2(base[id], ort, s.platz);
  return out;
}

/** Blickrichtung (rotation.y) in Gehrichtung; `sonst` ist die Drehung ohne die Polonaise */
export function polonaiseBlick(c: MitPolonaise, id: string, t: number, sonst: number): number {
  const s = polonaiseAt(c, t);
  const platz = s?.schlange[id];
  return platz ? sonst + kurz(platz.blick - sonst) * s!.platz : sonst;
}

/** Wer vor wem geht */
export const vordermann = ({ reihe }: Polonaise): Record<string, string> =>
  Object.fromEntries(reihe.slice(1).map((id, i) => [id, reihe[i]!]));

/** Kamera: nah, solange sie vorn vorbeizieht, sonst von oben und aus der Totalen – in den Kurven stünde sie sonst am Bildrand */
export function polonaiseShotAt(c: MitPolonaise, t: number): "vogel" | "totale" | "halbnah" | null {
  const k = c.polonaise;
  if (!k || t < k.startMs - c.barMs || t >= k.endMs) return null;
  const bars = (t - k.startMs) / c.barMs;
  return bars < 0 ? "totale" : bars < 2 ? "halbnah" : bars < 4 ? "vogel" : bars < 6 ? "totale" : "halbnah";
}

/** Demo und Sichtprüfung: ?polonaise=1 */
export function forcedPolonaise(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("polonaise") === "1";
}
