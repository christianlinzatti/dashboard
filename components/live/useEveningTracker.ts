"use client";

import { useEffect, useMemo } from "react";
import { songContext, useSongContext } from "@/lib/song-context/store";
import { phaseJetzt, setlistStore, stimmungFor, useEveningPhase } from "@/lib/stage/setlist";
import { transitionStore } from "@/lib/show/transition";
import { ANSCHLUSS_PAUSE_MS, anschlussFor } from "@/lib/show/anschluss";
import { imMix } from "@/lib/show/dj-set";
import { upNextStore } from "@/lib/show/up-next";
import { recapStore } from "@/lib/show/recap";
import { albumAbend, programmStore } from "@/lib/playlists/programm";
import type { SongStatic } from "@/lib/song-context/schema";
import { gehoert } from "@/lib/video/store";
import { momenteBei } from "@/lib/show/momente";
import { stageInfo } from "@/lib/stage/stage-info";
import { isFavoriteArtist } from "@/lib/favorites";
import { useFavorites } from "@/lib/favorites-store";

/** So kurz vor Songende gilt ein Song als ausgespielt (Outro, Abgang) */
const FINISH_MARGIN_MS = 15_000;

/** Song im Programm (Playlist, Album, Konzert) nachschlagen – vor allem anderen, denn das Programm kann die Phase vorgeben */
const imProgramm = (song: SongStatic) =>
  programmStore.getState().spiele({
    trackKey: song.trackKey,
    title: song.track.title,
    artist: song.artists[0]?.name ?? "",
  });

/**
 * Zeichnet den Abend auf: je Song Stimmung, Like, Lieblingskünstler und Phase, ob er (fast) bis zum Ende lief und wie
 * lange danach Pause war. Läuft im Dashboard,
 * unabhängig von der 3D-Bühne – Zugabe und Spannungsbogen funktionieren auch ohne WebGL oder während die Szene lädt.
 */
export function useEveningTracker() {
  const trackKey = useSongContext((s) => s.song?.trackKey);
  const mood = useSongContext((s) => s.song?.show?.mood ?? s.song?.music.mood);
  const bpm = useSongContext((s) => s.song?.music.bpmHint);
  const liked = useSongContext((s) => !!(s.song?.user?.trackSaved || s.song?.user?.lovedOnLastfm));
  // als Text, damit der Selektor einen einfachen Wert liefert
  // ohne Last.fm: die Deezer-Treffer („Neu für dich“) – Künstler, die zu mehreren Songs passen, werden zum Tipp
  // Lieblingskünstler singt: die Menge ist wärmer (Favoriten des Kontos bzw. die Kopie im Browser)
  const fav = useFavorites((f) => f.fav);
  const artists = useSongContext((s) => s.song?.artists);
  const phase = useEveningPhase(trackKey, mood);
  const favorite = useMemo(
    () =>
      (artists ?? []).some((a) =>
        isFavoriteArtist(fav, { id: /^[A-Za-z0-9]{10,40}$/.test(a.spotifyId) ? a.spotifyId : undefined, name: a.name }),
      ),
    [artists, fav],
  );
  const similar = useSongContext(
    (s) => (s.song?.user?.similar?.length ? s.song.user.similar : s.song?.discover?.map((a) => a.name))?.join("\n") ?? "",
  );

  // Rückblick: Protokoll des Abends aus dem Browser laden (überlebt einen Neustart des Kiosks)
  useEffect(() => recapStore.getState().hydrate(), []);

  useEffect(() => {
    if (!trackKey) return;
    const { played, record } = setlistStore.getState();
    record({ trackKey, mood, liked, phase, favorite: favorite || undefined, bpm: bpm ? Math.round(bpm) : undefined });
    const song = songContext.getState().song;
    // nur echte Wiedergabe (keine Demos, keine eingefrorenen Screenshots) kommt in den Rückblick
    if (song?.trackKey === trackKey && !songContext.getState().frozen && !trackKey.startsWith("demo-")) {
      recapStore.getState().start({
        trackKey,
        title: song.track.title,
        artist: song.artists[0]?.name ?? "",
        coverUrl: song.album.coverUrl || undefined,
        durationMs: song.track.durationMs,
        at: Date.now(),
      });
      recapStore.getState().update(trackKey, { phase, liked, stimmung: Math.round(stimmungFor(played, trackKey) * 100) / 100 });
    }
  }, [trackKey, mood, liked, favorite, bpm, phase]);

  // ähnliche Künstler kommen mit den persönlichen Daten bzw. von Deezer etwas später nach
  useEffect(() => {
    if (!trackKey || !similar || songContext.getState().frozen || trackKey.startsWith("demo-")) return;
    recapStore.getState().update(trackKey, { similar: similar.split("\n") });
  }, [trackKey, similar]);

  useEffect(() => {
    // letzter Song (auch über eine Pause/Stille hinweg) – beim nächsten beginnt der Umbau bzw. die Zugabe
    const jetzt = songContext.getState().song;
    let last = jetzt?.trackKey ?? null;
    if (jetzt) imProgramm(jetzt);
    // zuletzt Musik gehört (Uhrzeit) und von welchem Song – daraus die Pause bis zum nächsten (lib/show/stimmung.ts,
    // `pausePenalty`)
    let heard: { trackKey: string; at: number } | null = null;
    return songContext.subscribe((s) => {
      const song = s.song;
      if (!song) return;
      const real = !s.frozen && !song.trackKey.startsWith("demo-");
      if (song.trackKey !== last) {
        imProgramm(song);
        // lange Pause zwischen zwei Songs: die Menge kühlt ab (beim vorigen Song vermerkt)
        if (real && heard && heard.trackKey !== song.trackKey)
          setlistStore.getState().note(heard.trackKey, { pauseAfterMs: Math.max(0, Date.now() - heard.at) });
        if (last) {
          const { played } = setlistStore.getState();
          // ohne lange Pause nach einem ausgespielten Song: kein Umbau, der Abend läuft weiter (lib/show/anschluss.ts)
          const prev = played.findLast((e) => e.trackKey === last);
          const pause = !real ? 0 : heard?.trackKey === last ? Date.now() - heard.at : Infinity;
          // Techno auf Techno: der DJ mischt durch (vor der Phase vermerken – mitten im Set gibt es keine Zugabe)
          const mix = imMix(upNextStore.getState(), prev, song.trackKey, pause, ANSCHLUSS_PAUSE_MS);
          if (mix) setlistStore.getState().note(last, { mix });
          const zugabe = phaseJetzt(song.trackKey, undefined) === "zugabe";
          const an = zugabe
            ? null
            : mix
              ? "mix"
              : (anschlussFor(prev, { mood: song.show?.mood ?? song.music.mood, bpm: song.music.bpmHint }, pause) ??
                // Albumabend: das Bühnenbild bleibt, also auch nach einem übersprungenen Song kein Umbau
                (pause <= ANSCHLUSS_PAUSE_MS && albumAbend(programmStore.getState()) ? "fliessend" : null));
          transitionStore.getState().start(song.trackKey, zugabe ? "zugabe" : (an ?? "umbau"));
        }
        last = song.trackKey;
      }
      if (real && s.playback.isPlaying && s.positionMs < song.track.durationMs)
        heard = { trackKey: song.trackKey, at: Date.now() };
      // Kurzvideo in der Pause: nur Stellen, bis zu denen der Song lief
      if (real && s.playback.isPlaying) gehoert(song.trackKey, s.positionMs);
      // seltene Momente der Bühne für die Highlight-Zeitlinie (lib/show/momente.ts)
      const momente = stageInfo.getState().momente;
      if (real && s.playback.isPlaying && momente?.trackKey === song.trackKey)
        for (const m of momenteBei(momente.plan, s.positionMs))
          recapStore.getState().moment(song.trackKey, { art: m.art, ms: Math.round(m.ms), at: Date.now() });
      if (s.positionMs >= song.track.durationMs - FINISH_MARGIN_MS) {
        setlistStore.getState().finish(song.trackKey);
        if (!s.frozen && !song.trackKey.startsWith("demo-")) recapStore.getState().update(song.trackKey, { finished: true });
      }
    });
  }, []);
}
