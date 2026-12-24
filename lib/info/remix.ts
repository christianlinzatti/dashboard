import { normalizeLine } from "@/lib/lyrics/text";
import { zusaetze } from "@/lib/song-context/instrumente";
import { baseTitle, names } from "./genius";
import type { TickerFact } from "./ticker";

/** Remix laut Titel: der ganze Zusatz („PNAU Remix“) und, falls genannt, wer dahintersteckt („PNAU“) */
export type RemixTitel = { zusatz: string; name?: string };
/** Remix auf einer Single; `zusatz` fehlt, wenn die Angabe für die ganze Ausgabe gilt */
export type RemixCredit = { name: string; zusatz?: string };

const REMIX = /\bre-?mix(ed|es)?\b/i;
/** Beschreibt die Fassung, nicht die Person: „Chew Fu Extended Remix“, „Official Remix“, „2023 Remix“ */
const VORNE = /^(?:official|original|extended|new|\d{4})(?:\s+|$)/i;
const HINTEN =
  /(?:^|\s+)(?:official|original|extended|radio|club|dance|edit|short|long|full|main|vip|bonus|new|instrumental|\d{4})$/i;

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

/** Fassungen desselben Remixes gelten als gleich: „PNAU Extended Remix“ und „Pnau Remix“ */
const kern = (r: RemixTitel) => normalizeLine(r.name ?? r.zusatz);
export const gleicherRemix = (a: RemixTitel, b: RemixTitel) => kern(a) === kern(b);

/** Gleicher Song in derselben Fassung? Beide Original oder beide derselbe Remix. */
export function gleicheFassung(a: string, b: string): boolean {
  const [x, y] = [remixImTitel(a), remixImTitel(b)];
  return baseTitle(a) === baseTitle(b) && (x && y ? gleicherRemix(x, y) : !x && !y);
}

const einmal = (liste: readonly string[]) =>
  [...new Map(liste.map((n) => [normalizeLine(n), n] as const).reverse()).values()].reverse();

/**
 * Remix-Fakten für den Ticker: wer den laufenden Remix gemacht hat und welche es noch gibt.
 *
 * Ein Name aus dem Titel gilt nur, wenn Discogs oder die Künstlerliste des Songs ihn kennt – „Summer Remix“ ist keine
 * Person. Sonst nennt der Ticker nur die Fassung.
 */
export function remixFakten(song: { title: string; artists: readonly string[] }, credits: readonly RemixCredit[]): TickerFact[] {
  const facts: TickerFact[] = [];
  const laeuft = remixImTitel(song.title);
  let von: string[] = [];
  if (laeuft) {
    von = credits.flatMap((c) => {
      const t = c.zusatz === undefined ? null : remixImTitel(`(${c.zusatz})`);
      return t && gleicherRemix(t, laeuft) ? [c.name] : [];
    });
    const name = laeuft.name && normalizeLine(laeuft.name);
    if (!von.length && name)
      von = [...song.artists, ...credits.map((c) => c.name)].filter((n) => normalizeLine(n) === name).slice(0, 1);
    von = einmal(von);
    const wer = names(
      von.map((n) => ({ name: n })),
      3,
      [],
    );
    if (wer) facts.push({ kind: "songwriting", text: `Remix von ${wer}` });
    // „(Remix)“ allein sagt nichts, was nicht schon im Titel steht
    else if (name) facts.push({ kind: "songwriting", text: `Zu hören ist ein Remix: „${laeuft.zusatz}“` });
  }
  const andere = names(
    einmal(credits.map((c) => c.name)).map((name) => ({ name })),
    3,
    [...song.artists, ...von],
  );
  if (andere) facts.push({ kind: "samples", text: `${laeuft ? "Weitere Remixe" : "Remixe"} von ${andere}` });
  return facts.map((f) => ({ ...f, text: f.text.slice(0, 300) }));
}
