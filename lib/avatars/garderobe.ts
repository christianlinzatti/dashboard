import type { CastMember, SongStatic } from "@/lib/song-context/schema";
import type { Choreography } from "@/lib/dance/typen";
import { isDemo } from "@/lib/stage/saison";
import { blockIndexAt, blocksOf } from "@/lib/stage/show-arc";
import { hash } from "./casting";
import { kostuemStuecke, type KostuemStueck } from "./look-override";

/**
 * Bühnenkostüme passend zum Genre: Glitzerjacke im Pop, Goldkette im Hip-Hop, Federboa im Karneval … dazu leuchtende
 * Sohlen. Künstler wählen aus zwei Stücken ihres Genres immer dasselbe, die Crew trägt einheitlich. Im Refrain leuchtet
 * alles im Takt (`leuchtenAt`). Gebaut wird das Kostüm in components/stage/figur/garderobe.ts.
 *
 * Demos tragen keins (feste Referenzbilder) – zum Ansehen ?garderobe=1 (nach Genre) oder ?garderobe=federboa …
 */
export type Garderobe = { stueck?: KostuemStueck; schuhe: boolean };

export const KOSTUEM_LABEL: Record<KostuemStueck | "keins", string> = {
  keins: "Ohne",
  glitzerjacke: "Glitzerjacke",
  leuchtstreifen: "Leuchtstreifen",
  federboa: "Federboa",
  umhang: "Umhang",
  goldkette: "Goldkette",
  schal: "Schal",
  halstuch: "Halstuch",
};

type Fundus = { kuenstler: readonly KostuemStueck[]; crew?: KostuemStueck; schuhe: boolean };

const GENRES: ReadonlyArray<readonly [RegExp, Fundus]> = [
  [/metal|gothic|hard ?rock|dark/i, { kuenstler: ["umhang"], schuhe: true }],
  [/samba|karneval|carnival|fasching|cabaret|musical|burlesque/i, { kuenstler: ["federboa"], crew: "federboa", schuhe: true }],
  [/hip ?hop|rap|trap|r&b|grime|drill|reggaeton/i, { kuenstler: ["goldkette"], crew: "goldkette", schuhe: true }],
  [/country|folk|bluegrass|americana|western/i, { kuenstler: ["halstuch"], crew: "halstuch", schuhe: false }],
  [/klassik|classical|oper|orchest|ambient|soundtrack/i, { kuenstler: ["umhang"], schuhe: false }],
  [/jazz|swing|soul|blues|chanson|lounge|tango|flamenc/i, { kuenstler: ["federboa", "schal"], schuhe: false }],
  [/disco|funk|schlager|glam/i, { kuenstler: ["glitzerjacke", "federboa"], crew: "glitzerjacke", schuhe: true }],
  [
    /techno|house|edm|electro|trance|drum|dubstep|rave|synth|hardstyle/i,
    { kuenstler: ["leuchtstreifen"], crew: "leuchtstreifen", schuhe: true },
  ],
  [/rock|punk|indie|grunge|alternative/i, { kuenstler: ["schal", "umhang"], schuhe: true }],
  [/latin|salsa|bachata|reggae|ska/i, { kuenstler: ["goldkette", "glitzerjacke"], schuhe: true }],
];
const SONST: Fundus = { kuenstler: ["glitzerjacke"], crew: "glitzerjacke", schuhe: true };
/** Ballade in einem Genre ohne eigene Regel: kein Glitzer */
const RUHIG: Fundus = { kuenstler: ["schal", "umhang"], schuhe: false };

function fundusOf({ genres, mood }: Pick<SongStatic["music"], "genres" | "mood">): Fundus {
  return GENRES.find(([re]) => genres.some((g) => re.test(g)))?.[1] ?? (mood === "ruhig" ? RUHIG : SONST);
}

/** Figuren, die schon ganz im Kostüm stecken – nichts darüber (die Sohlen leuchten trotzdem) */
const VOLLES_KOSTUEM: ReadonlySet<string> = new Set([
  "astro-nova",
  "retro-bot",
  "roboter-rob",
  "knochen-kalle",
  "eisen-ritter",
  "frack-pinguin",
  "weihnachtsmann",
  "schneemann",
  "kuerbis-kopf",
  "vampir-vlad",
  "hai-kostuem",
  "zauberer-zarko",
  "ninja-nori",
  "drache-drago",
  "kraken-dj",
  "roboterhund-rex",
  "pharao-ramses",
]);
/** … und was einzelne Figuren schon um den Hals tragen */
const HALS_BELEGT: ReadonlySet<string> = new Set([
  "mc-flow",
  "cowboy-joe",
  "fuchs-fritzi",
  "rentier",
  "mietz-katze",
  "mariachi-miguel",
]);
const AUF_DEM_STOFF: ReadonlySet<KostuemStueck> = new Set(["glitzerjacke", "leuchtstreifen"]);

/** Demo und Sichtprüfung: ?garderobe=1 | ein Stück | keins */
function erzwungen(search: string | undefined): KostuemStueck | "genre" | null {
  const v = search ? new URLSearchParams(search).get("garderobe") : null;
  return v === "1" ? "genre" : (kostuemStuecke.find((s) => s === v) ?? null);
}

/** Kostüm eines Sängers oder Tänzers (Band und Gäste tragen keins); null = wie die Figur ist */
export function garderobeFor(
  song: Pick<SongStatic, "trackKey"> & { music: Pick<SongStatic["music"], "genres" | "mood"> },
  member: Pick<CastMember, "avatarId" | "artistId" | "look">,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Garderobe | null {
  // ausdrücklicher Wunsch aus dem Avatar-Baukasten gewinnt immer
  const wunsch = member.look?.kostuem;
  if (wunsch) return wunsch === "keins" ? null : { stueck: wunsch, schuhe: true };
  const test = erzwungen(search);
  if (!test && isDemo(song)) return null;
  const g = fundusOf(song.music);
  const stueck =
    test && test !== "genre"
      ? test
      : member.artistId
        ? g.kuenstler[hash(`garderobe:${member.artistId}`) % g.kuenstler.length]
        : g.crew;
  const passt = stueck && !VOLLES_KOSTUEM.has(member.avatarId) && (AUF_DEM_STOFF.has(stueck) || !HALS_BELEGT.has(member.avatarId));
  if (!passt && !g.schuhe) return null;
  return { ...(passt ? { stueck } : {}), schuhe: g.schuhe };
}

/** Schnellste Folge des Aufleuchtens (ms): bei schnellen Songs nur jeder zweite Schlag, sonst flackert es */
const PULS_MS = 400;

/** Außerhalb des Refrains glimmt das Kostüm nur, im Refrain und im Finale leuchtet es auf jedem Schlag auf (0..1) */
export function leuchtenAt(c: Pick<Choreography, "phrases" | "beatMs">, t: number, anchorMs: number | null): number {
  const blocks = blocksOf(c);
  const imRefrain = blocks[blockIndexAt(blocks, t)]?.section === "chorus";
  const takt = c.beatMs < PULS_MS ? c.beatMs * 2 : c.beatMs;
  const phase = (t - (anchorMs ?? 0)) / takt;
  const puls = (1 - (phase - Math.floor(phase))) ** 2;
  return imRefrain ? 0.35 + 0.65 * puls : 0.08 + 0.1 * puls;
}

/** Zeile fürs Debug-Panel: wer trägt was */
export function garderobeText(song: Pick<SongStatic, "trackKey" | "cast" | "music">, search?: string): string {
  return song.cast
    .flatMap((c) => {
      const k = garderobeFor(song, c, search);
      return k ? [`${c.avatarId} ${[k.stueck && KOSTUEM_LABEL[k.stueck], k.schuhe && "Leuchtschuhe"].filter(Boolean).join(" + ")}`] : [];
    })
    .join(", ");
}
