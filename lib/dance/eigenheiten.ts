import type { PhraseLike, Window } from "@/lib/stage/gruppentanz";
import { rng } from "./rng";

/**
 * Eigenheiten (KONZEPT Stufe 23): auffällige Figuren zeigen einmal im Song, was nur sie können – das Einhorn zaubert einen
 * Regenbogen, der Dino brüllt, dem Skelett fliegt der Kopf davon. Dafür gehören ihnen zwei Takte: Die Kamera schneidet auf
 * sie, der Verfolger folgt. Höchstens zwei Figuren je Song, mit Abstand, und nie, während die Figur selbst singt.
 *
 * Nur an den Plan angehängt, eigener Zufallsstrom. Gesten: components/stage/figur/eigenheit.ts, Teilchen:
 * lib/dance/eigenheit-teilchen.ts.
 */
export const EIGENHEITEN = {
  regenbogen: "Regenbogen",
  bruellen: "Gebrüll",
  kurzschluss: "Kurzschluss",
  fledermaeuse: "Fledermäuse",
  zauber: "Zauberei",
  rauchbombe: "Rauchbombe",
  schneesturm: "Schneesturm",
  feuer: "Feuerkopf",
  kopflos: "Kopf verloren",
  schweben: "Schwerelos",
  glitzer: "Glitzerregen",
  herzen: "Herzen",
  noten: "Notenwirbel",
  muenzen: "Goldregen",
  feuerspeien: "Feueratem",
  scratchen: "Plattenwirbel",
  mondgeheul: "Mondgeheul",
  pyramide: "Pyramide",
} as const;
export type Eigenheit = keyof typeof EIGENHEITEN;

const JE_FIGUR = new Map<string, Eigenheit>(
  (
    [
      ["regenbogen", ["einhorn"]],
      ["bruellen", ["dino-rex", "hai-kostuem", "chibi-tora"]],
      ["kurzschluss", ["retro-bot", "roboter-rob", "chibi-pixel"]],
      ["fledermaeuse", ["vampir-vlad"]],
      ["zauber", ["zauberer-zarko", "frau-hexe"]],
      ["rauchbombe", ["ninja-nori"]],
      ["schneesturm", ["schneemann", "weihnachtsmann", "rentier", "frack-pinguin"]],
      ["feuer", ["kuerbis-kopf", "punk-rocker"]],
      ["kopflos", ["knochen-kalle"]],
      ["schweben", ["astro-nova", "kosmo-alien", "mann-astronaut", "frau-scifi"]],
      ["glitzer", ["disco-king", "glitzer-diva", "disco-baer", "frau-gala"]],
      ["herzen", ["chibi-mika", "chibi-fuchsi", "chibi-hana", "chibi-momo", "chibi-rin", "chibi-sora", "chibi-kai", "chibi-leo"]],
      ["noten", ["mariachi-miguel", "tolle-teddy", "lederhosn-sepp", "dirndl-vroni", "cowboy-joe"]],
      ["muenzen", ["pirat-paula", "mann-koenig"]],
      ["feuerspeien", ["drache-drago"]],
      ["scratchen", ["kraken-dj"]],
      ["mondgeheul", ["roboterhund-rex"]],
      ["pyramide", ["pharao-ramses"]],
    ] as const
  ).flatMap(([art, ids]) => ids.map((id) => [id, art] as const)),
);

/** was diese Figur Besonderes kann (die meisten: nichts – sie haben ihre Markenzeichen) */
export const eigenheitOf = (avatarId: string): Eigenheit | undefined => JE_FIGUR.get(avatarId);

export type EigenMoment = { id: string; art: Eigenheit; startMs: number; endMs: number };

const BARS = 2;
/** so viele Figuren je Song, und so viele Takte dazwischen */
const HOECHSTENS = 2;
const ABSTAND_BARS = 8;

export function planEigenheiten(
  phrases: ReadonlyArray<PhraseLike & { solo?: string }>,
  {
    barMs,
    order,
    singt,
    busy,
    seed,
  }: {
    barMs: number;
    order: readonly string[];
    /** wann eine Figur singt */
    singt: (id: string) => readonly { startMs: number; endMs: number }[];
    busy: readonly Window[];
    seed: string;
  },
): EigenMoment[] {
  const figuren = order.filter((id) => JE_FIGUR.has(id));
  if (!figuren.length) return [];
  const len = BARS * barMs;
  const frei = (von: number, bis: number, fenster: readonly Window[]) =>
    !fenster.some((b) => b && b.startMs < bis && b.endMs > von);
  const stellen: number[] = [];
  for (const p of phrases) {
    // im Band-Solo gehört die Kamera dem Musiker
    if (p.section === "intro" || p.section === "outro" || p.solo || p.energy < 1 || p.startMs < 4 * barMs) continue;
    // der Einsatz des Refrains gehört Spot und Publikum (chorusEntryShotAt)
    for (let at = p.startMs + (p.section === "chorus" ? 4 : 2) * barMs; at + len <= p.endMs + 1; at += 2 * barMs)
      if (frei(at - barMs, at + len + barMs, busy)) stellen.push(at);
  }
  const r = rng(`${seed}:eigenheiten`);
  const mischen = <T>(xs: T[]) =>
    xs
      .map((x) => [r.next(), x] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, x]) => x);
  const zufall = mischen(stellen);
  const out: EigenMoment[] = [];
  for (const id of mischen(figuren)) {
    if (out.length >= HOECHSTENS) break;
    const zeilen = singt(id);
    const at = zufall.find((s) => out.every((e) => Math.abs(e.startMs - s) >= ABSTAND_BARS * barMs) && frei(s, s + len, zeilen));
    if (at !== undefined) out.push({ id, art: JE_FIGUR.get(id)!, startMs: at, endMs: at + len });
  }
  return out.sort((a, b) => a.startMs - b.startMs);
}

/** Schläge, die jede Eigenheit dauert – unabhängig vom Takt des Songs (die Gesten rechnen damit) */
export const EIGEN_BEATS = 8;

type Gang = { outStartMs: number; backEndMs: number } | null;
type MitEigenheiten = {
  eigenheiten?: readonly EigenMoment[];
  /** Wege und Drohnen kommen erst mit der Bühne dazu (lib/stage/staging.ts) */
  staging?: { runway?: Gang; instrumentalRunway?: Gang; akustik?: Gang; drones?: Window };
};

/** die Eigenheiten, die wirklich kommen: nicht, während jemand auf dem Laufsteg ist oder die Drohnen fliegen */
export function eigenheitenOf(c: MitEigenheiten): readonly EigenMoment[] {
  if (!c.eigenheiten) return [];
  const { runway, instrumentalRunway, akustik, drones } = c.staging ?? {};
  return c.eigenheiten.filter(
    (e) =>
      ![runway, instrumentalRunway, akustik].some((g) => g && g.outStartMs < e.endMs && g.backEndMs > e.startMs) &&
      !(drones && drones.startMs < e.endMs && drones.endMs > e.startMs),
  );
}

/** laufende Eigenheit: `b` = Fortschritt in Schlägen 0..EIGEN_BEATS, `amount` = Hüllkurve der Geste */
export function eigenheitAt(c: MitEigenheiten, t: number): (EigenMoment & { b: number; amount: number }) | null {
  // meistens läuft keine – dann ohne die Prüfung der Bühne zurück
  if (!c.eigenheiten?.some((x) => t >= x.startMs && t < x.endMs)) return null;
  const e = eigenheitenOf(c).find((x) => t >= x.startMs && t < x.endMs);
  if (!e) return null;
  const b = ((t - e.startMs) / (e.endMs - e.startMs)) * EIGEN_BEATS;
  return { ...e, b, amount: Math.max(0, Math.min(1, b / 0.7, (EIGEN_BEATS - b) / 0.8)) };
}
