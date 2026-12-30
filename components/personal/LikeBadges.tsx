"use client";

import { useEffect, useState } from "react";
import { schildFrei } from "@/lib/stage/schild";
import { setFollowing } from "@/lib/personal/follow";
import { setLiked } from "@/lib/personal/like";
import { useSongContext } from "@/lib/song-context/store";
import { marke, tippflaeche } from "../ui/buehne";
import { DRUCK } from "../ui/stil";

/**
 * ♥ Lieblingssong (antippen zum Entfernen) bzw. ♡ Merken (antippen zum Speichern), ★/☆ Künstlern folgen, ♥ Last.fm,
 * „37× gehört“. Unbekannte Werte werden nicht angezeigt.
 */
export function LikeBadges() {
  const user = useSongContext((s) => s.song?.user);
  const trackKey = useSongContext((s) => s.song?.trackKey);
  const artists = useSongContext((s) => s.song?.artists);
  const [busy, setBusy] = useState(false);
  // Fehler gehört zum Song, bei dem er auftrat – beim nächsten Song verschwindet er von selbst
  const [failure, setFailure] = useState<{ key?: string; msg: string } | null>(null);
  useEffect(() => {
    if (!failure) return;
    const t = setTimeout(() => setFailure(null), 8000);
    return () => clearTimeout(t);
  }, [failure]);
  const error = failure && failure.key === trackKey ? failure.msg : null;
  if (!user) return null;

  const chip = `${marke} relative text-b-neben font-semibold backdrop-blur`;
  const run = async (action: () => ReturnType<typeof setLiked>) => {
    if (busy) return;
    setBusy(true);
    const r = await action();
    setBusy(false);
    setFailure(r.ok ? null : { key: trackKey, msg: r.error });
  };
  const toggle = (saved: boolean) => run(() => setLiked(saved));
  const follow = (artistId: string, on: boolean) => (e: React.MouseEvent) => {
    e.stopPropagation();
    void run(() => setFollowing(artistId, on));
  };
  // eigener Tipp-Bereich: kein Ein-/Ausblenden der Steuerleiste beim Liken
  const tap = (saved: boolean) => (e: React.MouseEvent) => {
    e.stopPropagation();
    void toggle(saved);
  };

  return (
    <div
      ref={schildFrei}
      className="mt-[0.6vmin] flex w-fit max-w-full flex-wrap items-center gap-[0.8vmin]"
      data-testid="like-badges"
    >
      {user.trackSaved === true && (
        <button
          type="button"
          className={`${chip} ${DRUCK} ${tippflaeche} min-h-[32px]`}
          title="In deinen Spotify-Lieblingssongs – antippen zum Entfernen"
          aria-pressed
          disabled={busy}
          onClick={tap(false)}
          data-testid="badge-saved"
        >
          <span className="text-spotify">♥</span> Lieblingssong
        </button>
      )}
      {user.trackSaved === false && (
        <button
          type="button"
          className={`${chip} ${DRUCK} ${tippflaeche} min-h-[32px] text-white/80`}
          title="In deinen Spotify-Lieblingssongs speichern"
          aria-pressed={false}
          disabled={busy}
          onClick={tap(true)}
          data-testid="like-button"
        >
          ♡ Merken
        </button>
      )}
      {(artists ?? [])
        .filter((a) => /^[A-Za-z0-9]{10,40}$/.test(a.spotifyId))
        .slice(0, 3)
        .map((a) => {
          const following = user.artists[a.spotifyId]?.following === true;
          // bei mehreren Künstlern mit Namen, sonst reicht „Folgen“
          const who = (artists?.length ?? 0) > 1 ? ` ${a.name}` : "";
          return (
            <button
              key={a.spotifyId}
              type="button"
              className={`${chip} ${DRUCK} ${tippflaeche} min-h-[32px] ${following ? "" : "text-white/80"}`}
              title={following ? `Du folgst ${a.name} – antippen zum Entfolgen` : `${a.name} auf Spotify folgen`}
              aria-pressed={following}
              disabled={busy}
              onClick={follow(a.spotifyId, !following)}
              data-testid="follow-button"
            >
              {following ? (
                <>
                  <span style={{ color: "#ffd23f" }}>★</span> Folgst du{who}
                </>
              ) : (
                <>☆ Folgen{who}</>
              )}
            </button>
          );
        })}
      {user.lovedOnLastfm && (
        <span className={chip} title="Auf Last.fm geliebt" data-testid="badge-loved">
          <span style={{ color: "#d51007" }}>♥</span> Last.fm
        </span>
      )}
      {user.lovedOnListenbrainz && (
        <span className={chip} title="Auf ListenBrainz mit Herz markiert" data-testid="badge-listenbrainz">
          <span className="text-[#eb743b]">♥</span> ListenBrainz
        </span>
      )}
      {!!user.trackPlays && (
        <span className={chip} data-testid="badge-plays">
          {user.trackPlays.toLocaleString("de-DE")}× gehört
        </span>
      )}
      {error && (
        <span className={`${chip} bg-red-600/70`} role="status" data-testid="like-error">
          {error}
        </span>
      )}
    </div>
  );
}
