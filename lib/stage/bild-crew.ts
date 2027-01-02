import type { Choreography } from "@/lib/dance/typen";
import type { SongStatic } from "@/lib/song-context/schema";
import { anlaesse, type Strecke } from "./bild-publikum";
import type { Window } from "./gruppentanz";
import type { Bildflaeche } from "./himmelsbild";

/**
 * Die Crew reagiert auf das Wandbild (lib/stage/songbild.ts), wie das Publikum (bild-publikum.ts) – in kurzen Einlagen von zwei oder
 * vier Takten, die Beine tanzen weiter:
 *
 * - schirm (Regen, Gewitter): Regenschirme auf, wiegen, nach vorn drehen, über die Schulter
 * - brille (Strand): Sonnenbrille auf und ins Publikum zeigen; sie bleibt auf, bis der Strand geht, danach steckt sie im Haar
 * - feuerwerk: zur Wand umdrehen, hinaufzeigen und jubeln
 * - sterne (Sterne, Mond): Blick nach oben, eine Hand fährt den Himmel entlang
 *
 * Ohne Zufall, nur aus Song und Choreografie; nie neben einem anderen Moment. Gesten: components/stage/figur/bild.ts.
 */
const EINLAGEN = {
  schirm: { anlass: "regen", takte: 4, hoechstens: 3, name: "Regenschirme" },
  brille: { anlass: "strand", takte: 2, hoechstens: 3, name: "Sonnenbrillen" },
  feuerwerk: { anlass: "feuerwerk", takte: 2, hoechstens: 3, name: "Blick zum Feuerwerk" },
  sterne: { anlass: "sterne", takte: 2, hoechstens: 2, name: "Blick zu den Sternen" },
} as const;
type EinlageArt = keyof typeof EINLAGEN;
export type Einlage = { art: EinlageArt; startMs: number; endMs: number };

/** so viele Takte liegen mindestens zwischen zwei Einlagen */
const ABSTAND_TAKTE = 6;

/** Zeiten, in denen die Crew schon etwas Besonderes tut */
export function belegt(c: Choreography): Window[] {
  const { runway, instrumentalRunway, akustik } = c.staging ?? {};
  return [
    c.vorspann && { startMs: 0, endMs: c.vorspann.einsatzMs },
    c.stromausfall,
    c.kostuem,
    c.singAlong,
    c.publikumsbad,
    c.leuchtanzug,
    c.duell,
    c.kreistanz,
    c.polonaise,
    c.linedance,
    c.paartanz,
    c.arminarm,
    c.cypher,
    c.rudern,
    c.gast && { startMs: c.gast.inMs, endMs: c.gast.outMs },
    c.fan?.buehne && { startMs: c.fan.buehne.inMs, endMs: c.fan.buehne.outMs },
    ...(c.eigenheiten ?? []),
    ...[runway, instrumentalRunway, akustik].map((g) => g && { startMs: g.outStartMs, endMs: g.backEndMs }),
    // vor dem großen Einsatz halten alle inne, danach jubeln sie
    ...c.climaxes.map((k) => ({ startMs: k.atMs - c.barMs, endMs: k.atMs + 2 * c.barMs })),
  ];
}

const gemerkt = new WeakMap<object, WeakMap<object, Einlage[]>>();
/** alle Einlagen des Songs, je Song und Choreografie einmal gerechnet */
export function einlagen(song: SongStatic, c: Choreography): readonly Einlage[] {
  let je = gemerkt.get(song);
  if (!je) gemerkt.set(song, (je = new WeakMap()));
  let alle = je.get(c);
  if (!alle) je.set(c, (alle = planeEinlagen(anlaesse(song), c)));
  return alle;
}

function planeEinlagen(strecken: ReturnType<typeof anlaesse>, c: Choreography): Einlage[] {
  const busy = belegt(c);
  const out: Einlage[] = [];
  for (const [art, { anlass, takte, hoechstens }] of Object.entries(EINLAGEN) as Array<
    [EinlageArt, (typeof EINLAGEN)[EinlageArt]]
  >) {
    const len = takte * c.barMs;
    let schon = 0;
    c.phrases.forEach((p, i) => {
      if (p.section === "intro" || p.section === "outro") return;
      // der Einsatz des Refrains gehört Jubel und Leitmotiv
      const ab = p.section === "chorus" && c.phrases[i - 1]?.section !== "chorus" ? 4 : 0;
      for (let at = p.startMs + ab * c.barMs; at + len <= p.endMs + 1 && schon < hoechstens; at += 2 * c.barMs) {
        const bis = at + len;
        const strecke = strecken[anlass].find(([von, ende]) => von <= at && bis <= ende);
        // die Brille bleibt auf: einmal je Strecke genügt
        if (!strecke || (art === "brille" && out.some((e) => e.art === art && e.startMs >= strecke[0]))) continue;
        if (busy.some((b) => b && b.startMs < bis && b.endMs > at)) continue;
        const rand = ABSTAND_TAKTE * c.barMs;
        if (out.some((e) => e.startMs < bis + rand && e.endMs > at - rand)) continue;
        out.push({ art, startMs: at, endMs: bis });
        schon++;
      }
    });
  }
  return out.sort((a, b) => a.startMs - b.startMs);
}

/** laufende Einlage: `b` = Schlag darin (vier je Takt, auch im Walzer), `amount` = Hüllkurve der Geste */
export type LaufendeEinlage = { art: EinlageArt; b: number; amount: number };
export function einlageAt(alle: readonly Einlage[], t: number): LaufendeEinlage | null {
  const e = alle.find((x) => t >= x.startMs && t < x.endMs);
  if (!e) return null;
  const schlaege = EINLAGEN[e.art].takte * 4;
  const b = ((t - e.startMs) / (e.endMs - e.startMs)) * schlaege;
  return { art: e.art, b, amount: Math.max(0, Math.min(1, b / 0.7, (schlaege - b) / 0.8)) };
}

/** Was die Crew gerade tut; ohne LED-Wand gibt es nur zu sehen, was am Himmel steht: das Feuerwerk (der Regen fehlt dort) */
export function crewBildAt(alle: readonly Einlage[], strand: readonly Strecke[], t: number, flaeche: Bildflaeche) {
  const einlage = einlageAt(alle, t);
  if (flaeche.wand) return { einlage, brille: brilleAt(alle, strand, t) };
  return { einlage: einlage?.art === "feuerwerk" && flaeche.himmel.includes("feuerwerk") ? einlage : null, brille: null };
}

/** ab diesem Schlag hat die Hand die Brille am Kopf, dann schiebt sie sie herunter */
const BRILLE_DA = 1.4;
const BRILLE_RUNTER = [2, 3.2] as const;
const INS_HAAR_MS = 700;

/** Wo die Sonnenbrille sitzt: 1 vor den Augen, 0 im Haar, null = noch nicht aufgesetzt */
export function brilleAt(alle: readonly Einlage[], strand: readonly Strecke[], t: number): number | null {
  const bisher = alle.filter((e) => e.art === "brille" && e.startMs <= t);
  const e = bisher.at(-1);
  if (!e) return null;
  const b = ((t - e.startMs) / (e.endMs - e.startMs)) * EINLAGEN.brille.takte * 4;
  if (b < BRILLE_DA && bisher.length < 2) return null;
  const ende = strand.find(([von, bis]) => von <= e.startMs && e.startMs < bis)?.[1] ?? e.endMs;
  const w = Math.min(1, (b - BRILLE_RUNTER[0]) / (BRILLE_RUNTER[1] - BRILLE_RUNTER[0]), 1 - (t - ende) / INS_HAAR_MS);
  const u = Math.max(0, w);
  return u * u * (3 - 2 * u);
}

/** fürs Debug-Panel */
export const einlageName = (art: string | undefined) =>
  art && Object.hasOwn(EINLAGEN, art) ? EINLAGEN[art as EinlageArt].name : "";
