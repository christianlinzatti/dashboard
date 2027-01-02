import { mitOberbegriff } from "./genres";

/**
 * Richtung, die der Titel nennt: „Shape of You Hardtekk“, „(Techno Edit)“, „- Hardstyle Remix“. Die Quellen kennen nur das Original (Rap,
 * Pop) oder gar nichts – hier sagt der Titel, was wirklich läuft. Geprüft an 4400 echten Titeln (Zahlen in docs/KONZEPT.md): meistens
 * steht das Wort einfach am Ende, ohne Klammer und ohne „Remix“.
 */

/** Wer mitsingt, sagt nichts über die Fassung: „(feat. Tekkno …)“ */
const GAST = /[([]\s*(?:feat|ft|with|mit)\b[^)\]]*[)\]]|\s(?:feat|ft)\.?\s[^()[\]]*/gi;
/** Ruhige Fassungen: das Wort steht dann nur noch im Namen */
const RUHIG = /\b(acoustic|akustik\w*|unplugged|piano|klavier\w*|orchest\w*|symphon\w*|a ?cappella)\b/i;

const FASSUNG = "(?:re-?mix|rmx|mix|edit|version|bootleg|flip|rework|refix|cover|instrumental|mashup)";
/** Ende des Worts, das die Richtung nennt: Titel oder Klammer zu Ende, sonst folgt eine Fassung oder ein anderes Tempo */
const ENDE = `(?=[\\s_'"’”“-]*(?:$|[()\\[\\]|,/]|[-–—]\\s|(?:(?:super|ultra|mega|radio|extended|live|club|short|viral)[\\s_-]+)*(?:${FASSUNG}|slowed|sped)))`;
const wort = (muster: string, ende = "") => new RegExp(`(?<![\\p{L}\\d])(?:${muster})(?![\\p{L}\\d])${ende}`, "iu");

/** Diese Wörter gibt es nur in der Szene, sie zählen überall im Titel (auch „Hardtekk Baby“) */
const EINDEUTIG = wort("hard[ -]?tekk(?:no)?|hard[ -]?tek(?:no)?|tekkno\\p{L}*");
/** „Basstekk“, „H3rotekk“: Wortbildungen der Szene */
const WORTBILDUNG = new RegExp(`[\\p{L}\\d]{2}tekk(?![\\p{L}\\d])${ENDE}`, "iu");
/** Diese nur am Ende oder vor „Remix“, und nie als ganzer Titel: „Tekk“ allein ist auch ein Dancehall-Song */
const AM_ENDE: ReadonlyArray<readonly [RegExp, string]> = [
  [wort("tekk", ENDE), "hardtekk"],
  [wort("schranz", ENDE), "schranz"],
  [wort("hard[ -]?style|raw[ -]?style|jump[ -]?style", ENDE), "hardstyle"],
  [wort("frenchcore|uptempo[ -]hardcore|gabber", ENDE), "gabber"],
  [wort("hard[ -]?techno", ENDE), "hard techno"],
];
const ART = "(?:hard|dark|melodic|minimal|acid|peak|dub|deep|fast|90s)";
/** Über Techno wird auch gesungen („Nobody Listen to Techno“): hier muss die Fassung dabeistehen oder das Wort allein in der Klammer */
const TECHNO = new RegExp(
  `(?<![\\p{L}\\d])techno[\\s_-](?:[\\p{L}\\d]+\\s){0,2}${FASSUNG}(?![\\p{L}\\d])|[([]\\s*(?:${ART}\\s)?techno(?:\\s+(?:slowed|sped up))?\\s*[)\\]]|\\s[-–—]\\s(?:${ART}\\s)?techno\\s*$`,
  "iu",
);

/** Genres der Richtung, die im Titel steht (mit „techno“ dahinter), sonst `null` */
export function richtungImTitel(title: string): string[] | null {
  const t = title.replace(GAST, " ").trim();
  if (RUHIG.test(t)) return null;
  const am = AM_ENDE.find(([re]) => t.search(re) > 0);
  const genre = EINDEUTIG.test(t) || WORTBILDUNG.test(t) ? "hardtekk" : (am?.[1] ?? (TECHNO.test(t) ? "techno" : null));
  return genre ? mitOberbegriff([genre]) : null;
}

/** Verlangsamte Fassungen bleiben Hardtekk, treiben aber nicht */
const LANGSAM = /\bslowed\b/i;

/** Was der Titel über die Musik sagt, von der ersten Sekunde an */
export function musikAusTitel(title: string): { genres: string[]; typ: "techno"; mood?: "energetisch" } | null {
  const genres = richtungImTitel(title);
  return genres && { genres, typ: "techno", ...(LANGSAM.test(title) ? {} : { mood: "energetisch" as const }) };
}
