"use client";

import { useEffect, useState } from "react";
import { songContext } from "@/lib/song-context/store";
import { mitOberbegriff } from "@/lib/song-context/genres";
import { extractPalette } from "@/lib/palette/extract";
import { gespraechStore, gespraechVorbei, stelleVon, uebernimm } from "@/lib/gespraech/store";
import { applyNowPlaying } from "@/lib/spotify/sync";
import { ensureArtistMeta, knownArtistMeta } from "@/lib/spotify/artist-meta-client";
import { pollDelay, RUHE_MS } from "@/lib/spotify/clock";
import { netHealth, validate } from "@/lib/net/validated";
import { nowPlayingSchema } from "@/lib/net/responses";
import { setListenerName } from "@/lib/personal/listener-name";
import { FRIST_SCHLEIFE_MS, holen } from "@/lib/net/holen";
import { pruefeVersion } from "../live/useNeueVersion";

export type SpotifyStatus =
  | { kind: "loading" }
  | { kind: "login" }
  | { kind: "unconfigured" }
  | { kind: "idle"; user?: string }
  | { kind: "unsupported"; type: string }
  | { kind: "gespraech"; user?: string }
  | { kind: "active"; user?: string }
  | { kind: "error"; message: string };

/** Event, um sofort neu abzufragen (z. B. nach Play/Pause über die Steuerleiste). */
export const POLL_NOW_EVENT = "ss:poll-now";

/** Hält den Song-Kontext mit Spotify synchron (Polling + lokale Interpolation). */
export function useSpotifySync(enabled: boolean): SpotifyStatus {
  const [status, setStatus] = useState<SpotifyStatus>({ kind: "loading" });

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let inFlight = false;
    /** „sofort abfragen“, während noch eine Abfrage läuft: danach direkt nachholen statt verwerfen */
    let again = false;
    /** seit wann nichts läuft und niemand tippt – je länger, desto seltener wird gefragt */
    let ruhigSeit = Date.now();

    const schedule = (ms: number) => {
      clearTimeout(timer);
      if (!stopped) timer = setTimeout(poll, ms);
    };

    async function poll() {
      if (stopped) return;
      if (inFlight) {
        again = true;
        return;
      }
      inFlight = true;
      try {
        const t0 = performance.now();
        const res = await holen("/api/now-playing", { cache: "no-store", fristMs: FRIST_SCHLEIFE_MS });
        const t1 = performance.now();
        // der Server antwortet (auch wenn Spotify selbst gerade nicht will)
        netHealth.getState().ok("server");
        pruefeVersion(res);
        if (res.status === 401) return setStatus({ kind: "login" });
        if (res.status === 503) return setStatus({ kind: "unconfigured" });
        const body = await res.json().catch(() => ({}));
        if (res.status === 429) return schedule((Number(body.retryAfter) || 5) * 1000);
        if (!res.ok) {
          setStatus({ kind: "error", message: body.error ?? "Spotify ist gerade nicht erreichbar." });
          return schedule(5000);
        }

        const parsed = validate(nowPlayingSchema, body, "spotify");
        if (!parsed.ok) {
          setStatus({ kind: "error", message: `Spotify-Antwort unbrauchbar (${parsed.detail})` });
          return schedule(5000);
        }
        const np = parsed.data;
        const known = "track" in np ? knownArtistMeta(np.track.artists.map((a) => a.id ?? "")) : {};
        const { newTrack } = applyNowPlaying(songContext, np, t1 - t0, t1, Date.now(), known);
        if (np.state === "gespraech") uebernimm(np, t1 - t0, t1);
        else gespraechVorbei();
        if ("user" in np) setListenerName(np.user);
        if (np.state === "idle") setStatus({ kind: "idle", user: np.user });
        else if (np.state === "unsupported") setStatus({ kind: "unsupported", type: np.type });
        else if (np.state === "gespraech") setStatus({ kind: "gespraech", user: np.user });
        else setStatus({ kind: "active", user: np.user });

        if (newTrack) {
          void loadPalette();
          void loadArtistMeta();
        }

        const g = gespraechStore.getState().jetzt;
        if (g?.laeuft && !g.fest) {
          ruhigSeit = Date.now();
          return schedule(
            pollDelay({ isPlaying: true, remainingMs: g.folge.dauerMs - stelleVon(g, performance.now()), gespraech: true }),
          );
        }
        const s = songContext.getState();
        const remaining = s.song ? s.song.track.durationMs - s.positionMs : Infinity;
        if (s.playback.isPlaying) ruhigSeit = Date.now();
        schedule(pollDelay({ isPlaying: s.playback.isPlaying, remainingMs: remaining, ruheMs: Date.now() - ruhigSeit }));
      } catch {
        netHealth.getState().fail("server", "netz", "keine Verbindung");
        setStatus({ kind: "error", message: "Keine Verbindung zum Server." });
        schedule(5000);
      } finally {
        inFlight = false;
        if (again) {
          again = false;
          schedule(0);
        }
      }
    }

    /**
     * Genres und Bilder der Künstler nachtragen (beim ersten Mal vom Server; danach im Browser gemerkt). Die Figuren
     * bleiben, wie sie sind – nach Genre gewählt wird erst beim nächsten Mal, mitten im Song wird nicht umbesetzt.
     */
    async function loadArtistMeta() {
      const song = songContext.getState().song;
      if (!song) return;
      const meta = await ensureArtistMeta(song.artists);
      const now = songContext.getState().song;
      if (!now || now.trackKey !== song.trackKey) return;
      if (!now.artists.some((a) => meta[a.spotifyId] && (!a.genres.length || !a.images.length))) return;
      songContext.getState().mergeSong({
        artists: now.artists.map((a) => {
          const m = meta[a.spotifyId];
          if (!m) return a;
          return {
            ...a,
            genres: a.genres.length ? a.genres : mitOberbegriff(m.genres),
            images: a.images.length ? a.images : m.images,
          };
        }),
      });
    }

    async function loadPalette() {
      const song = songContext.getState().song;
      if (!song) return;
      const palette = await extractPalette(song.album.coverUrl);
      const now = songContext.getState().song;
      if (!now || now.trackKey !== song.trackKey) return; // Song hat inzwischen gewechselt
      songContext.getState().mergeSong({
        album: { ...now.album, palette: palette ?? now.album.palette },
        status: { palette: palette ? { state: "ok", provider: "cover" } : { state: "error", detail: "Cover nicht lesbar" } },
      });
    }

    const pollNow = () => schedule(0);
    // Antippen nach langer Pause: gleich nachsehen und wieder im normalen Takt
    const onPointer = () => {
      const lange = Date.now() - ruhigSeit >= RUHE_MS;
      ruhigSeit = Date.now();
      if (lange) pollNow();
    };
    const onVisible = () => document.visibilityState === "visible" && pollNow();
    window.addEventListener(POLL_NOW_EVENT, pollNow);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pointerdown", onPointer);
    void poll();

    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener(POLL_NOW_EVENT, pollNow);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [enabled]);

  return status;
}
