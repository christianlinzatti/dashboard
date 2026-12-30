import type { QualityPreset } from "@/lib/stage/quality";
import { UNGUELTIG, type Aufloesung, type Aufwand, type Geraet } from "./messung";

/**
 * Diagnose für „hoch“ (`/hardware`): dieselben Songstellen immer wieder, jedes Mal ohne eine andere Funktion. Der Unterschied zur vollen Stufe
 * ist, was diese Funktion je Bild kostet. Die Stufen selbst ändern vieles zugleich und verraten das nicht.
 */

/** die einzige Bühne mit spiegelndem Boden; Laser, Blinder und Live-Bildschirme hat sie auch */
export const DIAGNOSE_BUEHNE = "club";
/** Strophe: Nahaufnahme, nur dort arbeitet die Tiefenschärfe. Refrain: volles Licht und Effekte */
export const DIAGNOSE_STELLEN = [
  { name: "Strophe", von: 16_000 },
  { name: "Refrain", von: 42_000 },
] as const;
/** je Stelle erst die Bildrate, dann die Arbeit je Bild */
export const DIAGNOSE_MS = 4000;

/** `teil`: steckt schon in einer anderen Zeile, im Fazit zählt sie nicht noch einmal */
type Funktion = { id: string; name: string; ab: Partial<QualityPreset>; teil?: true };
export const FUNKTIONEN: readonly Funktion[] = [
  // ohne Nachbearbeitung glättet der Browser die Kanten selbst, wie auf „niedrig“ – das ist im Unterschied enthalten
  { id: "nachbearbeitung", name: "Bloom, Filmkorn und Tiefenschärfe", ab: { bloom: false, tiefenschaerfe: false } },
  { id: "tiefenschaerfe", name: "nur die Tiefenschärfe", ab: { tiefenschaerfe: false }, teil: true },
  { id: "spiegelung", name: "Spiegelnder Boden", ab: { reflector: false } },
  { id: "lichter", name: "Echtes Licht der Scheinwerfer", ab: { realLights: 0, blinderLight: false } },
  { id: "kegel", name: "Zwei der sechs Lichtkegel", ab: { heads: 4 } },
  { id: "laser", name: "Laser", ab: { lasers: 0 } },
  { id: "rauch", name: "Nebel und Rauch", ab: { fog: false, rauch: { ground: 0, burst: 0 } } },
  { id: "publikum", name: "Publikum", ab: { crowd: 0 } },
  { id: "bildschirme", name: "Live-Bildschirme", ab: { liveScreens: null } },
  { id: "partikel", name: "Zwei Drittel der Partikel", ab: { particles: 0.35 } },
  { id: "band", name: "Band", ab: { band: false } },
];

/** Reihenfolge der Läufe; die volle Stufe (`null`) am Anfang, in der Mitte und am Ende, weil das Gerät dabei warm wird */
const mitte = Math.ceil(FUNKTIONEN.length / 2);
export const LAEUFE: readonly (Funktion | null)[] = [null, ...FUNKTIONEN.slice(0, mitte), null, ...FUNKTIONEN.slice(mitte), null];

/** Mittel ohne die langsamsten 5 %. Kein Median: die Live-Bildschirme zeichnen nur jedes zweite Bild, der läge mal hier, mal dort */
export function aufwand(fps: number, zeiten: readonly number[]): Aufwand {
  if (!zeiten.length) return { fps, ms: 0, p95: 0 };
  const sortiert = [...zeiten].sort((a, b) => a - b);
  const n = Math.max(1, Math.floor(sortiert.length * 0.95));
  return { fps, ms: sortiert.slice(0, n).reduce((s, x) => s + x, 0) / n, p95: sortiert[n - 1]! };
}

type Zeile = {
  id: string;
  name: string;
  teil?: true;
  /** gesparte Millisekunden je Stelle; negativ, wenn es ohne langsamer war */
  spart: number[];
  /** Bildrate ohne die Funktion je Stelle */
  fps: number[];
  /** größte Ersparnis an einer Stelle */
  max: number;
  /** mehr als das Rauschen: die Funktion kostet wirklich etwas, auch wenn der volle Lauf daneben ein Ausreißer war */
  sicher: boolean;
};
type Auswertung = { voll: Aufwand[]; rauschen: number; zeilen: Zeile[] };

/** kleiner lässt sich ein Unterschied nie glauben */
const MINDEST_MS = 0.2;

/**
 * Vergleicht jeden Lauf mit der vollen Stufe zur selben Zeit (zwischen den beiden umgebenden vollen Läufen gemittelt, je näher, desto mehr).
 * Wie weit der mittlere volle Lauf von Anfang und Ende abweicht, zeigt, wie genau die Messung ist.
 */
export function werteAus(ergebnisse: readonly Aufwand[][]): Auswertung {
  const volle = LAEUFE.flatMap((f, i) => (f ? [] : [i]));
  const stellen = DIAGNOSE_STELLEN.map((_, s) => s);
  const soll = (i: number, s: number, feld: keyof Aufwand, punkte = volle) => {
    const a = punkte.findLast((v) => v <= i)!;
    const b = punkte.find((v) => v >= i)!;
    const anteil = a === b ? 0 : (i - a) / (b - a);
    return ergebnisse[a]![s]![feld] * (1 - anteil) + ergebnisse[b]![s]![feld] * anteil;
  };
  const [anfang, halb, ende] = volle as [number, number, number];
  const rauschen = Math.max(
    MINDEST_MS,
    ...stellen.map((s) => Math.abs(ergebnisse[halb]![s]!.ms - soll(halb, s, "ms", [anfang, ende]))),
  );
  const mittel = (s: number, feld: keyof Aufwand) => volle.reduce((x, v) => x + ergebnisse[v]![s]![feld], 0) / volle.length;
  const zeilen = LAEUFE.flatMap((f, i) => {
    if (!f) return [];
    const spart = stellen.map((s) => soll(i, s, "ms") - ergebnisse[i]![s]!.ms);
    const max = Math.max(...spart);
    return [{ id: f.id, name: f.name, teil: f.teil, spart, fps: ergebnisse[i]!.map((w) => w.fps), max, sicher: max > rauschen }];
  }).sort((a, b) => b.max - a.max);
  return {
    voll: stellen.map((s) => ({ fps: Math.round(mittel(s, "fps")), ms: mittel(s, "ms"), p95: mittel(s, "p95") })),
    rauschen,
    zeilen,
  };
}

export const msText = (ms: number) => `${ms.toFixed(1).replace(".", ",").replace("-", "−")} ms`;

/** so viel Zeit bleibt je Bild bei der Bildrate, ab der es flüssig aussieht */
const ZIEL_FPS = 30;

export function diagnoseFazit(a: Auswertung): string {
  const s = a.voll[0]!.ms > a.voll[1]!.ms ? 0 : 1;
  const teuerste = a.zeilen.filter((z) => z.sicher && !z.teil).slice(0, 2);
  const kern = `Auf „hoch“ kostet ein Bild ${s ? "im Refrain" : "in der Strophe"} ${msText(a.voll[s]!.ms)} Arbeit; für ${ZIEL_FPS} Bilder pro Sekunde sind ${msText(1000 / ZIEL_FPS)} da.`;
  if (a.rauschen > a.voll[s]!.ms * 0.1)
    return `${kern} Die Messung schwankt stark (± ${msText(a.rauschen)}): Beende andere Programme und miss noch einmal.`;
  if (!teuerste.length) return `${kern} Keine einzelne Funktion kostet messbar mehr als die anderen.`;
  return `${kern} Am meisten ${teuerste.length > 1 ? "kosten" : "kostet"} ${teuerste.map((z) => `„${z.name}“ (${msText(z.max)})`).join(" und ")}.`;
}

export function diagnoseAlsText(a: Auswertung, { name }: Aufloesung, geraet: Geraet | null): string {
  const jeStelle = (f: (s: number) => string) => DIAGNOSE_STELLEN.map((s, i) => `${s.name} ${f(i)}`).join(", ");
  return [
    `Sonic Stage Diagnose „hoch“, ${name}`,
    ...(geraet ? [`Grafik: ${geraet.grafik}`] : []),
    `volle Stufe: ${jeStelle((i) => `${msText(a.voll[i]!.ms)} (p95 ${msText(a.voll[i]!.p95)}, ${a.voll[i]!.fps} Bilder/s)`)}`,
    ...a.zeilen.map(
      (z) =>
        `${z.name}: ${jeStelle((i) => `${msText(z.spart[i]!)} (ohne: ${z.fps[i]} Bilder/s)`)}${z.sicher ? "" : " – nicht messbar"}`,
    ),
    `Genauigkeit: ± ${msText(a.rauschen)}`,
    geraet?.software ? UNGUELTIG.text : diagnoseFazit(a),
  ].join("\n");
}
