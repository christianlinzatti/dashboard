"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { groupByMonth, mergeCalendar, toFavEvent } from "@/lib/concerts/calendar";
import { CONCERT_BATCH, fetchConcerts } from "@/lib/concerts/client";
import { countdown, formatConcertDate, todayLocal } from "@/lib/concerts/display";
import { genreSchema, isFavoriteEvent, matchesGenres, sameArtist, type FavArtist } from "@/lib/favorites";
import { favoritesStore, useFavorites } from "@/lib/favorites-store";
import type { Concert } from "@/lib/song-context/schema";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { ScrollPage } from "../ScrollPage";
import { ConcertMap } from "./ConcertMap";
import { ConcertNotifier } from "./ConcertNotifier";

type Followed = { id: string; name: string; genres: string[] };
type View = "alle" | "naehe" | "gemerkt";
const VIEW_LABEL: Record<View, string> = { alle: "Alle", naehe: "In der Nähe", gemerkt: "Gemerkt" };
/** so viele Anfragen (je 5 Künstler) gleichzeitig – schont die Konzert-Quellen */
const PARALLEL = 2;
const keyOf = (c: Pick<Concert, "artistName" | "date" | "city">) => `${c.artistName}|${c.date}|${c.city}`;

const noSubscribe = () => () => undefined;
type Perm = NotificationPermission | "nicht-verfuegbar";

/**
 * Konzertkalender: Termine aller Lieblingskünstler und der Künstler, denen du auf Spotify folgst – nach Monat, mit
 * Umgebungskarte, Filtern (in der Nähe, gemerkt, Lieblings-Genres) und Benachrichtigung vor gemerkten Terminen.
 */
export function ConcertCalendar() {
  const fav = useFavorites((s) => s.fav);
  const area = useFavorites((s) => s.area);
  const status = useFavorites((s) => s.status);
  const favError = useFavorites((s) => s.error);
  const [followed, setFollowed] = useState<Followed[] | null>(null);
  const [withFollowed, setWithFollowed] = useState(true);
  const [concerts, setConcerts] = useState<Concert[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number; failed: number } | null>(null);
  const [view, setView] = useState<View>("alle");
  const [genre, setGenre] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [newArtist, setNewArtist] = useState("");
  const [newGenre, setNewGenre] = useState("");
  const [today, setToday] = useState("");
  const browserPerm = useSyncExternalStore<Perm>(
    noSubscribe,
    () => (typeof Notification === "undefined" ? "nicht-verfuegbar" : Notification.permission),
    () => "default",
  );
  const [askedPerm, setPerm] = useState<Perm | null>(null);
  const perm = askedPerm ?? browserPerm;

  useEffect(() => {
    void favoritesStore.getState().load();
    const t = setTimeout(() => setToday(todayLocal()), 0);
    fetch("/api/following", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { artists: [] }))
      .then((b: { artists?: Followed[] }) => setFollowed(b.artists ?? []))
      .catch(() => setFollowed([]));
    return () => clearTimeout(t);
  }, []);

  // alle Künstler des Kalenders: Favoriten zuerst, dann gefolgte (ohne Doppelte)
  const artists = useMemo(() => {
    const list: Array<FavArtist & { genres: string[] }> = fav.artists.map((a) => ({
      ...a,
      genres: followed?.find((f) => sameArtist(f, a))?.genres ?? [],
    }));
    if (withFollowed) for (const f of followed ?? []) if (!list.some((a) => sameArtist(a, f))) list.push(f);
    return list;
  }, [fav.artists, followed, withFollowed]);
  const artistKey = artists.map((a) => a.id ?? a.name).join(",");

  useEffect(() => {
    if (status !== "ok" || followed === null || !artists.length) return;
    const ctrl = new AbortController();
    const batches: (typeof artists)[] = [];
    for (let i = 0; i < artists.length; i += CONCERT_BATCH) batches.push(artists.slice(i, i + CONCERT_BATCH));
    const results: Concert[][] = [];
    let done = 0;
    let failed = 0;
    let next = 0;
    const t0 = setTimeout(() => setProgress({ done: 0, total: batches.length, failed: 0 }), 0);
    const worker = async () => {
      while (next < batches.length && !ctrl.signal.aborted) {
        const b = batches[next++]!;
        try {
          results.push(await fetchConcerts(b, 15, ctrl.signal));
        } catch {
          failed++;
        }
        done++;
        if (ctrl.signal.aborted) return;
        setConcerts(mergeCalendar(results, todayLocal()));
        setProgress({ done, total: batches.length, failed });
      }
    };
    for (let i = 0; i < PARALLEL; i++) void worker();
    return () => {
      clearTimeout(t0);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- neu laden nur, wenn sich die Künstlerliste ändert
  }, [status, followed === null, artistKey]);

  const genresByArtist = useMemo(() => new Map(artists.map((a) => [a.name, a.genres])), [artists]);
  const shown = useMemo(
    () =>
      concerts.filter((c) => {
        if (view === "naehe" && !(area && c.distanceKm !== undefined && c.distanceKm <= area.radiusKm)) return false;
        if (view === "gemerkt" && !isFavoriteEvent(fav, c)) return false;
        if (genre && !matchesGenres(genresByArtist.get(c.artistName) ?? [], [genre])) return false;
        return true;
      }),
    [concerts, view, area, fav, genre, genresByArtist],
  );
  // gemerkte Konzerte, die (noch) in keiner Abfrage stecken, trotzdem zeigen
  const extra = useMemo(
    () =>
      view === "gemerkt"
        ? fav.events
            .filter((e) => !concerts.some((c) => keyOf(c) === keyOf(e)))
            .map((e): Concert => ({ ...e, artistId: "gemerkt", providers: [] }))
        : [],
    [view, fav.events, concerts],
  );
  const months = groupByMonth([...shown, ...extra]);

  const change = favoritesStore.getState().change;
  const chip = (active: boolean) =>
    `min-h-11 rounded-full px-4 font-semibold ${active ? "bg-white text-black" : "bg-white/10 text-white"}`;

  const select = (key: string) => {
    setSelected(key);
    document.getElementById(`termin-${encodeURIComponent(key)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <ScrollPage>
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-4 py-8 text-white" data-testid="concert-calendar">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold">Konzerte</h1>
          <nav className="flex gap-2">
            <Link href="/einstellungen" className="rounded-full bg-white/10 px-4 py-2 font-semibold">
              Einstellungen
            </Link>
            <Link href="/" className="rounded-full bg-white/10 px-4 py-2 font-semibold">
              Bühne
            </Link>
          </nav>
        </header>
        <ConcertNotifier />

        {status === "abgemeldet" && (
          <p className="rounded-xl bg-white/10 p-4">
            Für den Kalender mit Spotify{" "}
            <a href="/api/auth/login" className="font-bold text-[#1ed760] underline">
              anmelden
            </a>
            .
          </p>
        )}
        {favError && (
          <p className="rounded-xl bg-red-700/90 p-3" role="alert">
            {favError}
          </p>
        )}

        {status === "ok" && (
          <>
            <section
              className="flex flex-col gap-3 rounded-2xl bg-white/5 p-5"
              aria-labelledby="favoriten"
              data-testid="favorites"
            >
              <h2 id="favoriten" className="text-xl font-bold">
                Favoriten
              </h2>
              <div className="flex flex-wrap gap-2" aria-label="Lieblingskünstler">
                {fav.artists.map((a) => (
                  <span key={a.id ?? a.name} className="flex items-center rounded-full bg-amber-300/90 text-black">
                    <Link
                      href={`/kuenstler?${new URLSearchParams({ name: a.name, ...(a.id ? { id: a.id } : {}) })}`}
                      className="py-2 pl-4 pr-2 font-semibold"
                    >
                      ★ {a.name}
                    </Link>
                    <button
                      type="button"
                      className="min-h-10 px-3"
                      aria-label={`${a.name} entfernen`}
                      onClick={() => void change({ kind: "artist", item: a, on: false })}
                    >
                      ×
                    </button>
                  </span>
                ))}
                {!fav.artists.length && (
                  <p className="text-white/60">Noch keine Lieblingskünstler – unten hinzufügen oder im Profil merken.</p>
                )}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = newArtist.trim();
                  if (name.length < 1) return;
                  void change({ kind: "artist", item: { name }, on: true }).then((ok) => ok && setNewArtist(""));
                }}
              >
                <label className="sr-only" htmlFor="neuer-kuenstler">
                  Künstler hinzufügen
                </label>
                <input
                  id="neuer-kuenstler"
                  value={newArtist}
                  onChange={(e) => setNewArtist(e.target.value)}
                  placeholder="Künstler hinzufügen"
                  maxLength={120}
                  className="min-h-11 flex-1 rounded-xl bg-white/10 px-4 placeholder:text-white/40"
                  data-testid="add-artist"
                />
                <button type="submit" className={chip(false)} disabled={!newArtist.trim()}>
                  Merken
                </button>
              </form>
              <h3 className="font-semibold">Lieblings-Genres</h3>
              <div className="flex flex-wrap gap-2">
                {fav.genres.map((g) => (
                  <span key={g} className="flex items-center rounded-full bg-white/10">
                    <button
                      type="button"
                      className={`py-2 pl-4 pr-2 ${genre === g ? "font-bold text-amber-200" : ""}`}
                      aria-pressed={genre === g}
                      onClick={() => setGenre(genre === g ? null : g)}
                      title="Kalender auf dieses Genre filtern"
                    >
                      {g}
                    </button>
                    <button
                      type="button"
                      className="min-h-10 px-3 text-white/60"
                      aria-label={`Genre ${g} entfernen`}
                      onClick={() => {
                        if (genre === g) setGenre(null);
                        void change({ kind: "genre", item: g, on: false });
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const g = genreSchema.safeParse(newGenre);
                    if (!g.success) return;
                    void change({ kind: "genre", item: g.data, on: true }).then((ok) => ok && setNewGenre(""));
                  }}
                >
                  <label className="sr-only" htmlFor="neues-genre">
                    Genre hinzufügen
                  </label>
                  <input
                    id="neues-genre"
                    value={newGenre}
                    onChange={(e) => setNewGenre(e.target.value)}
                    placeholder="Genre, z. B. indie"
                    maxLength={60}
                    className="min-h-10 w-40 rounded-xl bg-white/10 px-3 placeholder:text-white/40"
                  />
                </form>
              </div>
              <label className="flex items-center gap-3 text-white/80">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={withFollowed}
                  onChange={(e) => setWithFollowed(e.target.checked)}
                />
                Auch Künstler, denen ich auf Spotify folge{followed ? ` (${followed.length})` : ""}
              </label>
            </section>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Ansicht">
              {(Object.keys(VIEW_LABEL) as View[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={chip(view === v)}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  data-testid={`view-${v}`}
                >
                  {VIEW_LABEL[v]}
                  {v === "gemerkt" && fav.events.length ? ` (${fav.events.length})` : ""}
                </button>
              ))}
              {genre && (
                <button type="button" className={chip(true)} onClick={() => setGenre(null)}>
                  Genre: {genre} ×
                </button>
              )}
            </div>

            {progress && progress.done < progress.total && (
              <p className="text-white/60" role="status">
                Termine werden gesucht … {progress.done}/{progress.total}
              </p>
            )}
            {progress && progress.failed > 0 && progress.done === progress.total && (
              <p className="text-amber-200" role="status">
                {progress.failed} von {progress.total} Abfragen gestört – später erneut öffnen.
              </p>
            )}

            {area && <ConcertMap area={area} concerts={[...shown, ...extra]} selected={selected} onSelect={select} />}

            {perm === "default" && fav.events.length > 0 && (
              <button
                type="button"
                className="min-h-12 self-start rounded-full bg-white px-5 font-semibold text-black"
                onClick={() => void Notification.requestPermission().then(setPerm)}
                data-testid="calendar-notify-allow"
              >
                Vor gemerkten Konzerten benachrichtigen
              </button>
            )}
            {perm === "granted" && fav.events.length > 0 && (
              <p className="text-sm text-white/60">
                Benachrichtigung am Vortag und rund 3 Stunden vor gemerkten Konzerten ist an.
              </p>
            )}

            <section className="flex flex-col gap-5" aria-label="Termine" data-testid="calendar-list">
              {!months.length && (!progress || progress.done === progress.total) && (
                <p className="rounded-xl bg-white/5 p-4 text-white/70">
                  {artists.length
                    ? "Keine Termine für diese Auswahl."
                    : "Füge Lieblingskünstler hinzu, um ihre Konzerte zu sehen."}
                </p>
              )}
              {months.map((m) => (
                <div key={m.month} className="flex flex-col gap-2">
                  <h2 className="sticky top-0 z-10 bg-black/80 py-1 text-xl font-bold backdrop-blur">{m.label}</h2>
                  <ul className="flex flex-col gap-2">
                    {m.items.map((c) => {
                      const key = keyOf(c);
                      const on = isFavoriteEvent(fav, c);
                      const near = area && c.distanceKm !== undefined && c.distanceKm <= area.radiusKm;
                      return (
                        <li
                          key={key}
                          id={`termin-${encodeURIComponent(key)}`}
                          className={`flex items-center gap-3 rounded-xl p-3 ${selected === key ? "bg-white/20 ring-2 ring-white" : "bg-white/5"}`}
                          onClick={() => setSelected(key)}
                          data-testid="calendar-item"
                        >
                          <div className="w-12 shrink-0 text-center">
                            <span className="block text-2xl font-bold tabular-nums">{Number(c.date.slice(8, 10))}</span>
                            <span className="block text-xs uppercase text-white/60">
                              {formatConcertDate(c.date).split(",")[0]}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/kuenstler?${new URLSearchParams({ name: c.artistName, ...(/^[A-Za-z0-9]{10,40}$/.test(c.artistId) ? { id: c.artistId } : {}) })}`}
                              className="block truncate font-semibold underline-offset-2 hover:underline"
                            >
                              {c.artistName}
                            </Link>
                            <span className="block truncate text-white/70">
                              {c.time ? `${c.time} · ` : ""}
                              {c.venue}, {c.city}
                              {c.distanceKm !== undefined ? ` · ${c.distanceKm} km` : ""}
                            </span>
                            <span className="block text-sm text-white/50">
                              {today ? countdown(c.date, today) : ""}
                              {near ? " · in der Nähe" : ""}
                              {c.soldOut ? " · ausverkauft" : ""}
                            </span>
                          </div>
                          {c.ticketUrl && (
                            <a href={c.ticketUrl} target="_blank" rel="noreferrer" className="shrink-0 text-sm underline">
                              Tickets
                            </a>
                          )}
                          <FavoriteButton
                            size="sm"
                            active={on}
                            label={`${c.artistName} am ${c.date}`}
                            onToggle={() => void change({ kind: "event", item: toFavEvent(c), on: !on })}
                            testId="fav-event"
                          />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          </>
        )}
        {(status === "laedt" || status === "neu") && <p className="text-white/60">Lädt …</p>}
        {status === "fehler" && <p className="text-red-300">Favoriten konnten nicht geladen werden.</p>}
      </main>
    </ScrollPage>
  );
}
