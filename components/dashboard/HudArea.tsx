"use client";

import type { LyricsMode } from "@/lib/lyrics/director";
import type { ThemeId, LyricsEffect } from "@/lib/show/auswahl";
import { NowPlayingBar } from "../hud/NowPlayingBar";
import { InfoOverlay } from "../info/InfoOverlay";
import { ConcertOverlay } from "../concerts/ConcertOverlay";
import { DiscoverOverlay } from "../discover/DiscoverOverlay";
import { UpNextCard } from "../hud/UpNextCard";
import { VoteCard } from "../hud/VoteCard";
import { PausenSetlist } from "../hud/PausenSetlist";
import { WunschKarte } from "../hud/WunschKarte";
import { PhotoOverlay } from "../photo/PhotoOverlay";
import { MottoBanner } from "../hud/MottoBanner";
import { Announcement } from "../hud/Announcement";
import { FavoriteMoment } from "../hud/FavoriteMoment";
import { LyricsLayer } from "../lyrics/LyricsLayer";
import { Progress } from "../hud/Progress";
import { SongTransition, type TransitionKind } from "../hud/SongTransition";
import { Controls } from "../hud/Controls";
import type { useMicAnalysis } from "../audio/useMicAnalysis";
import { Feature } from "./Feature";
import { useShowProfil } from "@/lib/show/use-profil";
import type { Bildmodus } from "@/lib/show/profil";
import type { ReactNode } from "react";
import { useStore } from "zustand";
import { pauseStore } from "@/lib/show/pause";

/**
 * Lyrics nach dem Bildmodus (lib/show/profil.ts): im Vordergrund größer (die Breite bleibt im Bild), bei der Bühne im
 * Vordergrund kleiner, in der ruhigen Hintergrundshow gar nicht
 */
function LyricsFrame({ modus, children }: { modus: Bildmodus; children: ReactNode }) {
  // Umbaupause: die Zeile, bei der angehalten wurde, bleibt nicht minutenlang stehen
  const pause = useStore(pauseStore, (s) => s.aktiv);
  if (modus === "hintergrund" || pause) return null;
  if (modus === "standard") return children;
  return (
    <div
      className={`pointer-events-none absolute inset-y-0 origin-bottom ${modus === "lyrics" ? "inset-x-[10%] scale-125" : "inset-x-0 scale-75"}`}
      data-testid="bildmodus-lyrics"
      data-bildmodus={modus}
    >
      {children}
    </div>
  );
}

/**
 * Oberflächen-Container über der Bühne: Kopfzeile, Karten (Infos, Konzerte, nächster Song, Foto), Motto und Ansage,
 * Lyrics, Fortschritt, Übergang und Steuerleiste – jeder Bereich mit eigener Fehlergrenze: fällt die Infokarte aus,
 * laufen Lyrics und Steuerleiste weiter.
 */
export function HudArea({
  live,
  mic,
  lyricsMode,
  lyricsEffect,
  theme,
  transition,
}: {
  live: boolean;
  mic?: ReturnType<typeof useMicAnalysis>;
  lyricsMode?: LyricsMode;
  lyricsEffect?: LyricsEffect;
  theme?: ThemeId;
  transition?: TransitionKind;
}) {
  // Bildmodus: Bühne im Vordergrund ohne Karten über der Show, Hintergrundshow auch ohne Kopfzeile und Fortschritt
  const { bildmodus } = useShowProfil();
  const cards = bildmodus !== "buehne" && bildmodus !== "hintergrund";
  const quiet = bildmodus === "hintergrund";
  return (
    <>
      {!quiet && (
        <Feature name="kopfzeile">
          <NowPlayingBar />
        </Feature>
      )}
      {cards && (
        <>
          <Feature name="infokarte">
            <InfoOverlay />
          </Feature>
          <Feature name="neu-fuer-dich">
            <DiscoverOverlay />
          </Feature>
          <Feature name="konzerte">
            <ConcertOverlay />
          </Feature>
          <Feature name="wunsch">
            <WunschKarte />
          </Feature>
        </>
      )}
      <Feature name="naechster-song">
        <UpNextCard />
      </Feature>
      <Feature name="abstimmung">
        <VoteCard />
      </Feature>
      <Feature name="pausen-setlist">
        <PausenSetlist />
      </Feature>
      <Feature name="foto">
        <PhotoOverlay />
      </Feature>
      <Feature name="motto">
        <MottoBanner />
      </Feature>
      <Feature name="ansage">
        <Announcement />
      </Feature>
      <Feature name="lieblingskuenstler">
        <FavoriteMoment live={live} />
      </Feature>
      <Feature name="lyrics">
        <LyricsFrame modus={bildmodus}>
          <LyricsLayer forceMode={lyricsMode} forceEffect={lyricsEffect} forceTheme={theme} />
        </LyricsFrame>
      </Feature>
      {!quiet && (
        <Feature name="fortschritt">
          <Progress />
        </Feature>
      )}
      <Feature name="uebergang">
        <SongTransition force={transition} />
      </Feature>
      <Feature name="steuerleiste">
        <Controls live={live} mic={mic} />
      </Feature>
    </>
  );
}
