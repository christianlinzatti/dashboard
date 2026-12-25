"use client";

import { useEffect } from "react";
import { applyArtistAvatars, applyAvatarStyle, type ArtistAvatars, type AvatarStyle } from "@/lib/avatars/overrides";
import { songContext } from "@/lib/song-context/store";
import { holen } from "@/lib/net/holen";

/**
 * Eigene Avatare je Künstler (Einstellungen) auf den laufenden Song anwenden. Die Zuordnungen kommen beim Start und
 * bei jedem Songwechsel neu vom Server (am Handy geändert → gilt ab dem nächsten Song); bis dahin gilt der letzte
 * Stand sofort, damit der Avatar nicht erst nach dem Laden wechselt.
 */
export function useArtistAvatars(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let map: ArtistAvatars | undefined;
    let style: AvatarStyle | undefined;
    let alive = true;
    const apply = () => {
      const s = songContext.getState();
      if (!s.song) return;
      // erst der Stil (z. B. nur Chibis), dann die eigenen Zuordnungen je Künstler – die gewinnen
      const styled = applyAvatarStyle(s.song, style);
      if (styled) s.mergeSong(styled);
      const song = songContext.getState().song;
      const patch = song && applyArtistAvatars(song, map);
      if (patch) s.mergeSong(patch);
    };
    const load = () =>
      holen("/api/prefs", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ artistAvatars?: ArtistAvatars; avatarStyle?: AvatarStyle }>) : null))
        .then((d) => {
          if (!alive || !d) return;
          map = d.artistAvatars;
          style = d.avatarStyle;
          apply();
        })
        .catch(() => undefined);
    // neu laden bei jedem Song; anwenden auch, wenn die Besetzung später neu entsteht (idempotent)
    const unsubTrack = songContext.subscribe(
      (s) => s.song?.trackKey,
      (key) => {
        if (!key) return;
        apply();
        void load();
      },
      { fireImmediately: true },
    );
    const unsubCast = songContext.subscribe((s) => s.song?.cast.map((c) => c.avatarId).join(), apply);
    return () => {
      alive = false;
      unsubTrack();
      unsubCast();
    };
  }, [enabled]);
}
