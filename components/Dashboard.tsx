"use client";

import type { BuehnenWetter } from "@/lib/stage/weather";
import { useEffect, type CSSProperties } from "react";
import type { EveningPhase } from "@/lib/show/evening";
import type { Handschrift } from "@/lib/dance/typen";
import type { QuietHours } from "@/lib/live/quiet-hours";
import type { LyricsMode } from "@/lib/lyrics/director";
import type { DayPhase } from "@/lib/stage/daylight";
import type { Quality, QualityPreset } from "@/lib/stage/quality";
import type { ThemeId, LyricsEffect } from "@/lib/show/auswahl";
import type { AvatarStyle } from "@/lib/avatars/overrides";
import { fixtures } from "@/lib/song-context/fixtures";
import { soundcheckStore } from "@/lib/show/soundcheck";
import { gespraechDemo } from "@/lib/gespraech/demo";
import { gespraechStore } from "@/lib/gespraech/store";
import { useSongContext } from "@/lib/song-context/store";
import { useStore } from "zustand";
import { GespraechBuehne, Gespraechsszene } from "./gespraech/GespraechBuehne";
import { IdleScreen } from "./hud/IdleScreen";
import { SaallichtAus, Soundcheck } from "./hud/SoundcheckHalle";
import { useIdleCursor } from "./hud/useIdleCursor";
import type { TransitionKind } from "./hud/SongTransition";
import { useMicAnalysis } from "./audio/useMicAnalysis";
import { Feature } from "./dashboard/Feature";
import { HudArea } from "./dashboard/HudArea";
import { Stage, StageArea } from "./dashboard/StageArea";
import { SystemLayer } from "./dashboard/SystemLayer";
import type { DemoAnders } from "@/lib/song-context/demo-song";
import { useDemoSong } from "./dashboard/useDemoSong";
import { useKioskRuntime } from "./dashboard/useKioskRuntime";
import { useLiveData } from "./dashboard/useLiveData";

/** so lange nach dem Öffnen kommen Bühne und Soundcheck auf Vorrat – der Startbildschirm geht vor */
const VORLADEN_NACH_MS = 15_000;

type Props = {
  demo?: string;
  /** Demo: Besetzung mit diesen Avataren (?avatare=…) */
  avatars?: string[];
  /** Demo: Avatar-Stil (?stil=chibi) */
  avatarStyle?: AvatarStyle;
  /** Demo: anderes Tempo (?bpm=180) und andere Musikrichtung (?richtung=deutschrock) */
  bpm?: DemoAnders["bpm"];
  richtung?: DemoAnders["richtung"];
  /** Demo: als Remix einer Richtung (?remix=hardtekk) */
  remix?: DemoAnders["remix"];
  /** Demo: zweite Strophe doppelt so schnell gerappt (?doubletime=1) */
  doubletime?: boolean;
  /** Demo: Canvas-Vorschau (?canvas=<url>) ohne Spotify */
  canvasDemo?: string;
  /** Demo: Canvas auf der LED-Wand statt Vollbild (?canvasort=buehne) */
  canvasDemoOnStage?: boolean;
  /** Demo: Abendphase vorgeben (?abend=zugabe) – große Auftritte gibt es nur zu bestimmten Phasen */
  evening?: EveningPhase;
  /** Handschrift für Kamera und Licht vorgeben (Demos: ?handschrift=wild) */
  handschrift?: Handschrift;
  /** Stimmungspegel des Publikums vorgeben, 0..1 (Demos: ?stimmung=0.2) */
  stimmung?: number;
  /** Stromausfall in der zweiten Strophe erzwingen (Demos: ?stromausfall=1) */
  stromausfall?: boolean;
  /** Kostümwechsel in der Bridge erzwingen (Demos: ?kostuem=1) */
  kostuem?: boolean;
  /** Gastauftritt im letzten Refrain erzwingen (Demos: ?gast=1) */
  gast?: boolean;
  /** Sänger im Publikum in der letzten Bridge erzwingen (Demos: ?publikumsbad=1) */
  publikumsbad?: boolean;
  /** Akustik-Moment auf der B-Bühne erzwingen (Demos: ?akustik=1, nur auf Bühnen mit Laufsteg) */
  akustik?: boolean;
  t?: number;
  debug: boolean;
  loginError?: string;
  mic?: boolean;
  lyricsMode?: LyricsMode;
  /** Schrift-Effekt der Lyrics fest vorgeben (URL ?effekt=…) */
  lyricsEffect?: LyricsEffect;
  quality?: Quality;
  /** Pixeldichte der Bühne festhalten (URL ?dpr=…, Hardware-Test) */
  dpr?: number;
  /** Abweichung von der Qualitätsstufe (Diagnose im Hardware-Test) */
  ohne?: Partial<QualityPreset>;
  /** Bühnen-Thema fest vorgeben (URL ?buehne=…, z. B. für Screenshots) */
  theme?: ThemeId;
  /** Wetter erzwingen (URL `?wetter=`): Demos und Tests */
  weather?: BuehnenWetter | "aus";
  /** Tageszeit der Freiluftbühnen erzwingen (URL `?tageszeit=`): Demos und Tests */
  daylight?: DayPhase;
  /** Übergang zwischen Songs dauerhaft zeigen (URL `?uebergang=`): Demos und Tests */
  transition?: TransitionKind;
  /** Ruhezeit vorgeben (URL `?ruhe=23:00-07:00`): Demos und Tests */
  quietHours?: QuietHours;
};

/**
 * Das Kiosk-Dashboard setzt sich aus Containern zusammen:
 *
 * - Laufzeit (`useKioskRuntime`): Frame-Schleife, Einstellungen, Telemetrie, Abendbogen
 * - Datenquellen (`useLiveData`): Spotify und alle Quellen des Song-Kontexts; in Demos `useDemoSong`
 * - Bühne (`StageArea`), Oberfläche (`HudArea`) bzw. Startbildschirm, System (`SystemLayer`) – jeder Bereich mit
 *   eigener Fehler- und Leistungsgrenze (`Feature`)
 */
export function Dashboard(props: Props) {
  const { demo, debug, mic } = props;
  const live = demo === undefined;
  const song = useSongContext((s) => s.song);
  const frozen = useSongContext((s) => s.frozen);
  // Mauszeiger: bei Bewegung sichtbar, nach kurzer Ruhe wieder weg
  const main = useIdleCursor<HTMLElement>();
  const unknownDemo = demo !== undefined && !fixtures[demo];

  useKioskRuntime(live);
  const status = useLiveData(demo);
  useDemoSong({
    demo,
    t: props.t,
    castIds: props.avatars,
    avatarStyle: props.avatarStyle,
    bpm: props.bpm,
    richtung: props.richtung,
    remix: props.remix,
    doubletime: props.doubletime,
  });
  // Mikrofon: im Live-Betrieb; in Demos nur mit ?mic=1 (Screenshots bleiben reproduzierbar)
  const micCtl = useMicAnalysis(live || !!mic);

  // Soundcheck: hört die Musik auf, lebt die leere Halle noch ein paar Minuten; beginnt sie, geht dort das Licht aus
  const spielt = live && !!song;
  useEffect(() => {
    if (!spielt) return;
    soundcheckStore.getState().musik();
    return () => soundcheckStore.getState().beginne(performance.now());
  }, [spielt]);

  // Bühne und Soundcheck auch ohne Musik schon holen: nach einer Veröffentlichung gäbe es ihre Dateien nicht mehr
  useEffect(() => {
    if (!live) return;
    let ab: (() => void)[] = [];
    const id = setTimeout(() => (ab = [Stage.vorladen(), Soundcheck.vorladen(), Gespraechsszene.vorladen()]), VORLADEN_NACH_MS);
    return () => {
      clearTimeout(id);
      ab.forEach((f) => f());
    };
  }, [live]);

  // Podcast oder Hörbuch; zum Ansehen mit ?gespraech=podcast|hoerbuch
  const gespraech = useStore(gespraechStore, (s) => s.jetzt);
  useEffect(() => {
    const d = gespraechDemo(window.location.search);
    if (!d) return;
    gespraechStore.setState({ jetzt: { folge: d.folge, laeuft: true, positionMs: d.t, am: 0, fest: true } });
    return () => gespraechStore.setState({ jetzt: null });
  }, []);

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
          <StageArea
            live={live}
            options={{
              quality: props.quality,
              dpr: props.dpr,
              ohne: props.ohne,
              theme: props.theme,
              weather: props.weather,
              daylight: props.daylight,
              evening: props.evening,
              handschrift: props.handschrift,
              stimmung: props.stimmung,
              stromausfall: props.stromausfall,
              kostuem: props.kostuem,
              gast: props.gast,
              publikumsbad: props.publikumsbad,
              akustik: props.akustik,
              canvasDemo: props.canvasDemo,
              canvasDemoOnStage: props.canvasDemoOnStage,
            }}
          />
          <SaallichtAus />
          <HudArea
            live={live}
            mic={live || mic ? micCtl : undefined}
            lyricsMode={props.lyricsMode}
            lyricsEffect={props.lyricsEffect}
            theme={props.theme}
            transition={props.transition}
          />
        </>
      ) : gespraech ? (
        <Feature name="gespraech">
          <GespraechBuehne g={gespraech} />
        </Feature>
      ) : (
        <Feature name="startbildschirm">
          <IdleScreen
            status={unknownDemo ? { kind: "idle" } : status}
            unknownDemo={unknownDemo ? demo : undefined}
            loginError={props.loginError}
          />
        </Feature>
      )}
      <SystemLayer live={live} spotify={status} quietHours={props.quietHours} debug={debug} />
    </main>
  );
}
