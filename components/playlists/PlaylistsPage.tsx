"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { playPlaylist, send } from "@/lib/playlists/client";
import { LIEBLINGE, quellenOf, type PlaylistRef } from "@/lib/playlists/schema";
import { Fehler, Laedt, Leer } from "../Zustaende";
import { Seite, Karte, Anmelden } from "../ui/bausteine";
import { feld, karte, knopf, spotifyLink, textKnopf, zeile } from "../ui/stil";
import { holen } from "@/lib/net/holen";
import { GemeinsamesKonzert } from "./GemeinsamesKonzert";
import { JetztLaeuft } from "./JetztLaeuft";
import { KonzertPlaner } from "./KonzertPlaner";
import { Songs } from "./Songs";
import { StilWahl } from "./StilWahl";
import { stilText } from "@/lib/playlists/stil";
import { Cover, grund, meta } from "./teile";
import { useLaeuft } from "./useLaeuft";

type Choices = ResponseOf<typeof api.playlistChoices>;
type Status = "laedt" | "ok" | "abgemeldet" | "fehler";
/** was unter einer Playlist aufgeklappt ist */
type Offen = { id: string; was: "songs" | "konzert" | "stil" } | null;
/** so viele stehen auf dem Startbildschirm */
export const ON_IDLE = 4;

const btn = knopf("neben", "klein");
const NUR_LIEBLINGE = [LIEBLINGE];

/**
 * Playlists: oben, was gerade läuft; darunter die gemerkten Playlists – abspielen, mischen, als Konzert planen oder
 * durchstöbern (Songs einzeln spielen oder anhängen). Neue kommen aus der eigenen Spotify-Bibliothek, per Link oder von
 * Deezer dazu. Die ersten vier stehen auf dem Startbildschirm, Alexa spielt jede per Name.
 */
export function PlaylistsPage() {
  const [status, setStatus] = useState<Status>("laedt");
  const [saved, setSaved] = useState<PlaylistRef[]>([]);
  const [offen, setOffen] = useState<Offen>(null);
  const [ordnen, setOrdnen] = useState(false);
  const [gemeinsam, setGemeinsam] = useState(false);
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
  const { laeuft, gleich } = useLaeuft(status === "ok");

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

  /** Ergebnis einer Wiedergabe melden und gleich nachsehen, was jetzt läuft */
  const say = (r: { ok: boolean; text: string }, titel: string) => {
    setMessage(r.ok ? `${titel}: ${r.text}` : r.text);
    if (r.ok) gleich();
  };
  const klappe = (id: string, was: NonNullable<Offen>["was"]) =>
    setOffen((o) => (o?.id === id && o.was === was ? null : { id, was }));
  const laufend = laeuft
    ? {
        trackKey: laeuft.jetzt.track.id ?? "",
        title: laeuft.jetzt.track.name,
        artist: laeuft.jetzt.track.artists[0]?.name ?? "",
      }
    : undefined;
  const programm = laeuft?.programm?.programm;
  const laufende = programm ? quellenOf(programm) : [];

  const choiceList = (list: readonly PlaylistRef[], testId: string) => (
    <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
      {list.map((p) => (
        <li key={p.id} className={zeile} data-testid={testId}>
          <Cover {...p} />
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
      breit
      wege={[
        { href: "/konzerte", text: "Konzerte" },
        { href: "/", text: "Bühne" },
      ]}
    >
      <p
        role="status"
        aria-live="polite"
        className={message ? "sticky top-3 z-10 rounded-xl bg-flaeche/95 px-4 py-2 text-spotify shadow-lg" : "sr-only"}
        data-testid="playlists-message"
      >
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
          {laeuft && <JetztLaeuft laeuft={laeuft} />}

          <Karte
            id="gemerkt"
            titel="Deine Auswahl"
            testId="playlists-saved"
            rechts={
              saved.length > 0 && (
                <button
                  type="button"
                  className={textKnopf}
                  aria-pressed={ordnen}
                  onClick={() => setOrdnen((o) => !o)}
                  data-testid="playlists-ordnen"
                >
                  {ordnen ? "Fertig" : "Ordnen"}
                </button>
              )
            }
          >
            {saved.length === 0 ? (
              <p className="text-white/70">
                Noch keine Playlist gemerkt – unten aus deiner Bibliothek, per Link oder von Deezer dazunehmen.
              </p>
            ) : (
              <p className="text-white/70">
                Die ersten {ON_IDLE} stehen auf dem Startbildschirm. Alexa: „Spiel meine Playlist {saved[0]!.name}“.
              </p>
            )}
            <div className={karte(true)} data-testid="lieblinge" data-laeuft={laufende.includes(LIEBLINGE.id) || undefined}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <span
                  className="grid size-14 shrink-0 place-items-center rounded-lg bg-white/10 text-2xl text-spotify"
                  aria-hidden
                >
                  ♥
                </span>
                <div className="min-w-48 flex-1">
                  <h3 className="text-lg font-bold leading-snug">Deine {LIEBLINGE.name}</h3>
                  {laufende.includes(LIEBLINGE.id) ? (
                    <p className="text-sm font-semibold text-spotify">♪ Läuft gerade</p>
                  ) : (
                    <p className="text-sm text-white/60">Die neuesten und jeden Tag andere quer durch deine Sammlung</p>
                  )}
                </div>
                <button
                  type="button"
                  className={btn}
                  aria-expanded={offen?.id === LIEBLINGE.id}
                  onClick={() => klappe(LIEBLINGE.id, "konzert")}
                  data-testid="lieblinge-konzert"
                >
                  🎤 Als Konzert
                </button>
              </div>
              {offen?.id === LIEBLINGE.id && (
                <KonzertPlaner listen={NUR_LIEBLINGE} say={(r) => say(r, `„${LIEBLINGE.name}“ als Konzert`)} />
              )}
            </div>
            {saved.some((p) => p.readable !== false) && (
              <div className={gemeinsam ? karte(true) : ""}>
                <button
                  type="button"
                  className={`self-start ${btn}`}
                  aria-expanded={gemeinsam}
                  onClick={() => setGemeinsam((g) => !g)}
                  data-testid="playlists-gemeinsam"
                >
                  🎤 Konzert aus mehreren Playlists
                </button>
                {gemeinsam && <GemeinsamesKonzert saved={saved} say={(r, name) => say(r, `„${name}“ als Konzert`)} />}
              </div>
            )}
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {saved.map((p, i) => {
                const auf = offen?.id === p.id ? offen.was : null;
                const laeuftHier = laufende.includes(p.id);
                return (
                  <li
                    key={p.id}
                    className={`${karte(true)} ${auf ? "md:col-span-2" : ""} ${laeuftHier ? "ring-2 ring-spotify" : ""}`}
                    data-testid="playlist-item"
                    data-laeuft={laeuftHier || undefined}
                  >
                    <div className="flex items-center gap-4">
                      <Cover {...p} size="size-24 text-3xl shadow-lg" />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <h3 className="line-clamp-2 text-lg font-bold leading-snug">{p.name}</h3>
                        <p className="truncate text-sm text-white/60">{meta(p)}</p>
                        {stilText(p.stil) && (
                          <p className="line-clamp-2 text-sm text-white/80" data-testid="playlist-stil">
                            🎨 {stilText(p.stil)}
                          </p>
                        )}
                        {laeuftHier && <p className="text-sm font-semibold text-spotify">♪ Läuft gerade</p>}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={knopf("spotify", "klein")}
                        onClick={() => void playPlaylist(p.id).then((r) => say(r, `„${p.name}“`))}
                        data-testid="playlist-play"
                      >
                        ▶ Abspielen
                      </button>
                      <button
                        type="button"
                        className={btn}
                        onClick={() => void playPlaylist(p.id, { gemischt: true }).then((r) => say(r, `„${p.name}“ gemischt`))}
                        data-testid="playlist-mischen"
                      >
                        🔀 Mischen
                      </button>
                      {p.readable !== false && (
                        <button
                          type="button"
                          className={btn}
                          aria-expanded={auf === "konzert"}
                          onClick={() => klappe(p.id, "konzert")}
                          data-testid="playlist-konzert"
                        >
                          🎤 Als Konzert
                        </button>
                      )}
                      <button
                        type="button"
                        className={btn}
                        aria-expanded={auf === "songs"}
                        onClick={() => klappe(p.id, "songs")}
                        data-testid="playlist-open"
                      >
                        {auf === "songs" ? "Songs ausblenden" : "Songs"}
                      </button>
                      <button
                        type="button"
                        className={btn}
                        aria-expanded={auf === "stil"}
                        onClick={() => klappe(p.id, "stil")}
                        data-testid="playlist-handschrift"
                      >
                        🎨 Handschrift
                      </button>
                    </div>
                    {ordnen && (
                      <div className="flex gap-2 border-t border-white/10 pt-3">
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
                          className={`ml-auto ${btn}`}
                          disabled={busy}
                          onClick={() => void change({ action: "entfernen", id: p.id }, `„${p.name}“ entfernt.`)}
                          aria-label={`${p.name} entfernen`}
                          data-testid="playlist-remove"
                        >
                          ✕ Entfernen
                        </button>
                      </div>
                    )}
                    {auf === "songs" && <Songs p={p} laufend={laufend} say={say} />}
                    {auf === "stil" && (
                      <StilWahl p={p} gesperrt={busy} speichere={(stil) => change({ action: "stil", id: p.id, stil })} />
                    )}
                    {auf === "konzert" && <KonzertPlaner listen={[p]} say={(r) => say(r, `„${p.name}“ als Konzert`)} />}
                  </li>
                );
              })}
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
