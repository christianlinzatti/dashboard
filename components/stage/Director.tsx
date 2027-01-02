"use client";

import { istChibi } from "@/lib/stage/kopf";
import { PROFIL } from "@/lib/show/profil";
import { currentProfil } from "@/lib/show/use-profil";
import { DUELL_AT, duellAt, hearDuell } from "@/lib/stage/duell";
import { hoereKarussell, szeneAt } from "@/lib/stage/dj-modus";
import { gruppenTurn } from "@/lib/stage/gruppen";
import { scheinOf, withBengalo } from "@/lib/stage/fankurve";
import { withRave } from "@/lib/stage/rave";
import { boxenRuckAt } from "@/lib/stage/boxenwand";
import { rotateOnStage } from "@/lib/dance/formations";
import { withBild } from "@/lib/stage/bild-licht";
import type { Bildflaeche } from "@/lib/stage/himmelsbild";
import { mixHex } from "@/lib/stage/time-of-day";
import { crewBildAt, einlagen } from "@/lib/stage/bild-crew";
import { anlaesse } from "@/lib/stage/bild-publikum";
import { eigenheitAt } from "@/lib/dance/eigenheiten";
import { cypherMitteAt } from "@/lib/stage/cypher";
import { imPlan, planuhr } from "@/lib/dance/planuhr";
import { taktuhr } from "@/lib/dance/taktuhr";
import { hoereTanz } from "@/lib/stage/gruppentanz";
import { gruppentanzBlick, gruppentanzOf, gruppentanzPlaetze } from "@/lib/stage/gruppentaenze";
import { useGruppentanz } from "./useGruppentanz";
import { mitGesten } from "@/lib/stage/rollen";
import { laserSchriftAt, wandBelegt } from "@/lib/stage/laser-schrift";
import { forcedVote, zugabeVote } from "@/lib/show/zugabe-abstimmung";
import { forcedLichtStil } from "@/lib/stage/licht-stil";
import { forcedNachspiel, nachspiel, replayAt, nachspielAt } from "@/lib/stage/nachspiel";
import { duetAt, duetPlacement, duetPlan, duetPositions, duetTurn } from "@/lib/dance/duet";
import {
  bandMove,
  bandReturnAt,
  curtainCallAt,
  pickUpHands,
  finaleAt,
  finaleHeading,
  finaleMoment,
  finalePair,
  finalePositions,
  highFiveAt,
  highFiveCast,
  highFivePositions,
} from "@/lib/dance/gestures";
import { answerTurn, backingAt, backingPositions, backingTurn, backingWindows, crowdBackingAt } from "@/lib/dance/lipsync";
import { crewClapAt } from "@/lib/dance/reactions";
import { countdownAt, pauseAt } from "@/lib/dance/pauses";
import { beatSicherheit, ruheAus, ruheNach } from "@/lib/stage/zurueckhaltung";
import {
  dynamikAt,
  dynamikErlaubt,
  dynamikRuhe,
  fillAt,
  forcedDynamik,
  hoereDynamik,
  rueckkehrMs,
  volleDynamik,
  withDynamik,
  withFill,
} from "@/lib/stage/dynamik";
import type { Vec2 } from "@/lib/dance/formations";
import { lastDropBefore, latestDrop } from "@/lib/song-memory/memory";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Object3D, type PointLight, type SpotLight } from "three";
import {
  REF_ASPECT,
  cameraAt,
  fitAspect,
  focusTimeline,
  headingAt,
  heightAt,
  positionsAt,
  shotAt,
  stageAngleAt,
} from "@/lib/dance/evaluate";
import type { Choreography } from "@/lib/dance/typen";
import { settings } from "@/lib/settings";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { schaerfeAus } from "@/lib/stage/tiefenschaerfe";
import { callerTurn, cheerTurn, encoreCalls, nameCalls, singersOf } from "@/lib/stage/name-calls";
import { lightsAt, BACKLIGHT_VEIL, spotInPause } from "@/lib/stage/lights";
import { laserHat } from "@/lib/stage/licht-tempo";
import {
  applyAudio,
  audioDrive,
  fovWithSnare,
  pulseWithKick,
  quietAt,
  quietMemoryAt,
  quietSurge,
  spotWithVocal,
  SURGE_CUT,
} from "@/lib/stage/audio-map";
import type { DayPhase } from "@/lib/stage/daylight";
import { clearOfFoh, runwayAt, runwayPlanAt } from "@/lib/stage/staging";
import { publikumsbadAt } from "@/lib/stage/publikumsbad";
import { floatAt, signatureAt } from "@/lib/stage/signature";
import { zoneAt } from "@/lib/stage/zones";
import { vorspannAt } from "@/lib/stage/vorspann";
import { lightBus } from "@/lib/stage/light-bus";
import { buehnenBus } from "@/lib/stage/buehnendaten";
import type { Band } from "@/lib/stage/band";
import { SOLO_STEP, soloAt } from "@/lib/stage/musiker/schlagzeug";
import { themedPalette, type Theme } from "@/lib/stage/themes";
import type { Frame } from "./types";
import { forcedPause, pauseStore } from "@/lib/show/pause";
import {
  abschnittNr,
  aufgabenAt,
  bandAufgabe,
  kameraMix,
  nebenSetlist,
  umbauKamera,
  umbauLicht,
  umbauNach,
  type Aufgabe,
  type Umbau,
} from "@/lib/stage/umbaupause";
import { upNextStore } from "@/lib/show/up-next";
import { originalFenster, originalLichtAt, withOriginal } from "@/lib/stage/original";
import { vorgriffAt, vorgriffOf, withVorgriff } from "@/lib/stage/vorgriff";
import { ruheMarke } from "@/lib/stage/ruhelicht";
import { sparkStartsFor } from "@/lib/stage/effects";
import { manualCues } from "@/lib/stage/manual-cues";
import { notizDunkelAt } from "@/lib/show/regie-notiz";
import { chorusQuakeAt } from "@/lib/stage/crowd";
import {
  fountainFlinchAt,
  fountainPush,
  fountainShakeAt,
  fountainShield,
  fountainWipeAt,
  fountainPatAt,
  fountainThanksAt,
  fountainFiveAt,
  fountainClapAt,
  fountainBowAt,
  fountainKissAt,
  fountainHeartAt,
  fountainFistAt,
  fountainChainFlinchMs,
  fountainChainStarts,
  FOUNTAIN_FLINCH_LEN,
  patPairs,
} from "@/lib/stage/sparks";
import { EMITTERS } from "./effects/emitters";
import type { Cue, LightFrame } from "@/lib/stage/typen";
import { EXIT_BARS, phraseIndexAt } from "@/lib/dance/zeit";
import { drumCymbals } from "@/lib/stage/musiker/schlagzeug-teile";
import {
  breakSweepAt,
  countdownFlash,
  PAUSE_REST,
  withBreakSweep,
  withCountdownFlash,
  withDaytime,
  withPause,
  withSurgeFlash,
} from "@/lib/stage/licht-momente";
import {
  laserBoltAt,
  laserCountdownAt,
  laserHeartAt,
  laserBangAt,
  laserStarAt,
  withLaserCountdown,
} from "@/lib/stage/laser-figuren";
import { withLaserTitle } from "@/lib/stage/laser-name";

/** Nebelbeginn der Szene (siehe <fog> in Stage.tsx) */
export const FOG_NEAR = 9;

/** Berechnet pro Frame Songzeit, Positionen, Fokus (Sänger) und Kamera. Läuft vor den Avataren. */
type DirectorProps = {
  song: SongStatic;
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
  heads: number;
  strobeRef: React.RefObject<HTMLDivElement | null>;
  /** Blackout-Ebene und Countdown-Ziffer über der Bühne */
  blackoutRef: React.RefObject<HTMLDivElement | null>;
  countdownRef: React.RefObject<HTMLDivElement | null>;
  /** warmer Schein der Blinder über dem Bild (sie strahlen in die Kamera) */
  glareRef?: React.RefObject<HTMLDivElement | null>;
  theme: Theme;
  /** Band hinten (für Soli: Kamera und Verfolger auf den Musiker) */
  band?: Band;
  /** Mischpult-Turm steht hinter der Menge: Kamerafahrten gehen darüber hinweg */
  foh?: boolean;
  /** Lichttemperatur nach Tageszeit (Einstellung „Bühne nach Tageszeit“); ohne: unverändert */
  daytime?: DayPhase;
  /** geplante Effekt-Einsätze: wer nah an einem Funkenbrunnen steht, weicht beim Aufprall der Funken zurück */
  cues?: readonly Cue[];
  /** wo Bilder zum Songthema zu sehen sind (LED-Wand, Himmel): Licht und Crew reagieren darauf */
  bild: Bildflaeche;
};

/** Solist, zu dem Crew und Band schauen (nicht im Duell: dort dreht der Wartende sich selbst zum Spielenden) */
function soloBlickTo(c: Choreography, t: number, band: Band | undefined) {
  const role = duellAt(c, t) ? undefined : soloAt(c, t)?.role;
  const m = role && band?.members.find((x) => x.role === role);
  return m ? { at: m.position, avatarId: m.avatarId } : undefined;
}

const KEINE_CUES: readonly Cue[] = [];

/** so hell leuchtet das Gegenlicht zum Schein des Wandbilds zusätzlich */
const SCHEIN = 130;
/** Verfolger beim Solo: warmweiß */
const SOLO_SPOT = "#fff1dc";
/** Platz jedes Einzelnen in der Reihe des Abgangs: 0 = links … 1 = rechts */
const rankInRow = (order: string[]) => Object.fromEntries(order.map((id, i) => [id, i / (order.length - 1)]));

/** Platzhalter, solange keine Umbaupause ist (Gewicht 0) */
const OHNE_FAHRT = { pos: [0, 0, 0], target: [0, 0, 0], fov: 36 } as const;

export function Director({
  song,
  choreo,
  frameRef,
  lightsRef,
  heads,
  strobeRef,
  blackoutRef,
  countdownRef,
  glareRef,
  theme,
  band,
  foh = false,
  daytime,
  cues,
  bild,
}: DirectorProps) {
  const spot = useRef<SpotLight>(null);
  // Umbaupause: Stand und die Aufgaben des laufenden Abschnitts
  const demoPause = useMemo(() => forcedPause(), []);
  const umbauRef = useRef<Umbau | null>(null);
  const aufgabenRef = useRef<{ key: string; by: Record<string, Aufgabe> }>({ key: "", by: {} });
  const back = useRef<PointLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const timeline = useMemo(() => focusTimeline(song), [song]);
  const duet = useMemo(() => duetPlan(song), [song]);
  // Namensrufe im Abgang (lib/stage/name-calls.ts)
  const nameCallPlan = useMemo(() => nameCalls(choreo, singersOf(song)), [choreo, song]);
  // „Zu-ga-be!“-Rufe danach: zum letzten zeichnen die Laser ein Ausrufezeichen
  const encorePlan = useMemo(() => encoreCalls(nameCallPlan, choreo), [nameCallPlan, choreo]);
  const avatarOf = useMemo(() => {
    const map = new Map(song.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    return (artistId: string | undefined) => (artistId ? map.get(artistId) : undefined);
  }, [song.cast]);
  // Rollen (lib/stage/rollen.ts): Hintergrundsänger bleiben bei Abklatschen, Finale und Fontänen an ihrem Mikrofon
  const mover = useMemo(() => mitGesten(choreo.order, choreo.chor), [choreo.order, choreo.chor]);
  const pair = useMemo(() => finalePair(mover, duet?.pair, avatarOf), [mover, duet, avatarOf]);
  const finaleMs = useMemo(() => finaleMoment(choreo), [choreo]);
  // Hintergrundstimmen: Sänger mit eigener Hintergrundstimme rücken dafür zur Hauptstimme
  const backing = useMemo(() => backingWindows(song, avatarOf), [song, avatarOf]);
  // Band zum Abgang: Plätze auf dem Podest im Raum der Drehbühne (wie sie beim Abgang steht)
  const bandHome = useMemo(() => {
    const angle = stageAngleAt(choreo, choreo.durationMs - EXIT_BARS * choreo.barMs);
    return Object.fromEntries((band?.members ?? []).map((m) => [m.avatarId, rotateOnStage(m.position, -angle)])) as Record<
      string,
      Vec2
    >;
  }, [band, choreo]);
  // Geht die Band zum Abgang mit in die Reihe? (dann grüßt sie vorher mit den Instrumenten)
  const bandJoins = useMemo(() => {
    const exit = choreo.durationMs - EXIT_BARS * choreo.barMs;
    const pos = (ms: number) => positionsAt(choreo, ms, { timeline, avatarOf });
    return curtainCallAt(choreo, exit, choreo.order, pos, bandHome).bandWalk > 0;
  }, [choreo, timeline, avatarOf, bandHome]);
  const bandIds = useMemo(() => new Set(Object.keys(bandHome)), [bandHome]);
  const singers = useMemo(() => new Set(song.cast.filter((c) => c.artistId).map((c) => c.avatarId)), [song.cast]);
  const crew = useMemo(() => choreo.order.filter((id) => !singers.has(id)), [choreo.order, singers]);
  const singerColor = (artistId: string | undefined) =>
    song.artists.find((a) => a.spotifyId === artistId)?.color ?? song.album.palette.accent;

  // Coverversion: Licht aus der Zeit des Originals, solange die Tafel es nennt
  const original = useMemo(() => originalFenster(choreo, song), [choreo, song]);

  // Einlagen der Crew zum Wandbild
  const crewBilder = useMemo(() => einlagen(song, choreo), [song, choreo]);
  const strand = useMemo(() => anlaesse(song).strand, [song]);

  // Vorgriff auf den nächsten Song: dessen Farben wie die des laufenden zum Bühnen-Thema hin getönt
  const vorgriffRef = useRef<ReturnType<typeof vorgriffOf>>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const lies = () => {
      const v = vorgriffOf(upNextStore.getState(), choreo.trackKey);
      vorgriffRef.current = v && { ...v, palette: themedPalette(v.palette, theme) };
      invalidate();
    };
    lies();
    return upNextStore.subscribe(lies);
  }, [choreo.trackKey, theme, invalidate]);

  const pairsRef = useRef<{ ms: number; choreo: typeof choreo; pairs: Record<string, string> } | null>(null);
  const shot = useRef("");
  const ruheRef = useRef(0);
  const hatRef = useRef<number | null>(null);
  const quietRef = useRef<{ memory: number; t: number; cut: boolean; surgeMs: number | null }>({
    memory: 0,
    t: 0,
    cut: false,
    surgeMs: null,
  });
  // Plätze auf der Bühne zu einem Zeitpunkt (vor der Drehbühne), mit Duett, Hintergrundstimmen, Abklatschen, Finale und
  // Abgang – fürs aktuelle Bild und für die festen Paare der Fontänen-Kette (im Moment des Zurückweichens)
  const stageAt = (ms: number, focus: string | undefined) => {
    // Duett-Dialog (lib/dance/duet.ts): wechseln sich die Sänger ab, stehen beide vorn und drehen sich zueinander
    const duetNow = duetAt(duet, ms, choreo.beatMs);
    const dState = {
      ...duetNow,
      a: avatarOf(duetNow.a),
      b: avatarOf(duetNow.b),
      from: avatarOf(duetNow.from),
      to: avatarOf(duetNow.to),
    };
    // Auftritt: in Gehrichtung schauen (Platz vor der Drehung der Drehbühne bestimmt die Seite)
    const raw = positionsAt(choreo, ms, { timeline, avatarOf });
    // Unisono: beide Schulter an Schulter in der Mitte (statt mit Abstand einander zugewandt)
    const place = duetPlacement(dState);
    const placed =
      place.w > 0
        ? duetPositions(
            raw,
            positionsAt(choreo, ms, { timeline: [], avatarOf })[choreo.order[0]!],
            dState.a,
            dState.b,
            place.w,
            place.spread,
          )
        : raw;
    const backed = backingPositions(placed, backing, singers, focus, ms);
    // Finale (lib/dance/gestures.ts): am Ende des letzten Refrains Rücken an Rücken, Umarmung oder die Reihe Arm in Arm
    const fin = finaleAt(choreo, ms, pair, (at) => positionsAt(choreo, at, { timeline, avatarOf }), mover);
    // Abklatschen am Refrainende: alle außer den Duett-Sängern (und im Finale dem Paar) laufen zur Mitte zusammen
    const five = highFiveAt(
      choreo,
      ms,
      (at) =>
        highFiveCast(mover, duetAt(duet, at, choreo.beatMs), avatarOf).filter(
          (id) => !(fin && at === finaleMs && fin.ids.includes(id)),
        ),
      (at) => positionsAt(choreo, at, { timeline, avatarOf }),
    );
    // Abgang: alle in einer Reihe, Hände gefasst, gemeinsame Verbeugung
    const curtain = curtainCallAt(choreo, ms, choreo.order, (at) => positionsAt(choreo, at, { timeline, avatarOf }), bandHome);
    const bandRow = curtain.bandWalk > 0 ? Object.keys(bandHome).filter((id) => curtain.targets[id]) : [];
    // Plätze auf der Bühne (vor der Drehbühne): danach richten sich auch die Drehungen zueinander
    // … und in den Tänzen der ganzen Crew gilt nur deren Weg
    const reihe = highFivePositions(finalePositions(highFivePositions(backed, five), fin), curtain);
    const staged = gruppentanzPlaetze(choreo, ms, reihe);
    return { dState, raw, backed, fin, five, curtain, bandRow, staged };
  };

  // Zugabe-Abstimmung als Demo (?abstimmung=sieger): der Titel des Siegers steht per Laser
  const licht = useMemo(() => forcedLichtStil(), []);
  const demoVote = useMemo(() => forcedVote(), []);

  // Nachspiel zum Ansehen (?nachspiel=<ms> bzw. zugabe:<ms>): eine Runde Applaus am Songende
  const demoNachspiel = useMemo(() => forcedNachspiel(), []);

  // Live-Dynamik zum Ansehen (?dynamik=…)
  const demoDynamik = useMemo(() => forcedDynamik(), []);
  const bandRollen = useMemo(() => band?.members.map((m) => m.role) ?? [], [band]);

  // Debug-Panel: nach dem Abbau der Bühne nichts Altes zeigen
  useEffect(() => () => buehnenBus.weg(), []);

  const drummerAt = band?.members.find((m) => m.role === "schlagzeug")?.position;
  const gruppentanzBild = useGruppentanz(song, choreo, avatarOf);
  useFrame(({ gl, camera, scene }, delta) => {
    const { positionMs, playback, frozen, derived, live: gehoertes } = songContext.getState();
    // Zurückhaltung: unsicherer Schlag → ruhigeres Licht und ruhigerer Tanz (geglättet, kein Flackern)
    ruheRef.current = ruheNach(
      ruheRef.current,
      ruheAus(
        beatSicherheit({
          ...gehoertes,
          tempoKnown: !!(
            songContext.getState().song?.music.bpmHint ??
            song.music.bpmHint ??
            songContext.getState().song?.memory?.bpm
          ),
        }),
      ),
      delta,
    );
    // Nachspiel (lib/stage/nachspiel.ts): nach dem Song bleibt die Reihe stehen, zu jeder Runde Applaus im Raum läuft
    // der Schluss noch einmal
    const over = choreo.durationMs > 0 && positionMs >= choreo.durationMs - 1;
    const replay = !over
      ? null
      : demoNachspiel
        ? replayAt(choreo, demoNachspiel.encore, demoNachspiel.sinceMs)
        : nachspielAt(choreo, nachspiel.getState(), performance.now());
    const songMs = replay ?? (over ? choreo.durationMs - 1 : positionMs);
    // Plan-Uhr (lib/dance/planuhr.ts): ab hier zählt `t` in Planzeit, das Gehörte ebenso
    const schlag = gehoertes.micActive ? gehoertes.gridAnchorMs : null;
    const t = planuhr.stelle(choreo, songMs, schlag);
    const live = imPlan(gehoertes, planuhr.weg);
    const playing = demoPause === null && (frozen || playback.isPlaying || replay !== null);
    // Umbaupause: seit wann steht die Musik (lib/show/pause.ts)
    const pausiertSeit = pauseStore.getState().seit;
    const pauseMs = demoPause ?? (playing || pausiertSeit === null ? null : performance.now() - pausiertSeit);
    const umbau = (umbauRef.current = umbauNach(umbauRef.current, pauseMs, delta, demoPause !== null));
    // nach dem Song in Ruhe: Plätze der Reihe, aber ohne gefasste Hände (die Figuren stehen im Ruhe-Clip)
    const after = over && !playing;
    // Live-Dynamik (lib/stage/dynamik.ts): Breakdown, A cappella, Solo und Fill, wie das Mikrofon sie gerade hört
    const hoert = live.micActive && !frozen;
    const dynamik =
      (demoDynamik || hoert) && playing && replay === null && dynamikErlaubt(choreo, t)
        ? (volleDynamik(demoDynamik) ?? (hoert ? dynamikAt(live.dynamik, t, choreo.beatMs) : null))
        : null;
    hoereDynamik(choreo, dynamik, bandRollen, band?.kind === "keys", t);
    const fill =
      demoDynamik === "fill"
        ? { blick: 1, nick: 1, schlag: 1 }
        : hoert && playing
          ? fillAt(live.fillMs, live.drums.crash, t, choreo.beatMs)
          : null;
    const unsicher = ruheRef.current < 0.01 ? 0 : ruheRef.current;
    const ruhe = Math.max(unsicher, dynamikRuhe(dynamik));
    // Duell mit Mikrofon: wer gerade zu hören ist, ist dran (gehörte Wechsel hängen am Plan, s. hearDuell)
    if (choreo.duell && live.micActive && playback.isPlaying && !frozen) hearDuell(choreo.duell, t, live.klang, choreo);
    // DJ-Modus mit Mikrofon: die Lautstärke entscheidet, wie die nächste Szene gefilmt wird
    if (choreo.karussell && live.micActive && playback.isPlaying && !frozen)
      hoereKarussell(choreo.karussell, t, live.energy, live.lastDropMs);
    // Tänze der ganzen Crew mit Mikrofon: die Schritte landen auf dem gehörten Schlag, sobald das Tempo sicher ist
    if (playback.isPlaying && !frozen) hoereTanz(gruppentanzOf(choreo), choreo, t, live.micActive ? live.gridAnchorMs : null);
    // Drehbühne: Formation dreht sich mit dem Podest um die Bühnenmitte
    const stageAngle = stageAngleAt(choreo, t);
    const focus = avatarOf(derived.activeSingerId) ?? choreo.order[0];
    const { dState, raw, backed, fin, five, curtain, bandRow, staged } = stageAt(t, focus);
    const positions = Object.fromEntries(Object.entries(staged).map(([id, p]) => [id, rotateOnStage(p, stageAngle)]));
    // Band auf dem Weg in die Reihe (Welt): für die Hände der Nachbarn
    const bandTo = Object.fromEntries(bandRow.map((id) => [id, rotateOnStage(curtain.targets[id]!, stageAngle)]));
    const move = bandMove(curtain.bandWalk);
    for (const m of band?.members ?? [])
      if (bandTo[m.avatarId])
        positions[m.avatarId] = [
          m.position[0] + (bandTo[m.avatarId]![0] - m.position[0]) * move,
          m.position[1] + (bandTo[m.avatarId]![1] - m.position[1]) * move,
        ];
    // Funkenbrunnen: wer nah an einer Kanone steht, tritt beim ersten Aufprall der Funken kurz von ihr weg – geplant, zum
    // Drop und auf Knopfdruck
    const dropMs = latestDrop(lastDropBefore(choreo.knownDrops ?? [], t), live.micActive ? live.lastDropMs : null);
    const sparkStarts = sparkStartsFor(cues ?? [], theme, dropMs, manualCues.getState(), choreo.trackKey, planuhr.weg);
    const sp = EMITTERS.funken;
    const flinch = sparkStarts.length ? fountainFlinchAt(sparkStarts, t, sp.speed, sp.drag, sp.gravity) : 0;
    const shield: NonNullable<Frame["shield"]> = {};
    if (flinch > 0)
      for (const id of choreo.order) {
        const p = positions[id];
        if (!p || bandTo[id]) continue;
        // … und hebt dabei den Arm auf ihrer Seite schützend vors Gesicht
        const s = fountainShield(p, sp.origins, flinch);
        if (s) shield[id] = s;
        const [dx, dz] = fountainPush(p, sp.origins, flinch);
        positions[id] = [p[0] + dx, p[1] + dz];
      }
    // … danach schütteln sie kurz den Kopf, als wäre nichts gewesen (wer näher stand, deutlicher)
    const shakeT = sparkStarts.length ? fountainShakeAt(sparkStarts, t, sp.speed, sp.drag, sp.gravity) : 0;
    const shake: NonNullable<Frame["shake"]> = {};
    if (shakeT !== 0)
      for (const id of choreo.order) {
        const p = positions[id];
        const near = p && !bandTo[id] ? fountainShield(p, sp.origins, 1) : null;
        if (near) shake[id] = shakeT * near.amount;
      }
    // … und wischen sich dann mit dem Handrücken über die Stirn
    const wipeT = sparkStarts.length ? fountainWipeAt(sparkStarts, t, sp.speed, sp.drag, sp.gravity) : null;
    const wipeBy: NonNullable<Frame["wipe"]>["by"] = {};
    if (wipeT)
      for (const id of choreo.order) {
        const p = positions[id];
        const w = p && !bandTo[id] ? fountainShield(p, sp.origins, wipeT.amount) : null;
        if (w) wipeBy[id] = w;
      }
    // … danach klopft ihnen ein Nachbar, der nicht ausweichen musste, kurz auf die Schulter
    // Fontänen-Kette ab dem Schulterklopfen: nur nach Einsätzen, die nicht in eine laufende Kette fallen
    const chainStarts = fountainChainStarts(sparkStarts);
    // Die Paare der Kette stehen im Moment des Zurückweichens fest und bleiben bis zum Herz (die Tänzer gehen weiter)
    const chainMs = chainStarts.length ? fountainChainFlinchMs(chainStarts, t, sp.speed, sp.drag, sp.gravity) : null;
    let chainPairs: Record<string, string> = {};
    if (chainMs !== null) {
      if (!pairsRef.current || Math.abs(pairsRef.current.ms - chainMs) > 100 || pairsRef.current.choreo !== choreo) {
        // auf dem Höhepunkt des Zurückweichens: wer dann nah an der Kanone steht, ist zurückgewichen
        const peakMs = chainMs + FOUNTAIN_FLINCH_LEN * 500;
        const angle = stageAngleAt(choreo, peakMs);
        const then = stageAt(peakMs, focus);
        const world = Object.fromEntries(Object.entries(then.staged).map(([id, p]) => [id, rotateOnStage(p, angle)]));
        const dancers = mover.filter((id) => !then.bandRow.includes(id));
        pairsRef.current = { ms: chainMs, choreo, pairs: patPairs(world, dancers, sp.origins) };
      }
      chainPairs = Object.fromEntries(
        Object.entries(pairsRef.current.pairs).filter(([by, to]) => positions[by] && positions[to] && !bandTo[by] && !bandTo[to]),
      );
    }
    const patT = chainStarts.length ? fountainPatAt(chainStarts, t, sp.speed, sp.drag, sp.gravity) : null;
    const pat: NonNullable<Frame["pat"]> = {};
    if (patT) {
      for (const [by, to] of Object.entries(chainPairs)) pat[by] = { amount: patT.amount, tap: patT.tap, to: positions[to]! };
    }
    // … und der Geklopfte dreht sich danach zu ihm und nickt ihm dankbar zu
    const thanksT = chainStarts.length ? fountainThanksAt(chainStarts, t, sp.speed, sp.drag, sp.gravity) : null;
    const thanks: NonNullable<Frame["thanks"]> = {};
    if (thanksT) {
      for (const [by, to] of Object.entries(chainPairs))
        thanks[to] = { turn: thanksT.turn, nod: thanksT.nod, to: positions[by]! };
    }
    // … und danach klatschen beide kurz ab (wie am Refrainende, nur zu zweit)
    const fiveT = chainStarts.length ? fountainFiveAt(chainStarts, t, sp.speed, sp.drag, sp.gravity) : 0;
    let hands = five.hands;
    if (fiveT > 0) {
      hands = { ...hands };
      for (const [by, to] of Object.entries(chainPairs))
        if (!hands[by] && !hands[to]) {
          hands[by] = { partners: [to], amount: fiveT };
          hands[to] = { partners: [by], amount: fiveT };
        }
    }
    // … und stoßen danach beide kurz die Faust in die Luft
    const fistT = chainStarts.length ? fountainFistAt(chainStarts, t, sp.speed, sp.drag, sp.gravity) : null;
    const fist: NonNullable<Frame["fist"]> = {};
    if (fistT) {
      for (const [by, to] of Object.entries(chainPairs)) fist[by] = fist[to] = fistT;
    }
    // … und das Publikum davor klatscht ihnen danach zu (nur wenn dort jemand die Faust gestoßen hat)
    const clapT = chainStarts.length ? fountainClapAt(chainStarts, t, sp.speed, sp.drag, sp.gravity) : 0;
    // … und die Tänzer dort winken dem Beifall zurück
    const fountainWave: Record<string, number> = {};
    if (clapT > 0) {
      for (const [by, to] of Object.entries(chainPairs)) fountainWave[by] = fountainWave[to] = clapT;
    }
    const fountainClap = Object.keys(fountainWave).length > 0 ? clapT : 0;
    // … und verbeugen sich danach kurz zum Publikum
    const bowT = chainStarts.length ? fountainBowAt(chainStarts, t, sp.speed, sp.drag, sp.gravity) : 0;
    const fountainBow: Record<string, number> = {};
    if (bowT > 0) {
      for (const [by, to] of Object.entries(chainPairs)) fountainBow[by] = fountainBow[to] = bowT;
    }
    // … und werfen danach dem Publikum eine Kusshand zu
    const kissT = chainStarts.length ? fountainKissAt(chainStarts, t, sp.speed, sp.drag, sp.gravity) : null;
    const fountainKiss: NonNullable<Frame["fountainKiss"]> = {};
    if (kissT) {
      for (const [by, to] of Object.entries(chainPairs)) fountainKiss[by] = fountainKiss[to] = kissT;
    }
    // … und formen danach mit beiden Händen ein Herz
    const heartT = chainStarts.length ? fountainHeartAt(chainStarts, t, sp.speed, sp.drag, sp.gravity) : 0;
    const fountainHeart: Record<string, number> = {};
    if (heartT > 0) {
      for (const [by, to] of Object.entries(chainPairs)) fountainHeart[by] = fountainHeart[to] = heartT;
    }
    // Hintergrundstimme: der Sänger dreht sich halb zur Hauptstimme (im Duett-Dialog stehen sie sich ohnehin zugewandt)
    const headings = Object.fromEntries(
      choreo.order.map((id) => {
        const duetT = duetTurn(id, dState);
        // die Hauptstimme wendet sich zur Antwort kurz dem Hintergrund-Sänger zu
        const turn =
          duetT ||
          backingTurn(id, backed, backing, singers, focus, t) ||
          answerTurn(id, backed, backing, singers, focus, t, choreo.beatMs) ||
          // Abgang: ruft die Menge einen Namen, drehen sich die anderen zum Gerufenen
          cheerTurn(nameCallPlan, id, staged, t) ||
          callerTurn(nameCallPlan, id, staged, t) ||
          // Zuschauergruppen: der Lead wendet sich der Hälfte zu, die dran ist
          (id === choreo.order[0] ? gruppenTurn(choreo, t) : 0);
        const blick = finaleHeading(id, headingAt(choreo, id, t, raw[id]?.[0] ?? 0) + turn, fin);
        return [id, gruppentanzBlick(choreo, id, t, blick)];
      }),
    );
    // Publikumsbad: der Lead verlässt die Bühne in die Menge (Welt – die Menge dreht sich nicht mit)
    const lead = choreo.order[0];
    const bad = lead && positions[lead] ? publikumsbadAt(choreo.publikumsbad, t, positions[lead]) : null;
    if (bad && lead) {
      positions[lead] = bad.pos;
      headings[lead] = bad.heading - stageAngle;
    }
    const sig = signatureAt(choreo.staging?.signatures, t, choreo.barMs);
    const mic = live.micActive;
    // Puls: kurz nach jedem Schlag hell, dann abklingend; ohne Mikro ruhig
    // mit gehörter Bassdrum: Puls auf jedem echten Kick (kurz und hart), sonst auf dem gezählten Schlag
    // Audio-Mapping (lib/stage/audio-map.ts): Kick, Snare, Hi-Hat, Bänder und Gesang auf die Bühne verteilt
    const drive = audioDrive(live, t);
    // Gedächtnis der leisen Stelle (läuft in Songzeit): Grundlage für den Wiedereinsatz danach (Publikum, Kamera)
    const quiet = quietRef.current;
    quiet.memory = drive.active ? quietMemoryAt(quiet.memory, quietAt(drive.energy), t - quiet.t) : 0;
    quiet.t = t;
    const crowdCut = drive.active && quietSurge(quiet.memory, drive.energy) >= SURGE_CUT;
    // Beginn des Wiedereinsatzes merken (Songzeit): die Strahler blitzen dazu einmal auf; Zurückspulen vergisst ihn
    if (crowdCut && !quiet.cut) quiet.surgeMs = t;
    if (quiet.surgeMs !== null && t < quiet.surgeMs) quiet.surgeMs = null;
    quiet.cut = crowdCut;
    const pulse = mic ? pulseWithKick(Math.pow(1 - live.beatPhase, 3), drive) * (1 - ruhe) : 0;
    // Pause: wer trinkt, redet, winkt … (je Abschnitt einmal bestimmt)
    if (umbau) {
      const key = `${choreo.trackKey}:${abschnittNr(umbau.ms)}`;
      if (aufgabenRef.current.key !== key) {
        const nr = Math.max(0, abschnittNr(umbau.ms));
        const by = aufgabenAt(choreo.trackKey, nr, choreo.order, (id) => positions[id]?.[0] ?? 0);
        band?.members.forEach((m, i) => (by[m.avatarId] = bandAufgabe(i, nr)));
        aufgabenRef.current = { key, by };
      }
    }
    frameRef.current = {
      t,
      playing,
      umbau: umbau ? { ...umbau, aufgaben: aufgabenRef.current.by } : undefined,
      after: after || undefined,
      positions,
      focus,
      songMs,
      drums: live.drums,
      ...taktuhr.stelle(choreo, songMs, schlag, t),
      ruhe: ruhe || undefined,
      dynamik: dynamik ?? undefined,
      fill: fill ?? undefined,
      // Drop: bekannt aus dem Song-Gedächtnis (punktgenau) oder live gemessen – der jüngere zählt
      dropMs,
      dropSongMs: dropMs !== null && dropMs === live.lastDropMs ? gehoertes.lastDropMs : dropMs,
      shield: flinch > 0 ? shield : undefined,
      shake: shakeT !== 0 ? shake : undefined,
      wipe: wipeT ? { across: wipeT.across, by: wipeBy } : undefined,
      pat: patT ? pat : undefined,
      thanks: thanksT ? thanks : undefined,
      fist: fistT ? fist : undefined,
      fountainClap: fountainClap > 0 ? fountainClap : undefined,
      fountainWave: fountainClap > 0 ? fountainWave : undefined,
      fountainBow: bowT > 0 && Object.keys(fountainBow).length ? fountainBow : undefined,
      fountainKiss: Object.keys(fountainKiss).length ? fountainKiss : undefined,
      fountainHeart: Object.keys(fountainHeart).length ? fountainHeart : undefined,
      pause: playing ? pauseAt(choreo.knownPauses, mic ? live.pauseStartMs : null, t, choreo.beatMs) : null,
      duet: dState,
      blick: playing ? { schlagzeug: drummerAt, solo: soloBlickTo(choreo, t, band) } : undefined,
      vorgriff: (playing && vorgriffRef.current !== null) || undefined,
      originalMs: playing ? original?.vonMs : undefined,
      highFive: hands,
      ...gruppentanzBild(t, playing),
      // die Crew fasst die Band schon auf dem Weg in die Reihe an der Hand
      curtain: after ? undefined : pickUpHands(curtain, bandIds, positions),
      bandRow: bandTo,
      bandWalk: curtain.bandWalk,
      bowRank: curtain.order.length > 1 ? rankInRow(curtain.order) : undefined,
      bandJoins,
      crowdBacking: crowdBackingAt(backing, songMs),
      quietMemory: quiet.memory,
      crewClap: crewClapAt(choreo, t, crew, (id, at) => backingAt(backing.get(id), at)),
      bandReturn: bandReturnAt(choreo, t),
      finale: fin ? { kind: fin.kind, ids: fin.ids, pose: fin.pose } : null,
      pulse,
      vocal: mic ? live.vocal : 0,
      energy: mic ? live.energy : 0.5,
      micActive: mic,
      stageAngle,
      headings,
      // Weltraum-Portal: die Schwerkraft setzt kurz aus, alle schweben (leicht versetzt)
      lifts: Object.fromEntries(
        choreo.order.map((id, i) => [id, heightAt(choreo, id, t) + floatAt(sig, i) + (bad && id === lead ? bad.y : 0)]),
      ),
      lie: bad && bad.lie > 0 ? bad.lie : undefined,
    };

    // Der Groove kommt nach Breakdown oder A cappella zurück: Aufleuchten wie beim Wiedereinsatz (ein Drop zündet selbst)
    const zurueck = hoert ? rueckkehrMs(live.dynamik, dropMs, choreo.barMs) : null;
    const einsatzMs = zurueck !== null && zurueck <= t ? Math.max(quiet.surgeMs ?? zurueck, zurueck) : quiet.surgeMs;
    // Show-Profil: Wohnzimmer und Hochzeit ohne Stroboskop (lib/show/profil.ts)
    const strobeAllowed = settings.getState().strobe && PROFIL[currentProfil()].strobe;
    const mitBild = (l: LightFrame) =>
      withBild(l, song, choreo, { t, bpm: live.bpm, blitzen: strobeAllowed, anteil: 1 - (umbau?.w ?? 0), flaeche: bild });
    // Lichtszene (LightDirector) – auch Grundlage für externe Lampen (Govee)
    const lfPlanned = applyAudio(
      withDaytime(
        withVorgriff(
          withOriginal(
            mitBild(
              lightsAt(song, choreo, heads, {
                t,
                anchorMs: frameRef.current.anchorMs,
                dropMs: frameRef.current.dropMs,
                energy: live.energy,
                micActive: mic,
                singerColor: derived.activeSingerId ? singerColor(derived.activeSingerId) : undefined,
                strobeAllowed,
                headLevel: theme.headLevel,
                lasers: theme.lasers,
                hatMs: (hatRef.current = mic ? laserHat(hatRef.current, live.drums.hat) : null),
                ruhe,
                licht,
              }),
            ),
            original,
            choreo,
            t,
          ),
          vorgriffRef.current,
          choreo,
          t,
        ),
        daytime,
      ),
      drive,
    );
    // Break: die Bühne wird dunkel, nur der Spot bleibt auf dem Lead
    const pauseHold = frameRef.current.pause?.hold ?? 0;
    // Countdown im bekannten Break: die Laser zeichnen die Ziffer auf die Rückwand, zum Finale-Refrain ein Herz, zum Drop einen Blitz
    // Einsatz danach: die Laser schreiben den Songtitel; zum Schlussakkord den Namen des Leads, beim Namensruf einen Stern
    // über den Gerufenen, zum letzten „Zugabe!“ ein Ausrufezeichen hinter den Namen
    const lfShow = withLaserTitle(
      withLaserCountdown(
        withCountdownFlash(
          withPause(
            // bekannter Break: Strahler fahren zur Mitte zusammen und reißen zum Einsatz auseinander
            withBreakSweep(
              withSurgeFlash(
                withFill(withDynamik(lfPlanned, dynamik), fill),
                einsatzMs === null ? null : t - einsatzMs,
                choreo.beatMs,
              ),
              breakSweepAt(choreo, t),
            ),
            pauseHold,
          ),
          countdownFlash(choreo, t),
        ),
        laserCountdownAt(choreo, t) ??
          laserHeartAt(choreo, t) ??
          laserBoltAt(choreo, frameRef.current.dropMs, t) ??
          (wandBelegt(choreo, t)
            ? null
            : (laserBangAt(encorePlan, choreo, t) ?? laserStarAt(nameCallPlan, (id) => positions[id]?.[0], choreo.beatMs, t))),
      ),
      laserSchriftAt(choreo, t, demoVote ?? zugabeVote.getState().vote),
    );
    const lf = umbauLicht(playing ? withRave(withBengalo(lfShow, choreo, t), choreo, t) : lfShow, umbau);
    lightsRef.current = lf;
    if (back.current) {
      // Gegenlicht in der Cover-Farbe; Blitz, Feuerwerk und Feuer auf der Wand und Bengalos leuchten von dort mit
      const { farbe, level: schein, x } = scheinOf(lf);
      back.current.intensity =
        (18 + frameRef.current.energy * 14 + pulse * 30) * (1 - (1 - PAUSE_REST) * pauseHold) + SCHEIN * schein;
      back.current.color.set(mixHex(song.album.palette.accent, farbe, Math.min(1, 1.5 * schein)));
      back.current.position.x = 3 * x;
    }
    lightBus.publish(lf);
    if (strobeRef.current) strobeRef.current.style.opacity = String(lf.strobe * 0.55);
    // Gegenlicht: die Abdunklung über dem Bild nimmt die helle Wand nicht weg, nur der Vordergrund bleibt dunkel
    if (blackoutRef.current) blackoutRef.current.style.opacity = String(lf.blackout * (1 - BACKLIGHT_VEIL * (lf.backlight ?? 0)));
    if (glareRef?.current) glareRef.current.style.opacity = String(lf.blinders * 0.5);
    const cd = countdownRef.current;
    if (cd) {
      const text = lf.countdown === null ? "" : String(lf.countdown);
      if (cd.textContent !== text) cd.textContent = text;
      // jede Ziffer leuchtet beim Schlag auf und klingt ab
      const breakCount = countdownAt(choreo.knownPauses, t, choreo.beatMs);
      const beat =
        lf.countdown === null
          ? 1
          : breakCount?.count === lf.countdown
            ? breakCount.phase
            : ((((t - (choreo.climaxes.find((k) => k.atMs > t)?.atMs ?? t)) / choreo.beatMs) % 1) + 1) % 1;
      cd.style.opacity = lf.countdown === null ? "0" : String(0.55 + 0.45 * (1 - beat));
    }

    // Handy hochkant: zurücktreten, bis dieselbe Bühnenbreite im Bild ist; Nebel rückt mit
    // Band-Solo: Kamera (Nahaufnahme) und Verfolger auf den Musiker statt auf den Sänger
    // eine Figur zeigt ihre Eigenheit: Kamera und Verfolger auf sie (auch wenn gerade ein Solo zu hören ist)
    const eigen = playing ? eigenheitAt(choreo, t) : null;
    const cypher = playing ? cypherMitteAt(choreo, t) : null;
    const solo = eigen || cypher ? null : soloAt(choreo, t);
    const soloist = solo && band?.members.find((m) => m.role === solo.role);
    // Duell: im gemeinsamen Schluss auf die Mitte zwischen beiden
    const duo = duellAt(choreo, t);
    const soloPos = soloist
      ? ([soloist.position[0], soloist.position[1] + SOLO_STEP * solo.w] as [number, number])
      : duo && duo.together > 0 && band
        ? ([DUELL_AT[0], DUELL_AT[1]] as [number, number])
        : (cypher ?? undefined);
    const imBild = eigen?.id ?? focus;
    const aspect = "aspect" in camera ? (camera.aspect as number) : REF_ASPECT;
    // Umbaupause: die Kamera wandert langsam um die Bühne (Gespräch, Lead, Menge)
    const redner = umbau ? choreo.order.find((id) => aufgabenRef.current.by[id]?.tat === "reden") : undefined;
    const zuhoerer = redner ? aufgabenRef.current.by[redner]?.mit : undefined;
    const paar =
      redner && zuhoerer && positions[redner] && positions[zuhoerer] ? ([positions[redner], positions[zuhoerer]] as const) : null;
    const wandern = umbau && umbau.w > 0 ? umbauKamera(umbau.ms, lead ? positions[lead] : undefined, paar) : null;
    const { cam, distance } = fitAspect(
      kameraMix(
        cameraAt(choreo, t, soloPos ?? (imBild ? positions[imBild] : undefined), {
          drums:
            soloist?.role === "schlagzeug"
              ? {
                  ...drumCymbals(soloist.position),
                  // mit Mikrofon: auf den gehörten Crash schneiden
                  crashHeardMs: mic ? live.drums.crash : null,
                  // … und im Snare-Wirbel auf die Snare
                  snareHeardMs: mic ? live.drums.snare : null,
                  snareRollMs: mic ? (live.drums.snareRoll ?? null) : null,
                }
              : undefined,
          crowdCut,
          chibi: !soloPos && istChibi(imBild),
        }),
        wandern ? nebenSetlist(wandern.cam, aspect) : OHNE_FAHRT,
        wandern ? umbau!.w : 0,
      ),
      aspect,
    );
    if (scene.fog && "near" in scene.fog) {
      scene.fog.near = FOG_NEAR * distance;
      scene.fog.far = theme.fogFar * distance;
    }
    // Kamerafahrten (Finale-Flug, Eröffnung, Hochkant-Abstand) gehen über den Mischpult-Turm, nicht hindurch
    camera.position.set(...(foh ? clearOfFoh(cam.pos) : cam.pos));
    // Landung nach dem Refrain-Sprung der vorderen Reihen: der Boden bebt, die Kamera wackelt kurz mit
    const quake = playing ? chorusQuakeAt(choreo, t) + boxenRuckAt(choreo, t, frameRef.current.anchorMs, cam) : 0;
    camera.position.y += quake;
    // Snare: kurzer Kamera-Stoß im Refrain/Drop (nur mit Mikrofon)
    const fov = fovWithSnare(cam.fov, lf.scene, drive);
    if ("fov" in camera && Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(cam.target[0], cam.target[1] + quake, cam.target[2]);
    frameRef.current.camPos = [camera.position.x, camera.position.y, camera.position.z];
    // für Tests und Debug: aktuelle Kameraeinstellung und Drehbühne am Canvas
    const phrase = choreo.phrases[phraseIndexAt(choreo, t)];
    const now = crowdCut ? "publikum" : shotAt(choreo, t);
    const label = `${now}${phrase?.turn ? "+drehbuehne" : ""}`;
    frameRef.current.shot = now;
    frameRef.current.schaerfe = schaerfeAus(cam, aspect, playing && now === "fan");
    if (label !== shot.current) gl.domElement.dataset.camera = shot.current = label;
    if (phrase && gl.domElement.dataset.moment !== phrase.moment) gl.domElement.dataset.moment = phrase.moment;
    if (gl.domElement.dataset.scene !== lf.scene) gl.domElement.dataset.scene = lf.scene;
    const run = runwayAt(runwayPlanAt(choreo.staging, t), t)?.phase ?? "";
    const ds = gl.domElement.dataset;
    if (ds.runway !== run) ds.runway = run;
    // Spannungsbogen, Bühnenbereich und Signature-Moment (Tests, Debug)
    if (ds.arc !== lf.arc.step) ds.arc = lf.arc.step;
    const zone = zoneAt(choreo, t);
    if (ds.zone !== zone) ds.zone = zone;
    const vorspann = vorspannAt(choreo, t)?.phase ?? "";
    if (ds.vorspann !== vorspann) ds.vorspann = vorspann;
    const signature = sig?.kind ?? "";
    if (ds.signature !== signature) ds.signature = signature;
    const gehoert = demoDynamik ?? (dynamik && live.dynamik ? live.dynamik.art : "");
    if ((ds.dynamik ?? "") !== gehoert) ds.dynamik = gehoert;

    // Spotlight folgt dem aktiven Sänger (sonst dem Lead), beim Band-Solo dem Musiker (warmweiß, heller)
    const p = soloPos ?? (imBild ? positions[imBild] : undefined);
    if (spot.current && p) {
      target.position.set(p[0], 0.9, p[1]);
      spot.current.position.set(p[0] * 0.6, 5.5, p[1] + 2.5);
      const lit = spotInPause(
        spotWithVocal((soloPos ? 70 : 45) + frameRef.current.energy * 30 + pulse * 25, drive),
        soloPos ? SOLO_SPOT : singerColor(derived.activeSingerId),
        // a cappella: nur noch der Spot auf dem Sänger
        Math.max(pauseHold, notizDunkelAt(choreo, t), dynamik?.acappella ?? 0),
      );
      spot.current.color.set(lit.color);
      // Vorspann: die Bühne bleibt bis zum Einsatz dunkel (kein Verfolger)
      // Umbaupause: der Verfolger geht mit dem Saallicht aus
      spot.current.intensity = lfShow.house === undefined ? lit.intensity * (1 - (umbau?.w ?? 0)) : 0;
    }
    const pauseLabel = wandern && umbau!.w >= 1 ? wandern.art : "";
    if ((ds.umbau ?? "") !== pauseLabel) ds.umbau = pauseLabel;
    const ruheLabel = playing ? ruheMarke(choreo, t) : "";
    if ((ds.ruhelicht ?? "") !== ruheLabel) ds.ruhelicht = ruheLabel;
    const vorgriff = vorgriffRef.current && vorgriffAt(choreo, t) > 0 ? "1" : "";
    if ((ds.vorgriff ?? "") !== vorgriff) ds.vorgriff = vorgriff;
    const originalMarke = original && originalLichtAt(original, choreo, t) > 0 ? original.original.kuenstler : "";
    if ((ds.original ?? "") !== originalMarke) ds.original = originalMarke;
    const eigenMarke = eigen?.art ?? "";
    if ((ds.eigenheit ?? "") !== eigenMarke) ds.eigenheit = eigenMarke;
    const crewBild = playing ? crewBildAt(crewBilder, strand, t, bild) : undefined;
    frameRef.current.bild = crewBild;
    const crewMarke = crewBild?.einlage?.art ?? "";
    if ((ds.crewBild ?? "") !== crewMarke) ds.crewBild = crewMarke;
    const bildLicht = lf.bild?.himmel ?? "";
    if ((ds.bildLicht ?? "") !== bildLicht) ds.bildLicht = bildLicht;
    const soloLabel = soloist ? solo!.role : duo && band ? "duell" : "";
    const szene = szeneAt(choreo, t)?.art ?? "";
    if (ds.szene !== szene) ds.szene = szene;
    if (gl.domElement.dataset.solo !== soloLabel) gl.domElement.dataset.solo = soloLabel;
    // Bühnendaten fürs Debug-Panel: nur ein Verweis, gerechnet wird erst beim Anzeigen
    buehnenBus.melde({ t, thema: theme.id, choreo, cues: cues ?? KEINE_CUES, licht: lf, ruhe, marken: ds });
  }, -1);

  return (
    <>
      <primitive object={target} />
      <spotLight ref={spot} target={target} angle={0.32} penumbra={0.6} intensity={60} distance={12} />
      <pointLight ref={back} position={[0, 3, -2]} color={song.album.palette.accent} intensity={25} distance={10} />
    </>
  );
}
