import { zusaetze } from "./instrumente";
import { richtungImTitel } from "./titel-richtung";

/**
 * Remixe laut Titel – rein, ohne Netz. Der Fakten-Ticker nennt damit den Remixer (`lib/info/remix.ts`), die Bühne stellt
 * einen DJ ans Pult (`lib/stage/band.ts`).
 */

/** Remix laut Titel: der ganze Zusatz („PNAU Remix“) und, falls genannt, wer dahintersteckt („PNAU“) */
export type RemixTitel = { zusatz: string; name?: string };
const REMIX = /\bre-?mix(ed|es)?\b/i;
/** Beschreibt die Fassung, nicht die Person: „Chew Fu Extended Remix“, „Official Remix“, „2023 Remix“ */
const VORNE = /^(?:official|original|extended|new|\d{4})(?:\s+|$)/i;
const HINTEN =
  /(?:^|\s+)(?:official|original|extended|radio|club|dance|edit|short|long|full|main|vip|bonus|new|instrumental|stereo|mono|\d{4})$/i;

/** Ist der Song laut Titel ein Remix? „Mix“ allein zählt nicht („Radio Mix“, „2023 Mix“ sind Fassungen des Originals). */
export function remixImTitel(title: string): RemixTitel | null {
  const roh = zusaetze(title).find((z) => REMIX.test(z));
  if (!roh) return null;
  const zusatz = roh.replace(/\s*[([].*$/, "").trim() || roh.trim();
  const von = /\bre-?mix(?:ed)?\s+by\s+(.+)$/i.exec(zusatz)?.[1];
  // „Mark Sherry's Coldburst Remix“ → Mark Sherry
  let name = (von ?? zusatz.slice(0, zusatz.search(REMIX)))
    .replace(/['’]s\b.*$/, "")
    .replace(/["“”„]/g, "")
    .trim();
  for (let vorher = ""; vorher !== name;) {
    vorher = name;
    name = name.replace(HINTEN, "").replace(VORNE, "").trim();
  }
  if (/^the$/i.test(name)) name = "";
  return { zusatz, ...(name ? { name } : {}) };
}

/** Genres, nach denen die Crew zu einem Remix tanzt – die des Songs beschreiben das Original */
export const REMIX_GENRES = ["house", "techno", "edm"];

/** Remixe, bei denen kein DJ am Pult steht */
const OHNE_DJ = /\b(acoustic|akustik\w*|unplugged|piano|klavier\w*|orchest\w*|symphon\w*)\b/i;
const TANZBAR = /\b(club|dance|extended|house|techno)\b/i;

/**
 * Remix, der vom DJ-Pult kommt. „(Remix)“ allein zählt nicht: das ist meist dieselbe Aufnahme mit einem Gast
 * („Despacito – Remix“), ebenso „2011 Remix“ und „Stereo Remix“ (neu abgemischt). Demos haben keinen – zum Ansehen
 * `?remix=1`. Nennt der Titel die Richtung („Hardtekk Remix“), ist sie bekannt: der Song läuft dann ganz als Techno (`titel-richtung.ts`).
 */
export function djRemix(
  song: { track: { title: string } },
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  if (search && new URLSearchParams(search).get("remix") === "1") return true;
  if (richtungImTitel(song.track.title)) return false;
  const r = remixImTitel(song.track.title);
  return !!r && !OHNE_DJ.test(r.zusatz) && (!!r.name || TANZBAR.test(r.zusatz));
}
