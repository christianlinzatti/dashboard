"use client";

import { stilAus, usePlaylistProfil } from "@/lib/playlists/stil";
import { programmStore } from "@/lib/playlists/programm";
import { settings, useSettings } from "@/lib/settings";
import { bildmodusFor, forcedBildmodus, forcedProfil, type Bildmodus, type ShowProfil } from "./profil";

// die Demo-Adresse ändert sich nicht, solange die Seite steht – einmal lesen (der Director fragt in jedem Bild)
let forced: { profil?: ShowProfil; bildmodus?: Bildmodus } | null = null;
const forcedOnce = () => (forced ??= { profil: forcedProfil(), bildmodus: forcedBildmodus() });

/** Show-Profil und gültiger Bildmodus: Demo-Adresse (`?profil=`, `?bildmodus=`), Handschrift der Playlist, Einstellung */
export function useShowProfil(): { profil: ShowProfil; bildmodus: Bildmodus } {
  const setProfil = useSettings((s) => s.profil);
  const ausPlaylist = usePlaylistProfil();
  const setModus = useSettings((s) => s.bildmodus);
  const profil = forcedOnce().profil ?? ausPlaylist ?? setProfil;
  return { profil, bildmodus: bildmodusFor(profil, forcedOnce().bildmodus ?? setModus) };
}

/** Dasselbe außerhalb von React (z. B. im Director je Bild) */
export function currentProfil(): ShowProfil {
  return forcedOnce().profil ?? stilAus(programmStore.getState())?.profil ?? settings.getState().profil;
}
