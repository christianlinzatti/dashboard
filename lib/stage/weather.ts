import { hash } from "@/lib/avatars/casting";
import type { SongStatic } from "@/lib/song-context/schema";
import type { EchtesWetter, WetterStaerke } from "@/lib/weather/schema";
import type { ThemeId } from "@/lib/show/auswahl";

/**
 * Wetter auf Freiluftbühnen: Regen und Schnee. Ohne echtes Wetter deterministisch aus Song, Bühne und Datum – derselbe
 * Song sieht am selben Tag gleich aus (Tagesform wie bei der übrigen Regie).
 *
 * - Schnee: Winter-/Weihnachtssongs (Titel, Genres) und im Dezember/Januar ab und zu auf Festival und Stadion
 * - Regen: Songs über Regen, Sturm, Tränen; ruhige Songs auf Festival/Stadion gelegentlich
 * - sonst das echte Wetter am Heimatort (Live-Betrieb, lib/weather); nur wenn es unbekannt ist, entscheidet der Zufall
 * - Strand: kein Schnee; überdachte Bühnen (Club, Jazz, Lagerhalle, Kathedrale) und Weltraum: nie Wetter
 */
export type Weather = "regen" | "schnee" | null;

/** Wetter mit Dichte (0..1 der Tropfen bzw. Flocken) */
export type BuehnenWetter = { art: NonNullable<Weather>; menge: number } | null;

const MENGE: Record<WetterStaerke, number> = { leicht: 0.35, mittel: 0.65, stark: 1 };

/** `?wetter=regen|schnee|aus`, auch mit Stärke: `regen-leicht`, `schnee-mittel` */
export function wetterParam(raw: string | undefined): BuehnenWetter | "aus" | undefined {
  if (raw === "aus") return "aus";
  const m = /^(regen|schnee)(?:-(leicht|mittel|stark))?$/.exec(raw ?? "");
  return m ? { art: m[1] as "regen" | "schnee", menge: MENGE[(m[2] as WetterStaerke | undefined) ?? "stark"] } : undefined;
}

/** Freiluftbühnen (Wetter; kaum Hall im Applaus) */
export const OPEN_AIR: ReadonlySet<ThemeId> = new Set(["festival", "stadion", "strand", "synthwave", "hinterhof", "zeche"]);
const SNOW_WORDS = /christmas|xmas|weihnacht|winter|snow|schnee|jingle|frost|frozen|\bice\b|\beis\b|december|dezember|sleigh/i;
const RAIN_WORDS = /\brain|regen|storm|sturm|thunder|gewitter|umbrella|tears|tränen|\bgrey\b|\bgrau\b|november/i;

type WeatherSong = Pick<SongStatic, "trackKey" | "track" | "music"> & Partial<Pick<SongStatic, "variant" | "show">>;

/**
 * Wetter für Song und Bühne. `echt`: gemessenes Wetter am Heimatort; `null` = noch unterwegs (bis dahin trocken, damit
 * nicht erst Zufallsregen fällt und dann aufhört); `undefined` = unbekannt (Demo, abgeschaltet, Dienst nicht erreichbar).
 */
export function weatherFor(song: WeatherSong, theme: ThemeId, today: string, echt?: EchtesWetter | null): BuehnenWetter {
  if (!OPEN_AIR.has(theme)) return null;
  const voll = (art: NonNullable<Weather>): BuehnenWetter => ({ art, menge: 1 });
  const text = [song.track.title, ...song.music.genres].join(" ");
  if (theme !== "strand" && SNOW_WORDS.test(text)) return voll("schnee");
  if (RAIN_WORDS.test(text)) return voll("regen");
  if (echt === null) return null;
  if (echt) {
    if (echt.art === "trocken" || (echt.art === "schnee" && theme === "strand")) return null;
    return { art: echt.art, menge: MENGE[echt.staerke ?? "mittel"] };
  }
  if (theme === "strand" || theme === "synthwave") return null;
  const roll = hash(`${song.trackKey}:wetter:${song.variant ?? ""}:${today}`) % 12;
  const month = Number(today.slice(5, 7));
  if ((month === 12 || month === 1) && roll < 4) return voll("schnee");
  const mood = song.show?.mood ?? song.music.mood;
  if (mood === "ruhig" && roll < 3) return voll("regen");
  return null;
}
