import { isSpotifyPlaylist, type PlaylistRef } from "@/lib/playlists/schema";
import type { FetchFailure } from "@/lib/net/validated";
import { statusText } from "@/lib/net/fehlertext";

const UNGUELTIG = "Unerwartete Antwort vom Server.";
/** Grund aus einer gescheiterten Anfrage (`callApi`) */
export const grund = (r: FetchFailure) =>
  r.kind === "ungueltig" ? UNGUELTIG : statusText(r.kind === "http" ? r.status : undefined);

/** Cover von Playlist oder Song; ohne Bild (oder wenn es nicht lädt) der Anfangsbuchstabe */
export function Cover({ name, imageUrl, size = "size-14" }: { name: string; imageUrl?: string; size?: string }) {
  return (
    <span
      className={`${size} relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-white/10 font-bold`}
      aria-hidden
    >
      {name.slice(0, 1).toUpperCase()}
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- Cover von Spotify/Deezer, klein
        <img
          src={imageUrl}
          alt=""
          className="absolute inset-0 size-full object-cover"
          loading="lazy"
          onError={(e) => (e.currentTarget.style.visibility = "hidden")}
        />
      )}
    </span>
  );
}

/** „Spotify · 22 Songs · von Tracy“; `ohneQuelle`, wo die Überschrift sie schon nennt */
export const meta = (p: PlaylistRef, ohneQuelle = false) =>
  [
    ohneQuelle ? null : isSpotifyPlaylist(p.id) ? "Spotify" : p.editorial ? "Deezer-Redaktion" : "Deezer",
    p.tracks !== undefined ? songs(p.tracks) : null,
    p.owner && !p.editorial ? `von ${p.owner}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

export const songs = (n: number) => (n === 1 ? "1 Song" : `${n} Songs`);

/** „2 Std. 51 Min.“, „48 Min.“ */
export function dauer(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return [h ? `${h} Std.` : "", rest || !h ? `${rest} Min.` : ""].filter(Boolean).join(" ");
}

/** „3:24“ */
export const laenge = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
