import { z } from "zod";
import type { Lyrics, SongStatic } from "./schema";

/**
 * Charakter eines Songs (KONZEPT Stufe 20): Stimmung und Songtyp aus allem, was die Quellen verraten – rein, ohne Netz.
 *
 * - **Stimmung:** Tags, KI-Regie, gemessener Klang, Genres, Tempo, Text und Erscheinungsjahr stimmen gemeinsam ab (`GEWICHT`). Einzelne
 *   Quellen irren oft: „pop“ sagt nichts über eine Ballade, „love“ nichts über einen Partysong.
 * - **Songtyp:** eigene Einteilung neben dem Genre. Ein Genre beschreibt den Künstler, der Typ den Song – die Ballade
 *   einer Rockband braucht Feuerzeuge statt Moshpit.
 *
 * Gesetzt wird beides mit der Regie (`showPatch`).
 */

/**
 * Gemessener Klang der Aufnahme (0..1, von ReccoBeats): wie energisch, wie akustisch, wie heiter. „Heiter“ steht hier
 * für die Tonart – es misst direkt, was Dur und Moll nur andeuten.
 */
export const klangSchema = z.object({
  energie: z.number().min(0).max(1),
  akustisch: z.number().min(0).max(1),
  heiter: z.number().min(0).max(1),
});
export type Klang = z.infer<typeof klangSchema>;

export const SONGTYPEN = ["ballade", "schlager", "disco", "metal", "latin", "hiphop", "akustik", "techno"] as const;
export type Songtyp = (typeof SONGTYPEN)[number];
type Mood = NonNullable<SongStatic["music"]["mood"]>;

/** Name für die Anzeige und Stichwort (englisch, wie die Genres), nach dem Tänze gewählt werden */
export const TYP: Record<Songtyp, { label: string; genre: string }> = {
  ballade: { label: "Ballade", genre: "ballad" },
  schlager: { label: "Schlager", genre: "schlager" },
  disco: { label: "Disco", genre: "disco" },
  metal: { label: "Metal", genre: "metal" },
  latin: { label: "Latin", genre: "latin" },
  hiphop: { label: "Hip-Hop", genre: "hip hop" },
  akustik: { label: "Akustik", genre: "acoustic" },
  techno: { label: "Techno", genre: "techno" },
};

/** je Genre gilt die erste passende Regel („disco house“ ist Disco, „folk metal“ ist Metal) */
const TYP_REGELN: ReadonlyArray<readonly [RegExp, Songtyp]> = [
  [/\bballad/i, "ballade"],
  [/schlager|volksmusik|discofox/i, "schlager"],
  [/metal|deathcore|djent/i, "metal"],
  [/(?<!trip.?)hip.?hop|\brap\b|\btrap\b|drill|grime|phonk/i, "hiphop"],
  [/latin|salsa|reggaeton|bachata|samba|cumbia|merengue|mambo/i, "latin"],
  [/\bdisco\b|boogie/i, "disco"],
  [/techno|\bhouse\b|\bedm\b|trance|hard.?style|dubstep|drum.{0,3}bass|\brave\b/i, "techno"],
  [/acoustic|akustik|unplugged|\bfolk\b|singer.?songwriter|liedermacher/i, "akustik"],
];
/** Genres, in denen ein ruhiger Song eine Ballade ist (ruhiger Techno oder Hip-Hop ist es nicht) */
const BALLADEN_GENRE = /pop|rock|soul|r&b|\brnb\b|schlager|metal|punk|indie|country/i;
/** Weiter hinten stehen nur noch Randbemerkungen */
const GENRES_MAX = 4;

/** Wie ruhig (−1) oder energisch (1) ein Genre klingt; erste passende Regel, sonst keine Aussage */
const GENRE_WERT: ReadonlyArray<readonly [RegExp, number]> = [
  [/ballad|ambient|sleep|lullaby|lo-?fi|slowcore/i, -1],
  [/acoustic|akustik|unplugged|\bfolk\b|singer.?songwriter|classical|klassik|piano|chanson|bossa|downtempo|chill/i, -0.6],
  [/metal|hardcore|hard.?style|drum.{0,3}bass|\brave\b|\bpunk\b|dubstep/i, 1],
  [/techno|\bhouse\b|\bedm\b|trance|\bdance\b|disco|reggaeton|salsa|party|\bska\b/i, 0.8],
  [/jazz|\bsoul\b|blues|dream pop|shoegaze|trip.?hop/i, -0.3],
  [/hip.?hop|\brap\b|\btrap\b|funk|latin|rock|schlager/i, 0.35],
];

const RUHIG_WORT =
  /^(cry|crying|tears?|alone|lonely|goodbye|broken|sorry|miss|missing|hurt|pain|quiet|silence|slow|sleep|rain|träne|tränen|weine|weinen|allein|einsam|abschied|leise|still|stille|vermiss|vermisse|schmerz|regen|schlaf|verloren|traurig)$/;
const WILD_WORT =
  /^(party|dance|dancing|jump|loud|louder|shake|bounce|fire|wild|crazy|club|hands|move|yeah|hey|feier|feiern|tanz|tanzen|tanze|spring|springen|laut|lauter|feuer|hände|verrückt|eskalation)$/;
/** so viele Wörter braucht der Text für eine Aussage */
const MIN_WORTE = 30;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/** Stimmung des Textes: Wortwahl und wie dicht gesungen wird; null ohne genug Text */
export function textWert(lyrics: Lyrics | undefined): number | null {
  const lines = lyrics?.lines ?? [];
  const words = lines.flatMap((l) => l.text.toLowerCase().match(/[\p{L}']+/gu) ?? []);
  if (words.length < MIN_WORTE) return null;
  const count = (re: RegExp) => words.filter((w) => re.test(w)).length;
  const [calm, wild] = [count(RUHIG_WORT), count(WILD_WORT)];
  // einzelne Treffer zählen nicht voll
  const wahl = (wild - calm) / Math.max(4, wild + calm);
  if (lyrics!.quality === "plain") return clamp(wahl);
  const secs = lines.reduce((s, l) => s + Math.max(0, l.endMs - l.startMs), 0) / 1000;
  // zwei Wörter je Sekunde sind gewöhnlich, eins ist getragen, dreieinhalb ist schnell
  const dichte = secs > 0 ? clamp((words.length / secs - 2) / 1.5) : 0;
  return clamp(0.6 * wahl + 0.4 * dichte);
}

export type Merkmale = {
  genres: readonly string[];
  /** Stimmung laut Tags (TheAudioDB, Last.fm) */
  tags?: Mood;
  /** Stimmung laut KI-Regie */
  regie?: Mood;
  bpm?: number;
  klang?: Klang;
  releaseDate?: string;
  lyrics?: Lyrics;
};

export const GEWICHT = { regie: 2.5, klang: 2, tags: 1, genre: 1, tempo: 0.8, text: 0.8, jahr: 0.2 } as const;
export type Stimme = keyof typeof GEWICHT;
const MOOD_WERT: Record<Mood, number> = { ruhig: -1, mittel: 0, energetisch: 1 };
/** ab diesem Betrag ist ein Song ruhig bzw. energetisch */
export const STIMMUNG_SCHWELLE = 0.25;
/** so viel Gewicht muss abgestimmt haben (das Jahr allein reicht nicht) */
const MIN_GEWICHT = 0.5;

function genreWert(genres: readonly string[]): number | null {
  let [sum, weight] = [0, 0];
  genres.slice(0, GENRES_MAX).forEach((g, i) => {
    const hit = GENRE_WERT.find(([re]) => re.test(g));
    if (!hit) return;
    sum += hit[1] / (i + 1);
    weight += 1 / (i + 1);
  });
  return weight ? sum / weight : null;
}

/** Wie ruhig (−1) oder energisch (1) die Aufnahme klingt; Akustisches und Trauriges wirkt ruhiger, als es laut ist */
export function klangWert(k: Klang): number {
  return clamp((k.energie - 0.55) / 0.3 - 0.3 * k.akustisch + 0.4 * (k.heiter - 0.5));
}

/** Halbe-doppelte Zählung: bei Hip-Hop und Drum and Bass sagt das gemessene Tempo wenig */
const TEMPO_UNKLAR = /hip.?hop|\brap\b|\btrap\b|drill|drum.{0,3}bass|dubstep/i;

export type Stimmung = { mood: Mood; wert: number; stimmen: Partial<Record<Stimme, number>> };

/** Gemeinsame Bewertung aller Quellen; null, wenn zu wenig bekannt ist */
export function stimmungVon(m: Merkmale): Stimmung | null {
  const year = Number(/^\d{4}/.exec(m.releaseDate ?? "")?.[0]);
  const roh: Record<Stimme, number | null> = {
    regie: m.regie ? MOOD_WERT[m.regie] : null,
    klang: m.klang ? klangWert(m.klang) : null,
    tags: m.tags ? MOOD_WERT[m.tags] : null,
    genre: genreWert(m.genres),
    tempo: m.bpm && !m.genres.some((g) => TEMPO_UNKLAR.test(g)) ? clamp((m.bpm - 105) / 35) : null,
    text: textWert(m.lyrics),
    // vor 1970 eher sanft, die Achtziger und Neunziger eher tanzbar
    jahr: year >= 1900 ? (year < 1970 ? -0.5 : year >= 1980 && year < 2000 ? 0.3 : null) : null,
  };
  const stimmen: Stimmung["stimmen"] = {};
  let [sum, weight] = [0, 0];
  for (const k of Object.keys(GEWICHT) as Stimme[]) {
    const v = roh[k];
    if (v === null) continue;
    stimmen[k] = v;
    sum += v * GEWICHT[k];
    weight += GEWICHT[k];
  }
  if (weight < MIN_GEWICHT) return null;
  const wert = sum / weight;
  return { wert, stimmen, mood: wert <= -STIMMUNG_SCHWELLE ? "ruhig" : wert >= STIMMUNG_SCHWELLE ? "energetisch" : "mittel" };
}

/** Songtyp aus Genres und Stimmung; undefined, wenn keiner passt (Pop, Rock, Jazz …) */
export function songtypVon(m: Pick<Merkmale, "genres" | "lyrics">, stimmung: Stimmung | null): Songtyp | undefined {
  const genres = m.genres.slice(0, GENRES_MAX);
  let typ: Songtyp | undefined;
  for (const g of genres) if ((typ = TYP_REGELN.find(([re]) => re.test(g))?.[1])) break;
  const weich = typ === undefined || typ === "schlager" || typ === "metal";
  if (weich && m.lyrics?.lines.length && stimmung?.mood === "ruhig" && genres.some((g) => BALLADEN_GENRE.test(g)))
    return "ballade";
  return typ;
}

/** Zeile für die Diagnose: „Ballade · ruhig (−0,62 aus Tags, Genre, Text)“ */
export function charakterText(stimmung: Stimmung | null, typ: Songtyp | undefined): string | undefined {
  const NAME: Record<Stimme, string> = {
    regie: "Regie",
    klang: "Klang",
    tags: "Tags",
    genre: "Genre",
    tempo: "Tempo",
    text: "Text",
    jahr: "Jahr",
  };
  const parts = [
    typ && TYP[typ].label,
    stimmung &&
      `${stimmung.mood} (${stimmung.wert.toFixed(2).replace("-", "−").replace(".", ",")} aus ${(
        Object.keys(stimmung.stimmen) as Stimme[]
      )
        .map((k) => NAME[k])
        .join(", ")})`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}

/** Klang für die Diagnose: „Energie 32 %, akustisch 89 %, heiter 29 %“ */
export function klangText(k: Klang): string {
  const p = (v: number) => `${Math.round(v * 100)} %`;
  return `Energie ${p(k.energie)}, akustisch ${p(k.akustisch)}, heiter ${p(k.heiter)}`;
}

/** Songtyp eines Songs. Demos haben keinen – zum Ansehen ?typ=ballade|schlager|disco|metal|latin|hiphop|akustik|techno */
export function songtypOf(
  song: Pick<SongStatic, "music">,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Songtyp | undefined {
  const v = search ? new URLSearchParams(search).get("typ") : null;
  return SONGTYPEN.find((t) => t === v) ?? song.music.typ;
}
