import { hash } from "@/lib/avatars/casting";
import { songtypOf, songtypVon } from "@/lib/song-context/charakter";
import { instrumenteOf, type Instrument, type Instrumente } from "@/lib/song-context/instrumente";
import { djRemix } from "@/lib/song-context/remix";
import { richtungImTitel } from "@/lib/song-context/titel-richtung";
import { tanzstilOf } from "@/lib/song-context/tanzstil";
import type { SongStatic } from "@/lib/song-context/schema";
import type { Vec2 } from "@/lib/dance/formations";
import type { Songtyp } from "@/lib/song-context/basis";
import { isDemo } from "./saison";

/**
 * Band hinter den Tänzern – je nach Genre: DJ am Pult (Techno/House/EDM), Gitarrist, Bassist und Schlagzeuger (Rock),
 * Keyboarder (Jazz/Soul/Klassik/Ballade), ergänzt um die Instrumente der Aufnahme (`besetzung`). Zusätzliche Avatare, die nicht zur tanzenden Crew gehören; sie stehen
 * hinten auf einem Podest und spielen im Takt. Deterministisch je Song.
 */
export type BandRole = "dj" | "gitarre" | "bass" | "schlagzeug" | "keyboard";
export type BandKind = "dj" | "rock" | "keys";

type BandMember = {
  role: BandRole;
  avatarId: string;
  /** Animation (eingebaut oder Mixamo); läuft auf 120 BPM normiert im Songtakt */
  clip: string;
  /** Platz auf der Bühne (x, z) – hinten, vor der Rückwand */
  position: Vec2;
  /** Keyboard als Klavier (Gehäuse statt Ständer) */
  klavier?: true;
  /** Gitarre als Konzertgitarre aus Holz (Flamenco, Akustik) */
  konzertgitarre?: true;
};

/** `live`: Band nur aus den Credits, das Genre verlangt keine (Pop mit echtem Schlagzeug) */
export type Band = { kind: BandKind | "live"; members: BandMember[] } | null;

const KIND_RULES: Array<[RegExp, BandKind]> = [
  [/techno|house|edm|electro|trance|dubstep|drum ?(and|&|n) ?bass|hardstyle|club|rave/i, "dj"],
  [/rock|metal|punk|grunge|indie|garage|grunge|hardcore/i, "rock"],
  [/jazz|soul|blues|swing|klassik|classical|ballad|piano|singer.?songwriter|chanson|bossa|tango/i, "keys"],
];

/** Wer spielt was, wo, mit welcher Animation; bevorzugte Avatare (passend zum Typ) zuerst */
const MUSIKER: Record<BandRole, { clip: string; position: Vec2; prefer: string[] }> = {
  dj: { clip: "Dance_Groove", position: [0, -2.25], prefer: ["neon-pulse", "retro-bot", "quantum-bass", "chrome-beat"] },
  schlagzeug: { clip: "Mixamo_PlayingDrums", position: [0.75, -2.35], prefer: ["knochen-kalle", "chrome-beat", "quantum-bass"] },
  gitarre: { clip: "Mixamo_GuitarPlaying", position: [-1.6, -2.15], prefer: ["ember-rock", "punk-rocker", "festival-nova"] },
  bass: { clip: "Mixamo_GuitarPlaying", position: [2.3, -2.15], prefer: ["punk-rocker", "atlas-prism", "neon-pulse"] },
  keyboard: { clip: "Dance_HeelToe", position: [2.2, -2.15], prefer: ["frack-pinguin", "velvet-jazz", "aurora-synth"] },
};
/** Steht rechts schon der Bass, spielt das Keyboard links außen */
const KEYBOARD_LINKS: Vec2 = [-3.1, -2.15];

/** Band je Art, solange über die Instrumente nichts bekannt ist – die Reihenfolge entscheidet, wer bei wenig Platz bleibt */
const GRUNDBAND: Record<BandKind, readonly BandRole[]> = {
  dj: ["dj"],
  rock: ["schlagzeug", "gitarre", "bass"],
  keys: ["keyboard"],
};

const platz = (role: BandRole, roles: readonly BandRole[]): Vec2 =>
  role === "keyboard" && roles.includes("bass") ? KEYBOARD_LINKS : MUSIKER[role].position;

/** Fester Platz einer Rolle in der Grundband (x, z) */
export function rolePosition(kind: BandKind, role: BandRole): Vec2 | undefined {
  return GRUNDBAND[kind].includes(role) ? platz(role, GRUNDBAND[kind]) : undefined;
}

export function bandKind(genres: readonly string[]): BandKind | null {
  for (const [re, kind] of KIND_RULES) if (genres.some((g) => re.test(g))) return kind;
  return null;
}

/** Band je Songtyp; die Rockballade behält ihre Band (mit Besen am Schlagzeug), Latin und Schlager gehen nach Genre */
const TYP_BAND: Partial<Record<Songtyp, BandKind>> = {
  ballade: "keys",
  akustik: "keys",
  metal: "rock",
  techno: "dj",
  disco: "dj",
  hiphop: "dj",
};

/** Was die Band bestimmt */
type BandSong = Pick<SongStatic, "music" | "artists" | "track">;

/** Band für den Song: ein Remix kommt vom DJ, sonst Songtyp vor Genres (`genres`: Regie-Genres zuerst, wo es sie gibt) */
export function bandKindOf(song: BandSong, genres: readonly string[] = songGenres(song)): BandKind | null {
  if (djRemix(song)) return "dj";
  const kind = bandKind(genres);
  const typ = songtypOf(song);
  if (typ === "ballade" && kind === "rock") return kind;
  return (typ && TYP_BAND[typ]) ?? kind;
}

const ROLLE: Record<Instrument, BandRole> = {
  klavier: "keyboard",
  synth: "keyboard",
  gitarre: "gitarre",
  bass: "bass",
  schlagzeug: "schlagzeug",
};
const REIHENFOLGE: readonly BandRole[] = ["dj", "schlagzeug", "gitarre", "bass", "keyboard"];

/**
 * Wer spielt: die Band des Genres, ergänzt um die Instrumente der Aufnahme.
 *
 * - Fassung laut Titel („Piano Version“): nur dieses Instrument
 * - Rock: immer die volle Band, dazu Keyboard, wenn eines zu hören ist; die Klavierballade nur mit Klavier
 * - DJ: bleibt am Pult, Gitarre und Keyboard kommen dazu; Disco mit Schlagzeug und Gitarre oder Bass bekommt eine echte Band
 * - sonst (Pop, Jazz, Soul …): wer genannt ist; Schlagzeug oder Bass allein ergeben keine Band
 */
export function besetzung(kind: BandKind | null, inst: Instrumente | undefined, typ?: Songtyp): BandRole[] {
  const grund = kind ? GRUNDBAND[kind] : [];
  if (!inst?.liste.length) return [...grund];
  const genannt = new Set(inst.liste.map((i) => ROLLE[i]));
  const nur = (rollen: ReadonlySet<BandRole>) => REIHENFOLGE.filter((r) => rollen.has(r));
  if (inst.quelle === "titel") return nur(genannt);
  const live = genannt.has("schlagzeug") && (genannt.has("gitarre") || genannt.has("bass"));
  const tasten = genannt.has("keyboard");
  if (kind === "rock") {
    if (typ === "ballade" && inst.liste.length === 1 && inst.liste[0] === "klavier") return ["keyboard"];
    return nur(new Set<BandRole>([...grund, ...(tasten ? (["keyboard"] as const) : [])]));
  }
  if (kind === "dj" && !(typ === "disco" && live)) {
    genannt.delete("schlagzeug");
    genannt.delete("bass");
    return nur(genannt.add("dj"));
  }
  // Jazz, Soul, Ballade: das Klavier fehlt in den Angaben oft; Akustik kommt ohne aus
  if (kind === "keys" && typ !== "akustik" && !live) genannt.add("keyboard");
  return live || tasten || genannt.has("gitarre") ? nur(genannt) : [...grund];
}

/**
 * Besetzung für den Song (leer: keine Band); beim Remix steht der DJ allein – die Credits nennen oft noch die alte Band.
 * Flamenco lebt von der Gitarre: sie fehlt nur, wenn der Titel eine andere Fassung nennt.
 */
export function besetzungOf(song: BandSong, genres: readonly string[] = songGenres(song)): BandRole[] {
  if (djRemix(song) || richtungImTitel(song.track.title)) return ["dj"];
  const inst = instrumenteOf(song);
  const rollen = besetzung(bandKindOf(song, genres), inst, songtypOf(song));
  if (tanzstilOf(song) !== "flamenco" || inst?.quelle === "titel") return rollen;
  return REIHENFOLGE.filter((r) => r === "gitarre" || rollen.includes(r));
}

/** Konzertgitarre statt E-Gitarre */
const mitKonzertgitarre = (song: BandSong) =>
  tanzstilOf(song) === "flamenco" || songtypOf(song) === "akustik" || instrumenteOf(song)?.quelle === "titel";

/** Wer die Soli spielt, reihum: Gitarre und Schlagzeug vor Keyboard und DJ; bei Jazz und Soul zuerst das Klavier */
export function solistenOf(rollen: readonly BandRole[], kind: BandKind | null): BandRole[] {
  const folge: BandRole[] =
    kind === "keys" ? ["keyboard", "gitarre", "schlagzeug", "dj"] : ["gitarre", "schlagzeug", "keyboard", "dj"];
  return folge.filter((r) => rollen.includes(r));
}

/** Publikum nach Song: Rock (Rock-Band), Ballade (Keyboard-Band oder ruhiger Song), Rap, Techno, sonst neutral */
export type CrowdStyle = "rock" | "ballade" | "rap" | "techno" | null;
/** Zu House und EDM feiert die Menge wie im Pop, hier stampft sie */
const STAMPFEN = /techno|trance|hard.?style/i;

/** Genres wie in der Choreografie: die des Songs, sonst die der Künstler */
export function songGenres(song: Pick<SongStatic, "music" | "artists">): string[] {
  return song.music.genres.length ? song.music.genres : song.artists.flatMap((a) => a.genres);
}

export function crowdStyleFor(song: BandSong): CrowdStyle {
  const kind = bandKindOf(song);
  // die Ballade einer Rockband bekommt Feuerzeuge statt Moshpit
  if (songtypOf(song) === "ballade" && !djRemix(song)) return "ballade";
  const ruhig = song.music.mood === "ruhig";
  if (!djRemix(song)) {
    const genres = songGenres(song);
    // ohne Songtyp (Demos) zählt nur das erste Genre
    const typ = songtypOf(song) ?? songtypVon({ genres: genres.slice(0, 1) }, null);
    if (typ === "hiphop" && !ruhig) return "rap";
    if (typ === "techno" && genres.some((g) => STAMPFEN.test(g))) return "techno";
  }
  return kind === "rock" ? "rock" : kind === "keys" || ruhig ? "ballade" : null;
}

/** Bei jedem dritten Song legt der Kraken auf (Demos behalten ihren DJ: feste Referenzbilder; zum Ansehen ?krake=1) */
const krakeLegtAuf = (song: Pick<SongStatic, "trackKey">) =>
  isDemo(song)
    ? typeof location !== "undefined" && new URLSearchParams(location.search).get("krake") === "1"
    : hash(`${song.trackKey}:krake`) % 3 === 0;

/**
 * Band für einen Song: Art nach Genre (Regie-Genres zuerst), Besetzung aus Avataren, die nicht schon tanzen.
 * Ohne passendes Genre oder ohne freie Avatare: keine Band.
 */
export function planBand(
  song: BandSong & Pick<SongStatic, "trackKey" | "cast"> & Partial<Pick<SongStatic, "show">>,
  allAvatars: readonly string[],
  /** DJ-Set: derselbe DJ wie im Song davor, falls er nicht gerade tanzt */
  dj?: string,
): Band {
  const genres = [...(song.show?.genres ?? []), ...song.music.genres, ...song.artists.flatMap((a) => a.genres ?? [])];
  const rollen = besetzungOf(song, genres);
  const kind = bandKindOf(song, genres);
  const klavier = !!instrumenteOf(song)?.liste.includes("klavier");
  const taken = new Set(song.cast.map((c) => c.avatarId));
  const members: BandMember[] = [];
  for (const role of rollen) {
    const { clip } = MUSIKER[role];
    const prefer = [
      ...(role === "dj" && dj ? [dj] : []),
      ...(role === "dj" && krakeLegtAuf(song) ? ["kraken-dj"] : []),
      ...MUSIKER[role].prefer,
    ];
    const free = allAvatars.filter((a) => !taken.has(a));
    const avatarId = prefer.find((p) => free.includes(p)) ?? free[hash(`${song.trackKey}:${role}`) % Math.max(free.length, 1)];
    if (!avatarId) break;
    taken.add(avatarId);
    members.push({
      role,
      avatarId,
      clip,
      position: platz(role, rollen),
      ...(role === "keyboard" && klavier ? { klavier: true as const } : {}),
      ...(role === "gitarre" && mitKonzertgitarre(song) ? { konzertgitarre: true as const } : {}),
    });
  }
  return members.length ? { kind: rollen.includes("dj") ? "dj" : (kind ?? "live"), members } : null;
}
