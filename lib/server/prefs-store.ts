import "server-only";
import { z } from "zod";
import { home } from "@/lib/concerts/geo";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { artistAvatarsSchema, avatarStyles } from "@/lib/avatars/overrides";
import { quietHoursSchema } from "@/lib/live/quiet-hours";
import { deviceSettingsSchema } from "@/lib/settings-sync";
import { favEventSchema, favoritesSchema, MAX_AUTO_EVENTS } from "@/lib/favorites";
import { ZUORDNUNGEN } from "@/lib/playlists/richtung";
import { MAX_PLAYLISTS, playlistRefSchema } from "@/lib/playlists/schema";

export const MAX_DISCOVER_HIDDEN = 300;
export const MAX_DISCOVERIES = 60;
export const RICHTUNGEN_MAX = 500;
const discoverySchema = z.object({
  name: z.string().min(1).max(200),
  spotifyId: z
    .string()
    .regex(/^[A-Za-z0-9]{10,40}$/)
    .optional(),
  action: z.enum(["gefolgt", "angehoert"]),
  /** Unix-ms */
  at: z.number().int().nonnegative(),
});
export type Discovery = z.infer<typeof discoverySchema>;

/** Einstellungen pro Spotify-Konto (geräteübergreifend, z. B. vom Handy gesetzt). */
const prefsSchema = z.object({
  home: z
    .object({ name: z.string().min(1).max(100), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) })
    .optional(),
  radiusKm: z.number().int().min(10).max(20_000).optional(),
  /** eigener Avatar (und Outfit) je Künstler, Schlüssel: artistKey(Name) */
  artistAvatars: artistAvatarsSchema.optional(),
  /** Avatar-Stil: gemischt (Standard) oder nur Chibis */
  avatarStyle: z.enum(avatarStyles).optional(),
  /** Display-Zeitplan: Bildschirm in dieser Zeit schwarz, solange keine Musik läuft */
  quietHours: quietHoursSchema.optional(),
  /** Geräte-Einstellungen (Strobo, Lampen, 2. Zeile, Bühne, Canvas, Publikumsgeräusche) – auf allen Geräten gleich */
  device: deviceSettingsSchema.optional(),
  /** Favoriten: Künstler, Genres, Konzerte (lib/favorites.ts) */
  favorites: favoritesSchema.optional(),
  /** automatische Konzert-Erinnerungen (Umkreis, Künstler gefolgt bzw. Song gemocht) – für Push und Kalender-Abo */
  autoEvents: z.array(favEventSchema).max(MAX_AUTO_EVENTS).optional(),
  /** „Neu für dich“: Künstler mit „kein Interesse“ (tauchen nie wieder auf), neueste zuletzt */
  discoverHidden: z.array(z.string().min(1).max(200)).max(MAX_DISCOVER_HIDDEN).optional(),
  /** „Neu für dich“: entdeckt (gefolgt oder in die Warteschlange gelegt), neueste zuletzt – für die Wochenseite */
  discoveries: z.array(discoverySchema).max(MAX_DISCOVERIES).optional(),
  /** gemerkte Playlists (Spotify, Deezer) – die ersten stehen auf dem Startbildschirm, Alexa spielt sie per Name */
  playlists: z.array(playlistRefSchema).max(MAX_PLAYLISTS).optional(),
  /** von Hand gesetzte Musikrichtungen für „als Konzert“ (lib/playlists/richtung.ts), neueste zuletzt */
  richtungen: z
    .array(z.object({ name: z.string().min(1).max(300), richtung: z.enum(ZUORDNUNGEN) }))
    .max(RICHTUNGEN_MAX)
    .optional(),
  /** geheimer Abo-Link für den Kalender-Export (/api/kalender/<token>.ics); fehlt = Export aus */
  calendarToken: z
    .string()
    .regex(/^[A-Za-z0-9_-]{32}$/)
    .optional(),
});
export type Prefs = z.infer<typeof prefsSchema>;

const TTL = 400 * 24 * 3600; // gut ein Jahr, bei jedem Speichern verlängert

export function createPrefsStore(cache: Cache = getCache()) {
  const key = (uid: string) => `prefs:v1:${uid}`;
  return {
    async get(uid: string): Promise<Prefs> {
      const raw = await cache.get<unknown>(key(uid));
      const p = prefsSchema.safeParse(raw ?? {});
      return p.success ? p.data : {};
    },
    async set(uid: string, prefs: Prefs) {
      await cache.set(key(uid), prefsSchema.parse(prefs), TTL);
    },
  };
}

let shared: ReturnType<typeof createPrefsStore> | undefined;
export const prefsStore = () => (shared ??= createPrefsStore());

/** Wirksamer Konzert-Bereich: eigene Einstellung, sonst Server-Standard (Env, Wien). */
export function effectiveArea(p: Prefs) {
  const d = home();
  return {
    name: p.home?.name ?? d.name,
    lat: p.home?.lat ?? d.lat,
    lon: p.home?.lon ?? d.lon,
    radiusKm: p.radiusKm ?? d.radiusKm,
    custom: !!(p.home || p.radiusKm),
  };
}

/** Abo-Link des Kalenders: Token → Konto (eigener Schlüssel, damit der Abruf ohne Anmeldung das Konto findet) */
const feedKey = (token: string) => `ics:v1:${token}`;

export async function setCalendarToken(uid: string, prefs: Prefs, token: string | null, cache: Cache = getCache()) {
  if (prefs.calendarToken) await cache.set(feedKey(prefs.calendarToken), null, 1); // alter Link gilt nicht mehr
  if (token) {
    prefs.calendarToken = token;
    await cache.set(feedKey(token), { uid }, TTL);
  } else delete prefs.calendarToken;
}

/** Konto zum Abo-Link – nur, wenn der Link noch der aktuelle ist */
export async function uidForCalendarToken(token: string, cache: Cache = getCache()): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return null;
  const hit = await cache.get<{ uid: string } | null>(feedKey(token));
  if (!hit?.uid) return null;
  const prefs = await createPrefsStore(cache).get(hit.uid);
  return prefs.calendarToken === token ? hit.uid : null;
}
