"use client";

import { useEffect } from "react";
import { avatarById } from "@/lib/avatars/catalog";
import { programmStore } from "@/lib/playlists/programm";
import { finaleKey } from "@/lib/stage/abendfinale";
import { uebergabeFuer } from "@/lib/show/dj-set";
import { songContext } from "@/lib/song-context/store";
import type { SongStatic } from "@/lib/song-context/schema";
import { fixtures } from "@/lib/song-context/fixtures";
import { songFromTrack } from "@/lib/spotify/map";
import { spotifyTrackSchema } from "@/lib/spotify/types";
import { shouldFetchUpNext, upNextStore, type UpNext } from "@/lib/show/up-next";
import { lyricsUrl } from "@/components/lyrics/useLyricsLoader";
import { originalUrl } from "@/components/info/useOriginalLoader";
import { showPatch, showUrl, type ShowPayload } from "@/components/show/useShowLoader";
import { before, setlistStore } from "@/lib/stage/setlist";
import { settings } from "@/lib/settings";
import { ensureArtistMeta } from "@/lib/spotify/artist-meta-client";
import { holen } from "@/lib/net/holen";
import { extractPalette } from "@/lib/palette/extract";

const summary = (s: SongStatic): UpNext => ({
  trackKey: s.trackKey,
  title: s.track.title,
  artists: s.artists.map((a) => a.name),
  ...(s.album.coverUrl ? { coverUrl: s.album.coverUrl } : {}),
});

/** Tanzdatei je Figur (aus dem Build-Manifest; einmal geholt) */
let tanzOf: Promise<Map<string, string>> | null = null;
function tanzFiles() {
  tanzOf ??= holen("/avatars/manifest.json", { cache: "no-cache" })
    .then((r) => (r.ok ? (r.json() as Promise<Array<{ url: string; tanz?: string }>>) : []))
    .then((list) => new Map(list.filter((e) => e.tanz).map((e) => [e.url, e.tanz!])))
    .catch(() => new Map<string, string>());
  return tanzOf;
}

/**
 * Lyrics und Regie des nächsten Songs in den Server-Cache holen. Der Reihe nach: Die KI-Regie liest Aufbau und Text aus
 * dem Lyrics-Cache – ohne sie wäre die Anweisung 30 Tage lang schlechter. Die KI braucht oft 10 s und mehr; kam ihre
 * Anweisung erst nach 25 s, galt sie erst beim nächsten Abspielen. So steht sie zum ersten Takt bereit. Liefert den Song
 * mit dem, was die Regie weiß (Genre, Stimmung).
 */
export async function wissenVorladen(
  song: SongStatic,
  ai: boolean,
  abfrage: typeof fetch = holen,
): Promise<SongStatic | undefined> {
  const lyrics = await abfrage(lyricsUrl(song)).catch(() => null);
  if (!lyrics?.ok) return undefined;
  const bekannt = await abfrage(showUrl(song, ai))
    .then(async (r) => (r.ok ? { ...song, ...showPatch(song, (await r.json()) as ShowPayload, true) } : undefined))
    .catch(() => undefined);
  // Coverversion: so steht „Im Original von …“ gleich nach dem Titel auf der Wand
  const original = originalUrl(song);
  if (original) await abfrage(original).catch(() => undefined);
  return bekannt;
}

/**
 * Nächsten Song vorladen: Lyrics und Regie (Server-Cache), Figuren und ihre Tanzdateien (fertig ausgepackt im
 * Ladespeicher der Bühne) – beim Songwechsel stehen sie sofort bereit. Fehler sind egal (dann lädt es wie bisher).
 */
async function preload(song: SongStatic) {
  // 3D-Bibliothek erst hier (gehört zum nachgeladenen Bühnen-Teil – läuft die Bühne, ist sie schon da)
  const [{ useGLTF }, { safeLoader }, tanz] = await Promise.all([
    import("@react-three/drei"),
    import("@/lib/avatars/safe-gltf"),
    tanzFiles(),
  ]);
  for (const c of song.cast) {
    const info = avatarById.get(c.avatarId);
    if (!info) continue;
    useGLTF.preload(info.url, true, true, safeLoader);
    const t = tanz.get(info.url.split("?")[0]!);
    if (t) useGLTF.preload(`/avatars/${t}`, true, true, safeLoader);
  }
}

/**
 * „Gleich kommt …“: kurz vor Songende den nächsten Titel der Spotify-Warteschlange holen und vorladen. In Demos
 * kommt die nächste Demo der Liste (ohne Netz). Einmal je Song.
 */
export function useUpNext(opts: { live: boolean; demo?: string }) {
  const { live, demo } = opts;
  useEffect(() => {
    if (!live && !demo) return;
    let asked: string | null = null;
    const check = () => {
      const { song, positionMs } = songContext.getState();
      if (!song || asked === song.trackKey || !shouldFetchUpNext(song.track.durationMs, positionMs)) return;
      asked = song.trackKey;
      const current = song.trackKey;
      if (demo) {
        const keys = Object.keys(fixtures);
        const next = fixtures[keys[(keys.indexOf(demo) + 1) % keys.length]!];
        upNextStore.getState().set(current, next ? { ...summary(next), palette: next.album.palette } : null);
        return;
      }
      holen("/api/up-next", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ track: unknown }>) : { track: null }))
        .then(({ track }) => {
          const parsed = spotifyTrackSchema.safeParse(track);
          if (!parsed.success) return upNextStore.getState().set(current, null);
          const next = songFromTrack(parsed.data);
          upNextStore.getState().set(current, summary(next));
          preload(next).catch(() => undefined);
          void wissenVorladen(next, settings.getState().ai).then((bekannt) => {
            // gleiche Richtung: ohne Abgang weiter (lib/show/dj-set.ts), außer es ist zu kurz vor Schluss
            const jetzt = songContext.getState();
            const s = upNextStore.getState();
            if (jetzt.song?.trackKey !== current || s.forTrack !== current || !s.next || !bekannt) return;
            const { played } = setlistStore.getState();
            const uebergabe = uebergabeFuer(jetzt.song, bekannt, {
              restMs: song.track.durationMs - jetzt.positionMs,
              abendEndet: !!finaleKey(programmStore.getState(), current),
              phase: played.findLast((p) => p.trackKey === current)?.phase,
              davor: before(played, current),
            });
            if (uebergabe) s.set(current, { ...s.next, uebergabe });
          });
          void extractPalette(next.album.coverUrl).then((palette) => {
            const s = upNextStore.getState();
            if (palette && s.forTrack === current && s.next?.trackKey === next.trackKey) s.set(current, { ...s.next, palette });
          });
          // Genres der Künstler schon jetzt holen: beim Songstart werden die Figuren dann gleich nach Genre gewählt
          void ensureArtistMeta(next.artists);
        })
        .catch(() => undefined);
    };
    check();
    return songContext.subscribe(check);
  }, [live, demo]);
}
