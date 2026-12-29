import { hash } from "@/lib/avatars/casting";
import { rng } from "@/lib/dance/rng";
import type { Choreography } from "@/lib/dance/typen";
import { phraseIndexAt } from "@/lib/dance/zeit";
import type { SongStatic } from "@/lib/song-context/schema";
import type { BildSchein, LightFrame, Rakete } from "@/lib/stage/typen";
import type { Bildflaeche } from "./himmelsbild";
import { songbildAt, songbildDeckung, songbildStaerke } from "./songbild";
import type { Himmel } from "./songbild-worte";
import { mixHex } from "./time-of-day";

/**
 * Bühnenlicht zum Wandbild (lib/stage/songbild.ts), rein aus der Songzeit:
 *
 * - Die Scheinwerfer und die Lampen im Raum gehen anteilig in die Farben des Himmels (Sonnenuntergang warm, Regen graublau …), im Refrain
 *   nur zur Hälfte – dort gehören sie dem Cover.
 * - Die Wand wirft Licht auf Crew und Publikum (`LightFrame.bild`): Blitze auf dem Takt, jede Rakete in ihrer Farbe, flackerndes Feuer.
 *
 * Blitz und Raketen rechnet nur diese Datei; die Wand malt, was hier steht – so fallen Bild und Licht immer zusammen.
 */
const STIMMUNG: Partial<Record<Himmel, { farben: readonly string[]; menge: number }>> = {
  sonne: { farben: ["#ffb066", "#ff7a45"], menge: 0.65 },
  mond: { farben: ["#bcd0ff", "#6f8fe0"], menge: 0.55 },
  sterne: { farben: ["#aab4ff", "#7a5cff"], menge: 0.45 },
  regen: { farben: ["#8fb2cc", "#4f7ba6"], menge: 0.55 },
  schnee: { farben: ["#e6f3ff", "#9cc8f0"], menge: 0.6 },
  gewitter: { farben: ["#8c9be0", "#4a569c"], menge: 0.6 },
  feuer: { farben: ["#ff9a3a", "#ff3a12"], menge: 0.7 },
  regenbogen: { farben: ["#ff4d4d", "#ff9f40", "#ffe14d", "#5fdc6a", "#4da3ff", "#a26bff"], menge: 0.65 },
};
const IM_REFRAIN = 0.5;

/** höchstens alle so viele ms ein Blitz, immer auf der Eins */
const BLITZ_ABSTAND_MS = 3500;
/** so schnell klingt er ab (ms je e-tel) */
const BLITZ_AB_MS = 200;
/** ohne Stroboskop (Einstellung, Show-Profil) wetterleuchtet es nur: schwächer und weicher */
const SANFT = { hell: 0.35, abMs: 600 };

/** Blitz zur Songzeit: jede `n`-te Eins im Teil, stärker oder schwächer, an wechselnder Stelle der Wand */
export function blitzAt(
  c: Pick<Choreography, "phrases" | "barMs">,
  t: number,
  blitzen: boolean,
): NonNullable<BildSchein["blitz"]> {
  const start = c.phrases[phraseIndexAt(c, t)]?.startMs ?? 0;
  const abstand = Math.ceil(BLITZ_ABSTAND_MS / c.barMs) * c.barMs;
  const nr = Math.floor((t - start) / abstand);
  const seit = t - start - nr * abstand;
  const r = rng(`blitz:${start}:${nr}`);
  const stark = 0.6 + 0.4 * r.next();
  return {
    nr: hash(`${start}:${nr}`) % 97,
    x: 0.2 + 0.6 * r.next(),
    hell: stark * (blitzen ? Math.exp(-seit / BLITZ_AB_MS) : SANFT.hell * Math.exp(-seit / SANFT.abMs)),
  };
}

const RAKETEN = 4;
const RAKETE_S = 2.8;
/** Horizont der Bilder (0–1 von unten), wie im Shader der Wand */
const HORIZONT = 0.351;
/** Vier Raketen im Wechsel */
export function raketenAt(t: number): Rakete[] {
  return Array.from({ length: RAKETEN }, (_, k) => {
    const lauf = t / 1000 / RAKETE_S + k * 0.27;
    const nr = Math.floor(lauf);
    const ab = lauf - nr;
    const r = rng(`rakete:${k}:${nr}`);
    // steht nach dem Aufgehen noch und sinkt dann langsam
    const x = 0.55 + 1.2 * r.next();
    const y = HORIZONT + 0.24 + 0.28 * r.next() - ab * ab * 0.07;
    const weite = (0.17 + 0.1 * r.next()) * (1 - Math.exp(-ab * 5));
    const wahl = r.next();
    return { x, y, weite, ab, nr: (nr % 50) + k * 9, farbe: wahl < 0.4 ? "akzent" : wahl < 0.7 ? "gold" : "blau" };
  });
}
export const RAKETEN_FARBE = { gold: "#ffc766", blau: "#a6d9ff" } as const;

/** ein Blitz erhellt die ganze Bühne, eine Rakete deutlich weniger */
const BLITZ_HELL = 2.6;
const RAKETE_HELL = 1.5;

const NICHTS = { farbe: "#ffffff", level: 0, x: 0 };
type Schein = Pick<BildSchein, "farbe" | "level" | "x">;

/** Schein der Raketen: die hellste gibt Farbe und Seite vor */
function feuerwerkSchein(raketen: readonly Rakete[], accent: string): Schein {
  const hell = (r: Rakete) => Math.min(1, r.ab * 14) * Math.exp(-r.ab * 4.5);
  const vorn = raketen.reduce((a, b) => (hell(b) > hell(a) ? b : a));
  return {
    farbe: vorn.farbe === "akzent" ? mixHex(accent, "#ffffff", 0.25) : RAKETEN_FARBE[vorn.farbe],
    level: RAKETE_HELL * hell(vorn),
    x: (vorn.x - 1.136) / 1.136,
  };
}

/** Feuer flackert unruhig, wiederholt sich aber nicht hörbar im Takt */
const flackern = (s: number) => 0.07 * Math.sin(s * 7.3) + 0.06 * Math.sin(s * 11.9 + 1) + 0.05 * Math.sin(s * 4.1 + 2);

/**
 * Lampen im Raum: Sie schalten höchstens zehnmal je Sekunde, der Blitz muss also kurz voll stehen (`BLITZ_RAUM` > 1). Zwischendurch
 * bleiben sie etwas dunkler, sonst hebt sich das Aufleuchten nicht ab.
 */
const BLITZ_RAUM = 2.2;
const RAKETE_RAUM = 0.9;
const RAUM_GRUND: Partial<Record<Himmel, number>> = { gewitter: 0.6, feuerwerk: 0.75, feuer: 0.75 };

type Lage = {
  t: number;
  /** wie die Wand: danach wechseln im Refrain Bild und Muster */
  bpm: number;
  /** Stroboskop erlaubt */
  blitzen: boolean;
  /** 0..1: weniger, wenn die Bühne in die Umbaupause geht */
  anteil: number;
  /** wo das Bild zu sehen ist: ohne LED-Wand zählt nur, was am Himmel steht */
  flaeche: Bildflaeche;
};

export function withBild(
  lf: LightFrame,
  song: SongStatic,
  c: Pick<Choreography, "phrases" | "barMs">,
  { t, bpm, blitzen, anteil, flaeche }: Lage,
): LightFrame {
  const b = songbildAt(song, t);
  const s = b && STIMMUNG[b.himmel];
  // Nacht und Wolken: nichts, was die Bühne färbt
  if (!b || (!s && b.himmel !== "feuerwerk") || anteil <= 0) return lf;
  const draussen = flaeche.himmel.includes(b.himmel);
  if (!flaeche.wand && !draussen) return lf;
  const blitz = b.himmel === "gewitter" ? blitzAt(c, t, blitzen) : undefined;
  const raketen = b.himmel === "feuerwerk" ? raketenAt(t) : undefined;
  const schein: Schein = blitz
    ? { farbe: "#cfdcff", level: BLITZ_HELL * blitz.hell, x: (blitz.x - 0.5) * 2 }
    : raketen
      ? feuerwerkSchein(raketen, song.album.palette.accent)
      : b.himmel === "feuer"
        ? { farbe: "#ff6a1e", level: 0.34 + flackern(t / 1000), x: 0 }
        : b.himmel === "sonne"
          ? { farbe: "#ff9a55", level: 0.3, x: 0 }
          : NICHTS;
  // im Dunkeln (Stromausfall, Leuchtanzüge …) ist auch die Wand aus
  // die Wand zeigt im Refrain zwischendurch Muster, am Himmel geht es weiter
  const sichtbar = (draussen ? songbildStaerke(b, t) : songbildDeckung(b, t, bpm)) * anteil * (1 - lf.blackout);
  const hell = blitz
    ? Math.min(1, BLITZ_RAUM * (blitzen ? 1 : 0.5) * blitz.hell)
    : raketen
      ? (schein.level / RAKETE_HELL) * RAKETE_RAUM * (blitzen ? 1 : 0.5)
      : b.himmel === "feuer"
        ? 0.5 + 1.8 * flackern(t / 1000)
        : 0;
  const grund = RAUM_GRUND[b.himmel] ?? 1;
  const bild: BildSchein = {
    himmel: b.himmel,
    ...schein,
    level: schein.level * sichtbar,
    blitz,
    raketen,
    raum: { hell: hell * sichtbar, grund: 1 - (1 - grund) * sichtbar },
    amHimmel: draussen ? songbildStaerke(b, t) * anteil : 0,
  };
  if (!s) return { ...lf, bild };
  const u = s.menge * songbildStaerke(b, t) * (b.refrain ? IM_REFRAIN : 1) * anteil;
  const farbe = (von: string, i: number) => mixHex(von, s.farben[i % s.farben.length]!, u);
  return {
    ...lf,
    bild,
    heads: lf.heads.map((h, i) => ({ ...h, color: farbe(h.color, i) })),
    signal: { ...lf.signal, base: farbe(lf.signal.base, 1), accent: farbe(lf.signal.accent, 0) },
  };
}
