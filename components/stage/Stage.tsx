"use client";

import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { EffectComposer } from "@react-three/postprocessing";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSettings } from "@/lib/settings";
import { useSongContext } from "@/lib/song-context/store";
import { singersOf } from "@/lib/stage/name-calls";
import { micCheckOf } from "@/lib/stage/vorspann-show";
import { dressForKostuem } from "@/lib/stage/kostuem";
import { GAST_COLOR, gastFor } from "@/lib/stage/gastauftritt";
import { FAN_COLOR, FAN_NAME, fanFigure } from "@/lib/show/fan-geschichte";
import { crowdShare, jumpScale } from "@/lib/show/stimmung";
import type { LightFrame } from "@/lib/stage/typen";
import { PRESETS, stageBand, stepQuality, type Quality, type QualityPreset } from "@/lib/stage/quality";
import {
  adaptive,
  ceilingAfterDecline,
  fpsBounds,
  GRACE_MS,
  loadLevel,
  onDecline,
  onIncline,
  schedule,
  RESOLUTION_STEP,
  resolutionPercent,
  stageDpr,
} from "@/lib/stage/resolution";
import { useStore } from "zustand";
import { programmStore } from "@/lib/playlists/programm";
import { forcedVote, winnerTitle, zugabeVote } from "@/lib/show/zugabe-abstimmung";
import { SceneLights } from "./SceneLights";
import { Band } from "./Band";
import { hasBlinders } from "@/lib/stage/themes";
import { ErrorBoundary } from "../ErrorBoundary";
import { Avatar } from "./Avatar";
import { Director, FOG_NEAR } from "./Director";
import { MovingHeads } from "./Lights";
import { NOT_ON_SCREENS } from "./layout";
import { type DayPhase } from "@/lib/stage/daylight";
import { LiveScreens } from "./LiveScreens";
import { PhotoCapture } from "./PhotoCapture";
import { StilleMomente } from "./StilleMomente";
import { Weather } from "./Weather";
import { weatherFor, type BuehnenWetter } from "@/lib/stage/weather";
import { DEMO_TODAY } from "@/lib/song-context/fixtures";
import { todayLocal } from "@/lib/concerts/display";
import { ReadySignal } from "./ReadySignal";
import { PhotoWall } from "./PhotoWall";
import { chorusKeyword, forcedWallPattern, wallPattern } from "@/lib/stage/wall";
import { LogoWall } from "./LogoWall";
import { forcedLogo, wandLogo } from "@/lib/stage/logo";
import { bookletAt, bookletCredit } from "@/lib/stage/booklet";
import { himmelFlaeche, hatHimmelsbild } from "@/lib/stage/himmelsbild";
import { HimmelBild } from "./HimmelBild";
import { SongbildWall } from "./SongbildWall";
import { songbildAt } from "@/lib/stage/songbild";
import { StadionTafel } from "./StadionTafel";
import { finaleKey } from "@/lib/stage/abendfinale";
import { halbzeitKey } from "@/lib/stage/halbzeit";
import { mitKnall } from "@/lib/stage/effects";
import { eroeffnungsKey, eroeffnungsText } from "@/lib/stage/eroeffnung";
import { forcedGroesse, GROESSE, groesseFor } from "@/lib/stage/groesse";
import { PROFIL, profilEffects } from "@/lib/show/profil";
import { wallPhotoAt, wallPhotoCredit } from "@/lib/info/display";
import { displayUrl, wallPhotoWidth } from "@/lib/info/photos";
import { Fog, StageSet, TurntableMarks, WallFrame, wallScale } from "./StageSet";
import { GuestPhones } from "./GuestPhones";
import { Boxenwand } from "./venues/Boxenwand";
import { Lichtdecke } from "./venues/Lichtdecke";
import { Crowd, CrowdFlags, Fankurve, Geldregen, Rave } from "./crowd";
import { Effects } from "./effects";
import { initialFrame, type Frame } from "./types";
import { RenderStats } from "./RenderStats";
import { PostFx } from "./PostFx";
import { Tiefenschaerfe } from "./Tiefenschaerfe";
import { forcedSchaerfe } from "@/lib/stage/tiefenschaerfe";
import { pendingStamp, QualityGate } from "./QualityGate";
import { FpsMeter, hasWebGL, MixamoClips, screenWidth, ShaderBehalten, ShaderWarmup, useDayPhase } from "./scene-parts";
import { Backdrop, StageOverlays } from "./StageOverlays";
import { NeonSuits } from "./NeonSuits";
import { ChorMikros } from "./ChorMikros";
import { SaisonDeko } from "./SaisonDeko";
import { AlbumBanner, KuenstlerFahne } from "./KuenstlerDeko";
import { SAISON_LOOK, saisonFor } from "@/lib/stage/saison";
import { motiveFor } from "@/lib/stage/identitaet";
import { useStagePlan } from "./useStagePlan";
import { aufnahmeStore, zumAnschreiben } from "@/lib/video/aufnahme";
import { merkeVorlage } from "@/lib/video/store";
import { planMomente } from "@/lib/show/momente";
import { planuhr } from "@/lib/dance/planuhr";
import { stageInfo } from "@/lib/stage/stage-info";
import { ChorusSign } from "./ChorusSign";
import { CanvasWall, type WallCanvas } from "./CanvasWall";
import { planStaging, RUNWAY_THEMES } from "@/lib/stage/staging";
import type { EveningPhase } from "@/lib/show/evening";
import type { Handschrift } from "@/lib/dance/typen";
import { Runway } from "./Runway";
import { Hinterland } from "./Hinterland";
import { Smoke } from "./effects/Smoke";
import { Leuchten } from "./Leuchten";
import { LiftShaft } from "./LiftShaft";
import { Roadie } from "./Roadie";
import { Drones } from "./Drones";
import { FanCamArms } from "./FanCamArms";
import type { ThemeId } from "@/lib/show/auswahl";
import { Lasers } from "@/components/stage/Lasers";
import { Blinders } from "@/components/stage/Blinders";

/**
 * 3D-Bühne. Lädt nur die Avatare der aktuellen Besetzung.
 * Robust: ohne WebGL oder bei Fehlern in der Szene erscheint ein 2D-Hintergrund; nach einem
 * Verlust des Grafikkontexts (z. B. GPU-Reset auf dem Pi) wird die Szene neu aufgebaut.
 */

/** wird `ms` nach dem letzten Wechsel von `key` wahr */
function useSettled(key: string, ms: number) {
  const [settledKey, setSettledKey] = useState<string | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setSettledKey(key), ms);
    return () => clearTimeout(id);
  }, [key, ms]);
  return settledKey === key;
}

/** Bühnen mit Wasserbällen im Refrain (Open Air und große Hallen) */
const BALL_THEMES: readonly string[] = ["festival", "strand", "stadion", "club"];

export function Stage({
  forceQuality,
  forceDpr,
  forceOhne,
  forceTheme,
  forceWeather,
  forceDaylight,
  wallCanvas,
  forceEvening,
  forceHandschrift,
  forceStimmung,
  forceStromausfall,
  forceKostuem,
  forceGast,
  forcePublikumsbad,
  forceAkustik,
}: {
  forceQuality?: Quality;
  forceDpr?: number;
  forceOhne?: Partial<QualityPreset>;
  forceTheme?: ThemeId;
  forceWeather?: BuehnenWetter | "aus";
  forceDaylight?: DayPhase;
  /** Spotify Canvas auf der LED-Wand (statt Wandfoto und Logo) */
  wallCanvas?: WallCanvas | null;
  /** Abendphase vorgeben (Demos: ?abend=zugabe) */
  forceEvening?: EveningPhase;
  /** Handschrift für Kamera und Licht vorgeben (Demos: ?handschrift=wild) */
  forceHandschrift?: Handschrift;
  /** Stimmungspegel des Publikums vorgeben (Demos: ?stimmung=0.2) */
  forceStimmung?: number;
  /** Stromausfall erzwingen (Demos: ?stromausfall=1) */
  forceStromausfall?: boolean;
  /** Kostümwechsel erzwingen (Demos: ?kostuem=1) */
  forceKostuem?: boolean;
  /** Gastauftritt erzwingen (Demos: ?gast=1) */
  forceGast?: boolean;
  /** Sänger im Publikum erzwingen (Demos: ?publikumsbad=1) */
  forcePublikumsbad?: boolean;
  /** Akustik-Moment erzwingen (Demos: ?akustik=1) */
  forceAkustik?: boolean;
}) {
  const song = useSongContext((s) => s.song);
  const [webgl] = useState(() => (typeof document === "undefined" ? true : hasWebGL()));
  const [generation, setGeneration] = useState(0);

  if (!webgl) return <Backdrop song={song} />;
  return (
    // Die Szene (und ihr Grafikkontext) bleibt über Songwechsel bestehen – neu aufgebaut wird nur nach einem Verlust des
    // Grafikkontexts. Ein Fehler in der Szene gilt bis zum nächsten Song (dann neuer Versuch).
    <ErrorBoundary key={generation} resetKey={song?.trackKey} fallback={<Backdrop song={song} />} label="3D-Bühne">
      <Scene
        forceQuality={forceQuality}
        forceDpr={forceDpr}
        forceOhne={forceOhne}
        forceTheme={forceTheme}
        forceWeather={forceWeather}
        forceDaylight={forceDaylight}
        wallCanvas={wallCanvas}
        forceEvening={forceEvening}
        forceHandschrift={forceHandschrift}
        forceStimmung={forceStimmung}
        forceStromausfall={forceStromausfall}
        forceKostuem={forceKostuem}
        forceGast={forceGast}
        forcePublikumsbad={forcePublikumsbad}
        forceAkustik={forceAkustik}
        onContextLost={() => setTimeout(() => setGeneration((g) => g + 1), 1500)}
      />
    </ErrorBoundary>
  );
}

function Scene({
  forceQuality,
  forceDpr,
  forceOhne,
  forceTheme,
  forceWeather,
  forceDaylight,
  wallCanvas,
  forceEvening,
  forceHandschrift,
  forceStimmung,
  forceStromausfall,
  forceKostuem,
  forceGast,
  forcePublikumsbad,
  forceAkustik,
  onContextLost,
}: {
  forceQuality?: Quality;
  /** feste Pixeldichte (Hardware-Test, ?dpr=) */
  forceDpr?: number;
  /** Abweichung von der Stufe (Diagnose im Hardware-Test); muss über das Rendern hinweg dasselbe Objekt sein */
  forceOhne?: Partial<QualityPreset>;
  forceTheme?: ThemeId;
  forceWeather?: BuehnenWetter | "aus";
  forceDaylight?: DayPhase;
  wallCanvas?: WallCanvas | null;
  forceEvening?: EveningPhase;
  forceHandschrift?: Handschrift;
  forceStimmung?: number;
  forceStromausfall?: boolean;
  forceKostuem?: boolean;
  forceGast?: boolean;
  forcePublikumsbad?: boolean;
  forceAkustik?: boolean;
  onContextLost: () => void;
}) {
  const plan = useStagePlan(
    forceTheme,
    forceEvening,
    forceHandschrift,
    forceStimmung,
    forceStromausfall,
    forceKostuem,
    forceGast,
    forcePublikumsbad,
  );
  const { raw, theme, song, phase, stimmung, band, signs, mixamoIds, frozen, dark, profil } = plan;
  // Wetter auf Freiluftbühnen (Regen, Schnee) – Demos rechnen mit festem Datum
  const wetterAn = useSettings((s) => s.echtesWetter);
  // echtes Wetter am Heimatort (live); solange es lädt, bleibt es trocken
  const echt =
    !raw || frozen || !wetterAn ? undefined : (raw.wetter ?? (raw.status?.wetter?.state === "loading" ? null : undefined));
  const wetter =
    forceWeather === "aus"
      ? null
      : (forceWeather ?? (raw && theme ? weatherFor(raw, theme.id, frozen ? DEMO_TODAY : todayLocal(), echt) : null));
  const weather = wetter?.art ?? null;
  const wetterArt = wetter?.art;
  const wetterMenge = wetter?.menge;
  // Saison (Weihnachten, Silvester, Karneval, Sommer) und feste Motive des Künstlers – Demos nur mit ?saison= / ?motive=
  const saison = raw && theme ? saisonFor(raw, theme.id, todayLocal()) : null;
  const motive = useMemo(() => (raw ? motiveFor(raw) : null), [raw]);
  // Tageszeit der Freiluftbühnen: URL > echte Uhrzeit (minütlich); Demos/Screenshots: gestalteter Himmel
  const clockPhase = useDayPhase(!frozen && !forceDaylight);
  const daylight = forceDaylight ?? (frozen ? undefined : clockPhase);
  // Lichttemperatur nach Tageszeit: nur im Live-Betrieb mit echter Uhr (Demos und Screenshots bleiben unverändert)
  const daytimeLight = useSettings((s) => s.daytime) && !frozen && !forceDaylight;
  // Bühnenbau und große Auftritte (Laufsteg, Hubpodest, Spannungsaufbau, Drohnen) – hängen an Bühne, Abend, Tageszeit
  // ruhiger Song: auch eine Rock-Ballade darf auf die B-Bühne (der Gitarrist kommt mit)
  const ruhig = raw?.music.mood === "ruhig";
  // erster Song eines Abends in einer Musikrichtung: sein Name auf der Rückwand (lib/stage/eroeffnung.ts)
  const abendKey = useStore(programmStore, (s) => eroeffnungsKey(s, plan.choreo?.trackKey));
  // … und zum letzten noch einmal (lib/stage/abendfinale.ts)
  const schlussKey = useStore(programmStore, (s) => finaleKey(s, plan.choreo?.trackKey));
  // … und zur Halbzeit der Stand (lib/stage/halbzeit.ts)
  const mitteKey = useStore(programmStore, (s) => halbzeitKey(s, plan.choreo?.trackKey));
  const staging = useMemo(
    () =>
      plan.choreo && theme
        ? planStaging(plan.choreo, theme, phase, daylight, {
            akustik: forceAkustik,
            ruhig,
            abend: abendKey,
            finale: schlussKey,
            halbzeit: mitteKey,
          })
        : undefined,
    [plan.choreo, theme, phase, daylight, forceAkustik, ruhig, abendKey, schlussKey, mitteKey],
  );
  const choreo = useMemo(() => (plan.choreo && staging ? { ...plan.choreo, staging } : plan.choreo), [plan.choreo, staging]);
  const cues = useMemo(
    () => mitKnall(plan.cues, choreo, theme && { effects: profilEffects(plan.profil, theme.effects) }),
    [plan.cues, plan.profil, choreo, theme],
  );
  // Highlight-Zeitlinie: welche besonderen Momente dieser Song hat (lib/show/momente.ts)
  useEffect(() => {
    stageInfo.getState().setMomente(choreo ? { trackKey: choreo.trackKey, plan: planMomente(choreo) } : null);
    return () => stageInfo.getState().setMomente(null);
  }, [choreo]);
  useEffect(() => {
    const { eroeffnung, finale, halbzeit } = choreo?.staging ?? {};
    stageInfo
      .getState()
      .setAbend(
        choreo && (eroeffnung || finale || halbzeit) ? { trackKey: choreo.trackKey, eroeffnung, finale, halbzeit } : null,
      );
    return () => stageInfo.getState().setAbend(null);
  }, [choreo]);
  const shown = useMemo(() => (plan.shown && staging ? { ...plan.shown, staging } : plan.shown), [plan.shown, staging]);
  // Name des Leads: schreiben die Laser zum Schlussakkord auf die Rückwand
  // Kostümwechsel (lib/stage/kostuem.ts): ab der Mitte des Dunkels tragen Lead, Crew und Band den neuen Look – die
  // Figuren werden dafür einmal neu eingekleidet (im Dunkeln sieht man das nicht)
  const kostuem = choreo?.kostuem;
  const swapped = useSongContext((s) => !!kostuem && s.positionMs - planuhr.weg >= kostuem.swapMs);
  const dressed = useMemo(
    () => (song && swapped && kostuem ? { ...song, cast: dressForKostuem(song.cast, kostuem.outfit) } : song),
    [song, swapped, kostuem],
  );
  // Gastauftritt (lib/stage/gastauftritt.ts): wer kommt (aus den ähnlichen Künstlern) und als welche Figur
  const gastPlan = choreo?.gast;
  const guest = useMemo(() => {
    if (!song || !gastPlan || !choreo) return null;
    const taken = new Set([...song.cast.map((c) => c.avatarId), ...(band?.members.map((m) => m.avatarId) ?? [])]);
    const who = gastFor(song, taken);
    return {
      ...who,
      leadId: choreo.order[0]!,
    };
  }, [song, gastPlan, choreo, band]);
  // Fan aus der Geschichte im Publikum (lib/show/fan-geschichte.ts): zur Zugabe auf der Bühne, als Figur in Alltagskleidung
  const fanPlan = choreo?.fan?.buehne;
  const fanGuest = useMemo(() => {
    if (!song || !fanPlan || !choreo) return null;
    const taken = new Set([...song.cast.map((c) => c.avatarId), ...(band?.members.map((m) => m.avatarId) ?? [])]);
    return { avatarId: fanFigure(song.trackKey, taken), leadId: choreo.order[0]! };
  }, [song, fanPlan, choreo, band]);
  const name = staging?.eroeffnung ?? staging?.finale;
  const abend = name && eroeffnungsText(name);
  const leadName = useMemo(() => (song ? (singersOf(song)[0]?.name ?? "") : ""), [song]);
  const frame = useRef<Frame>(initialFrame);
  const lights = useRef<LightFrame | null>(null);
  const wandDeckung = useRef(0);
  const strobe = useRef<HTMLDivElement>(null);
  const blackout = useRef<HTMLDivElement>(null);
  const neon = useRef<HTMLCanvasElement>(null);
  const countdown = useRef<HTMLDivElement>(null);
  const glare = useRef<HTMLDivElement>(null);

  // Qualität: fest (Einstellung/URL) oder automatisch nach Bildrate; Demos fest „mittel“ (reproduzierbar)
  // Wandfoto wechselt mit jedem Abschnitt (Selektor liefert nur die URL → kein Rerender pro Frame)
  const artistPhoto = useSongContext((s) => (s.song ? (wallPhotoAt(s.song, s.positionMs - planuhr.weg)?.url ?? null) : null));
  const artistCredit = useSongContext((s) => (s.song ? wallPhotoCredit(s.song, s.positionMs - planuhr.weg) : null));
  // in ruhigen Teilen im Wechsel mit dem Logo: Fotos aus dem Booklet (lib/stage/booklet.ts)
  const bookletJetzt = useSongContext((s) => (s.song ? (bookletAt(s.song, s.positionMs - planuhr.weg)?.bild ?? null) : null));
  // kommt ein Bild nicht an (das Archiv ist manchmal langsam), stehen dort wie sonst Künstlerfoto und Logo
  const [ausgefallen, setAusgefallen] = useState<ReadonlySet<string>>(() => new Set());
  const booklet = bookletJetzt && !ausgefallen.has(bookletJetzt.url) ? bookletJetzt : null;
  const bookletNext = useSongContext((s) =>
    s.song ? (bookletAt(s.song, s.positionMs - planuhr.weg)?.danach.url ?? null) : null,
  );
  // Bild zum Songthema – ein Booklet-Foto geht vor
  const songbild = useSongContext((s) => !!s.song && !!songbildAt(s.song, s.positionMs - planuhr.weg)) && !booklet;
  const photoUrl = booklet?.url ?? artistPhoto;
  const photoCredit = booklet ? bookletCredit(booklet, song?.album.name) : songbild ? null : artistCredit;
  const chosen = useSettings((s) => s.quality);
  // Anpassung an die Bildrate (bleibt über Songwechsel erhalten): erst Auflösung, dann – bei „auto“ – die Qualität
  // Zugabe-Abstimmung: Titel des Siegers für die Laser-Schrift (Demo: ?abstimmung=sieger)
  const liveWinner = useStore(zugabeVote, (s) => winnerTitle(s.vote));
  const demoWinner = useMemo(() => winnerTitle(forcedVote()), []);
  const winner = demoWinner || liveWinner;
  const autoQuality = useStore(adaptive, (s) => s.quality);
  const factor = useStore(adaptive, (s) => s.factor);
  const quality: Quality = forceQuality ?? (frozen ? "mittel" : chosen === "auto" ? autoQuality : chosen);
  const preset = useMemo(() => ({ ...PRESETS[quality], ...forceOhne }), [quality, forceOhne]);
  // Band nur, soweit die Stufe Figuren übrig hat (Besetzung zuerst)
  const stagedBand = stageBand(band, song?.cast.length ?? 0, preset);
  // feste Vorgabe per URL (Tests, Demos) oder stehende Szene: volle Auflösung, keine Anpassung (reproduzierbar)
  const adapt = !frozen && !forceQuality;
  const auto = adapt && chosen === "auto";
  const dpr =
    forceDpr ?? (adapt && typeof window !== "undefined" ? stageDpr(preset.dpr, window.devicePixelRatio, factor) : preset.dpr);
  // wie sehr gespart werden muss (Spiegelung, Live-Bildschirme, Lichtkegel, Rauch)
  const load = loadLevel(factor, adapt);
  const takt = useStore(aufnahmeStore, (s) => s.takt);
  // Song für die Schriften auf der Bühne: im Kurzvideo ohne Text (lib/video/aufnahme.ts)
  const schrift = useMemo(() => song && { ...song, lyrics: zumAnschreiben(song.lyrics) }, [song]);
  // Vorlage fürs Kurzvideo in der Pause (lib/video): nur echte Auftritte
  const liveSong = raw && !frozen && !raw.trackKey.startsWith("demo-") ? raw : null;
  const themeId = theme?.id;
  useEffect(() => {
    if (!liveSong || !choreo || !themeId || choreo.trackKey !== liveSong.trackKey) return;
    merkeVorlage({
      song: liveSong,
      choreo,
      cues,
      signs,
      theme: themeId,
      phase,
      stimmung,
      wetter: wetterArt && wetterMenge ? { art: wetterArt, menge: wetterMenge } : "aus",
      tageszeit: daylight,
      qualitaet: quality,
      bpm: Math.round(choreo.bpm),
    });
  }, [liveSong, choreo, cues, signs, themeId, phase, stimmung, wetterArt, wetterMenge, daylight, quality]);
  // Schonfrist nach Laden und Songwechsel: Bildrate erst danach bewerten
  const settled = useSettled(song?.trackKey ?? "", GRACE_MS);
  // Kantenglättung des Browsers: mit Bloom zeichnet die Bühne in einen Zwischenpuffer – dort greift sie nicht, kostet
  // aber Speicher und Bandbreite. Beim Anlegen des Grafikkontexts festgelegt (später nicht mehr änderbar).
  const [antialias] = useState(() => !preset.bloom);

  useEffect(() => () => document.body.removeAttribute("data-stage-ready"), []);

  const photoSrc = (url: string) => displayUrl(url, wallPhotoWidth(quality, screenWidth()));
  // das nächste Booklet-Foto schon in den Browser-Speicher holen: das Archiv antwortet erst nach ein, zwei Sekunden
  const bookletNextSrc = bookletNext && photoSrc(bookletNext);
  useEffect(() => {
    if (bookletNextSrc) new Image().src = bookletNextSrc;
  }, [bookletNextSrc]);

  if (!song || !choreo || !theme) return null;
  // bei schlechter Stimmung lichten sich die Reihen (lib/show/stimmung.ts)
  // Größe nach Hörerzahl des Leads (lib/stage/groesse.ts): Club, Halle oder Stadion – ohne Zahl wie bisher
  // … das Show-Profil kann sie festlegen (Club, Wohnzimmer klein, Festival Stadion)
  const groesse = forcedGroesse() ?? PROFIL[profil].groesse ?? groesseFor(song.info?.reach);
  const venue = groesse ? GROESSE[groesse] : { share: 1, depth: 1 };
  const crowdCount = Math.round(preset.crowd * theme.crowd * crowdShare(stimmung) * venue.share);
  const runway = RUNWAY_THEMES.includes(theme.id);
  const logo = wandLogo(song, forcedLogo());
  const logoId = !logo ? undefined : "url" in logo ? displayUrl(logo.url, 640) : `schriftzug:${logo.stil}:${logo.name}`;
  const wallProps = { dark: song.album.palette.dark, accent: song.album.palette.accent, lightsRef: lights };
  // Canvas nur auf Bühnen mit LED-Wand; dann ohne Wandfoto und Logo
  const onWall = theme.wall === "led" && wallCanvas ? wallCanvas : null;
  // Bilder zum Songthema: auf der LED-Wand, Gewitter und Feuerwerk auf Freiluftbühnen auch am Himmel (lib/stage/himmelsbild.ts)
  const himmel = himmelFlaeche(theme.id, daylight);
  const flaeche = { wand: theme.wall === "led" && !onWall, himmel };

  return (
    <div
      className="absolute inset-0"
      data-quality={quality}
      data-resolution={adapt ? resolutionPercent(factor) : 100}
      data-load={load}
      data-theme={theme.id}
      data-nahtlos={choreo.uebergabe?.raus}
      data-einsatz={choreo.uebergabe?.rein ? Math.round(choreo.uebergabe.rein.einsatzMs) : undefined}
      data-groesse={groesse ?? undefined}
      data-outfits={(dressed ?? song).cast.map((c) => c.outfit ?? "original").join(",")}
      data-cast={song.cast.map((c) => c.avatarId).join(",")}
      data-weather={weather ?? "kein"}
      data-saison={saison ?? undefined}
      data-daylight={daylight ?? "gestaltet"}
      data-evening={phase}
      data-abend={abend}
      data-halbzeit={staging?.halbzeit ? `${staging.halbzeit.nr}/${staging.halbzeit.von}` : undefined}
      data-abendfinale={staging?.finale ? "1" : undefined}
      data-wall-logo={theme.wall === "led" ? logoId : undefined}
      data-wall={theme.wall === "led" ? (forcedWallPattern() ?? wallPattern(song)) : undefined}
      data-wall-word={theme.wall === "led" ? (chorusKeyword(song.lyrics) ?? undefined) : undefined}
      data-wall-canvas={onWall ? onWall.kind : undefined}
    >
      <Canvas
        data-testid="stage"
        dpr={dpr}
        frameloop={takt ? "never" : frozen ? "demand" : "always"}
        camera={{ position: [0, 2.2, 10.2], fov: 24 }}
        gl={{ antialias, powerPreference: "high-performance" }}
        onCreated={({ gl, camera }) => {
          // Hauptkamera sieht auch die Feinheiten, die die Live-Bildschirme auslassen
          camera.layers.enable(NOT_ON_SCREENS);
          // Shader-Fehlerprüfung zwingt den Browser, jeden neuen Shader sofort und blockierend zu übersetzen (der Hänger
          // beim Songwechsel) – nur beim Entwickeln und in Demos/Tests, nicht am Kiosk
          gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production" || location.search.includes("demo=");
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            onContextLost();
          });
        }}
      >
        <ShaderBehalten />
        <color attach="background" args={[dark]} />
        <fog attach="fog" args={[dark, FOG_NEAR, theme.fogFar]} />
        <SceneLights lightsRef={lights} ground={dark} />
        {adapt && settled && (
          <PerformanceMonitor
            // je Song frisch messen (nach der Schonfrist)
            key={song.trackKey}
            factor={adaptive.getState().factor}
            step={RESOLUTION_STEP}
            bounds={fpsBounds}
            // Qualitätswechsel wird nur beschlossen – vollzogen an der nächsten Abschnittsgrenze (QualityGate)
            onDecline={(api) => {
              const next = onDecline(api.factor, auto, quality);
              if (next.quality) {
                api.factor = next.factor;
                const { climbed, ceiling, pending } = adaptive.getState();
                adaptive.setState({
                  pending: schedule(pending, {
                    quality: stepQuality(quality, -1),
                    dir: "runter",
                    // selbst angehoben und zu langsam: in dieser Sitzung nicht wieder hinauf
                    ceiling: ceilingAfterDecline(quality, climbed, ceiling),
                    climbed: null,
                    ...pendingStamp(choreo, song.trackKey),
                  }),
                });
              }
              adaptive.setState({ factor: api.factor });
            }}
            onIncline={(api) => {
              const { factor: was, ceiling, pending } = adaptive.getState();
              const next = onIncline(api.factor, auto, quality, was >= 1, ceiling);
              if (next.quality) {
                const higher = stepQuality(quality, 1);
                adaptive.setState({
                  pending: schedule(pending, {
                    quality: higher,
                    dir: "hinauf",
                    ceiling,
                    climbed: higher,
                    ...pendingStamp(choreo, song.trackKey),
                  }),
                });
              }
              adaptive.setState({ factor: api.factor });
            }}
            flipflops={20}
          />
        )}
        {adapt && <QualityGate choreo={choreo} trackKey={song.trackKey} />}
        {!frozen && <FpsMeter quality={quality} resolution={adapt ? resolutionPercent(factor) : 100} />}
        <StageSet
          preset={preset}
          reflectorResolution={load > 0 ? 256 : 512}
          dark={dark}
          accent={song.album.palette.accent}
          theme={theme}
          beatMs={choreo.beatMs}
          lightsRef={lights}
          daylight={daylight}
          choreo={choreo}
          frameRef={frame}
          wandDeckung={wandDeckung}
        />
        {hatHimmelsbild(song, himmel) && <HimmelBild accent={song.album.palette.accent} lightsRef={lights} />}
        <TurntableMarks frameRef={frame} color={song.album.palette.accent} />
        {runway && <Runway dark={dark} accent={song.album.palette.accent} frameRef={frame} lightsRef={lights} />}
        {/* Mischpult-Turm und hintere Reihen; der Director führt die Kamera über den Turm (foh) */}
        {runway && quality !== "niedrig" && <Hinterland dark={dark} accent={song.album.palette.accent} lightsRef={lights} />}
        {choreo.staging?.lift && <LiftShaft choreo={choreo} frameRef={frame} color={song.album.palette.accent} />}
        {micCheckOf(choreo) && <Roadie choreo={choreo} frameRef={frame} />}
        {choreo.chor && <ChorMikros count={choreo.chor.ids.length} frameRef={frame} />}
        {choreo.staging?.drones && (
          <Drones
            choreo={choreo}
            frameRef={frame}
            word={chorusKeyword(zumAnschreiben(song.lyrics)) ?? song.artists[0]?.name ?? "Live"}
            colors={[song.album.palette.accent, song.album.palette.dominant]}
            scale={preset.particles}
          />
        )}
        {crowdCount > 0 && <FanCamArms choreo={choreo} frameRef={frame} dark={dark} accent={song.album.palette.accent} />}
        {crowdCount > 0 && (
          <Crowd
            key={`publikum-${theme.id}`}
            count={crowdCount}
            depth={venue.depth}
            jumpScale={jumpScale(stimmung)}
            choreo={shown ?? choreo}
            theme={theme}
            dark={dark}
            accent={song.album.palette.accent}
            frameRef={frame}
            lightsRef={lights}
            signs={quality !== "niedrig" ? signs : undefined}
            runway={runway}
            balls={BALL_THEMES.includes(theme.id)}
            regen={wetter?.art === "regen" ? wetter.menge : 0}
            bild={flaeche}
            laserSpot={!!theme.lasers && preset.lasers > 0}
            micPair={
              !!stagedBand?.members.some((m) => m.role === "gitarre") && !!stagedBand?.members.some((m) => m.role === "bass")
            }
          />
        )}
        {crowdCount > 0 && <GuestPhones choreo={choreo} frameRef={frame} accent={song.album.palette.accent} />}
        {crowdCount > 0 && (shown ?? choreo).fankurve && (
          <Fankurve
            choreo={shown ?? choreo}
            colors={[song.album.palette.accent, song.album.palette.dominant]}
            frameRef={frame}
            lightsRef={lights}
            depth={venue.depth}
            menge={preset.particles}
          />
        )}
        {crowdCount > 0 && (shown ?? choreo).geldregen && (
          <Geldregen choreo={shown ?? choreo} frameRef={frame} lightsRef={lights} menge={preset.particles} />
        )}
        {(shown ?? choreo).rave && (
          <Rave
            choreo={shown ?? choreo}
            farbe={song.album.palette.accent}
            farbe2={song.album.palette.dominant}
            frameRef={frame}
            depth={venue.depth}
          />
        )}
        {theme.id === "lagerhalle" && ((shown ?? choreo).rave || (shown ?? choreo).crowdStyle === "techno") && (
          <Lichtdecke
            choreo={shown ?? choreo}
            farbe={song.album.palette.accent}
            frameRef={frame}
            lightsRef={lights}
            depth={venue.depth}
          />
        )}
        {choreo.boxenwand && (
          <Boxenwand choreo={choreo} farbe={theme.colors.accent} frameRef={frame} lightsRef={lights} menge={preset.particles} />
        )}
        {crowdCount > 0 && theme.id === "festival" && !(shown ?? choreo).fankurve && (
          <CrowdFlags
            colors={[song.album.palette.accent, song.album.palette.dominant]}
            frameRef={frame}
            lightsRef={lights}
            depth={venue.depth}
          />
        )}
        <MovingHeads
          key={`h${preset.heads}${preset.realLights}`}
          count={preset.heads}
          realLights={preset.realLights}
          dust={preset.fog && load < 2}
          lean={load === 2}
          flares={preset.bloom}
          lightsRef={lights}
        />
        {hasBlinders(theme) && <Blinders lightsRef={lights} frontLight={preset.blinderLight} />}
        {theme.lasers && (
          <Lasers
            key={`l${preset.lasers}`}
            count={preset.lasers}
            lightsRef={lights}
            title={song.track.title}
            lead={leadName}
            guest={guest?.name}
            winner={winner}
            abend={abend ?? staging?.halbzeit?.zeilen[0]}
            stand={staging?.halbzeit?.wand === false ? staging.halbzeit.zeilen[1] : undefined}
          />
        )}
        {preset.fog && <Fog lightsRef={lights} color={song.album.palette.accent} />}
        {preset.rauch.ground + preset.rauch.burst > 0 && (
          <Smoke
            choreo={choreo}
            frameRef={frame}
            lightsRef={lights}
            // am Anschlag: halber Rauch (die großen, halbdurchsichtigen Flächen kosten auf schwacher Grafik am meisten)
            ground={load === 2 ? Math.round(preset.rauch.ground / 2) : preset.rauch.ground}
            burst={load === 2 ? Math.round(preset.rauch.burst / 2) : preset.rauch.burst}
          />
        )}
        <Director
          song={song}
          choreo={choreo}
          frameRef={frame}
          lightsRef={lights}
          heads={preset.heads}
          strobeRef={strobe}
          blackoutRef={blackout}
          countdownRef={countdown}
          glareRef={hasBlinders(theme) ? glare : undefined}
          theme={theme}
          band={stagedBand}
          foh={runway && quality !== "niedrig"}
          daytime={daytimeLight ? clockPhase : undefined}
          cues={cues}
          bild={flaeche}
        />
        {choreo.leuchtanzug && <NeonSuits choreo={choreo} frameRef={frame} canvasRef={neon} />}
        {saison && quality !== "niedrig" && <SaisonDeko saison={saison} theme={theme} frameRef={frame} lightsRef={lights} />}
        {motive?.fahne && quality !== "niedrig" && <KuenstlerFahne motive={motive} frameRef={frame} lightsRef={lights} />}
        {wetter && <Weather kind={wetter.art} frameRef={frame} lightsRef={lights} scale={preset.particles * wetter.menge} />}
        <StilleMomente choreo={choreo} frameRef={frame} scale={preset.particles} />
        <Effects
          key={`effekte-${theme.id}`}
          cues={cues}
          choreo={choreo}
          theme={theme}
          palette={song.album.palette}
          frameRef={frame}
          lightsRef={lights}
          scale={preset.particles}
          konfetti={saison ? SAISON_LOOK[saison].konfetti : undefined}
        />
        <ChorusSign
          song={schrift ?? song}
          accent={song.album.palette.accent}
          rufe={choreo?.rufe}
          wandplan={theme.wall === "led" ? choreo : null}
        />
        <Suspense fallback={null}>
          {theme.wall === "led" && (
            <WallFrame scale={wallScale(theme)}>
              {onWall && (
                <ErrorBoundary key={onWall.url} fallback={null} label="Canvas">
                  <CanvasWall canvas={onWall} lightsRef={lights} />
                </ErrorBoundary>
              )}
              {photoUrl && !onWall && (
                <ErrorBoundary
                  key={photoUrl}
                  fallback={null}
                  label="Wandfoto"
                  onError={booklet ? () => setAusgefallen((a) => new Set(a).add(booklet.url)) : undefined}
                >
                  {booklet ? (
                    // eigene Grenze: ein Bild, das noch lädt, blendet Live-Bildschirme und Logo nicht aus
                    <Suspense fallback={null}>
                      <PhotoWall url={photoSrc(photoUrl)} ausschnitt={booklet.ausschnitt} {...wallProps} />
                    </Suspense>
                  ) : (
                    <PhotoWall key={photoUrl} url={photoSrc(photoUrl)} {...wallProps} belegt={songbild} />
                  )}
                </ErrorBoundary>
              )}
              {!onWall && !booklet && <SongbildWall {...wallProps} deckungRef={wandDeckung} />}
              {logo && !onWall && (
                <ErrorBoundary key={logoId} fallback={null} label="Logo">
                  <LogoWall
                    logo={logo}
                    choreo={choreo}
                    song={song}
                    accent={song.album.palette.accent}
                    lightsRef={lights}
                    belegt={!!booklet || songbild}
                  />
                </ErrorBoundary>
              )}
              <StadionTafel choreo={choreo} song={schrift ?? song} accent={song.album.palette.accent} />
              {preset.liveScreens && (
                <LiveScreens
                  choreo={choreo}
                  frameRef={frame}
                  lightsRef={lights}
                  accent={song.album.palette.accent}
                  width={preset.liveScreens.width}
                  every={preset.liveScreens.every * (load + 1)}
                />
              )}
            </WallFrame>
          )}
          {motive && quality !== "niedrig" && song.album.coverUrl && (
            <ErrorBoundary key={`banner-${song.album.coverUrl}`} fallback={null} label="Album-Banner">
              {/* eigene Grenze: ein langsames Cover hält die Figuren nicht auf */}
              <Suspense fallback={null}>
                <AlbumBanner
                  coverUrl={song.album.coverUrl}
                  name={song.artists[0]?.name ?? ""}
                  album={song.album.name}
                  dark={song.album.palette.dark}
                  accent={song.album.palette.accent}
                  trackKey={song.trackKey}
                  theme={theme}
                  frameRef={frame}
                  lightsRef={lights}
                />
              </Suspense>
            </ErrorBoundary>
          )}
          {(dressed ?? song).cast.map((c) => (
            <Avatar key={c.avatarId} member={c} song={dressed ?? song} choreo={choreo} frameRef={frame} feet={preset.footLock} />
          ))}
          {guest && (
            <Avatar
              key={`gast-${guest.avatarId}`}
              member={{ avatarId: guest.avatarId, role: "backup", position: 0, trim: GAST_COLOR }}
              song={dressed ?? song}
              choreo={choreo}
              frameRef={frame}
              guest={{ leadId: guest.leadId, name: guest.name, color: GAST_COLOR }}
            />
          )}
          {fanGuest && (
            <Avatar
              key={`fan-${fanGuest.avatarId}`}
              member={{ avatarId: fanGuest.avatarId, role: "backup", position: 0, trim: FAN_COLOR }}
              song={dressed ?? song}
              choreo={choreo}
              frameRef={frame}
              guest={{ leadId: fanGuest.leadId, name: FAN_NAME, color: FAN_COLOR, fan: true }}
            />
          )}
          {stagedBand && (
            <Band band={stagedBand} song={dressed ?? song} choreo={choreo} frameRef={frame} accent={song.album.palette.accent} />
          )}
          <MixamoClips ids={mixamoIds} />
          {/* je Song neu: fertig erst, wenn die Figuren des neuen Songs geladen sind */}
          <ReadySignal key={song.trackKey} />
          <RenderStats />
          {/* alle Shader vorab übersetzen – auch die der noch unsichtbaren Effekte (sonst ruckelt es beim ersten Einsatz) */}
          {!frozen && (
            <ShaderWarmup
              token={`${song.trackKey}|${theme.id}|${quality}|${weather ?? ""}|${saison ?? ""}|${motive ? 1 : 0}`}
              // ohne Bloom aufs Bild; mit Bloom (und für die Live-Bildschirme) in einen Zwischenpuffer
              screen={!preset.bloom}
              buffer={preset.bloom || !!preset.liveScreens}
              blinder={preset.blinderLight}
            />
          )}
        </Suspense>
        {/* Erinnerungsfoto: liest das fertige Bild (nach Bloom) */}
        <PhotoCapture bloom={preset.bloom} />
        {preset.bloom && (
          <EffectComposer multisampling={0}>
            {(forcedSchaerfe() ?? preset.tiefenschaerfe) && <Tiefenschaerfe frameRef={frame} aus={load === 2} />}
            <Leuchten />
            <PostFx />
          </EffectComposer>
        )}
      </Canvas>
      <StageOverlays
        refs={{ strobe, glare, blackout, countdown, ...(choreo.leuchtanzug && { neon }) }}
        accent={song.album.palette.accent}
        photoCredit={theme.wall === "led" && photoUrl && !onWall ? photoCredit : null}
        choreo={choreo}
        song={song}
      />
    </div>
  );
}
