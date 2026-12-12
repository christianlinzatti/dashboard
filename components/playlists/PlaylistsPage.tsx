"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { playPlaylist, playTrack, send } from "@/lib/playlists/client";
import { isSpotifyPlaylist, type PlaylistRef, type PlaylistTrack } from "@/lib/playlists/schema";
import { ScrollPage } from "../ScrollPage";

type Choices = ResponseOf<typeof api.playlistChoices>;
type Status = "laedt" | "ok" | "abgemeldet" | "fehler";
/** so viele stehen auf dem Startbildschirm */
export const ON_IDLE = 4;

const shape = "rounded-full px-3 py-1.5 text-sm font-semibold disabled:opacity-40";
const btn = `${shape} bg-white/10 hover:bg-white/20`;
const playBtn = `${shape} bg-[#1ed760] text-black hover:bg-[#1ed760]/80`;

function Cover({ p, size = "size-14" }: { p: Pick<PlaylistRef, "imageUrl" | "name">; size?: string }) {
  return p.imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- Cover von Spotify/Deezer, klein
    <img
      src={p.imageUrl}
      alt=""
      className={`${size} shrink-0 rounded-lg object-cover`}
      loading="lazy"
      onError={(e) => (e.currentTarget.style.visibility = "hidden")}
    />
  ) : (
    <span className={`${size} grid shrink-0 place-items-center rounded-lg bg-white/10 text-xl font-bold`} aria-hidden>
      {p.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function meta(p: PlaylistRef) {
  return [
    isSpotifyPlaylist(p.id) ? "Spotify" : p.editorial ? "Deezer-Redaktion" : "Deezer",
    p.owner && !p.editorial ? `von ${p.owner}` : null,
    p.tracks !== undefined ? `${p.tracks} Songs` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Songs einer Playlist zum Aufklappen: einzeln spielen oder anhängen */
function Tracks({ p, say }: { p: PlaylistRef; say: (t: string) => void }) {
  const [answer, setAnswer] = useState<ResponseOf<typeof api.playlistTracks> | "fehler" | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    void callApi(api.playlistTracks, { source: "playlists", query: { id: p.id }, init: { signal: ctrl.signal } }).then(
      (r) => !ctrl.signal.aborted && setAnswer(r.ok ? r.data : "fehler"),
    );
    return () => ctrl.abort();
  }, [p.id]);
  if (!answer) return <p className="text-sm text-white/60">Lädt …</p>;
  if (answer === "fehler") return <p className="text-sm text-red-300">Die Songs lassen sich gerade nicht laden.</p>;
  if (!answer.readable)
    return (
      <p className="text-sm text-white/60" data-testid="playlist-unreadable">
        Spotify gibt die Songs dieser Playlist an Apps nicht heraus (nur bei eigenen und gemeinsamen) – abspielen geht trotzdem.
      </p>
    );
  const play = async (t: PlaylistTrack, queue: boolean) => {
    // Spotify-Playlist: ab diesem Song weiter in der Playlist; Deezer: der Song allein bzw. in die Warteschlange
    const r = !queue && t.uri && isSpotifyPlaylist(p.id) ? await playPlaylist(p.id, t.uri) : await playTrack(t, queue);
    say(r.ok ? `${t.title}: ${r.text}` : r.text);
  };
  return (
    <ol className="flex flex-col gap-1">
      {answer.tracks.map((t, i) => (
        <li key={`${i}-${t.title}`} className="flex items-center gap-2 text-sm" data-testid="playlist-track">
          <span className="w-6 shrink-0 text-right text-white/40">{i + 1}</span>
          <span className="min-w-0 flex-1 truncate">
            {t.title} <span className="text-white/50">– {t.artist}</span>
          </span>
          <button type="button" className={btn} onClick={() => void play(t, false)} aria-label={`${t.title} abspielen`}>
            ▶
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => void play(t, true)}
            aria-label={`${t.title} an die Warteschlange`}
            data-testid="playlist-track-queue"
          >
            +<span className="hidden sm:inline"> Warteschlange</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/**
 * Playlists: gemerkte Playlists abspielen und durchstöbern (Songs einzeln spielen oder anhängen); neue aus der eigenen
 * Spotify-Bibliothek, per Link oder von Deezer dazunehmen. Die ersten vier stehen auf dem Startbildschirm, Alexa spielt
 * jede per Name.
 */
export function PlaylistsPage() {
  const [status, setStatus] = useState<Status>("laedt");
  const [saved, setSaved] = useState<PlaylistRef[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");
  const [link, setLink] = useState("");
  const [linkName, setLinkName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void callApi(api.playlists, { source: "playlists" }).then((r) => {
      if (r.ok) {
        setSaved(r.data.saved);
        setStatus("ok");
      } else setStatus(r.status === 401 ? "abgemeldet" : "fehler");
    });
  }, []);

  useEffect(() => {
    if (status !== "ok") return;
    const ctrl = new AbortController();
    void callApi(api.playlistChoices, {
      source: "playlists",
      query: asked ? { q: asked } : {},
      init: { signal: ctrl.signal },
    }).then((r) => {
      if (!ctrl.signal.aborted && r.ok)
        setChoices((c) => (asked && c ? { ...r.data, library: c.library, needsLogin: c.needsLogin } : r.data));
    });
    return () => ctrl.abort();
  }, [status, asked]);

  const change = useCallback(async (body: Parameters<typeof send<typeof api.playlistsChange>>[1], done?: string) => {
    setBusy(true);
    const r = await send(api.playlistsChange, body);
    setBusy(false);
    if (r.ok) {
      setSaved(r.data.saved);
      if (done) setMessage(done);
    } else setMessage(r.error);
    return r.ok;
  }, []);

  const isSaved = (id: string) => saved.some((p) => p.id === id);
  const toggle = (p: PlaylistRef) =>
    isSaved(p.id)
      ? change({ action: "entfernen", id: p.id }, `„${p.name}“ entfernt.`)
      : change({ action: "merken", playlist: p }, `„${p.name}“ gemerkt.`);

  const choiceList = (list: readonly PlaylistRef[], testId: string) => (
    <ul className="flex flex-col gap-2">
      {list.map((p) => (
        <li key={p.id} className="flex items-center gap-3 rounded-xl bg-white/5 p-2" data-testid={testId}>
          <Cover p={p} size="size-12" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{p.name}</span>
            <span className="block truncate text-sm text-white/60">{meta(p)}</span>
          </span>
          <button type="button" className={btn} disabled={busy} onClick={() => void toggle(p)} aria-pressed={isSaved(p.id)}>
            {isSaved(p.id) ? "✓ Gemerkt" : "+ Merken"}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <ScrollPage>
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-4 py-8 text-white" data-testid="playlists-page">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold">Playlists</h1>
          <nav className="flex gap-2">
            <Link href="/konzerte" className="rounded-full bg-white/10 px-4 py-2 font-semibold">
              Konzerte
            </Link>
            <Link href="/" className="rounded-full bg-white/10 px-4 py-2 font-semibold">
              Bühne
            </Link>
          </nav>
        </header>
        <p role="status" aria-live="polite" className="min-h-6 text-[#1ed760]" data-testid="playlists-message">
          {message}
        </p>

        {status === "laedt" && <p className="text-white/60">Lädt …</p>}
        {status === "fehler" && <p className="text-red-300">Die Playlists lassen sich gerade nicht laden.</p>}
        {status === "abgemeldet" && (
          <p className="rounded-xl bg-white/10 p-4">
            Für Playlists mit Spotify{" "}
            <a href="/api/auth/login" className="font-bold text-[#1ed760] underline">
              anmelden
            </a>
            .
          </p>
        )}

        {status === "ok" && (
          <>
            <section
              className="flex flex-col gap-3 rounded-2xl bg-white/5 p-5"
              aria-labelledby="gemerkt"
              data-testid="playlists-saved"
            >
              <h2 id="gemerkt" className="text-xl font-bold">
                Deine Auswahl
              </h2>
              {saved.length === 0 ? (
                <p className="text-white/70">
                  Noch keine Playlist gemerkt – unten aus deiner Bibliothek, per Link oder von Deezer dazunehmen.
                </p>
              ) : (
                <p className="text-white/70">
                  Die ersten {ON_IDLE} stehen auf dem Startbildschirm. Alexa: „Spiel meine Playlist {saved[0]!.name}“.
                </p>
              )}
              <ul className="flex flex-col gap-3">
                {saved.map((p, i) => (
                  <li key={p.id} className="flex flex-col gap-3 rounded-xl bg-white/5 p-3" data-testid="playlist-item">
                    <div className="flex items-center gap-3">
                      <Cover p={p} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.name}</span>
                        <span className="block truncate text-sm text-white/60">{meta(p)}</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={playBtn}
                        onClick={() => void playPlaylist(p.id).then((r) => setMessage(r.ok ? `„${p.name}“: ${r.text}` : r.text))}
                        data-testid="playlist-play"
                      >
                        ▶ Abspielen
                      </button>
                      <button
                        type="button"
                        className={btn}
                        aria-expanded={open === p.id}
                        onClick={() => setOpen(open === p.id ? null : p.id)}
                        data-testid="playlist-open"
                      >
                        {open === p.id ? "Songs ausblenden" : "Songs"}
                      </button>
                      <button
                        type="button"
                        className={btn}
                        disabled={busy || i === 0}
                        onClick={() => void change({ action: "verschieben", id: p.id, dir: -1 })}
                        aria-label={`${p.name} nach vorn`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={btn}
                        disabled={busy || i === saved.length - 1}
                        onClick={() => void change({ action: "verschieben", id: p.id, dir: 1 })}
                        aria-label={`${p.name} nach hinten`}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className={btn}
                        disabled={busy}
                        onClick={() => void change({ action: "entfernen", id: p.id }, `„${p.name}“ entfernt.`)}
                        aria-label={`${p.name} entfernen`}
                        data-testid="playlist-remove"
                      >
                        ✕
                      </button>
                    </div>
                    {open === p.id && <Tracks p={p} say={setMessage} />}
                  </li>
                ))}
              </ul>
            </section>

            <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-5" aria-labelledby="link">
              <h2 id="link" className="text-xl font-bold">
                Per Link
              </h2>
              <p className="text-white/70">
                Link aus Spotify („Teilen → Link kopieren“) oder Deezer einfügen. Spotify-eigene Playlists wie „Discover Weekly“
                gibt Spotify an Apps nicht heraus – gib ihnen hier einen Namen, abspielen klappt trotzdem.
              </p>
              <form
                className="flex flex-col gap-2 sm:flex-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  void change(
                    { action: "link", url: link, ...(linkName.trim() ? { name: linkName.trim() } : {}) },
                    "Playlist gemerkt.",
                  ).then((ok) => {
                    if (ok) {
                      setLink("");
                      setLinkName("");
                    }
                  });
                }}
              >
                <input
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://open.spotify.com/playlist/…"
                  aria-label="Playlist-Link"
                  className="min-w-0 flex-[2] rounded-lg bg-white/10 px-3 py-2"
                  data-testid="playlist-link"
                />
                <input
                  value={linkName}
                  onChange={(e) => setLinkName(e.target.value)}
                  placeholder="Name (optional)"
                  aria-label="Name der Playlist"
                  className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2"
                  data-testid="playlist-link-name"
                />
                <button type="submit" className={btn} disabled={busy || !link.trim()} data-testid="playlist-link-add">
                  Hinzufügen
                </button>
              </form>
            </section>

            <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-5" aria-labelledby="bibliothek">
              <h2 id="bibliothek" className="text-xl font-bold">
                Aus deiner Spotify-Bibliothek
              </h2>
              {!choices && <p className="text-white/60">Lädt …</p>}
              {choices?.needsLogin && (
                <p className="text-white/70" data-testid="playlists-relogin">
                  Dafür braucht das Dashboard eine neue Spotify-Berechtigung: einmal abmelden und neu anmelden.{" "}
                  <button
                    type="button"
                    className="font-bold text-[#1ed760] underline"
                    onClick={() =>
                      void fetch("/api/auth/logout", { method: "POST" }).finally(() =>
                        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- API-Route leitet zu Spotify weiter, keine Seite
                        location.assign("/api/auth/login"),
                      )
                    }
                  >
                    Jetzt neu anmelden
                  </button>
                </p>
              )}
              {choices && !choices.needsLogin && choices.library.length === 0 && (
                <p className="text-white/60">Keine Playlists in deiner Bibliothek.</p>
              )}
              {choices && choiceList(choices.library, "playlist-library")}
            </section>

            <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-5" aria-labelledby="deezer">
              <h2 id="deezer" className="text-xl font-bold">
                Neues entdecken: Playlists von Deezer
              </h2>
              <p className="text-white/70">
                Redaktions-Playlists von Deezer, mit voller Songliste. Abspielen sucht die Songs bei Spotify.
              </p>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setAsked(query.trim());
                }}
              >
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="z. B. Neuheiten, Indie, Austropop"
                  aria-label="Deezer-Playlists suchen"
                  className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2"
                  data-testid="playlist-search"
                />
                <button type="submit" className={btn}>
                  Suchen
                </button>
              </form>
              {asked && <p className="text-sm text-white/60">Treffer für „{asked}“</p>}
              {choices && choiceList(choices.deezer, "playlist-deezer")}
            </section>
          </>
        )}
      </main>
    </ScrollPage>
  );
}
