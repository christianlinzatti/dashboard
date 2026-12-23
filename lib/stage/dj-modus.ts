import type { CameraPreset } from "@/lib/dance/plan";
import { easeInOut, lerp2, slots, type Formation, type Vec2 } from "@/lib/dance/formations";
import type { SectionKind, SongStatic } from "@/lib/song-context/schema";
import { bandKind, songGenres } from "./band";
import type { Handschrift } from "./handschrift";

/**
 * DJ-Modus (KONZEPT Stufe 20): elektronische Songs ohne Liedstruktur haben keinen Refrain, auf den alles zuläuft. Statt
 * langer Phrasen in derselben Einstellung läuft ein Karussell aus Szenen: DJ am Pult, Tanzfläche, Menge, Licht, Lead.
 * Jede Szene hat ihre Aufstellung und zwei Einstellungen (in der Mitte geschnitten). Wie schnell es sich dreht, folgt der
 * Energie der Phrase; ob eine Szene ruhig oder wild gefilmt wird, mit Mikrofon der gehörten Lautstärke. Zum Drop geht der
 * Schnitt auf die Menge. Tänze und übrige Planung bleiben, wie sie sind.
 */
export const SZENEN = ["pult", "tanz", "menge", "licht", "lead"] as const;
export type SzenenArt = (typeof SZENEN)[number];

export type Szene = {
  art: SzenenArt;
  startMs: number;
  endMs: number;
  /** wild gefilmt (geplant nach der Energie) */
  laut: boolean;
  /** mit Mikrofon beim Beginn der Szene gehört – geht vor (`hoereKarussell`) */
  gehoert?: boolean;
};
export type Karussell = {
  szenen: Szene[];
  ohr?: Ohr;
};
type Ohr = { szene: number; kurz: number | null; lang: number; lastMs: number; dropMs: number | null };

const KAMERAS: Record<SzenenArt, { leise: [CameraPreset, CameraPreset]; laut: [CameraPreset, CameraPreset] }> = {
  pult: { leise: ["solo", "totale"], laut: ["solo", "untersicht"] },
  tanz: { leise: ["halbnah", "seite"], laut: ["untersicht", "halbnah"] },
  menge: { leise: ["rand", "ueberkopf"], laut: ["publikum", "ueberkopf"] },
  licht: { leise: ["aufblick", "totale"], laut: ["totale", "vogel"] },
  lead: { leise: ["nah", "seite"], laut: ["handy", "nah"] },
};

/** Handschrift „dokumentarisch“: diese Szenen gehen in der zweiten Hälfte in die Menge */
const DOKU_ZWEITE: Partial<Record<SzenenArt, CameraPreset>> = { pult: "handy", tanz: "handy", licht: "rand" };

const AUFSTELLUNG: Record<Exclude<SzenenArt, "pult">, Formation> = {
  tanz: "linie",
  menge: "v",
  licht: "halbkreis",
  lead: "spotlight",
};

/** so viele Takte steht eine Szene: ruhig bzw. auf dem Höhepunkt */
export const SZENE_BARS = 8;
export const SZENE_BARS_WILD = 4;
/** zum Drop so viele Takte auf die Menge */
export const DROP_SHOT_BARS = 2;

/** Song ohne Liedstruktur, der vom DJ-Pult lebt */
export function djModus(song: Pick<SongStatic, "music" | "artists" | "lyrics">): boolean {
  return !song.lyrics?.sections.length && bandKind(songGenres(song)) === "dj";
}

type PhraseLike = { section: SectionKind; energy: number; startMs: number; endMs: number };

/** Szenen vom Ende des Intros bis zum Outro: reihum gemischt, nie zweimal dieselbe hintereinander */
export function planKarussell(phrases: readonly PhraseLike[], barMs: number, r: { next(): number }): Karussell | null {
  const szenen: Szene[] = [];
  let topf: SzenenArt[] = [];
  const zieh = (): SzenenArt => {
    const last = szenen.at(-1)?.art;
    if (!topf.length) topf = [...SZENEN];
    const frei = topf.filter((a) => a !== last);
    const art = (frei.length ? frei : SZENEN.filter((a) => a !== last))[
      Math.floor(r.next() * (frei.length || SZENEN.length - 1))
    ]!;
    topf = topf.filter((a) => a !== art);
    return art;
  };
  for (const p of phrases) {
    if (p.section === "intro" || p.section === "outro") continue;
    const len = (p.energy >= 3 ? SZENE_BARS_WILD : SZENE_BARS) * barMs;
    const n = Math.max(1, Math.round((p.endMs - p.startMs) / len));
    for (let k = 0; k < n; k++)
      szenen.push({
        art: zieh(),
        startMs: p.startMs + k * len,
        // der Rest der Phrase gehört der letzten Szene
        endMs: k === n - 1 ? p.endMs : p.startMs + (k + 1) * len,
        laut: p.energy >= 2,
      });
  }
  return szenen.length ? { szenen } : null;
}

type MitKarussell = { karussell?: Karussell; barMs: number; knownDrops?: number[]; handschrift?: Handschrift };

const indexAt = (k: Karussell, t: number) => k.szenen.findIndex((s) => t >= s.startMs && t < s.endMs);

/** Szene zur Songzeit t (null außerhalb des Karussells) */
export function szeneAt(c: Pick<MitKarussell, "karussell">, t: number): Szene | null {
  return c.karussell?.szenen.find((s) => t >= s.startMs && t < s.endMs) ?? null;
}

/** Einstellung der Szene; zum Drop (bekannt oder gehört) auf die Menge */
export function szenenShotAt(c: MitKarussell, t: number): CameraPreset | null {
  const s = szeneAt(c, t);
  if (!s) return null;
  const gehoert = c.karussell!.ohr?.dropMs ?? null;
  const drops = gehoert === null ? (c.knownDrops ?? []) : [...(c.knownDrops ?? []), gehoert];
  if (drops.some((d) => t >= d && t < d + DROP_SHOT_BARS * c.barMs)) return "publikum";
  // Handschrift des Songs: „ruhig“ filmt nur wild, was wirklich laut zu hören ist; „dokumentarisch“ öfter aus der Menge
  const wild = s.gehoert ?? (s.laut && c.handschrift !== "ruhig");
  const [a, zweite] = KAMERAS[s.art][wild ? "laut" : "leise"];
  const b = (c.handschrift === "dokumentarisch" && DOKU_ZWEITE[s.art]) || zweite;
  // Schnitt zur Mitte der Szene, auf einen ganzen Takt
  const mitte = Math.max(1, Math.round((s.endMs - s.startMs) / c.barMs / 2)) * c.barMs;
  return t - s.startMs < mitte ? a : b;
}

/** Plätze einer Szene: am Pult macht die Crew die Mitte frei (Blick auf den DJ), sonst eine Formation */
function plaetze(art: SzenenArt, n: number): Vec2[] {
  if (art !== "pult") return slots(AUFSTELLUNG[art], n);
  return Array.from({ length: n }, (_, i): Vec2 => {
    const side = i % 2 === 0 ? -1 : 1;
    const reihe = Math.floor(i / 2);
    return [side * (1.9 + 0.9 * reihe), 0.4 - 0.9 * reihe];
  });
}

/**
 * Aufstellung im Karussell: über einen Takt von der vorigen Szene in die nächste, im letzten Takt des Karussells zurück
 * auf die Plätze der Phrase (`base`).
 */
export function szenenPlaetze(
  c: Pick<MitKarussell, "karussell" | "barMs">,
  t: number,
  ids: readonly string[],
  base: Record<string, Vec2>,
): Record<string, Vec2> {
  const k = c.karussell;
  const i = k ? indexAt(k, t) : -1;
  if (!k || i < 0) return base;
  const s = k.szenen[i]!;
  const prev = k.szenen[i - 1];
  const anschluss = prev && prev.endMs >= s.startMs - 1 ? plaetze(prev.art, ids.length) : null;
  const ziel = plaetze(s.art, ids.length);
  const w = easeInOut((t - s.startMs) / Math.min(c.barMs, 2000));
  const next = k.szenen[i + 1];
  const letzte = !next || next.startMs > s.endMs + 1;
  const raus = letzte ? easeInOut((t - (s.endMs - c.barMs)) / c.barMs) : 0;
  const out = { ...base };
  ids.forEach((id, n) => {
    const b = base[id];
    if (!b) return;
    out[id] = lerp2(lerp2(anschluss?.[n] ?? b, ziel[n]!, w), b, raus);
  });
  return out;
}

/** so viel lauter bzw. leiser (Faktor) als im Schnitt muss es sein, damit die Lautstärke die geplante Szene ändert */
export const LAUT_AB = 1.12;
export const LEISE_AB = 0.88;
/** Mittelwerte der Lautstärke (ms): gerade jetzt und über den Song */
const KURZ_MS = 1500;
const LANG_MS = 30_000;

/**
 * Mit Mikrofon zuhören (je Bild, Songzeit t): zu Beginn jeder Szene entscheidet die Lautstärke gegen den Schnitt des
 * Songs, ob sie wild oder ruhig gefilmt wird – danach bleibt es dabei, damit nichts flackert. Ein gehörter Drop (`dropMs`)
 * schneidet auf die Menge. Nach einem Sprung im Song beginnt das Zuhören neu.
 */
export function hoereKarussell(k: Karussell, t: number, energy: number, dropMs: number | null): void {
  const ohr = (k.ohr ??= { szene: -1, kurz: null, lang: energy, lastMs: t, dropMs: null });
  if (Math.abs(t - ohr.lastMs) > 2000) Object.assign(ohr, { szene: -1, kurz: null, lang: energy });
  const dt = Math.max(0, Math.min(200, t - ohr.lastMs));
  ohr.lastMs = t;
  ohr.dropMs = dropMs;
  if (!Number.isFinite(energy)) return;
  ohr.kurz = ohr.kurz === null ? energy : ohr.kurz + (energy - ohr.kurz) * (1 - Math.exp(-dt / KURZ_MS));
  ohr.lang += (energy - ohr.lang) * (1 - Math.exp(-dt / LANG_MS));
  const i = indexAt(k, t);
  if (i < 0 || i === ohr.szene) return;
  ohr.szene = i;
  const s = k.szenen[i]!;
  s.gehoert = ohr.kurz > ohr.lang * LAUT_AB ? true : ohr.kurz < ohr.lang * LEISE_AB ? false : undefined;
}

/** Anstiege der Energie zwischen zwei Phrasen: davor baut sich im DJ-Modus die Spannung auf (planBuilds) */
export function anstiege(c: { karussell?: Karussell; phrases: readonly PhraseLike[] }): number[] {
  if (!c.karussell) return [];
  return c.phrases.flatMap((p, i) => {
    const prev = c.phrases[i - 1];
    return prev && prev.section !== "intro" && p.section !== "outro" && p.energy > prev.energy ? [p.startMs] : [];
  });
}
