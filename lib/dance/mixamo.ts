import catalog from "./mixamo-clips.json";
import type { Energy } from "./clips";
import type { Tanzstil } from "@/lib/song-context/tanzstil";
import { clipOk } from "./traits";

/**
 * Katalog der umgewandelten Mixamo-Tänze (`npm run mixamo`, siehe docs/MIXAMO.md).
 * Einträge ohne `file` sind Vorschläge, deren FBX noch nicht heruntergeladen/umgewandelt wurde.
 */
export type MixamoEntry = {
  id: string;
  /** Dateiname der heruntergeladenen FBX in ./mixamo (nicht im Repo) */
  source: string;
  /** Mixamo-Suchbegriff, unter dem der Tanz zu finden ist */
  search: string;
  energy: Energy;
  /** in mehreren Energiestufen einsetzbar (selbst gebaute Tänze); ohne Angabe nur in `energy` */
  energien?: Energy[];
  /** nur bei passendem Genre tanzen (Schunkeln im Techno-Set wäre fehl am Platz) – dort dafür deutlich öfter */
  nurStil?: boolean;
  /** nur in Songs mit diesem Tanzstil (lib/song-context/tanzstil.ts), dort laufen nur diese */
  stil?: Tanzstil;
  /** Genre-Stichwörter (Teilwort, ohne Groß-/Kleinschreibung), bei denen der Tanz bevorzugt wird */
  genres: string[];
  /** eingebauter Clip, solange der Mixamo-Clip lädt oder fehlt */
  fallback: string;
  /** Tempo der Aufnahme; leer = geschätzt */
  bpm?: number | null;
  /** Ausschnitt der Aufnahme in Sekunden */
  start?: number;
  end?: number | null;
  /** vom Umwandlungsskript gesetzt */
  file?: string;
  beats?: number;
  detectedBpm?: number;
  /** automatisch aus einer FBX ohne Katalogeintrag aufgenommen: Energie wird bei jeder Umwandlung neu gemessen */
  auto?: boolean;
  /** nicht in der Choreografie verwenden (z. B. Übergänge wie „Footwork To Idle“, die als Schleife seltsam wirken) */
  skip?: boolean;
  /** derselbe Tanz wie dieser Eintrag (doppelt heruntergeladen) – wird nicht umgewandelt */
  duplicateOf?: string;
  /** Grund für skip (automatisch gesetzt: „Übergang“, „kein Tanz“) */
  skipReason?: string;
  /**
   * früher umgewandelter Tanz, dessen FBX-Name inzwischen einen anderen Tanz enthält (z. B. neu nummerierte
   * Downloads) – Clip bleibt erhalten, wird aber keiner FBX mehr zugeordnet
   */
  preserved?: boolean;
};

export const MIXAMO: MixamoEntry[] = (catalog.clips as MixamoEntry[]).map((c) => ({ ...c }));

/** Nur Tänze, die wirklich umgewandelt im Repo liegen. */
export const mixamoClips = MIXAMO.filter((c): c is MixamoEntry & { file: string } => !!c.file && !c.skip);

/** Übergänge, Anfänge und Schlussposen – als Schleife ungeeignet */
export function isTransition(name: string): boolean {
  return /\b(to (idle|ground|freeze|stand)|ending|end|start|ready|idle)\b/i.test(name);
}

const GENERIC = new Set(["pop", "dance", "party", "festival"]);

/**
 * Mixamo-Tänze mit eigenem Stil, der nicht zum Song passt (z. B. Breakdance bei Swing) – werden seltener gewählt,
 * damit ein großer Katalog eines Stils nicht jede Choreografie prägt.
 */
export function mixamoOffStyle(genres: string[]): Set<string> {
  const match = new Set(mixamoGenreBias(genres));
  return new Set(
    mixamoClips.filter((c) => !match.has(c.id) && c.genres.some((g) => !GENERIC.has(g.toLowerCase()))).map((c) => c.id),
  );
}

export const mixamoById = new Map(mixamoClips.map((c) => [c.id, c]));

/**
 * Alle umgewandelten Clips – auch solche, die nicht getanzt werden (Gehen, Winken …). Die Bühne nutzt einige
 * davon für Auftritt und Abgang (siehe STAGE_CLIPS in lib/dance/evaluate.ts).
 */
export const mixamoFileById = new Map(MIXAMO.filter((c): c is MixamoEntry & { file: string } => !!c.file).map((c) => [c.id, c]));

/** Schreibweisen der Quellen: „Hip-Hop/Rap“, „HipHop“ */
const schlicht = (genre: string) =>
  ` ${genre
    .toLowerCase()
    .replace(/[-/]/g, " ")
    .replace(/’/g, "'")
    .replace(/hiphop/g, "hip hop")} `;
/** Spielarten, die ihr Genre nicht im Namen tragen, tanzen wie dieses */
const GEHOERT_ZU: ReadonlyArray<readonly [RegExp, string]> = [
  [/ drill | grime | phonk | boom bap /, "rap hip hop "],
  [/ neue deutsche härte | ndh | german .*(metal|hardcore) /, "neue deutsche härte metal "],
  // „german alternative rock“, „german pop punk“
  [/ german .+ (rock|punk) | onkelz /, "deutschrock rock "],
  [/ dnb | d&b | drum ?(&|n|'n') ?bass /, "drum and bass "],
  // gerader Beat zum Stampfen – vor der nächsten Zeile, sonst zählten auch Dubstep und Drum’n’Bass dazu
  [/techno| trance | hardstyle | hands up | rave | gabber | schranz | (hard)?tekk /, "vier auf den boden "],
  [/ drum and bass | jungle | neurofunk | breakcore | dubstep |trance | hardstyle | hands up | rave | gabber /, "techno "],
  [/ new wave | neue deutsche welle | ndw | darkwave | italo disco | hi nrg /, "synth "],
  [/ mambo | merengue | cha cha | son cubano | timba | kizomba | zouk /, "salsa "],
  [/ soca | calypso /, "samba "],
  [/ kuduro | coup[eé] d[eé]cal[eé] /, "afrobeat "],
  [/ big band | charleston | dixieland | ragtime | lindy hop | boogie woogie /, "swing "],
  [/ 80s | 80er | eighties /, "synth "],
  [/ mpb /, "bossa nova "],
  // „alternative hip hop“ und „alternative metal“ tanzen dagegen wie Hip-Hop und Metal
  [/^ alternative( & indie| indie| rock| pop)? $/, "indie pop "],
  [/ motown | doo wop | rhythm and blues /, "soul "],
  [/ bollywood | bhangra | punjabi | hindi | filmi | desi | tamil | telugu /, "bollywood oriental "],
  [/ opera | oper | operette | classical | orchestral /, "klassik "],
  [/ children.?s music | kinderlieder | kindermusik | kids /, "party "],
];
const vollerName = (genre: string) => GEHOERT_ZU.reduce((g, [re, dazu]) => (re.test(g) ? g + dazu : g), schlicht(genre));
/** Stichwort mit Leerzeichen am Rand = ganzes Wort („ reggae “ meint nicht Reggaeton) */
const stichworte = new Map(MIXAMO.map((c) => [c.id, c.genres.map((w) => w.toLowerCase().replace(/-/g, " "))]));
/** Prüfer für diese Genres: die Namen nur einmal aufbereiten, nicht für jedes Stichwort jedes Tanzes neu */
function passend(genres: string[]): (c: MixamoEntry) => boolean {
  const namen = genres.map(vollerName);
  return (c) => stichworte.get(c.id)!.some((w) => namen.some((n) => n.includes(w)));
}

/**
 * Tänze einer Energiestufe für diese Genres – ohne die, bei denen die Messung Probleme fand (lib/dance/traits.ts), und
 * ohne Tänze, die nur zu einem anderen Stil (`nurStil`, `stil`) gehören
 */
export function mixamoForEnergy(e: Energy, genres: string[], stil: Tanzstil | null = null): string[] {
  const passt = passend(genres);
  return mixamoClips
    .filter(
      (c) => (c.stil ?? null) === stil && (c.energien ?? [c.energy]).includes(e) && clipOk(c.id) && (!c.nurStil || passt(c)),
    )
    .map((c) => c.id);
}

export function mixamoGenreBias(genres: string[]): string[] {
  return mixamoClips.filter(passend(genres)).map((c) => c.id);
}

/**
 * Gewicht der Tänze, die es nur für einen Stil gibt (statt 2 für passende). Gemessen an Abenden mit 12 Songs: ab 6 füllen
 * die zehn häufigsten Tänze zu viel vom Abend (tests/unit/variety.test.ts), mit 4 schunkelt oder foxt jeder Schlager.
 */
export const NUR_STIL_GEWICHT = 4;
/** Tänze nur für diese Genres (Schunkeln, Discofox, Headbangen, Samba, Stampfen … – `npm run taenze`) */
export function nurStilClips(genres: string[]) {
  const passt = passend(genres);
  return new Set(mixamoClips.filter((c) => c.nurStil && passt(c)).map((c) => c.id));
}

/** Eingebauter Ersatz für einen Clip-Namen (Mixamo-Clip noch nicht geladen). */
export function fallbackFor(clip: string): string | undefined {
  return mixamoById.get(clip)?.fallback;
}
