import { z } from "zod";

/**
 * Favoriten-Sammlungen pro Konto (geräteübergreifend in den Einstellungen gespeichert): Künstler, Genres und einzelne
 * Konzerte. Künstler und Genres bestimmen, welche Termine der Konzertkalender sucht; gemerkte Konzerte bekommen kurz
 * vorher eine Benachrichtigung.
 */
export const MAX_FAV_ARTISTS = 50;
export const MAX_FAV_GENRES = 30;
export const MAX_FAV_EVENTS = 60;

export const favArtistSchema = z.object({
  /** Spotify-ID, falls bekannt */
  id: z
    .string()
    .regex(/^[A-Za-z0-9]{10,40}$/)
    .optional(),
  name: z.string().trim().min(1).max(120),
});
export type FavArtist = z.infer<typeof favArtistSchema>;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const favEventSchema = z.object({
  artistName: z.string().trim().min(1).max(120),
  date,
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  venue: z.string().max(200),
  city: z.string().max(120),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  /** nur http(s) – wird als Link angezeigt */
  ticketUrl: z
    .string()
    .max(1000)
    .regex(/^https?:\/\/[^\s]+$/)
    .optional(),
});
export type FavEvent = z.infer<typeof favEventSchema>;

export const genreSchema = z.string().trim().toLowerCase().min(2).max(60);

export const favoritesSchema = z.object({
  artists: z.array(favArtistSchema).max(MAX_FAV_ARTISTS).default([]),
  genres: z.array(genreSchema).max(MAX_FAV_GENRES).default([]),
  events: z.array(favEventSchema).max(MAX_FAV_EVENTS).default([]),
});
export type Favorites = z.infer<typeof favoritesSchema>;
export const emptyFavorites = (): Favorites => ({ artists: [], genres: [], events: [] });

/** Eine Änderung: hinzufügen (on) oder entfernen */
export const favoriteChangeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("artist"), item: favArtistSchema, on: z.boolean() }),
  z.object({ kind: z.literal("genre"), item: genreSchema, on: z.boolean() }),
  z.object({ kind: z.literal("event"), item: favEventSchema, on: z.boolean() }),
]);
export type FavoriteChange = z.infer<typeof favoriteChangeSchema>;

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Gleicher Künstler: gleiche Spotify-ID oder (ohne ID) gleicher Name */
export const sameArtist = (a: FavArtist, b: FavArtist) => (a.id && b.id ? a.id === b.id : norm(a.name) === norm(b.name));
export const eventKey = (e: Pick<FavEvent, "artistName" | "date" | "city">) => `${norm(e.artistName)}|${e.date}|${norm(e.city)}`;

export const isFavoriteArtist = (f: Favorites, a: FavArtist) => f.artists.some((x) => sameArtist(x, a));
export const isFavoriteEvent = (f: Favorites, e: Pick<FavEvent, "artistName" | "date" | "city">) =>
  f.events.some((x) => eventKey(x) === eventKey(e));

export class FavoriteLimitError extends Error {}

/**
 * Änderung anwenden (rein funktional). Vergangene Konzerte fallen dabei weg; ist eine Sammlung voll, gibt es einen
 * Fehler mit verständlichem Text statt stillem Verwerfen.
 */
export function applyFavorite(f: Favorites, c: FavoriteChange, today: string): Favorites {
  const events = f.events.filter((e) => e.date >= today);
  const next: Favorites = { artists: [...f.artists], genres: [...f.genres], events };
  if (c.kind === "artist") {
    const rest = next.artists.filter((x) => !sameArtist(x, c.item));
    if (c.on && rest.length >= MAX_FAV_ARTISTS) throw new FavoriteLimitError(`Höchstens ${MAX_FAV_ARTISTS} Künstler.`);
    // bekannte ID behalten, wenn der Name ohne ID noch einmal kommt
    const prev = next.artists.find((x) => sameArtist(x, c.item));
    next.artists = c.on ? [...rest, { ...c.item, ...((c.item.id ?? prev?.id) ? { id: c.item.id ?? prev?.id } : {}) }] : rest;
  } else if (c.kind === "genre") {
    const rest = next.genres.filter((g) => g !== c.item);
    if (c.on && rest.length >= MAX_FAV_GENRES) throw new FavoriteLimitError(`Höchstens ${MAX_FAV_GENRES} Genres.`);
    next.genres = c.on ? [...rest, c.item] : rest;
  } else {
    const rest = next.events.filter((x) => eventKey(x) !== eventKey(c.item));
    if (c.on && rest.length >= MAX_FAV_EVENTS) throw new FavoriteLimitError(`Höchstens ${MAX_FAV_EVENTS} Konzerte.`);
    next.events = (c.on && c.item.date >= today ? [...rest, c.item] : rest).sort((a, b) => a.date.localeCompare(b.date));
  }
  return next;
}

/** Passt ein Künstler (mit Genres) zu den Lieblings-Genres? Teilwort genügt („indie“ passt zu „austrian indie“). */
export function matchesGenres(artistGenres: readonly string[], favGenres: readonly string[]): boolean {
  if (!favGenres.length) return false;
  const have = artistGenres.map(norm);
  return favGenres.some((g) => {
    const n = norm(g);
    return have.some((h) => h === n || ` ${h} `.includes(` ${n} `));
  });
}

/**
 * Lieblingskünstler-Moment auf der Bühne: Welche Artists des Songs sind Favoriten – und spielt einer davon bald in
 * der Nähe (nächster Termin im Umkreis)? Null, wenn keiner ein Favorit ist.
 */
export function favoriteMomentFor(
  song: {
    artists: ReadonlyArray<{ spotifyId: string; name: string }>;
    concerts?: ReadonlyArray<{ artistName: string; date: string; city: string; venue: string; distanceKm?: number }>;
    concertArea?: { radiusKm: number };
  },
  fav: Favorites,
  today: string,
): { names: string[]; concert?: { artistName: string; date: string; city: string; venue: string; distanceKm?: number } } | null {
  const names = song.artists
    .filter((a) =>
      fav.artists.some((f) =>
        sameArtist(f, { id: /^[A-Za-z0-9]{10,40}$/.test(a.spotifyId) ? a.spotifyId : undefined, name: a.name }),
      ),
    )
    .map((a) => a.name);
  if (!names.length) return null;
  const radius = song.concertArea?.radiusKm ?? 200;
  const own = new Set(names.map(norm));
  const concert = (song.concerts ?? [])
    .filter((c) => own.has(norm(c.artistName)) && c.date >= today && c.distanceKm !== undefined && c.distanceKm <= radius)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return { names, ...(concert ? { concert } : {}) };
}

/** so viele automatische Konzert-Erinnerungen (Umkreis, gefolgt/gemocht) hält das Konto */
export const MAX_AUTO_EVENTS = 30;

/** Termine zusammenführen: ohne Doppelte (neuere Angaben gewinnen), Vergangenes weg, nach Datum, höchstens `max` */
export function mergeEvents(a: readonly FavEvent[], b: readonly FavEvent[], today: string, max = MAX_AUTO_EVENTS): FavEvent[] {
  const byKey = new Map<string, FavEvent>();
  for (const e of [...a, ...b]) if (e.date >= today) byKey.set(eventKey(e), { ...byKey.get(eventKey(e)), ...e });
  return [...byKey.values()].sort((x, y) => x.date.localeCompare(y.date)).slice(0, max);
}

/** Alle Termine für Benachrichtigungen und Kalender-Abo: gemerkte und automatische, ohne Doppelte */
export function notifyEvents(fav: Favorites | undefined, auto: readonly FavEvent[] | undefined, today: string): FavEvent[] {
  return mergeEvents(auto ?? [], fav?.events ?? [], today, MAX_FAV_EVENTS + MAX_AUTO_EVENTS);
}
