"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { playPlaylist, playTrack } from "@/lib/playlists/client";
import { platzIn } from "@/lib/playlists/programm";
import { isSpotifyPlaylist, type PlaylistRef, type PlaylistTrack } from "@/lib/playlists/schema";
import { normalizeLine } from "@/lib/lyrics/text";
import { Fehler, Laedt, Leer } from "../Zustaende";
import { feld, knopf } from "../ui/stil";
import { Cover, dauer, grund, laenge, songs } from "./teile";

type Antwort = ResponseOf<typeof api.playlistTracks>;
/** ab so vielen Songs lohnt ein Suchfeld */
const SUCHE_AB = 10;
const btn = knopf("neben", "klein");

/** Songs einer Playlist: durchsuchen, einzeln spielen oder anhängen; der laufende ist markiert */
export function Songs({
  p,
  laufend,
  say,
}: {
  p: PlaylistRef;
  laufend?: { trackKey: string; title: string; artist: string };
  say: (r: { ok: boolean; text: string }, titel: string) => void;
}) {
  const [liste, setListe] = useState<PlaylistTrack[]>([]);
  const [antwort, setAntwort] = useState<Omit<Antwort, "tracks"> | null>(null);
  const [fehler, setFehler] = useState("");
  const [ab, setAb] = useState(0);
  const [versuch, setVersuch] = useState(0);
  const [suche, setSuche] = useState("");
  const [laedt, setLaedt] = useState(true);

  useEffect(() => {
    const ctrl = new AbortController();
    void callApi(api.playlistTracks, {
      source: "playlists",
      query: { id: p.id, ...(ab ? { ab } : {}) },
      init: { signal: ctrl.signal },
    }).then((r) => {
      if (ctrl.signal.aborted) return;
      setLaedt(false);
      if (!r.ok) return setFehler(grund(r));
      const { tracks, ...rest } = r.data;
      setFehler("");
      setAntwort(rest);
      setListe((l) => [...l.slice(0, ab), ...tracks]);
    });
    return () => ctrl.abort();
  }, [p.id, ab, versuch]);

  const treffer = useMemo(() => {
    const q = normalizeLine(suche);
    return liste.map((t, i) => ({ t, i })).filter(({ t }) => !q || normalizeLine(`${t.title} ${t.artist}`).includes(q));
  }, [liste, suche]);
  const jetzt = laufend ? platzIn({ songs: liste.map((t) => ({ ...t, uri: t.uri ?? "" })) }, laufend) : -1;

  if (fehler && !liste.length)
    return (
      <Fehler
        text={`Die Songs lassen sich nicht laden. ${fehler}`}
        erneut={() => {
          setFehler("");
          setLaedt(true);
          setVersuch((v) => v + 1);
        }}
      />
    );
  if (!antwort) return <Laedt text="Songs laden …" zeilen={4} />;
  if (!antwort.readable)
    return (
      <p className="text-sm text-white/60" data-testid="playlist-unreadable">
        Spotify gibt die Songs dieser Playlist an Apps nicht heraus (nur bei eigenen und gemeinsamen) – abspielen geht trotzdem.
      </p>
    );

  const play = async (t: PlaylistTrack, queue: boolean) =>
    // Spotify-Playlist: ab diesem Song weiter in der Playlist; Deezer: der Song allein bzw. in die Warteschlange
    say(
      !queue && t.uri && isSpotifyPlaylist(p.id) ? await playPlaylist(p.id, { fromUri: t.uri }) : await playTrack(t, queue),
      t.title,
    );
  const mehr = antwort.total - liste.length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-white/60" data-testid="playlist-umfang">
          {songs(antwort.total)}
          {antwort.dauerMs > 0 && ` · ${dauer(antwort.dauerMs)}`}
        </span>
        {liste.length > SUCHE_AB && (
          <input
            type="search"
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
            placeholder="In der Playlist suchen"
            aria-label={`In „${p.name}“ suchen`}
            className={`${feld} min-w-0 flex-1 basis-48 text-base!`}
            data-testid="playlist-filter"
          />
        )}
      </div>
      {!treffer.length && <Leer>Kein Song passt zu „{suche}“.</Leer>}
      <ol className="flex flex-col">
        {treffer.map(({ t, i }) => (
          <li
            key={`${i}-${t.title}`}
            className={`flex items-center gap-3 rounded-xl px-2 py-1.5 text-sm ${i === jetzt ? "bg-spotify/15" : "hover:bg-white/5"}`}
            aria-current={i === jetzt || undefined}
            data-testid="playlist-track"
          >
            <span
              className={`hidden w-6 shrink-0 text-right tabular-nums sm:block ${i === jetzt ? "text-spotify" : "text-white/40"}`}
            >
              {i === jetzt ? "♪" : i + 1}
            </span>
            {/* Tipp auf den Song spielt ihn */}
            <button
              type="button"
              className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
              onClick={() => void play(t, false)}
              aria-label={`${t.title} von ${t.artist} abspielen`}
              data-testid="playlist-track-play"
            >
              <span className="relative">
                <Cover name={t.title} imageUrl={t.imageUrl} size="size-11" />
                <span
                  aria-hidden
                  className="absolute inset-0 grid place-items-center rounded-lg bg-black/50 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  ▶
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-semibold ${i === jetzt ? "text-spotify" : ""}`}>{t.title}</span>
                <span className="block truncate text-white/60">{t.artist}</span>
              </span>
              {t.durationMs ? <span className="hidden tabular-nums text-white/50 sm:inline">{laenge(t.durationMs)}</span> : null}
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
      {fehler && (
        <Fehler
          text={`Weitere Songs lassen sich nicht laden. ${fehler}`}
          erneut={() => {
            setFehler("");
            setVersuch((v) => v + 1);
          }}
        />
      )}
      {mehr > 0 && !fehler && (
        <button
          type="button"
          className={`self-center ${btn}`}
          disabled={laedt}
          onClick={() => {
            setLaedt(true);
            setAb(liste.length);
          }}
          data-testid="playlist-mehr"
        >
          {laedt ? "Lädt …" : `Weitere ${Math.min(50, mehr)} Songs`}
        </button>
      )}
    </div>
  );
}
