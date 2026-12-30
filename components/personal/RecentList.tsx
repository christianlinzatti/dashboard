"use client";

import { displayUrl } from "@/lib/info/photos";
import { useEffect, useState } from "react";
import type { RecentTrack } from "@/lib/personal/lastfm";
import { frischer, kontoVerlauf, listenbrainzKonto } from "@/lib/personal/listenbrainz-konto";
import { useSettings } from "@/lib/settings";
import { holen } from "@/lib/net/holen";
import { buehnenZeile } from "../ui/buehne";

export function ago(unix: number | undefined, now = Date.now()): string {
  if (!unix) return "läuft gerade";
  const min = Math.floor((now / 1000 - unix) / 60);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  const h = Math.round(min / 60);
  if (h < 24) return `vor ${h} Std.`;
  const d = Math.round(h / 24);
  return d === 1 ? "gestern" : `vor ${d} Tagen`;
}

const QUELLE: Record<string, string> = { lastfm: "Last.fm", listenbrainz: "ListenBrainz" };

/**
 * „Zuletzt gehört“ auf dem Startbildschirm: ListenBrainz (auch andere Geräte und Player), Last.fm, sonst Spotify.
 * `max`: weniger Einträge, wenn darunter noch die Playlist-Kacheln stehen (Bildschirm des Pi: 600 px hoch)
 */
export function RecentList({ max = 6 }: { max?: number }) {
  const [data, setData] = useState<{ source: string; tracks: RecentTrack[] } | null>(null);
  const name = useSettings((s) => s.listenbrainz);
  useEffect(() => {
    let alive = true;
    const load = () =>
      Promise.all([
        holen("/api/recent")
          .then((r) => (r.ok ? (r.json() as Promise<{ source: string; tracks: RecentTrack[] }>) : null))
          .catch(() => null),
        listenbrainzKonto(name),
      ]).then(([d, konto]) => {
        const eigene = konto ? kontoVerlauf(konto) : [];
        const neu = frischer(eigene, d?.tracks ?? []) ? { source: "listenbrainz", tracks: eigene } : d;
        if (alive && neu) setData(neu);
      });
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [name]);
  const tracks = data?.tracks.filter((t) => !t.nowPlaying).slice(0, max) ?? [];
  if (!tracks.length) return null;

  return (
    <section className="w-[min(92vw,720px)] text-left" data-testid="recent-list">
      <h2 className="mb-[1vmin] text-b-betont font-bold text-white/70">
        Zuletzt gehört <span className="font-normal text-white/40">· {QUELLE[data?.source ?? ""] ?? "Spotify"}</span>
      </h2>
      <ul className="grid grid-cols-1 gap-[1vmin] sm:grid-cols-2">
        {tracks.map((t, i) => (
          <li key={`${t.title}-${i}`} className={buehnenZeile}>
            {t.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Cover von Last.fm/Spotify
              <img
                src={displayUrl(t.imageUrl, 128)}
                alt=""
                className="size-[clamp(36px,6vmin,56px)] rounded-md bg-white/10 object-cover"
                // lädt ein Cover nicht, bleibt die graue Fläche statt eines kaputten Bildsymbols
                onError={(e) => (e.currentTarget.style.visibility = "hidden")}
              />
            ) : (
              <div className="size-[clamp(36px,6vmin,56px)] rounded-md bg-white/10" />
            )}
            <div className="min-w-0">
              <p className="truncate text-b-text font-semibold">
                {t.loved && <span className="mr-1 text-[#d51007]">♥</span>}
                {t.title}
              </p>
              <p className="truncate text-b-klein text-white/60">
                {t.artist} · {ago(t.playedAt)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
