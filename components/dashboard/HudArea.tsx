"use client";

import type { LyricsEffect, LyricsMode } from "@/lib/lyrics/director";
import type { ThemeId } from "@/lib/stage/themes";
import { NowPlayingBar } from "../hud/NowPlayingBar";
import { InfoOverlay } from "../info/InfoOverlay";
import { ConcertOverlay } from "../concerts/ConcertOverlay";
import { DiscoverOverlay } from "../discover/DiscoverOverlay";
import { UpNextCard } from "../hud/UpNextCard";
import { VoteCard } from "../hud/VoteCard";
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
  return (
    <>
      <Feature name="kopfzeile">
        <NowPlayingBar />
      </Feature>
      <Feature name="infokarte">
        <InfoOverlay />
      </Feature>
      <Feature name="neu-fuer-dich">
        <DiscoverOverlay />
      </Feature>
      <Feature name="konzerte">
        <ConcertOverlay />
      </Feature>
      <Feature name="naechster-song">
        <UpNextCard />
      </Feature>
      <Feature name="abstimmung">
        <VoteCard />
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
        <LyricsLayer forceMode={lyricsMode} forceEffect={lyricsEffect} forceTheme={theme} />
      </Feature>
      <Feature name="fortschritt">
        <Progress />
      </Feature>
      <Feature name="uebergang">
        <SongTransition force={transition} />
      </Feature>
      <Feature name="steuerleiste">
        <Controls live={live} mic={mic} />
      </Feature>
    </>
  );
}
