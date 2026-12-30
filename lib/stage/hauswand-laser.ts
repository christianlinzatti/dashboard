import { rng } from "@/lib/dance/rng";
import type { Choreography, Wandfigur, Wandlaser } from "@/lib/dance/typen";
import { HAEUSER } from "@/lib/stage/hinterhof";
import { puls, RUHE, satz, type Punkt, type Strahl } from "@/lib/stage/laser-show";
import { TRUSS_Y, TRUSS_Z } from "@/lib/stage/masse";
import { fensterAt } from "@/lib/stage/signature";
import type { LightFrame } from "@/lib/stage/typen";

/**
 * Laser im Hinterhof (KONZEPT Stufe 24): Im Refrain malen zwei Laser von den Enden der Traverse auf die Plattenbauten ringsum.
 *
 * - **Zacken**: zwei Zickzacklinien laufen gegeneinander um den Hof, mit jedem Schlag schlagen sie aus
 * - **Etagen**: Linien rund um den Hof klettern mit jedem Schlag ein Stockwerk höher
 * - **Fenster**: auf jeden Schlag sind andere Fenster umrahmt
 *
 * Die Linien malt der Shader der Fassaden (components/stage/venues/Courtyard.tsx) nach denselben Formeln, nach denen hier die Strahlen ihr
 * Ziel finden – wer hier etwas ändert, ändert es dort mit.
 */
export const WANDFIGUREN: readonly Wandfigur[] = ["zacken", "etagen", "fenster"];
export const WANDFIGUR_NAME: Record<Wandfigur, string> = { zacken: "Zacken", etagen: "Etagen", fenster: "Fenster" };

/** nach so vielen Takten kommt die nächste Figur, wenn danach noch mindestens die Hälfte bleibt */
const WECHSEL_BARS = 8;

/** Alle Refrains; ohne Refrain (Instrumentals) die lauten Teile. Jeder Song fängt mit einer anderen Figur an. */
export function planWandlaser(
  c: Pick<Choreography, "phrases" | "barMs" | "trackKey">,
  immer: Wandfigur | undefined = forcedWandfigur(),
): Wandlaser[] {
  const refrains = c.phrases.filter((p) => p.section === "chorus");
  const teile: Array<{ startMs: number; endMs: number }> = [];
  for (const { startMs, endMs } of refrains.length ? refrains : c.phrases.filter((p) => p.energy >= 3)) {
    const last = teile.at(-1);
    if (last && startMs - last.endMs < 1) last.endMs = endMs;
    else teile.push({ startMs, endMs });
  }
  let n = Math.floor(rng(`${c.trackKey}:hauswand`).next() * WANDFIGUREN.length);
  const lang = WECHSEL_BARS * c.barMs;
  return teile.flatMap(({ startMs, endMs }) => {
    const stuecke = Math.max(1, Math.floor((endMs - startMs) / lang + 0.5));
    return Array.from({ length: stuecke }, (_, i) => ({
      startMs: startMs + i * lang,
      endMs: i === stuecke - 1 ? endMs : startMs + (i + 1) * lang,
      figur: immer ?? WANDFIGUREN[n++ % WANDFIGUREN.length]!,
    }));
  });
}

const glatt = (v: number) => {
  const u = Math.max(0, Math.min(1, v));
  return u * u * (3 - 2 * u);
};

/** Welche Figur zur Songzeit t läuft und wie hell (0..1); null außerhalb */
export function wandlaserAt(
  plan: readonly Wandlaser[] | undefined,
  t: number,
  beatMs: number,
): (Wandlaser & { hell: number }) | null {
  const w = plan?.find((x) => t >= x.startMs && t < x.endMs);
  return w ? { ...w, hell: Math.min(glatt((t - w.startMs) / 80), glatt((w.endMs - t) / beatMs)) } : null;
}

/** Kamera: im vierten und fünften Takt jeder Figur zurück, dass man die Häuser hinter der Bühne sieht (davor steht sie auf Sänger und Menge) */
export const wandShotAt = (plan: readonly Wandlaser[] | undefined, t: number, barMs: number): boolean =>
  !!plan?.some((w) => t >= w.startMs + 3 * barMs && t < Math.min(w.startMs + 5 * barMs, w.endMs - barMs));

/** Wie weit die Laser gerade für die Wände frei sind: nicht, wenn sie etwas zeichnen oder ausgeschaltet sind, und nicht über dem Equalizer der Fenster */
export function wandFreiFuerLaser(l: Pick<LightFrame, "lasers" | "signature"> | null, beatMs: number): number {
  if (!l?.lasers.on || l.lasers.figure || l.lasers.title) return 0;
  const f = fensterAt(l.signature ?? null, beatMs);
  return (1 - f.equalizer) * (1 - f.dunkel);
}

/** Die beiden Laser: der linke malt auf alles links der Mitte, der rechte auf alles rechts davon */
export const QUELLEN: readonly [Punkt, Punkt] = [
  [-5.2, TRUSS_Y - 0.1, TRUSS_Z],
  [5.2, TRUSS_Y - 0.1, TRUSS_Z],
];
export const FENSTER_B = 2.2;
export const ETAGE_H = 2.6;
/** Der Boden des Hofs */
export const BODEN_Y = -0.26;
/** Mitte der Fenster in ihrem Stockwerk (0..1) */
const FENSTER_MITTE = 0.56;

/**
 * Richtung vom Laser aus (rad): 0 = nach hinten, wächst nach außen herum bis hinter die Menge (≈ π). Beide Seiten zählen gleich, darum treffen
 * sich die Linien in der Mitte.
 */
export const RICHTUNG_AB = -1.5;

/** Höhe der Linie 0 oder 1 über dem Boden (m) in Richtung `w`, und wie hell sie dort ist */
export function linieAt(figur: "zacken" | "etagen", linie: 0 | 1, w: number, schlag: number): { y: number; hell: number } {
  if (figur === "etagen") {
    // je Farbe alle zweieinhalb Stockwerke eine Linie; die Strahlen folgen der im zweiten bis fünften
    const u = (satz(schlag) + 0.25 + 1.25 * linie) % 2.5;
    return { y: ETAGE_H * (2.5 + u), hell: Math.min(1, 3 * u, 3 * (2.5 - u)) };
  }
  const u = 1.6 * w - 0.25 * satz(schlag);
  const zacke = 4 * Math.abs(u - Math.floor(u) - 0.5) - 1;
  return { y: 6.4 + (linie ? -1 : 1) * zacke * (1 + 1.8 * puls(schlag)), hell: 1 };
}

/** Ist das Fenster (Spalte, Stockwerk) auf diesem Schlag umrahmt? Jedes vierte, in Schrägen, die zur Seite laufen; ab dem ersten Stock */
const umrahmt = (spalte: number, etage: number, schlag: number) => etage >= 1 && (spalte + etage + Math.floor(schlag)) % 4 === 0;

/** Erste Hauswand vom Laser aus: Ort, Dachhöhe und wo auf der Wand (m vom linken Rand, Breite) */
function wandIn(seite: 0 | 1, w: number) {
  const [qx, , qz] = QUELLEN[seite];
  const dx = (seite ? 1 : -1) * Math.sin(w);
  const dz = -Math.cos(w);
  let best: { x: number; z: number; weit: number; hoch: number; quer: number; breite: number; laengs: boolean } | null = null;
  for (const [hx, hz, b, h, t] of HAEUSER) {
    // Strahl gegen das Rechteck des Hauses, von oben gesehen
    const ax = [(hx - b / 2 - qx) / dx, (hx + b / 2 - qx) / dx].sort((p, q) => p - q);
    const az = [(hz - t / 2 - qz) / dz, (hz + t / 2 - qz) / dz].sort((p, q) => p - q);
    const weit = Math.max(ax[0]!, az[0]!);
    if (weit <= 0 || weit > Math.min(ax[1]!, az[1]!) || (best && best.weit <= weit)) continue;
    const [x, z] = [qx + dx * weit, qz + dz * weit];
    const laengs = az[0]! < ax[0]!;
    best = { x, z, weit, hoch: h, quer: laengs ? z - hz + t / 2 : x - hx + b / 2, breite: laengs ? t : b, laengs };
  }
  return best;
}

/** Richtungen der Strahlen je Laser: um höchstens SCHWENK davon weg trifft jeder ein Haus und keine Lücke dazwischen */
const RICHTUNGEN = [0, 0.19, 0.62, 1.65, 2.12, 2.97];
const SCHWENK = 0.16;
const JE_SEITE = RICHTUNGEN.length;
export const WANDSTRAHLEN = 2 * JE_SEITE;

/** Strahlen von den beiden Lasern bis an die Wand, `schlag` Schläge nach Beginn der Figur */
export function wandstrahlenAt(figur: Wandfigur, schlag: number): Strahl[] {
  const s = Math.max(0, schlag);
  return Array.from({ length: WANDSTRAHLEN }, (_, i) => {
    const seite = i < JE_SEITE ? 0 : 1;
    const k = i % JE_SEITE;
    const von = QUELLEN[seite];
    const farbe = (k % 2) as 0 | 1;
    // zu den Linien schwenken die Strahlen hin und her, zu den Fenstern springen sie
    const w = RICHTUNGEN[k]! + (figur === "fenster" ? 0 : SCHWENK * Math.sin((Math.PI / 4) * s + k));
    const wand = wandIn(seite, w);
    const aus: Strahl = { von, bis: von, hell: 0, seite: farbe };
    if (!wand) return aus;
    // Etagen: die Strahlen springen schon von oben nach unten zurück, ein Aufleuchten dazu wäre Geflacker
    const blitz = figur === "etagen" ? 0.75 : puls(s);
    if (figur !== "fenster") {
      const l = linieAt(figur, farbe, w, s);
      if (l.y > wand.hoch) return aus;
      return { von, bis: [wand.x, BODEN_Y + l.y, wand.z], hell: blitz * l.hell, seite: farbe };
    }
    const spalten = Math.floor(wand.breite / FENSTER_B + 0.5);
    const breite = wand.breite / spalten;
    const spalte = Math.min(spalten - 1, Math.floor(wand.quer / breite));
    const etagen = Math.floor(wand.hoch / ETAGE_H + 0.01);
    // von zwei passenden Stockwerken übereinander abwechselnd das untere und das obere
    const passend = Array.from({ length: etagen }, (_, e) => e).filter((e) => umrahmt(spalte, e, s));
    const etage = passend[(k + Math.floor(s)) % Math.max(1, passend.length)];
    if (etage === undefined) return aus;
    const rueck = (spalte + 0.5) * breite - wand.quer;
    const y = BODEN_Y + (etage + FENSTER_MITTE) * ETAGE_H;
    return {
      von,
      bis: wand.laengs ? [wand.x, y, wand.z + rueck] : [wand.x + rueck, y, wand.z],
      hell: blitz,
      seite: (spalte % 2) as 0 | 1,
    };
  });
}

/** Helligkeit der gemalten Linien zwischen den Schlägen: ruhiger als die Strahlen */
export const linienHell = (schlag: number) => 0.55 + (0.45 * (puls(schlag) - RUHE)) / (1 - RUHE);

/** Demo und Sichtprüfung: ?laser=zacken|etagen|fenster – dieselbe Figur in jedem Refrain */
export function forcedWandfigur(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Wandfigur | undefined {
  const name = search ? new URLSearchParams(search).get("laser") : null;
  return WANDFIGUREN.find((f) => f === name);
}
