import { currentlyPlayingSchema, spotifyTrackSchema, type NowPlaying } from "@/lib/spotify/types";
import { folgeAus } from "@/lib/gespraech/folge";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { VERSION, VERSION_HEADER } from "@/lib/live/neue-version";

export const dynamic = "force-dynamic";

/**
 * Aktueller Wiedergabe-Status (nur das Nötigste; Stammdaten baut der Client per songFromTrack). Die Kopfzeile nennt die
 * Fassung des Servers – so merkt der Kiosk ohne eigene Abfrage, dass es eine neue gibt.
 */
export async function GET() {
  const res = await aktuell();
  res.headers.set(VERSION_HEADER, VERSION);
  return res;
}

const aktuell = () =>
  withSpotify(async (call, session) => {
    const res = await call("/me/player/currently-playing?additional_types=track,episode");
    if (res.status === 204) return json({ state: "idle", user: session.name } satisfies NowPlaying & { user: string });
    if (res.status === 429)
      return json({ error: "Spotify-Limit erreicht", retryAfter: Number(res.headers.get("retry-after") ?? 5) }, 429);
    if (!res.ok) return json({ error: `Spotify antwortet mit ${res.status}` }, 502);

    const parsed = currentlyPlayingSchema.safeParse(await res.json());
    if (!parsed.success || !parsed.data.item) return json({ state: "idle", user: session.name });
    const track = spotifyTrackSchema.safeParse(parsed.data.item);
    if (!track.success) {
      // Podcast-Folge oder Hörbuch: eigene Bühne (components/gespraech)
      const folge = folgeAus(parsed.data.item);
      if (folge)
        return json({
          state: "gespraech",
          laeuft: parsed.data.is_playing,
          progressMs: parsed.data.progress_ms ?? 0,
          device: parsed.data.device?.name,
          volume: parsed.data.device?.volume_percent ?? undefined,
          folge,
          user: session.name,
        } satisfies NowPlaying & { user: string });
      return json({ state: "unsupported", type: parsed.data.currently_playing_type ?? "unbekannt", user: session.name });
    }

    const body: NowPlaying & { user: string } = {
      state: parsed.data.is_playing ? "playing" : "paused",
      progressMs: parsed.data.progress_ms ?? 0,
      fetchedAt: Date.now(),
      device: parsed.data.device?.name,
      volume: parsed.data.device?.volume_percent ?? undefined,
      kontext: parsed.data.context?.uri,
      track: track.data,
      user: session.name,
    };
    return json(body);
  });
