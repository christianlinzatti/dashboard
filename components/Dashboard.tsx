"use client";

import type { EveningPhase } from "@/lib/show/evening";
import { MottoBanner } from "./hud/MottoBanner";
import { Announcement } from "./hud/Announcement";
import { useEveningTracker } from "./live/useEveningTracker";
import { SongTransition, type TransitionKind } from "./hud/SongTransition";
import dynamic from "next/dynamic";
import { useEffect, type CSSProperties } from "react";
import { useStore } from "zustand";
import { fixtures } from "@/lib/song-context/fixtures";
import { songContext, useSongContext } from "@/lib/song-context/store";
import { UpNextCard } from "./hud/UpNextCard";
import { perfMessage } from "@/lib/live/perf-samples";
import { stageInfo } from "@/lib/stage/stage-info";
import type { DayPhase } from "@/lib/stage/daylight";
import { useUpNext } from "./show/useUpNext";
import { PhotoOverlay } from "./photo/PhotoOverlay";
import { usePhoto } from "./photo/usePhoto";
import { NowPlayingBar } from "./hud/NowPlayingBar";
import { Progress } from "./hud/Progress";
import { IdleScreen } from "./hud/IdleScreen";
import { QuietHoursOverlay } from "./live/QuietHours";
import type { QuietHours } from "@/lib/live/quiet-hours";
import { LyricsLayer } from "./lyrics/LyricsLayer";
import { DebugPanel } from "./debug/DebugPanel";
import { Controls } from "./hud/Controls";
import { useSpotifySync } from "./spotify/useSpotifySync";
import { ConnectionWatch } from "./live/ConnectionWatch";
import { GuestQrOverlay } from "./live/GuestQrOverlay";
import { settings } from "@/lib/settings";
import { useSnapshotReporter } from "./live/useSnapshotReporter";
import { useBridge } from "./bridge/useBridge";
import { useInfoLoader } from "./info/useInfoLoader";
import { InfoOverlay } from "./info/InfoOverlay";
import { useUserLoader } from "./personal/useUserLoader";
import { ConcertOverlay } from "./concerts/ConcertOverlay";
import { useConcertLoader } from "./concerts/useConcertLoader";
import { useConcertReminders } from "./concerts/useConcertReminders";
import { useLyricsTranslation } from "./lyrics/useLyricsTranslation";
import { useCrowdSound } from "./live/useCrowdSound";
import { useTempoLoader } from "./audio/useTempoLoader";
import { useShowLoader } from "./show/useShowLoader";
import { useArtistAvatars } from "./avatars/useArtistAvatars";
import { useCanvas } from "./canvas/useCanvas";
import { useIdleCursor } from "./hud/useIdleCursor";
import { CanvasBackground } from "./canvas/CanvasBackground";
import { useSettingsSync } from "./settings/useSettingsSync";
import { useSongMemory } from "./memory/useSongMemory";
import { useAutoOffset } from "./lyrics/useAutoOffset";
import { installTelemetry, report } from "@/lib/live/telemetry";
import { perf } from "@/lib/stage/perf";
import { markFrame } from "@/lib/live/frame-clock";
import { useLyricsLoader } from "./lyrics/useLyricsLoader";
import { useMicAnalysis } from "./audio/useMicAnalysis";
import type { LyricsEffect, LyricsMode } from "@/lib/lyrics/director";
import type { Quality } from "@/lib/stage/quality";
import type { ThemeId } from "@/lib/stage/themes";
import { applyAvatarStyle, castWith, type AvatarStyle } from "@/lib/avatars/overrides";
import { avatarById } from "@/lib/avatars/catalog";

const Stage = dynamic(() => import("./stage/Stage").then((m) => m.Stage), { ssr: false });

type Props = {
  demo?: string;
  /** Demo: Besetzung mit diesen Avataren (?avatare=…) */
  avatars?: string[];
  /** Demo: Avatar-Stil (?stil=chibi) */
  avatarStyle?: AvatarStyle;
  /** Demo: Canvas-Vorschau (?canvas=<url>) ohne Spotify */
  canvasDemo?: string;
  /** Demo: Canvas auf der LED-Wand statt Vollbild (?canvasort=buehne) */
  canvasDemoOnStage?: boolean;
  /** Demo: Abendphase vorgeben (?abend=zugabe) – große Auftritte gibt es nur zu bestimmten Phasen */
  evening?: EveningPhase;
  t?: number;
  debug: boolean;
  loginError?: string;
  mic?: boolean;
  lyricsMode?: LyricsMode;
  /** Schrift-Effekt der Lyrics fest vorgeben (URL ?effekt=…) */
  lyricsEffect?: LyricsEffect;
  quality?: Quality;
  /** Bühnen-Thema fest vorgeben (URL ?buehne=…, z. B. für Screenshots) */
  theme?: ThemeId;
  /** Wetter erzwingen (URL `?wetter=`): Demos und Tests */
  weather?: "regen" | "schnee" | "aus";
  /** Tageszeit der Freiluftbühnen erzwingen (URL `?tageszeit=`): Demos und Tests */
  daylight?: DayPhase;
  /** Übergang zwischen Songs dauerhaft zeigen (URL `?uebergang=`): Demos und Tests */
  transition?: TransitionKind;
  /** Ruhezeit vorgeben (URL `?ruhe=23:00-07:00`): Demos und Tests */
  quietHours?: QuietHours;
};

export function Dashboard({
  demo,
  avatars: castIds,
  avatarStyle,
  canvasDemo,
  canvasDemoOnStage,
  evening,
  t,
  debug,
  loginError,
  mic,
  lyricsMode,
  lyricsEffect,
  quality,
  theme,
  weather,
  daylight,
  transition,
  quietHours,
}: Props) {
  const song = useSongContext((s) => s.song);
  const frozen = useSongContext((s) => s.frozen);
  // Mauszeiger: bei Bewegung sichtbar, nach kurzer Ruhe wieder weg
  const main = useIdleCursor<HTMLElement>();
  // Spotify Canvas statt der 3D-Bühne (Geräte-Einstellung, nur bei echter Wiedergabe)
  // („vollbild“ ersetzt die Bühne, „buehne“ zeigt es auf der LED-Wand)
  const canvasMode = useStore(settings, (st) => st.canvas);
  const liveCanvas = useCanvas(canvasMode !== "aus" && demo === undefined);
  const anyCanvas = canvasDemo
    ? ({ url: canvasDemo, kind: /\.(mp4|webm)$/i.test(canvasDemo) ? "video" : "image" } as const)
    : liveCanvas;
  const onStage = canvasDemo ? !!canvasDemoOnStage : canvasMode === "buehne";
  const canvas = onStage ? null : anyCanvas;
  const wallCanvas = onStage ? anyCanvas : null;
  const unknownDemo = demo !== undefined && !fixtures[demo];
  // Ohne Demo: Live-Betrieb mit Spotify
  const status = useSpotifySync(demo === undefined);
  useLyricsLoader(demo === undefined);
  // Stand an den Server melden (Alexa, Pi-Bridge) und Befehle abholen
  useSnapshotReporter(demo === undefined);
  // Lichtszene an die Pi-Bridge (Govee-Lampen); in Demos aus
  useBridge(demo === undefined);
  // Band-Infos und Fotos (MusicBrainz, Wikipedia, Commons)
  useInfoLoader(demo === undefined);
  // Likes, Follows, Hörstatistik (Spotify, Last.fm)
  useUserLoader(demo === undefined);
  // Bevorstehende Konzerte (Ticketmaster, Bandsintown) und letzte Setlist (setlist.fm)
  useConcertLoader(demo === undefined);
  useConcertReminders(demo === undefined);
  useLyricsTranslation(demo === undefined);
  useCrowdSound(demo === undefined);
  // Tempo-Startwert (Deezer), bis das Mikrofon eingerastet ist
  useTempoLoader(demo === undefined);
  // Regie: Genres/Stimmung aus offenen Quellen und – wenn eingerichtet – die Regieanweisung der KI
  useShowLoader(demo === undefined);
  // eigene Avatare je Künstler (Einstellungen)
  useArtistAvatars(demo === undefined);
  // Song-Gedächtnis: früher gemessene Drops und Tempo laden, neue Messungen melden
  useSongMemory(demo === undefined);
  // Lyrics-Versatz: von Hand (Steuerleiste) + automatisch über das Mikrofon (Lautsprecher-Verzögerung, Songversion)
  useAutoOffset(demo === undefined);
  // „Gleich kommt …“ und Vorladen des nächsten Songs (Demos: nächste Demo der Liste)
  useUpNext({ live: demo === undefined, demo: demo && fixtures[demo] ? demo : undefined });
  // Erinnerungsfoto: zusammensetzen und hochladen (Demos: nur Vorschau)
  usePhoto(demo === undefined);
  // Mikrofon: im Live-Betrieb; in Demos nur mit ?mic=1 (Screenshots bleiben reproduzierbar)
  const micCtl = useMicAnalysis(demo === undefined || !!mic);

  // Fehler und Leistungsproben an den Server melden (nur Live-Betrieb, nicht in Demos/Tests)
  useEffect(() => {
    if (demo !== undefined) return;
    const uninstall = installTelemetry();
    // alle 2 s gemessene Bildraten sammeln (nur während Musik läuft): Mittel und schlechtester Wert je 5 Minuten
    let seen: number[] = [];
    const unsubscribe = perf.subscribe(({ fps }) => {
      if (fps !== null && songContext.getState().playback.isPlaying) seen.push(fps);
    });
    const sample = setInterval(() => {
      const { quality, resolution } = perf.getState();
      if (seen.length && quality) {
        const avg = Math.round(seen.reduce((s, x) => s + x, 0) / seen.length);
        const theme = stageInfo.getState().current?.id ?? "?";
        report(
          "info",
          "leistung",
          perfMessage(
            { fps: avg, minFps: Math.min(...seen), quality, theme },
            // Fenstergröße, Pixeldichte des Geräts und – falls gesenkt – die Auflösung der Bühne
            `${window.innerWidth}×${window.innerHeight} @${Math.round(window.devicePixelRatio * 100) / 100}x${
              (resolution ?? 100) < 100 ? `, Auflösung ${resolution} %` : ""
            }`,
          ),
        );
      }
      seen = [];
    }, 5 * 60_000);
    return () => {
      uninstall();
      unsubscribe();
      clearInterval(sample);
    };
  }, [demo]);

  // Geräte-Einstellungen (Qualität, Strobe) einmalig aus dem Browser laden, danach mit dem Konto abgleichen
  // (nicht in Demos: Screenshots und Tests bleiben reproduzierbar)
  useEffect(() => settings.getState().hydrate(), []);
  useSettingsSync(demo === undefined);

  // Demo-Modus: Song-Kontext aus Fixture laden; mit ?t=<ms> eingefroren (Screenshots).
  useEffect(() => {
    if (!demo) return;
    const fx = fixtures[demo];
    if (!fx) return;
    const s = songContext.getState();
    const cast = castIds?.length ? castWith(fx, castIds, new Set(avatarById.keys())) : fx;
    s.setSong({ ...cast, ...(applyAvatarStyle(cast, avatarStyle) ?? {}) });
    s.setFrozen(t !== undefined);
    s.setPlayback({ isPlaying: t === undefined, positionMs: t ?? 0, updatedAt: performance.now() });
    s.setLive({ bpm: fx.music.bpmHint ?? 120 });
    s.tick(performance.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Liste als Text verglichen
  }, [demo, t, castIds?.join(","), avatarStyle]);

  // Frame-Schleife: Songzeit und abgeleitete Werte aktualisieren.
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const s = songContext.getState();
      markFrame();
      if (!s.frozen) s.tick(performance.now());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Spannungsbogen des Abends aufzeichnen (Zugabe, Höhepunkt …) – unabhängig von der 3D-Bühne
  useEveningTracker();

  const p = song?.album.palette;
  const vars = (
    p ? { "--c-dominant": p.dominant, "--c-accent": p.accent, "--c-dark": p.dark, "--c-light": p.light } : {}
  ) as CSSProperties;

  return (
    <main
      ref={main}
      // Kiosk: Mauszeiger nur bei Bewegung zeigen, nach 3 s Ruhe ausblenden (die übrigen Seiten behalten ihn immer)
      className="relative h-dvh w-dvw cursor-none overflow-hidden bg-[var(--c-dark)]"
      style={vars}
      data-testid="dashboard"
      data-frozen={frozen}
    >
      {song ? (
        <>
          {canvas ? (
            <CanvasBackground canvas={canvas} />
          ) : (
            <div className="absolute inset-0">
              <Stage
                forceQuality={quality}
                forceTheme={theme}
                forceWeather={weather}
                forceDaylight={daylight}
                wallCanvas={wallCanvas}
                forceEvening={evening}
              />
            </div>
          )}
          {/* Verlauf für Lesbarkeit der Lyrics vor der 3D-Szene */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgb(0_0_0/0.55)_100%)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
          <NowPlayingBar />
          <InfoOverlay />
          <ConcertOverlay />
          <UpNextCard />
          <PhotoOverlay />
          <MottoBanner />
          <Announcement />
          <LyricsLayer forceMode={lyricsMode} forceEffect={lyricsEffect} forceTheme={theme} />
          <Progress />
          <SongTransition force={transition} />
          <Controls live={demo === undefined} mic={demo === undefined || mic ? micCtl : undefined} />
        </>
      ) : (
        <IdleScreen
          status={unknownDemo ? { kind: "idle" } : status}
          unknownDemo={unknownDemo ? demo : undefined}
          loginError={loginError}
        />
      )}
      <ConnectionWatch live={demo === undefined} spotify={status} />
      {demo === undefined && <GuestQrOverlay />}
      <QuietHoursOverlay enabled={demo === undefined} forced={quietHours} />
      {debug && <DebugPanel />}
    </main>
  );
}
