"use client";

import { fixtures } from "@/lib/song-context/fixtures";
import { useSpotifySync } from "../spotify/useSpotifySync";
import { useLyricsLoader } from "../lyrics/useLyricsLoader";
import { useSnapshotReporter } from "../live/useSnapshotReporter";
import { useBridge } from "../bridge/useBridge";
import { useInfoLoader } from "../info/useInfoLoader";
import { useBookletLoader } from "../info/useBookletLoader";
import { useOriginalLoader } from "../info/useOriginalLoader";
import { useUserLoader } from "../personal/useUserLoader";
import { useConcertLoader } from "../concerts/useConcertLoader";
import { useConcertReminders } from "../concerts/useConcertReminders";
import { useLyricsTranslation } from "../lyrics/useLyricsTranslation";
import { useGemurmel } from "../live/useGemurmel";
import { useCrowdSound } from "../live/useCrowdSound";
import { useMitruf } from "../live/useMitruf";
import { useRaumJubel } from "../live/useRaumJubel";
import { useWunschliste } from "../live/useWunschliste";
import { useZugabeAbstimmung } from "../live/useZugabeAbstimmung";
import { useTempoLoader } from "../audio/useTempoLoader";
import { useWetterLoader } from "../weather/useWetterLoader";
import { useDiscoverLoader } from "../discover/useDiscoverLoader";
import { useShowLoader } from "../show/useShowLoader";
import { useArtistAvatars } from "../avatars/useArtistAvatars";
import { useSongMemory } from "../memory/useSongMemory";
import { useGeschmack } from "../live/useGeschmack";
import { useRegieNotizen } from "../live/useRegieNotizen";
import { useAutoOffset } from "../lyrics/useAutoOffset";
import { useWordRefinement } from "../lyrics/useWordRefinement";
import { useUpNext } from "../show/useUpNext";
import { useProgramm } from "../show/useProgramm";
import { usePause } from "../show/usePause";
import { usePhoto } from "../photo/usePhoto";

/**
 * Datenquellen-Container: alles, was den Song-Kontext im Live-Betrieb füllt und nach außen meldet. Jede Quelle ist
 * ein eigener Hook bzw. eine Quelle des gemeinsamen Laders (lib/song-context/source-loader.ts) – hier stehen sie nur
 * nebeneinander. In Demos ist alles aus (bis auf die Vorschau des nächsten Songs). Liefert den Spotify-Zustand.
 */
export function useLiveData(demo: string | undefined) {
  const live = demo === undefined;
  const status = useSpotifySync(live);
  useLyricsLoader(live);
  // Stand an den Server melden (Alexa, Fernbedienung) und Befehle abholen
  useSnapshotReporter(live);
  // Lichtszene an die Pi-Bridge (Govee-Lampen)
  useBridge(live);
  // Band-Infos und Fotos (MusicBrainz, Wikipedia, Commons)
  useInfoLoader(live);
  // Fotos aus dem Booklet des Albums (Cover Art Archive) für die LED-Wand
  useBookletLoader(live);
  // Coverversion: wer den Song im Original gespielt hat (MusicBrainz, Genius)
  useOriginalLoader(live);
  // Likes, Follows, Hörstatistik (Spotify, Last.fm)
  useUserLoader(live);
  // Konzerte und letzte Setlist
  useConcertLoader(live);
  useConcertReminders(live);
  useLyricsTranslation(live);
  // Musik angehalten: Umbaupause auf der Bühne (Saallicht, Setlist, die Crew plaudert)
  usePause(live);
  useCrowdSound(live);
  useMitruf(live);
  // … und dazu plaudert der Saal leise (Publikumsgeräusche)
  useGemurmel(live);
  // nach dem Song: Applaus im Raum (Mikrofon) – die Menge antwortet, auf Zuruf wird der nächste Song die Zugabe
  useRaumJubel(live);
  // Zugabe-Abstimmung: Gäste wählen auf der Fernbedienung, der Sieger kommt in die Warteschlange
  useZugabeAbstimmung(live);
  // Wunschliste des Abends: laden und abhaken, wenn ein gewünschter Song läuft
  useWunschliste(live);
  // Tempo-Startwert (Deezer), bis das Mikrofon eingerastet ist
  useTempoLoader(live);
  // Echtes Wetter am Heimatort (Open-Meteo) für die Freiluftbühnen
  useWetterLoader(live);
  // „Neu für dich“: verwandte Künstler (Deezer), die du noch nicht kennst
  useDiscoverLoader(live);
  // Regie: Genres/Stimmung und – wenn eingerichtet – die Regieanweisung der KI
  useShowLoader(live);
  // eigene Avatare je Künstler (Einstellungen)
  useArtistAvatars(live);
  // Song-Gedächtnis: gemessene Drops und Tempo laden, neue Messungen melden
  useSongMemory(live);
  // Regie-Notizen: eigene Anweisungen je Song, gesetzt auf der Fernbedienung
  useRegieNotizen(live);
  // Regie lernt deinen Geschmack: Stand laden, nach jedem Song melden, was gefallen hat
  useGeschmack(live);
  // Lyrics-Versatz: von Hand + automatisch über das Mikrofon
  useAutoOffset(live);
  useWordRefinement(live);
  // „Gleich kommt …“ und Vorladen des nächsten Songs (Demos: nächste Demo der Liste)
  useUpNext({ live, demo: demo && fixtures[demo] ? demo : undefined });
  // Programm: laufende Playlist, Album oder Konzert – Platz, letzter Song, was danach kommt
  useProgramm({ live, demo });
  // Erinnerungsfoto: zusammensetzen und hochladen (Demos: nur Vorschau)
  usePhoto(live);
  return status;
}
