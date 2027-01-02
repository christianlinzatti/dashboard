import { dressCast } from "@/lib/avatars/outfits";
import { SCHEMA_VERSION, type SongStatic } from "@/lib/song-context/schema";
import { mitOberbegriff } from "@/lib/song-context/genres";
import { musikAusTitel } from "@/lib/song-context/titel-richtung";
import { avatarForArtist, buildCast, withSeasonalCrew } from "@/lib/avatars/casting";
import type { SpotifyTrack } from "./types";
import { pickCover } from "@/lib/spotify/cover";

/** Standardfarben, bis die Cover-Palette berechnet ist. */
const defaultPalette = { dominant: "#7b2cff", accent: "#ff4fd8", dark: "#0b0712", light: "#f3e8ff" };

/** Farbe pro Artist (Namensschild, Lyric-Zeile) – kräftige, gut unterscheidbare Töne. */
const artistColors = ["#ff4fd8", "#3ee6ff", "#ffd23f", "#39ff88", "#ff8a3d", "#a78bfa"];

const featureInTitle = /\((?:feat\.?|ft\.?|featuring|with)\s+[^)]+\)|\s[-–]\s(?:feat\.?|ft\.?)\s/i;

export function trackKeyOf(track: SpotifyTrack) {
  return track.id ?? `local:${track.artists.map((a) => a.name).join(",")}|${track.name}|${track.duration_ms}`;
}

/**
 * Baut die Stammdaten des Song-Kontexts aus einem Spotify-Track.
 * Lyrics, Genres, Infos und Palette werden später angereichert.
 */
/** heutiges Datum (lokal, JJJJ-MM-TT) */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function songFromTrack(
  track: SpotifyTrack,
  opts: {
    genres?: Record<string, string[]>;
    images?: Record<string, Array<{ url: string; width?: number; height?: number }>>;
    today?: string;
  } = {},
): SongStatic {
  const trackKey = trackKeyOf(track);
  const taken = new Set<string>();
  const artists = track.artists.map((a, i) => {
    const id = a.id ?? `name:${a.name}`;
    const genres = mitOberbegriff(opts.genres?.[id] ?? []);
    const avatarId = avatarForArtist(id, genres, taken);
    taken.add(avatarId);
    return {
      spotifyId: id,
      name: a.name,
      role: i === 0 ? ("main" as const) : ("feature" as const),
      genres,
      images: opts.images?.[id] ?? [],
      avatarId,
      color: artistColors[i % artistColors.length]!,
    };
  });
  // nennt der Titel die Richtung („Hardtekk Remix“), gilt sie statt der Genres der Künstler
  const musik = musikAusTitel(track.name) ?? { genres: [...new Set(artists.flatMap((a) => a.genres))] };
  const { genres } = musik;
  const isFeature = artists.length > 1 || featureInTitle.test(track.name);

  return {
    schemaVersion: SCHEMA_VERSION,
    trackKey,
    track: {
      spotifyId: track.id ?? trackKey,
      ...(track.external_ids?.isrc ? { isrc: track.external_ids.isrc } : {}),
      title: track.name,
      durationMs: track.duration_ms,
      explicit: track.explicit,
      ...(track.album.release_date ? { releaseDate: track.album.release_date } : {}),
      isFeature,
    },
    artists,
    album: { name: track.album.name, coverUrl: pickCover(track.album.images), palette: defaultPalette },
    music: musik,
    // eingekleidet: Outfit je Künstler, Leuchtstreifen in der Künstlerfarbe, Crew im Look des Leads
    // im Advent und vor Halloween tanzt die Saison-Crew mit (Weihnachts-/Halloween-Songs immer)
    cast: dressCast(
      withSeasonalCrew(buildCast({ trackKey, genres, artists }), { trackKey, title: track.name, genres }, opts.today ?? today()),
      artists,
    ),
    status: {
      spotify: { state: "ok", provider: "spotify", updatedAt: Date.now() },
      lyrics: { state: "idle" },
      palette: { state: "loading" },
      music: { state: genres.length ? "ok" : "missing", provider: "spotify" },
      info: { state: "idle" },
      show: { state: "idle" },
    },
  };
}
