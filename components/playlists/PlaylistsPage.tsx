"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { playPlaylist, playTrack, send } from "@/lib/playlists/client";
import { isSpotifyPlaylist, type PlaylistRef, type PlaylistTrack } from "@/lib/playlists/schema";
import type { FetchFailure } from "@/lib/net/validated";
import { statusText } from "@/lib/net/fehlertext";
import { Fehler, Laedt, Leer } from "../Zustaende";
import { Seite, Karte, Anmelden } from "../ui/bausteine";
import { knopf, feld, spotifyLink } from "../ui/stil";
import { holen } from "@/lib/net/holen";

type Choices = ResponseOf<typeof api.playlistChoices>;
type Status = "laedt" | "ok" | "abgemeldet" | "fehler";
const UNGUELTIG = "Unerwartete Antwort vom Server.";
/** Grund aus einer gescheiterten Anfrage (`callApi`) */
const grund = (r: FetchFailure) => (r.kind === "ungueltig" ? UNGUELTIG : statusText(r.kind === "http" ? r.status : undefined));
/** so viele stehen auf dem Startbildschirm */
export const ON_IDLE = 4;

const btn = knopf("neben", "klein");
const playBtn = knopf("spotify", "klein");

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
  const [answer, setAnswer] = useState<ResponseOf<typeof api.playlistTracks> | { fehler: string } | null>(null);
  const [versuch, setVersuch] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    void callApi(api.playlistTracks, { source: "playlists", query: { id: p.id }, init: { signal: ctrl.signal } }).then(
      (r) => !ctrl.signal.aborted && setAnswer(r.ok ? r.data : { fehler: grund(r) }),
    );
    return () => ctrl.abort();
  }, [p.id, versuch]);
  if (!answer) return <Laedt text="Songs laden …" />;
  if ("fehler" in answer)
    return (
      <Fehler
        text={`Die Songs lassen sich nicht laden. ${answer.fehler}`}
        erneut={() => {
          setAnswer(null);
          setVersuch((v) => v + 1);
        }}
      />
    );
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
  const [fehler, setFehler] = useState("");
  const [versuch, setVersuch] = useState(0);
  const [bibliothek, setBibliothek] = useState<Pick<Choices, "library" | "needsLogin"> | null>(null);
  const [deezer, setDeezer] = useState<Choices["deezer"]>([]);
  /** zu welcher Frage (Versuch und Suche) die letzte Antwort gehört */
  const [antwort, setAntwort] = useState<{ frage: string; fehler?: string } | null>(null);
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");
  const [link, setLink] = useState("");
  const [linkName, setLinkName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const laden = useCallback(async () => {
    const r = await callApi(api.playlists, { source: "playlists" });
    if (r.ok) {
      setSaved(r.data.saved);
      setStatus("ok");
    } else {
      setFehler(grund(r));
      setStatus(r.status === 401 ? "abgemeldet" : "fehler");
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void laden(), 0);
    return () => clearTimeout(t);
  }, [laden]);

  const frage = `${versuch}|${asked}`;

  useEffect(() => {
    if (status !== "ok") return;
    const ctrl = new AbortController();
    void callApi(api.playlistChoices, {
      source: "playlists",
      query: asked ? { q: asked } : {},
      init: { signal: ctrl.signal },
    }).then((r) => {
      if (ctrl.signal.aborted) return;
      setAntwort({ frage, ...(r.ok ? {} : { fehler: grund(r) }) });
      if (!r.ok) return;
      setDeezer(r.data.deezer);
      // die Suche gilt nur Deezer – ihre Antwort sagt nichts über die Bibliothek
      if (!asked) setBibliothek(r.data);
    });
    return () => ctrl.abort();
  }, [status, asked, frage]);
  const sucht = antwort?.frage !== frage;
  const suchFehler = !sucht && antwort?.fehler;
  const nochmal = () => setVersuch((v) => v + 1);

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
    <Seite
      titel="Playlists"
      testId="playlists-page"
      wege={[
        { href: "/konzerte", text: "Konzerte" },
        { href: "/", text: "Bühne" },
      ]}
    >
      <p role="status" aria-live="polite" className="min-h-6 text-spotify" data-testid="playlists-message">
        {message}
      </p>

      {status === "laedt" && <Laedt zeilen={4} />}
      {status === "fehler" && (
        <Fehler
          text={`Die Playlists lassen sich nicht laden. ${fehler}`}
          erneut={() => {
            setStatus("laedt");
            void laden();
          }}
        />
      )}
      {status === "abgemeldet" && <Anmelden zweck="Für Playlists" />}

      {status === "ok" && (
        <>
          <Karte id="gemerkt" titel="Deine Auswahl" testId="playlists-saved">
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
                    <span className="ml-auto flex gap-2">
                      <button
                        type="button"
                        className={knopf("neben", "rund")}
                        disabled={busy || i === 0}
                        onClick={() => void change({ action: "verschieben", id: p.id, dir: -1 })}
                        aria-label={`${p.name} nach vorn`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={knopf("neben", "rund")}
                        disabled={busy || i === saved.length - 1}
                        onClick={() => void change({ action: "verschieben", id: p.id, dir: 1 })}
                        aria-label={`${p.name} nach hinten`}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className={knopf("neben", "rund")}
                        disabled={busy}
                        onClick={() => void change({ action: "entfernen", id: p.id }, `„${p.name}“ entfernt.`)}
                        aria-label={`${p.name} entfernen`}
                        data-testid="playlist-remove"
                      >
                        ✕
                      </button>
                    </span>
                  </div>
                  {open === p.id && <Tracks p={p} say={setMessage} />}
                </li>
              ))}
            </ul>
          </Karte>

          <Karte id="link" titel="Per Link">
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
                className={`${feld} min-w-0 sm:flex-[2]`}
                data-testid="playlist-link"
              />
              <input
                value={linkName}
                onChange={(e) => setLinkName(e.target.value)}
                placeholder="Name (optional)"
                aria-label="Name der Playlist"
                className={`${feld} min-w-0 sm:flex-1`}
                data-testid="playlist-link-name"
              />
              <button type="submit" className={btn} disabled={busy || !link.trim()} data-testid="playlist-link-add">
                Hinzufügen
              </button>
            </form>
          </Karte>

          <Karte id="bibliothek" titel="Aus deiner Spotify-Bibliothek">
            {!bibliothek && sucht && <Laedt zeilen={2} />}
            {!bibliothek && !sucht && (
              <Fehler
                text={`Deine Bibliothek lässt sich nicht laden. ${suchFehler || ""}`}
                erneut={() => {
                  setAsked("");
                  nochmal();
                }}
              />
            )}
            {bibliothek?.needsLogin && (
              <p className="text-white/70" data-testid="playlists-relogin">
                Dafür braucht das Dashboard eine neue Spotify-Berechtigung: einmal abmelden und neu anmelden.{" "}
                <button
                  type="button"
                  className={spotifyLink}
                  onClick={() =>
                    void holen("/api/auth/logout", { method: "POST" }).finally(() =>
                      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- API-Route leitet zu Spotify weiter, keine Seite
                      location.assign("/api/auth/login"),
                    )
                  }
                >
                  Jetzt neu anmelden
                </button>
              </p>
            )}
            {bibliothek && !bibliothek.needsLogin && bibliothek.library.length === 0 && (
              <Leer>Keine Playlists in deiner Bibliothek.</Leer>
            )}
            {bibliothek && choiceList(bibliothek.library, "playlist-library")}
          </Karte>

          <Karte id="deezer" titel="Neues entdecken: Playlists von Deezer">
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
                className={`${feld} min-w-0 flex-1`}
                data-testid="playlist-search"
              />
              <button type="submit" className={btn}>
                Suchen
              </button>
            </form>
            {sucht && <Laedt text={asked ? `Suche nach „${asked}“ …` : undefined} />}
            {suchFehler && <Fehler text={`Deezer antwortet nicht. ${suchFehler}`} erneut={nochmal} />}
            {!sucht && !suchFehler && (
              <>
                {deezer.length === 0 ? (
                  <Leer>
                    {asked
                      ? `Nichts gefunden für „${asked}“ – probier ein anderes Wort, z. B. ein Genre.`
                      : "Gerade keine Vorschläge."}
                  </Leer>
                ) : (
                  asked && <p className="text-sm text-white/60">Treffer für „{asked}“</p>
                )}
                {choiceList(deezer, "playlist-deezer")}
              </>
            )}
          </Karte>
        </>
      )}
    </Seite>
  );
}
