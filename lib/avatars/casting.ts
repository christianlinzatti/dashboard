import { avatars } from "./catalog";

/** Genre-Stichwort → bevorzugte Avatare (Reihenfolge = Priorität). */
const genreAffinity: Array<[RegExp, string[]]> = [
  // Saison zuerst: „horror punk“ ist erst Halloween, dann Punk
  [/halloween|horror|spooky|grusel/i, ["kuerbis-kopf", "vampir-vlad", "knochen-kalle"]],
  [/christmas|weihnacht|xmas|holiday|winter/i, ["weihnachtsmann", "rentier", "schneemann"]],
  [/kinder|children|kids|nursery|kinderlied/i, ["dino-rex", "chibi-momo", "roboterhund-rex", "einhorn", "drache-drago", "chibi-fuchsi", "disco-baer", "chibi-tora"]],
  [/shanty|pirate|piraten|celtic|irish|folk punk/i, ["pirat-paula", "zauberer-zarko"]],
  [/arab|orient|egypt|ägypt|middle east|khaleeji|\bra[iï]\b|turkish|desert|psytrance|\bgoa\b/i, ["pharao-ramses"]],
  [/reggae(?!ton)|dancehall|tropical|island|surf/i, ["hai-kostuem", "kraken-dj", "mann-strand", "sol-groove"]],
  [/visual kei|video game|chiptune|game|phonk|anime/i, ["ninja-nori", "roboterhund-rex", "mietz-katze"]],
  [/schlager|volksmusik|volkstüml|austropop|oktoberfest|alpen|polka|blasmusik|ländler/i, ["lederhosn-sepp", "dirndl-vroni"]],
  [/rockabilly|rock.?n.?roll|doo.?wop|oldies|surf rock/i, ["tolle-teddy", "punk-rocker"]],
  [/mariachi|ranchera|mexican|norteño|norteno|banda|corrido|tejano/i, ["mariachi-miguel", "rio-carnival"]],
  [/punk|grunge|hardcore|ska/i, ["punk-rocker", "held-ben", "mann-punk", "frau-punk", "ember-rock"]],
  [/goth|darkwave|dark cabaret/i, ["vampir-vlad", "knochen-kalle", "frau-hexe"]],
  [/metal|emo|industrial/i, ["knochen-kalle", "eisen-ritter", "frau-soldatin", "ember-rock"]],
  [/epic|symphonic|medieval|mittelalter|power metal|soundtrack|score|fantasy|new age/i, ["eisen-ritter", "drache-drago", "zauberer-zarko", "mann-koenig", "frau-edeldame", "frack-pinguin"]],
  [/country|americana|bluegrass|western|honky/i, ["cowboy-joe", "mann-bauer", "sol-groove"]],
  [/folk|indie folk|singer.?songwriter|acoustic/i, ["fuchs-fritzi", "cowboy-joe", "mann-abenteurer", "frau-abenteurerin", "figur-lukas", "luna-flow"]],
  [/k-?pop|j-?pop|anime|kawaii|city pop|j-?rock|bubblegum|idol|vocaloid/i, ["chibi-pixel", "chibi-mika", "chibi-hana", "chibi-sora", "mietz-katze"]],
  [/classical|klassik|orchestra|opera|oper|big band|crooner|lounge/i, ["frack-pinguin", "mann-anzug", "frau-gala", "frau-business", "velvet-jazz"]],
  [/rock|metal/i, ["ember-rock", "punk-rocker", "mann-arbeiter", "frau-arbeiterin", "figur-henri", "chrome-beat"]],
  [/jazz|blues|swing/i, ["velvet-jazz", "frack-pinguin", "figur-anton", "figur-klara", "glitzer-diva", "sol-groove"]],
  [/soul|funk|disco|motown|diva|boogie/i, ["glitzer-diva", "disco-king", "sol-groove", "velvet-jazz"]],
  [/latin|reggaeton|salsa|samba|bachata|afro/i, ["rio-carnival", "sol-groove"]],
  [/techno|house|edm|electro|trance|drum|bass/i, ["neon-pulse", "kraken-dj", "retro-bot", "roboterhund-rex", "roboter-rob", "frau-scifi", "quantum-bass", "chrome-beat"]],
  [/synth|space|ambient|chill|lo-?fi|downtempo|kraut/i, ["astro-nova", "kosmo-alien", "mann-astronaut", "frau-scifi", "retro-bot"]],
  [/hip ?hop|rap|trap|r&b|grime|drill/i, ["mc-flow", "heldin-mia", "figur-tina", "figur-paul", "mann-swat", "atlas-prism", "quantum-bass"]],
  [/festival|dance|schlager|party|kinder|children/i, ["festival-nova", "held-max", "mann-strand", "figur-pia", "disco-baer", "aurora-synth"]],
  [/hyperpop|bedroom pop|lo-?fi|e-?girl|alt.?pop/i, ["chibi-rin", "chibi-kai", "chibi-leo", "chibi-fuchsi"]],
  [/pop|indie|singer/i, ["aurora-synth", "luna-flow", "heldin-lea", "frau-laessig", "figur-alex", "mann-laessig", "mann-laessig2", "glitzer-diva", "sol-groove"]],
];

/** später dazugekommene Figuren – sie sollen den Künstlern, die schon eine Figur haben, diese nicht wegnehmen */
const SPAETER: ReadonlySet<string> = new Set(["drache-drago", "kraken-dj", "roboterhund-rex", "pharao-ramses"]);

/** Deterministischer Hash (FNV-1a) – gleiche Eingabe, gleiche Besetzung. */
export function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function preferredAvatars(genres: string[]): string[] {
  const out: string[] = [];
  for (const g of genres)
    for (const [re, ids] of genreAffinity) if (re.test(g)) for (const id of ids) if (!out.includes(id)) out.push(id);
  return out;
}

/**
 * Fester Platz in der Liste je Künstler. Käme eine neue Figur einfach in die Liste, bekäme fast jeder Künstler eine andere
 * als bisher – darum würfelt jede später dazugekommene für sich, wen sie übernimmt; alle anderen behalten ihre.
 */
function wahlFuer(artistId: string, liste: readonly string[]): string {
  const alt = liste.filter((id) => !SPAETER.has(id));
  const neu = liste.filter((id) => SPAETER.has(id) && hash(`${artistId}:${id}`) % liste.length === 0);
  const aus = neu.length ? neu : alt.length ? alt : liste;
  return aus[hash(artistId) % aus.length]!;
}

/**
 * Wählt einen Avatar für einen Artist: zuerst genre-passend, sonst per Hash –
 * so bekommt derselbe Artist bei jedem Song denselben Avatar.
 */
export function avatarForArtist(artistId: string, genres: string[], taken: ReadonlySet<string> = new Set()): string {
  const free = avatars.map((a) => a.id).filter((id) => !taken.has(id));
  const pool = free.length ? free : avatars.map((a) => a.id);
  const preferred = preferredAvatars(genres).filter((id) => pool.includes(id));
  return wahlFuer(artistId, preferred.length ? preferred : pool);
}

type CastInput = {
  trackKey: string;
  artists: Array<{ spotifyId: string; avatarId: string; role: "main" | "feature" }>;
  genres: string[];
  /** Gewünschte Gesamtzahl (Gerätestufe), Feature-Songs dürfen mehr haben */
  size?: number;
  maxSize?: number;
};

type Cast = Array<{ avatarId: string; artistId?: string; role: "lead" | "feature" | "backup"; position: number }>;

/** Positionen von links nach rechts, Lead in der Mitte. */
function positionsFor(n: number): number[] {
  const order = [0, -1, 1, -2, 2, -3, 3];
  return order.slice(0, n);
}

/**
 * Besetzung für einen Song: ein Avatar pro Artist (Feature-Songs → mehrere Tänzer),
 * aufgefüllt mit genre-passenden Background-Tänzern, Seed = Track.
 */
export function buildCast({ trackKey, artists, genres, size = 3, maxSize = 5 }: CastInput): Cast {
  const target = Math.min(Math.max(size, artists.length), maxSize);
  const pos = positionsFor(target);
  const cast: Cast = [];
  const used = new Set<string>();

  for (const a of artists.slice(0, target)) {
    const avatarId = used.has(a.avatarId) ? avatarForArtist(a.spotifyId, genres, used) : a.avatarId;
    used.add(avatarId);
    cast.push({ avatarId, artistId: a.spotifyId, role: a.role === "main" ? "lead" : "feature", position: pos[cast.length]! });
  }

  const preferred = preferredAvatars(genres);
  const rest = avatars.map((a) => a.id);
  const seed = hash(trackKey);
  const candidates = [...preferred, ...rest.sort((x, y) => hash(x + seed) - hash(y + seed))];
  for (const id of candidates) {
    if (cast.length >= target) break;
    if (used.has(id)) continue;
    used.add(id);
    cast.push({ avatarId: id, role: "backup", position: pos[cast.length]! });
  }
  return cast;
}

// ---------------------------------------------------------------- Saison-Besetzung

type Season = "weihnachten" | "halloween";

/** Saison-Crews: wer in der Saison als Background-Tänzer dazukommt */
export const SEASON_CREW: Record<Season, readonly string[]> = {
  weihnachten: ["weihnachtsmann", "rentier", "schneemann"],
  halloween: ["kuerbis-kopf", "vampir-vlad", "knochen-kalle"],
};

const SEASON_WORDS: Record<Season, RegExp> = {
  weihnachten: /christmas|xmas|weihnacht|jingle|sleigh|santa|nikolaus|christkind|rudolph|silent night|stille nacht|feliz navidad/i,
  halloween: /halloween|spooky|horror|zombie|vampire?|vampir|ghost|gespenst|monster mash|witch|hexe|thriller/i,
};

/** Saison am Tag (JJJJ-MM-TT): Advent bis Weihnachten, die zwei Wochen vor Halloween */
export function seasonOn(today: string): Season | null {
  const md = today.slice(5, 10);
  if (md >= "12-01" && md <= "12-26") return "weihnachten";
  if (md >= "10-18" && md <= "11-01") return "halloween";
  return null;
}

/**
 * Saison-Besetzung: Weihnachts- bzw. Halloween-Songs (Titel, Genres) tanzen das ganze Jahr mit der passenden Crew;
 * in der Saison kommt bei zwei von drei Songs ein Crew-Mitglied als Background-Tänzer dazu. Künstler behalten ihren
 * Avatar. Deterministisch aus Song und Tag.
 */
export function withSeasonalCrew<T extends Cast[number]>(
  cast: T[],
  song: { trackKey: string; title: string; genres: readonly string[] },
  today: string,
): T[] {
  const text = [song.title, ...song.genres].join(" ");
  const themed = (Object.keys(SEASON_WORDS) as Season[]).find((s) => SEASON_WORDS[s].test(text));
  const season = themed ?? seasonOn(today);
  if (!season) return cast;
  const seed = hash(`${song.trackKey}:saison:${today}`);
  if (!themed && seed % 3 === 0) return cast;
  const crew = SEASON_CREW[season].filter((id) => !cast.some((c) => c.avatarId === id));
  const start = seed % Math.max(crew.length, 1);
  const order = [...crew.slice(start), ...crew.slice(0, start)];
  // thematisch: alle Background-Plätze; sonst nur der äußerste
  const backups = cast.map((c, i) => (c.artistId ? -1 : i)).filter((i) => i >= 0);
  const swap = themed ? backups : backups.slice(-1);
  return cast.map((c, i) => {
    const k = swap.indexOf(i);
    const id = k >= 0 ? order[k] : undefined;
    return id ? { ...c, avatarId: id } : c;
  });
}
