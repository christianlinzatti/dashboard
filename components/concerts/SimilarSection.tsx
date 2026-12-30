"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { fetchConcerts } from "@/lib/concerts/client";
import { formatConcertDate } from "@/lib/concerts/display";
import { formatFans } from "@/lib/discover/display";
import { isFavoriteArtist, sameArtist } from "@/lib/favorites";
import { favoritesStore, useFavorites } from "@/lib/favorites-store";
import { kontoFuerSong, nochNeu } from "@/lib/personal/listenbrainz-konto";
import { settings } from "@/lib/settings";
import type { Concert } from "@/lib/song-context/schema";
import { Karte } from "../ui/bausteine";
import { knopf, zeile } from "../ui/stil";

type Answer = ResponseOf<typeof api.similarArtists>;
/** so vielen der Vorschläge fragt die Seite die nächsten Konzerte ab (eine Anfrage) */
const WITH_CONCERTS = 5;
const HOECHSTENS = 8;
/** so lange wartet der Abschnitt auf deine Hörhistorie, bevor er ohne sie erscheint */
const GEDULD_MS = 15_000;

/**
 * Ähnlich wie deine Lieblingskünstler: verwandte Künstler (Deezer) zu deinen Favoriten bzw. gefolgten Künstlern, die
 * du noch nicht hörst – mit dem nächsten Konzert in deinem Umkreis, wenn es eins gibt. „+ Kalender“ merkt den Künstler.
 */
export function SimilarSection({ today }: { today: string }) {
  const fav = useFavorites((s) => s.fav);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [concerts, setConcerts] = useState<Concert[]>([]);
  useEffect(() => {
    const ctrl = new AbortController();
    settings.getState().hydrate();
    void Promise.all([
      callApi(api.similarArtists, { source: "entdecken", init: { signal: ctrl.signal } }),
      kontoFuerSong(settings.getState().listenbrainz, GEDULD_MS),
    ]).then(async ([r, konto]) => {
      if (!r.ok || ctrl.signal.aborted) return;
      const artists = nochNeu(r.data.artists, konto, HOECHSTENS);
      setAnswer({ ...r.data, artists });
      const ask = artists.slice(0, WITH_CONCERTS).map((a) => ({ ...(a.spotifyId ? { id: a.spotifyId } : {}), name: a.name }));
      if (ask.length) setConcerts(await fetchConcerts(ask, 2, ctrl.signal).catch(() => []));
    });
    return () => ctrl.abort();
  }, []);
  if (!answer?.artists.length) return null;
  const change = favoritesStore.getState().change;

  return (
    <Karte id="aehnlich" titel="Ähnlich wie deine Lieblingskünstler" testId="similar">
      <p className="text-white/70">
        Klingt wie {answer.seeds.slice(0, 3).join(", ")} – und du hörst sie noch nicht. Vorschläge von Deezer.
      </p>
      <ul className="flex flex-col gap-2">
        {answer.artists.map((a) => {
          const artist = { ...(a.spotifyId ? { id: a.spotifyId } : {}), name: a.name };
          const next = concerts.find((c) => c.artistId === a.spotifyId || sameArtist({ name: a.name }, { name: c.artistName }));
          const inCalendar = isFavoriteArtist(fav, artist);
          return (
            <li key={a.name} className={zeile} data-testid="similar-item">
              {a.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Spotify-Bild, klein
                <img src={a.imageUrl} alt="" className="size-12 shrink-0 rounded-full object-cover" loading="lazy" />
              ) : (
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/10 font-bold" aria-hidden>
                  {a.name.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <Link
                  href={`/kuenstler?${new URLSearchParams({ name: a.name, ...(a.spotifyId ? { id: a.spotifyId } : {}) })}`}
                  className="block truncate font-semibold hover:underline"
                >
                  {a.name}
                </Link>
                <span className="block truncate text-sm text-white/60">
                  {[
                    a.genres?.join(" · "),
                    a.fans !== undefined ? formatFans(a.fans) : undefined,
                    `ähnlich wie ${a.because.join(", ")}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {next && (
                  <span className="block truncate text-sm text-emerald-300" data-testid="similar-concert">
                    Live: {formatConcertDate(next.date, today || undefined)} · {next.city}
                    {next.distanceKm !== undefined ? ` · ${next.distanceKm} km` : ""}
                  </span>
                )}
              </div>
              <button
                type="button"
                className={`${knopf(inCalendar ? "favorit" : "neben", "klein")} shrink-0`}
                aria-pressed={inCalendar}
                onClick={() => void change({ kind: "artist", item: artist, on: !inCalendar })}
                data-testid="similar-calendar"
              >
                {inCalendar ? "★ Im Kalender" : "+ Kalender"}
              </button>
            </li>
          );
        })}
      </ul>
    </Karte>
  );
}
