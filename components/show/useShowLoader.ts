"use client";

import { useEffect } from "react";
import type { ShowBrief, Mood } from "@/lib/show/brief";
import type { SongStatic } from "@/lib/song-context/schema";
import { settings } from "@/lib/settings";
import { songContext } from "@/lib/song-context/store";
import { fetchValidated } from "@/lib/net/validated";
import { showResponseSchema } from "@/lib/net/responses";

const SEP = "\u001f";
/** Auf die Lyrics warten (die Regie liest Aufbau und Text aus dem Cache) – aber nicht ewig */
const LYRICS_WAIT_MS = 6000;
/** Danach wird nichts mehr umgestellt: ein Bühnen- oder Tanzwechsel mitten im Song stört. Das Ergebnis liegt dann im Cache fürs nächste Mal. */
export const APPLY_UNTIL_MS = 25_000;

export type ShowPayload = {
  genres: string[];
  mood?: Mood;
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

export function showUrl(song: SongStatic, ai = true) {
  const year = Number(song.track.releaseDate?.slice(0, 4));
  const p = new URLSearchParams({
    track: song.trackKey,
    title: song.track.title,
    artists: song.artists.map((a) => a.name).join(SEP),
    album: song.album.name,
    durationMs: String(Math.round(song.track.durationMs)),
    ...(ai ? {} : { ki: "0" }),
    ...(Number.isInteger(year) && year >= 1800 ? { year: String(year) } : {}),
  });
  return `/api/show?${p}`;
}

/** Was aus der Antwort in den Song-Kontext kommt (rein, für Tests). `early` = Song hat gerade erst begonnen. */
export function showPatch(song: SongStatic, r: ShowPayload, early: boolean): Partial<SongStatic> {
  if (!early)
    return {
      status: {
        ...song.status,
        show: { state: "ok", provider: r.source.brief ?? "regeln", detail: showDetail(r, true) },
      },
    };
  const genres = song.music.genres.length ? song.music.genres : r.genres;
  return {
    music: { ...song.music, genres, mood: song.music.mood ?? r.mood },
    ...(r.brief ? { show: r.brief } : {}),
    status: {
      ...song.status,
      music: { state: genres.length ? "ok" : "missing", provider: song.music.genres.length ? "spotify" : "theaudiodb/last.fm" },
      show: { state: r.brief ? "ok" : "missing", provider: r.source.brief ?? "regeln", detail: showDetail(r, false) },
    },
  };
}

/**
 * Lädt nach jedem Songwechsel die Regie: Genres und Stimmung aus offenen Quellen und – wenn eingerichtet –
 * die Regieanweisung der KI. Startet, sobald die Lyrics-Suche fertig ist (oder nach 6 s).
 */
export function useShowLoader(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let ctrl: AbortController | undefined;
    let wait: ReturnType<typeof setTimeout> | undefined;
    let loadedFor: string | undefined;

    const load = async (trackKey: string) => {
      const song = songContext.getState().song;
      if (!song || song.trackKey !== trackKey || loadedFor === trackKey) return;
      loadedFor = trackKey;
      ctrl?.abort();
      ctrl = new AbortController();
      songContext.getState().mergeSong({ status: { ...song.status, show: { state: "loading" } } });
      try {
        const r = await fetchValidated(showUrl(song, settings.getState().ai), showResponseSchema, {
          source: "show",
          init: { signal: ctrl.signal },
        });
        if (!r.ok && r.kind === "abgebrochen") return;
        if (!r.ok) throw new Error(r.kind === "ungueltig" ? `Regie: ${r.detail}` : "Regie nicht erreichbar");
        const payload: ShowPayload = r.data;
        const s = songContext.getState();
        if (s.song?.trackKey !== trackKey) return;
        s.mergeSong(showPatch(s.song, payload, s.positionMs < APPLY_UNTIL_MS || !s.playback.isPlaying));
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        const s = songContext.getState();
        if (s.song?.trackKey === trackKey)
          s.mergeSong({
            status: { ...s.song.status, show: { state: "error", detail: (e as Error).message || "Regie nicht erreichbar" } },
          });
      }
    };

    const unsub = songContext.subscribe(
      (s) => `${s.song?.trackKey ?? ""}|${["ok", "missing", "error"].includes(s.song?.status.lyrics?.state ?? "")}`,
      (key) => {
        const [trackKey, settled] = key.split("|");
        clearTimeout(wait);
        if (!trackKey || loadedFor === trackKey) return;
        if (settled === "true") void load(trackKey);
        else wait = setTimeout(() => void load(trackKey), LYRICS_WAIT_MS);
      },
      { fireImmediately: true },
    );
    return () => {
      unsub();
      clearTimeout(wait);
      ctrl?.abort();
    };
  }, [enabled]);
}
