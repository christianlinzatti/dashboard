"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { expectedSetlist, isNewRelease, mostPlayed, timelineByYear } from "@/lib/artist/history";
import type { ArtistProfile } from "@/lib/artist/profile";
import { toFavEvent } from "@/lib/concerts/calendar";
import { fetchConcerts } from "@/lib/concerts/client";
import { countdown, formatConcertDate, todayLocal } from "@/lib/concerts/display";
import { isFavoriteArtist, isFavoriteEvent } from "@/lib/favorites";
import { favoritesStore, useFavorites } from "@/lib/favorites-store";
import { normalizeLine } from "@/lib/lyrics/text";
import { fehlerText, statusText } from "@/lib/net/fehlertext";
import type { Concert } from "@/lib/song-context/schema";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { ScrollPage } from "../ScrollPage";
import { Fehler, Laedt } from "../Zustaende";

type Profile = ArtistProfile & { following?: boolean };
type Load<T> = { state: "laedt" } | { state: "ok"; data: T } | { state: "fehler"; error: string };

const ABGEMELDET = "Nicht angemeldet.";

const KIND: Record<ArtistProfile["releases"][number]["kind"], string> = {
  album: "Album",
  single: "Single",
  compilation: "Compilation",
};

const releaseDate = (d: string) =>
  d.length >= 10 ? formatConcertDate(d) : d.length === 7 ? `${d.slice(5)}/${d.slice(0, 4)}` : d.slice(0, 4);

/**
 * Künstlerprofil zum Folgen: nächste Konzerte, populäre Songs, neue Releases und die Setlist-Historie als Zeitleiste.
 * Künstler, Genres und Konzerte lassen sich per Stern merken (Favoriten, im Konto gespeichert).
 */
export function ArtistProfilePage({ name, id }: { name: string; id?: string }) {
  const [profile, setProfile] = useState<Load<Profile>>({ state: "laedt" });
  const [concerts, setConcerts] = useState<Load<Concert[]>>({ state: "laedt" });
  const [versuch, setVersuch] = useState(0);
  const [today, setToday] = useState("");
  const fav = useFavorites((s) => s.fav);
  const favError = useFavorites((s) => s.error);

  useEffect(() => {
    void favoritesStore.getState().load();
    const t = setTimeout(() => setToday(todayLocal()), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!name) return;
    const ctrl = new AbortController();
    const q = new URLSearchParams({ name, ...(id ? { id } : {}) });
    fetch(`/api/artist?${q}`, { signal: ctrl.signal, cache: "no-store" })
      .then(async (r) => {
        const body = (await r.json().catch(() => ({}))) as Profile & { error?: string };
        if (!r.ok) throw new Error(r.status === 401 ? ABGEMELDET : (body.error ?? statusText(r.status)));
        setProfile({ state: "ok", data: body });
      })
      .catch((e: Error) => !ctrl.signal.aborted && setProfile({ state: "fehler", error: fehlerText(e) }));
    fetchConcerts([{ id, name }], 20, ctrl.signal)
      .then((data) => setConcerts({ state: "ok", data }))
      .catch((e: Error) => !ctrl.signal.aborted && setConcerts({ state: "fehler", error: fehlerText(e) }));
    return () => ctrl.abort();
  }, [name, id, versuch]);

  const erneut = () => {
    if (profile.state === "fehler") setProfile({ state: "laedt" });
    if (concerts.state === "fehler") setConcerts({ state: "laedt" });
    setVersuch((v) => v + 1);
  };
  const abgemeldet = profile.state === "fehler" && profile.error === ABGEMELDET;

  const p = profile.state === "ok" ? profile.data : null;
  const artist = { ...((p?.artist.id ?? id) ? { id: p?.artist.id ?? id } : {}), name: p?.artist.name ?? name };
  const hits = useMemo(() => new Set((p?.topTracks ?? []).map((t) => normalizeLine(t.title))), [p]);
  const timeline = useMemo(() => timelineByYear(p?.setlists ?? []), [p]);
  const often = useMemo(() => mostPlayed(p?.setlists ?? []), [p]);
  const expected = useMemo(() => (today ? expectedSetlist(p?.setlists ?? [], today) : null), [p, today]);
  const [following, setFollowing] = useState<boolean | undefined>(undefined);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const isFollowing = following ?? p?.following;

  /** Spotify-Aktion mit kurzer Rückmeldung (kein aktives Gerät, fehlende Berechtigung …) */
  const spotify = async (url: string, body: unknown, done: string) => {
    setNotice(null);
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const b = (await r?.json().catch(() => ({}))) as { error?: string } | undefined;
    setNotice(r?.ok ? { text: done } : { text: b?.error ?? "Spotify ist gerade nicht erreichbar.", error: true });
    return !!r?.ok;
  };

  if (!name)
    return (
      <Shell>
        <p className="rounded-xl bg-white/10 p-4">Kein Künstler gewählt. Im Konzertkalender auf einen Namen tippen.</p>
      </Shell>
    );

  return (
    <Shell>
      <header className="flex flex-wrap items-center gap-4" data-testid="artist-header">
        {p?.artist.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- Spotify-Bilder, beliebige Größen
          <img src={p.artist.imageUrl} alt="" className="size-24 rounded-full object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold" data-testid="artist-name">
            {artist.name}
          </h1>
          {p?.artist.url && (
            <a href={p.artist.url} target="_blank" rel="noreferrer" className="text-[#1ed760] underline">
              Auf Spotify öffnen
            </a>
          )}
        </div>
        <FavoriteButton
          active={isFavoriteArtist(fav, artist)}
          label={artist.name}
          onToggle={() =>
            void favoritesStore.getState().change({ kind: "artist", item: artist, on: !isFavoriteArtist(fav, artist) })
          }
          testId="fav-artist"
        />
        {p?.artist.id && isFollowing !== undefined && (
          <button
            type="button"
            className={`min-h-12 shrink-0 rounded-full px-4 text-lg font-semibold ${isFollowing ? "bg-[#1ed760] text-black" : "bg-white/10"}`}
            aria-pressed={isFollowing}
            onClick={() =>
              void spotify(
                "/api/follow",
                { artistId: p.artist.id, follow: !isFollowing },
                isFollowing ? "Auf Spotify entfolgt." : "Du folgst jetzt auf Spotify.",
              ).then((ok) => ok && setFollowing(!isFollowing))
            }
            data-testid="follow-artist"
          >
            {isFollowing ? "Folgst du ✓" : "Auf Spotify folgen"}
          </button>
        )}
      </header>
      {favError && <p className="rounded-xl bg-red-700/90 p-3">{favError}</p>}
      {notice && (
        <p
          className={`rounded-xl p-3 ${notice.error ? "bg-red-700/90" : "bg-emerald-700/90"}`}
          role="status"
          data-testid="artist-notice"
        >
          {notice.text}
        </p>
      )}
      {!!p?.artist.genres.length && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Genres">
          {p.artist.genres.map((g) => {
            const on = fav.genres.includes(g.toLowerCase());
            return (
              <button
                key={g}
                type="button"
                aria-pressed={on}
                onClick={() => void favoritesStore.getState().change({ kind: "genre", item: g.toLowerCase(), on: !on })}
                className={`min-h-10 rounded-full px-4 ${on ? "bg-amber-300 text-black" : "bg-white/10"}`}
                title={on ? "Lieblings-Genre – zum Entfernen tippen" : "Als Lieblings-Genre merken"}
              >
                {on ? "★ " : ""}
                {g}
              </button>
            );
          })}
        </div>
      )}

      <Section title="Nächste Konzerte" id="konzerte" testId="artist-concerts">
        {concerts.state === "laedt" && <Laedt text="Termine werden gesucht …" />}
        {concerts.state === "fehler" && !abgemeldet && <Fehler text={concerts.error} erneut={erneut} />}
        {concerts.state === "ok" && !concerts.data.length && <p className="text-white/60">Keine angekündigten Termine.</p>}
        {concerts.state === "ok" && (
          <ul className="flex flex-col gap-2">
            {concerts.data.map((c) => {
              const on = isFavoriteEvent(fav, c);
              return (
                <li key={`${c.date}|${c.city}`} className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {formatConcertDate(c.date, today || undefined)}
                      {c.time ? ` · ${c.time}` : ""} · {c.city}
                    </p>
                    <p className="truncate text-white/70">
                      {c.venue}
                      {c.distanceKm !== undefined ? ` · ${c.distanceKm} km` : ""}
                      {today ? ` · ${countdown(c.date, today)}` : ""}
                      {c.soldOut ? " · ausverkauft" : ""}
                    </p>
                  </div>
                  {c.ticketUrl && (
                    <a href={c.ticketUrl} target="_blank" rel="noreferrer" className="shrink-0 underline">
                      Tickets
                    </a>
                  )}
                  <FavoriteButton
                    size="sm"
                    active={on}
                    label={`${c.artistName} in ${c.city}`}
                    onToggle={() => void favoritesStore.getState().change({ kind: "event", item: toFavEvent(c), on: !on })}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {profile.state === "laedt" && <Laedt text="Profil wird geladen …" zeilen={3} />}
      {abgemeldet && (
        <p className="rounded-xl bg-white/10 p-4" data-testid="artist-login">
          Für das Künstlerprofil mit Spotify{" "}
          <a href="/api/auth/login" className="font-bold text-[#1ed760] underline">
            anmelden
          </a>
          .
        </p>
      )}
      {profile.state === "fehler" && !abgemeldet && <Fehler text={`Profil: ${profile.error}`} erneut={erneut} />}

      {p && (
        <>
          {expected && (
            <Section title="Erwartete Setlist" id="erwartet" testId="artist-expected">
              <p className="text-white/70">
                Aus den letzten {expected.basedOn} Konzerten{expected.tour ? ` der „${expected.tour}“` : ""} – so dürfte das
                nächste ungefähr aussehen.
              </p>
              <ol className="flex flex-col gap-1">
                {expected.songs.map((s, i) => (
                  <li key={s.title} className="flex items-center gap-3">
                    <span className="w-6 text-right tabular-nums text-white/50">{i + 1}</span>
                    <span
                      className={`min-w-0 flex-1 truncate ${hits.has(normalizeLine(s.title)) ? "font-semibold text-amber-200" : ""}`}
                    >
                      {s.title}
                    </span>
                    <span className="h-2 w-20 overflow-hidden rounded-full bg-white/10" aria-hidden>
                      <span
                        className="block h-full rounded-full bg-[#ff9de6]"
                        style={{ width: `${Math.round(s.share * 100)}%` }}
                      />
                    </span>
                    <span className="w-24 text-right text-sm text-white/60">
                      {s.share >= 1 ? "jedes Mal" : `${Math.round(s.share * 100)} % der Abende`}
                    </span>
                  </li>
                ))}
              </ol>
            </Section>
          )}

          <Section title="Populäre Songs" id="songs" testId="artist-top">
            {!p.topTracks.length && <p className="text-white/60">Keine Daten.</p>}
            <ol className="flex flex-col gap-1">
              {p.topTracks.map((t, i) => (
                <li key={`${t.title}-${i}`} className="flex items-center gap-3 rounded-lg p-1">
                  <span className="w-6 text-right tabular-nums text-white/50">{i + 1}</span>
                  {t.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- Cover von Spotify
                    <img src={t.imageUrl} alt="" className="size-10 rounded object-cover" />
                  ) : (
                    <span className="size-10 rounded bg-white/10" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t.title}</span>
                    {t.album && <span className="block truncate text-sm text-white/60">{t.album}</span>}
                  </span>
                  {t.plays !== undefined && (
                    <span className="text-sm text-white/50">{t.plays.toLocaleString("de-AT")} Plays</span>
                  )}
                  {t.uri && (
                    <span className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        className="min-h-10 min-w-10 rounded-full bg-white/10 text-lg"
                        aria-label={`${t.title} abspielen`}
                        title="Jetzt abspielen"
                        onClick={() => void spotify("/api/player/track", { uri: t.uri }, `„${t.title}“ läuft.`)}
                        data-testid="play-track"
                      >
                        ▶
                      </button>
                      <button
                        type="button"
                        className="min-h-10 min-w-10 rounded-full bg-white/10 text-lg"
                        aria-label={`${t.title} in die Warteschlange`}
                        title="In die Warteschlange"
                        onClick={() => void spotify("/api/player/queue", { uri: t.uri }, `„${t.title}“ kommt als Nächstes dran.`)}
                        data-testid="queue-track"
                      >
                        +
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
            {p.topSource === "lastfm" && <p className="text-sm text-white/50">Quelle: Last.fm (weltweit)</p>}
          </Section>

          <Section title="Neue Releases" id="releases" testId="artist-releases">
            {!p.releases.length && <p className="text-white/60">Keine Daten.</p>}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {p.releases.map((r) => (
                <li key={`${r.title}-${r.date}`} className="flex flex-col gap-1">
                  <a href={r.url} target="_blank" rel="noreferrer" className="relative block">
                    {r.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- Cover von Spotify
                      <img src={r.imageUrl} alt="" className="aspect-square w-full rounded-lg object-cover" />
                    ) : (
                      <span className="block aspect-square w-full rounded-lg bg-white/10" />
                    )}
                    {today && isNewRelease(r, today) && (
                      <span className="absolute left-2 top-2 rounded-full bg-[#ff9de6] px-2 text-sm font-bold text-black">
                        Neu
                      </span>
                    )}
                  </a>
                  <span className="truncate font-semibold">{r.title}</span>
                  <span className="text-sm text-white/60">
                    {KIND[r.kind]} · {releaseDate(r.date)}
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Setlist-Historie" id="setlists" testId="artist-setlists">
            {!p.setlists.length && <p className="text-white/60">Keine Setlists gefunden.</p>}
            {!!often.length && (
              <p className="text-white/80">
                <span className="font-semibold">Oft gespielt:</span> {often.map((o) => `${o.title} (${o.count}×)`).join(" · ")}
              </p>
            )}
            <ol className="relative flex flex-col gap-4 border-l-2 border-white/15 pl-5">
              {timeline.map((y) => (
                <li key={y.year} className="flex flex-col gap-2">
                  <h3 className="-ml-[29px] flex items-center gap-2 text-lg font-bold">
                    <span className="size-4 rounded-full border-2 border-white bg-black" aria-hidden />
                    {y.year}
                  </h3>
                  <ol className="flex flex-col gap-2">
                    {y.items.map((s) => (
                      <li key={`${s.date}-${s.venue ?? s.city}`} className="relative rounded-xl bg-white/5 p-3">
                        <span className="absolute -left-[26px] top-4 size-2.5 rounded-full bg-white/60" aria-hidden />
                        <details>
                          <summary className="cursor-pointer list-none">
                            <span className="font-semibold">{formatConcertDate(s.date)}</span>
                            {` · ${[s.venue, s.city].filter(Boolean).join(", ")}`}
                            {s.tour && <span className="block text-sm text-white/60">{s.tour}</span>}
                            <span className="block text-sm text-white/50">
                              {s.songs.length
                                ? `${s.songs.length} Songs – antippen für die Setlist`
                                : "Setlist nicht eingetragen"}
                            </span>
                          </summary>
                          {!!s.songs.length && (
                            <ol className="mt-2 list-decimal pl-6 text-white/85">
                              {s.songs.map((song, i) => (
                                <li
                                  key={`${song}-${i}`}
                                  className={hits.has(normalizeLine(song)) ? "font-semibold text-amber-200" : ""}
                                >
                                  {song}
                                </li>
                              ))}
                            </ol>
                          )}
                          {s.url && (
                            <a href={s.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm underline">
                              Auf setlist.fm
                            </a>
                          )}
                        </details>
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          </Section>
          {!!p.issues.length && <p className="text-sm text-white/40">Nicht alles verfügbar: {p.issues.join(" · ")}</p>}
        </>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <ScrollPage>
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-4 py-8 text-white" data-testid="artist-profile">
        {/* am Kiosk (Touch, ohne Browserleiste) führt nur dieser Knopf zurück – groß und zuerst */}
        <nav className="flex flex-wrap gap-2">
          <Link
            href="/"
            className="min-h-12 rounded-full bg-white px-6 py-3 text-lg font-bold text-black"
            data-testid="back-to-stage"
          >
            ← Zurück zur Bühne
          </Link>
          <Link href="/konzerte" className="min-h-12 rounded-full bg-white/10 px-5 py-3 text-lg font-semibold">
            Konzerte
          </Link>
        </nav>
        {children}
      </main>
    </ScrollPage>
  );
}

function Section({ title, id, testId, children }: { title: string; id: string; testId: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-5" aria-labelledby={id} data-testid={testId}>
      <h2 id={id} className="text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
