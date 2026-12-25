"use client";

import { useEffect } from "react";
import { recapStore } from "@/lib/show/recap";
import {
  encoreFollows,
  tally,
  voteCandidates,
  voteDue,
  voteWinner,
  zugabeVote,
  type VoteOption,
} from "@/lib/show/zugabe-abstimmung";
import { setlistStore } from "@/lib/stage/setlist";
import { songContext } from "@/lib/song-context/store";
import { holen } from "@/lib/net/holen";

/** so oft (ms) nach Start und Ende sehen */
const TICK_MS = 500;

type Top = { topTracks?: Array<{ title: string; uri?: string }> };

/** Populäre Songs des Künstlers (Spotify, sonst Last.fm – dann ohne URI, die Suche findet sie später) */
async function topTracks(artist: { name: string; spotifyId?: string | null }): Promise<VoteOption[]> {
  const q = new URLSearchParams({ name: artist.name.slice(0, 120) });
  if (artist.spotifyId && /^[A-Za-z0-9]{10,40}$/.test(artist.spotifyId)) q.set("id", artist.spotifyId);
  const r = await holen(`/api/artist?${q}`, { cache: "no-store" });
  if (!r.ok) return [];
  const b = (await r.json().catch(() => ({}))) as Top;
  return (b.topTracks ?? []).map((t) => ({
    title: t.title,
    artist: artist.name,
    ...(t.uri?.startsWith("spotify:track:") ? { uri: t.uri } : {}),
  }));
}

/** Sieger in die Spotify-Warteschlange (ohne URI erst über die Suche) */
async function queue(o: VoteOption): Promise<{ queued: boolean; error?: string }> {
  let uri = o.uri;
  if (!uri) {
    const r = await holen(`/api/player/search?q=${encodeURIComponent(`${o.title} ${o.artist}`.slice(0, 200))}`, {
      cache: "no-store",
    });
    const b = r.ok ? ((await r.json().catch(() => ({}))) as { tracks?: Array<{ uri: string }> }) : {};
    uri = b.tracks?.[0]?.uri;
  }
  if (!uri) return { queued: false, error: "Song bei Spotify nicht gefunden" };
  const r = await holen("/api/player/queue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uri }),
  });
  return r.ok ? { queued: true } : { queued: false, error: "Spotify hat den Song nicht angenommen" };
}

/** für diesen Song keine Abstimmung (keine Kandidaten): nicht jede halbe Sekunde neu laden */
const skipSong = (trackKey: string) => zugabeVote.setState((s) => ({ requested: false, done: [...s.done, trackKey].slice(-20) }));

/**
 * Zugabe-Abstimmung (lib/show/zugabe-abstimmung.ts) führen: starten (von selbst kurz vor dem Ende eines Songs, nach
 * dem die Zugabe kommt, oder wenn jemand „Zugabe!“ ruft), Kandidaten laden, am Ende den Sieger in die Warteschlange
 * stellen – er wird die Zugabe. Nur live.
 */
export function useZugabeAbstimmung(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let loading = false;
    let finishing = false;
    const timer = setInterval(() => {
      const { song, positionMs, playback, frozen } = songContext.getState();
      const store = zugabeVote.getState();
      const now = Date.now();
      const v = store.vote;
      // Ende: Sieger bestimmen und in die Warteschlange
      if (v && v.winner === undefined && now >= v.endsAt && !finishing) {
        finishing = true;
        const winner = voteWinner(tally(v));
        // die Laser schreiben den Titel ab jetzt (Songzeit im Song der Abstimmung, lib/stage/sieger-laser.ts)
        store.decide(winner, song?.trackKey === v.trackKey ? positionMs : undefined);
        setlistStore.getState().askEncore();
        void queue(v.options[winner]!)
          .catch(() => ({ queued: false, error: "Keine Verbindung" }))
          .then((r) => zugabeVote.getState().settle(r))
          .finally(() => (finishing = false));
        return;
      }
      if (!song || frozen || song.trackKey.startsWith("demo-") || loading) return;
      if (v && (v.winner === undefined || v.trackKey === song.trackKey)) return;
      const already = store.done.includes(song.trackKey);
      const played = setlistStore.getState().played;
      const mine = played.at(-1)?.trackKey === song.trackKey;
      const due =
        (store.requested && !already) ||
        (playback.isPlaying &&
          voteDue({
            leftMs: song.track.durationMs - positionMs,
            encore: mine && encoreFollows(played),
            remoteOpen: store.remoteOpen,
            already,
          }));
      const lead = song.artists[0];
      if (!due || !lead) return;
      loading = true;
      const skip = [song.track.title, ...recapStore.getState().log.map((e) => e.title)];
      void topTracks(lead)
        .then((top) => {
          const options = voteCandidates(top, skip);
          // mit weniger als zwei Songs gibt es nichts zu wählen
          if (options.length >= 2) zugabeVote.getState().start(song.trackKey, options);
          else skipSong(song.trackKey);
        })
        .catch(() => skipSong(song.trackKey))
        .finally(() => (loading = false));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [enabled]);
}
