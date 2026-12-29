"use client";

import { useEffect } from "react";
import type { ShowBrief, Mood } from "@/lib/show/brief";
import type { SongStatic } from "@/lib/song-context/schema";
import { charakterText, songtypVon, stimmungVon } from "@/lib/song-context/charakter";
import { mitOberbegriff } from "@/lib/song-context/genres";
import { ausTitel, instrumenteText, instrumenteVon, type Instrument } from "@/lib/song-context/instrumente";
import { settings } from "@/lib/settings";
import { songContext } from "@/lib/song-context/store";
import { api, ISRC, LIST_SEP as SEP, type QueryOf } from "@/lib/api/contracts";
import { apiUrl, callApi } from "@/lib/api/client";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";
/** Auf die Lyrics warten (die Regie liest Aufbau und Text aus dem Cache) – aber nicht ewig */
const LYRICS_WAIT_MS = 6000;
/** Danach wird nichts mehr umgestellt: ein Bühnen- oder Tanzwechsel mitten im Song stört. Das Ergebnis liegt dann im Cache fürs nächste Mal. */
const APPLY_UNTIL_MS = 25_000;

export type ShowPayload = {
  genres: string[];
  mood?: Mood;
  /** Instrumente der Aufnahme laut Credits */
  instrumente?: Instrument[];
  brief: ShowBrief | null;
  source: { tags: string; brief: string | null; cached?: boolean; reason?: string };
};

const REASONS: Record<string, string> = {
  abgelehnt: "KI hat abgelehnt",
  ungültig: "KI-Antwort unbrauchbar",
  konfiguration: "KI falsch eingerichtet (Schlüssel/Modell prüfen)",
  aus: "KI in den Einstellungen ausgeschaltet – Regeln",
  vorübergehend: "KI gerade nicht erreichbar",
};

/** Zusatz für die Kurzdiagnose: aus dem Cache oder warum es keinen Brief gibt */
function showDetail(r: ShowPayload, late: boolean): string | undefined {
  const parts = [
    r.source.cached && "aus dem Server-Cache (früher gefragt)",
    r.source.reason && (REASONS[r.source.reason] ?? r.source.reason),
    late && "erst beim nächsten Abspielen",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}

function showQuery(song: SongStatic, ai = true): QueryOf<typeof api.show> {
  const isrc = song.track.isrc?.toUpperCase();
  const year = Number(song.track.releaseDate?.slice(0, 4));
  return {
    track: song.trackKey,
    title: song.track.title,
    artists: song.artists.map((a) => a.name).join(SEP),
    album: song.album.name,
    durationMs: Math.round(song.track.durationMs),
    ...(isrc && ISRC.test(isrc) ? { isrc } : {}),
    ...(ai ? {} : { ki: "0" as const }),
    ...(Number.isInteger(year) && year >= 1800 ? { year } : {}),
  };
}

export const showUrl = (song: SongStatic, ai = true) => apiUrl(api.show, showQuery(song, ai));

/** Was aus der Antwort in den Song-Kontext kommt (rein, für Tests). `early` = Song hat gerade erst begonnen. */
export function showPatch(song: SongStatic, r: ShowPayload, early: boolean): Partial<SongStatic> {
  if (!early)
    return {
      status: {
        ...song.status,
        show: { state: "ok", provider: r.source.brief ?? "regeln", detail: showDetail(r, true) },
      },
    };
  const genres = song.music.genres.length ? song.music.genres : mitOberbegriff(r.genres);
  // Stimmung und Songtyp aus allen Quellen gemeinsam (lib/song-context/charakter.ts)
  const merkmale = {
    genres: mitOberbegriff([...new Set([...genres, ...(r.brief?.genres ?? [])])]),
    tags: r.mood,
    regie: r.brief?.mood,
    bpm: song.music.bpmHint,
    klang: song.music.klang,
    releaseDate: song.track.releaseDate,
    lyrics: song.lyrics,
  };
  const stimmung = stimmungVon(merkmale);
  // „(Piano Version)“ ist eine Ballade, „(Acoustic)“ ein Akustik-Song – auch bei einer Metal-Band
  const fassung = ausTitel(song.track.title);
  const typ = fassung ? (fassung === "klavier" ? "ballade" : "akustik") : songtypVon(merkmale, stimmung);
  const instrumente = instrumenteVon({ title: song.track.title, genres: merkmale.genres, credits: r.instrumente });
  return {
    music: {
      ...song.music,
      genres,
      mood: song.music.mood ?? stimmung?.mood ?? r.mood,
      ...(typ ? { typ } : {}),
      ...(instrumente ? { instrumente } : {}),
    },
    ...(r.brief ? { show: r.brief } : {}),
    status: {
      ...song.status,
      music: {
        state: genres.length ? "ok" : "missing",
        provider: song.music.genres.length ? "spotify" : "theaudiodb/last.fm",
        detail: [charakterText(stimmung, typ), instrumenteText(instrumente)].filter(Boolean).join(" · ") || undefined,
      },
      show: { state: r.brief ? "ok" : "missing", provider: r.source.brief ?? "regeln", detail: showDetail(r, false) },
    },
  };
}

const lyricsSettled = (song: SongStatic | null) => ["ok", "missing", "error"].includes(song?.status.lyrics?.state ?? "");

/**
 * Regie als Quelle des gemeinsamen Laders: Genres und Stimmung aus offenen Quellen und – wenn eingerichtet – die
 * Regieanweisung der KI. Startet, sobald die Lyrics-Suche fertig ist (oder nach 6 s).
 */
const showSource: SourceDef<ShowPayload> = {
  status: "show",
  label: "Regie",
  needed: (song) => song.status.show?.state === "idle",
  trigger: (s) => String(lyricsSettled(s.song)),
  ready: (song) => (lyricsSettled(song) ? true : LYRICS_WAIT_MS),
  load: (song, signal) => callApi(api.show, { source: "show", query: showQuery(song, settings.getState().ai), init: { signal } }),
  apply: (payload, song, state) => {
    const patch = showPatch(song, payload, state.positionMs < APPLY_UNTIL_MS || !state.playback.isPlaying);
    const st = patch.status!.show!;
    return { state: st.state === "ok" ? "ok" : "missing", provider: st.provider, detail: st.detail, patch };
  },
};

/** Lädt nach jedem Songwechsel die Regie (siehe showSource). */
export function useShowLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, showSource) : undefined), [enabled]);
}
