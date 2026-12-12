"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { discoverCardAt, formatFans } from "@/lib/discover/display";
import { setFollowing } from "@/lib/personal/follow";
import { useSongContext } from "@/lib/song-context/store";

/**
 * „Neu für dich“ gegen Songende: bis zu drei verwandte Künstler (Deezer), die du noch nicht hörst und denen du nicht
 * folgst – mit Bild (Spotify), Fans, Folgen-Knopf und Link zum Künstlerprofil.
 */
export function DiscoverOverlay() {
  const song = useSongContext((s) => s.song);
  const derived = useSongContext((s) => s.derived);
  const second = useSongContext((s) => Math.floor(s.positionMs / 1000));
  const list = useMemo(() => (song ? discoverCardAt(song, derived, second * 1000) : null), [song, derived, second]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!song || !list) return null;
  const lead = song.artists[0]?.name;

  const follow = (id: string, on: boolean) => async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    const r = await setFollowing(id, on);
    setBusy(false);
    setError(r.ok ? null : r.error);
  };

  return (
    <aside
      className="info-in absolute inset-x-0 bottom-[10vmin] mx-auto flex w-[min(86vw,920px)] flex-col gap-[1.2vmin] rounded-2xl bg-black/70 p-[2vmin] shadow-2xl backdrop-blur-md"
      data-testid="discover-card"
      // eigener Tipp-Bereich: die Steuerleiste (blendet bei pointerdown ein) läge sonst über den Knöpfen
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 className="text-[clamp(14px,2.6vmin,28px)] font-extrabold">
        Neu für dich
        {lead && <span className="ml-2 text-[0.6em] font-semibold text-white/55">klingt ähnlich wie {lead}</span>}
      </h2>
      <ul className="grid grid-cols-3 gap-[1.5vmin]">
        {list.map((a) => {
          const following = a.spotifyId ? song.user?.artists[a.spotifyId]?.following === true : false;
          return (
            <li key={a.name} className="flex min-w-0 items-center gap-[1.2vmin]" data-testid="discover-artist">
              {a.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Spotify-Bild, klein, ohne Bildoptimierung
                <img
                  src={a.imageUrl}
                  alt=""
                  className="size-[clamp(40px,8vmin,80px)] shrink-0 rounded-full object-cover"
                  loading="lazy"
                />
              ) : (
                <span
                  className="grid size-[clamp(40px,8vmin,80px)] shrink-0 place-items-center rounded-full bg-white/10 text-[clamp(16px,3vmin,30px)] font-bold"
                  aria-hidden
                >
                  {a.name.slice(0, 1)}
                </span>
              )}
              <div className="flex min-w-0 flex-col gap-[0.4vmin]">
                <Link
                  href={`/kuenstler?${new URLSearchParams({ name: a.name, ...(a.spotifyId ? { id: a.spotifyId } : {}) })}`}
                  className="truncate text-[clamp(12px,2.1vmin,21px)] font-bold hover:underline"
                  data-testid="discover-profile"
                >
                  {a.name}
                </Link>
                {a.fans !== undefined && (
                  <span className="text-[clamp(9px,1.5vmin,15px)] text-white/60">{formatFans(a.fans)}</span>
                )}
                {a.spotifyId && (
                  <button
                    type="button"
                    className="min-h-[28px] self-start rounded-full bg-white/10 px-[1.2vmin] py-[0.2vmin] text-[clamp(10px,1.6vmin,16px)] font-semibold"
                    aria-pressed={following}
                    disabled={busy}
                    onClick={follow(a.spotifyId, !following)}
                    data-testid="discover-follow"
                  >
                    {following ? (
                      <>
                        <span style={{ color: "var(--c-accent)" }}>★</span> Gefolgt
                      </>
                    ) : (
                      "☆ Folgen"
                    )}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-[clamp(8px,1.2vmin,12px)] text-white/40" data-testid="discover-credit">
        Vorschläge:{" "}
        <a href="https://www.deezer.com" target="_blank" rel="noopener noreferrer" className="underline">
          Deezer
        </a>
        {error && <span className="ml-2 text-red-300">{error}</span>}
      </p>
    </aside>
  );
}
