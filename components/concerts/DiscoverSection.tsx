"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toFavEvent } from "@/lib/concerts/calendar";
import { countdown, formatConcertDate } from "@/lib/concerts/display";
import { isFavoriteArtist, isFavoriteEvent, sameArtist } from "@/lib/favorites";
import { favoritesStore, useFavorites } from "@/lib/favorites-store";
import type { Concert } from "@/lib/song-context/schema";
import { FavoriteButton } from "../favorites/FavoriteButton";

type Answer = { available: boolean; groups: Array<{ genre: string; concerts: Concert[] }>; failed: string[] };

/**
 * Entdecken: Konzerte in der Nähe zu den Lieblings-Genres – auch von Künstlern, die noch nicht im Kalender stehen.
 * Künstler und Termine lassen sich direkt merken.
 */
export function DiscoverSection({ known, today }: { known: ReadonlyArray<{ id?: string; name: string }>; today: string }) {
  const fav = useFavorites((s) => s.fav);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const genresKey = fav.genres.join(",");
  useEffect(() => {
    if (!genresKey) return;
    const ctrl = new AbortController();
    fetch("/api/discover", { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Answer>) : null))
      .then((a) => a && setAnswer(a))
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [genresKey]);
  if (!genresKey || !answer?.available) return null;
  const change = favoritesStore.getState().change;
  const groups = answer.groups
    .map((g) => ({ ...g, concerts: g.concerts.filter((c) => !known.some((k) => sameArtist(k, { name: c.artistName }))) }))
    .filter((g) => g.concerts.length);
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-white/5 p-5" aria-labelledby="entdecken" data-testid="discover">
      <h2 id="entdecken" className="text-xl font-bold">
        Entdecken in der Nähe
      </h2>
      <p className="text-white/70">
        Konzerte zu deinen Lieblings-Genres – auch von Künstlern, die du noch nicht im Kalender hast.
      </p>
      {!groups.length && <p className="text-white/60">Gerade nichts Neues in deinem Umkreis.</p>}
      {groups.map((g) => (
        <div key={g.genre} className="flex flex-col gap-2">
          <h3 className="font-semibold capitalize">{g.genre}</h3>
          <ul className="flex flex-col gap-2">
            {g.concerts.map((c) => {
              const artist = { name: c.artistName };
              const favArtist = isFavoriteArtist(fav, artist);
              const favEvent = isFavoriteEvent(fav, c);
              return (
                <li
                  key={`${c.artistName}|${c.date}|${c.city}`}
                  className="flex items-center gap-3 rounded-xl bg-white/5 p-3"
                  data-testid="discover-item"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/kuenstler?${new URLSearchParams({ name: c.artistName })}`}
                      className="block truncate font-semibold hover:underline"
                    >
                      {c.artistName}
                    </Link>
                    <span className="block truncate text-white/70">
                      {formatConcertDate(c.date, today || undefined)}
                      {c.time ? ` · ${c.time}` : ""} · {c.venue}, {c.city}
                      {c.distanceKm !== undefined ? ` · ${c.distanceKm} km` : ""}
                    </span>
                    {today && <span className="block text-sm text-white/50">{countdown(c.date, today)}</span>}
                  </div>
                  {c.ticketUrl && (
                    <a href={c.ticketUrl} target="_blank" rel="noreferrer" className="shrink-0 text-sm underline">
                      Tickets
                    </a>
                  )}
                  <button
                    type="button"
                    className={`min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold ${favArtist ? "bg-amber-300 text-black" : "bg-white/10"}`}
                    aria-pressed={favArtist}
                    onClick={() => void change({ kind: "artist", item: artist, on: !favArtist })}
                    data-testid="discover-follow"
                  >
                    {favArtist ? "★ Im Kalender" : "+ Kalender"}
                  </button>
                  <FavoriteButton
                    size="sm"
                    active={favEvent}
                    label={`${c.artistName} am ${c.date}`}
                    onToggle={() => void change({ kind: "event", item: toFavEvent(c), on: !favEvent })}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
