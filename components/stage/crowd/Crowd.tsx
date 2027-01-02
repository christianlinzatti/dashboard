"use client";

import { taktVon } from "@/lib/dance/zeit";
import { duellLookAt } from "@/lib/stage/duell";
import { gruppenAt } from "@/lib/stage/gruppen";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Vector2,
  Vector3,
  type Mesh,
  type Points,
  type ShaderMaterial,
} from "three";
import type { Choreography } from "@/lib/dance/typen";
import { rng } from "@/lib/dance/rng";
import { singAlongAt } from "@/lib/show/singalong";
import { rufAt } from "@/lib/stage/rufe";
import { neckCheerAt } from "@/lib/stage/musiker/zusammenspiel";
import { fountainHeartReply } from "@/lib/stage/sparks";
import { squeezeSpots } from "@/lib/stage/groesse";
import { umbauMenge } from "@/lib/stage/umbaupause";
import { armInArmAt } from "@/lib/stage/arminarm";
import { scheinOf } from "@/lib/stage/fankurve";
import { geldregenAt } from "@/lib/stage/geldregen";
import { ohohoAt, reaktionAt, spannungAt } from "@/lib/stage/menge-rufe";
import { doubletimeAt } from "@/lib/stage/doubletime";
import { sprungTempo } from "@/lib/stage/menge-tempo";
import { PIT_LICHT, pitAt, sprungAt } from "@/lib/stage/pits";
import { chorusLeapAt, clapRateAt, clapThrowAt, crowdAt, crowdKindsAt, crowdSpots, lieblingSingAt } from "@/lib/stage/crowd";
import { audioDrive, crowdWithAudio } from "@/lib/stage/audio-map";
import { crowdWithDynamik } from "@/lib/stage/dynamik";
import { transitionAt } from "@/lib/stage/transition";
import { HOUSE_ON_CROWD } from "@/lib/stage/vorspann";
import { chantName, vorspannChant } from "@/lib/stage/vorspann-show";
import { songContext, useSongContext } from "@/lib/song-context/store";
import {
  encoreBandsAt,
  encoreBlinkAt,
  encoreCalls,
  encoreFistAt,
  encoreLeapAt,
  leadSignAt,
  signRaiseAt,
  signSpinAt,
  signBowAt,
  signWiggleAt,
  thumbsUpAt,
  shoulderPatAt,
  patBackAt,
  signLaughAt,
  neighborLaughAt,
  LAUGH_BACK,
  signThanksAt,
  THANKS_NOD,
  THANKS_TURN,
  frontRowLeapAt,
  frontHandsAt,
  signTossAt,
  nameCalls,
  singersOf,
} from "@/lib/stage/name-calls";
import { leadSignTile } from "@/lib/stage/fan-signs";
import { FAN_SIGN, fanHolder } from "@/lib/show/fan-geschichte";
import {
  cupSparkAt,
  starGlitterHeadsAt,
  starGlitterLookAt,
  starGlitterCatchAt,
  starGlitterShowAt,
  starGlitterLeanAt,
  starGlitterSnapAt,
  STAR_GLITTER_PEEK,
  STAR_GLITTER_SHOW_LOOK,
  STAR_GLITTER_LOOK,
  STAR_GLITTER_HEAD_RADIUS,
  STAR_BURST_RAYS,
  STAR_RAY_HEIGHT,
  STAR_TINT_BANDS,
  STAR_TINT_LEN,
  STAR_TINT_SPREAD,
} from "@/lib/stage/laser-glitzer";
import type { Theme } from "@/lib/stage/themes";
import { umgebungMs, type Frame } from "../types";
import { publikumsMarke } from "./marke";
import { BASE_Y, MAX, MOTION, personGeometry, SIGN_HOLDERS_MAX, THUMB_AT } from "./shared";
import { FanSigns } from "./FanSigns";
import { CrowdProps } from "./CrowdProps";
import { BildProps } from "./BildProps";
import { Schirme } from "./Schirme";
import { bildPublikumAt, schirmTraeger } from "@/lib/stage/bild-publikum";
import type { Bildflaeche } from "@/lib/stage/himmelsbild";
import { useShaderArgs } from "../shader-args";
import type { LightFrame, CrowdFrame } from "@/lib/stage/typen";
import { SPOT_HAND_RADIUS } from "@/lib/stage/laser-name";
import { HEART_RAIN_RADIUS, heartRainAt, LASER_POINT, SPARK_HEART_CENTER } from "@/lib/stage/laser-funken";

/** Publikum ohne Wiedergabe: ruhig, Armbänder glimmen */
const CROWD_IDLE: CrowdFrame = {
  hands: 0,
  jump: 0,
  phones: 0,
  bands: 0.1,
  bandMode: 0,
  sway: 0.3,
  mosh: 0,
  lighter: 0,
  clap: 0,
  wave: 0,
  circle: 0,
  balls: 0,
  surf: 0,
};

/** Lichtfleck im Herzschlag: die Hände darunter blitzen weiß mit */
const WHITE = new Color("#ffffff");

/**
 * Publikum vor der Bühne: Silhouetten (ein Draw-Call, Bewegung im Vertex-Shader) mit Handylichtern und
 * LED-Armbändern. Was die Menge tut, bestimmt die Publikums-Regie (lib/stage/crowd.ts) – zustandslos aus der Songzeit.
 */
export function Crowd({
  count,
  jumpScale = 1,
  choreo,
  theme,
  dark,
  accent,
  frameRef,
  lightsRef,
  signs = [],
  runway = false,
  balls = false,
  laserSpot = false,
  micPair = false,
  depth = 1,
  regen = 0,
  bild,
}: {
  /** Regen auf der Freiluftbühne (0..1): Schirme und Capes */
  regen?: number;
  /** wo Bilder zum Songthema zu sehen sind (LED-Wand, Himmel): die Menge reagiert darauf (lib/stage/bild-publikum.ts) */
  bild: Bildflaeche;
  /** Tiefe des Publikumsbereichs 0..1 (Größe der Bühne, lib/stage/groesse.ts): kleiner = näher an der Bühne */
  depth?: number;
  /** Gitarre und Bass in der Band (gemeinsames Mikrofon): zum Hälse-Stoß jubelt das Publikum kurz auf */
  micPair?: boolean;
  /** Laser zeichnen den Lichtfleck zum letzten Ton (dann leuchten die Hände darunter mit) */
  laserSpot?: boolean;
  /** Laufsteg mit B-Bühne: dort steht niemand */
  runway?: boolean;
  /** Bühne mit Wasserbällen (Open Air, große Hallen) */
  balls?: boolean;
  /** Texte der Fan-Schilder (leer: keine) */
  signs?: string[];
  count: number;
  /** Stimmung: so viel mehr bzw. weniger springen die Leute (1 = wie geplant, lib/show/stimmung.ts) */
  jumpScale?: number;
  choreo: Choreography;
  theme: Theme;
  dark: string;
  accent: string;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
}) {
  const n = Math.min(count, MAX);
  const size = useThree((s) => s.size);
  const people = useRef<ShaderMaterial>(null);
  const lights = useRef<ShaderMaterial>(null);

  const { bodies, points, holders, schirme } = useMemo(() => {
    const spots = crowdSpots(MAX, rng("publikum").next);
    const spot = new Float32Array(MAX * 3);
    const rand = new Float32Array(MAX * 4);
    for (let i = 0; i < MAX; i++) {
      spot.set(spots.subarray(i * 7, i * 7 + 3), i * 3);
      rand.set(spots.subarray(i * 7 + 3, i * 7 + 7), i * 4);
    }
    squeezeSpots(spot, depth);
    const base = personGeometry({ thumb: true });
    const bodies = new InstancedBufferGeometry();
    bodies.setAttribute("position", base.getAttribute("position"));
    bodies.setAttribute("normal", base.getAttribute("normal"));
    bodies.setAttribute("aPart", base.getAttribute("aPart"));
    bodies.setAttribute("aSpot", new InstancedBufferAttribute(spot, 3));
    bodies.setAttribute("aRand", new InstancedBufferAttribute(rand, 4));

    // zwei Lichtpunkte je Person: Handy (rechte Hand) und Armband (linkes Handgelenk)
    const points = new BufferGeometry();
    const dup = (src: Float32Array, w: number) => {
      const out = new Float32Array(MAX * 2 * w);
      for (let i = 0; i < MAX; i++) for (let k = 0; k < 2; k++) out.set(src.subarray(i * w, i * w + w), (i * 2 + k) * w);
      return out;
    };
    points.setAttribute("position", new BufferAttribute(new Float32Array(MAX * 2 * 3), 3));
    points.setAttribute("aSpot", new BufferAttribute(dup(spot, 3), 3));
    points.setAttribute("aRand", new BufferAttribute(dup(rand, 4), 4));
    points.setAttribute(
      "aKind",
      new BufferAttribute(
        Float32Array.from({ length: MAX * 2 }, (_, i) => i % 2),
        1,
      ),
    );
    // Schilder-Träger: vordere Reihen (nicht ganz am Rand), feste Auswahl
    const holderIdx: number[] = [];
    for (let i = 0; i < MAX && holderIdx.length < SIGN_HOLDERS_MAX; i++) {
      const [x, z] = [spot[i * 3]!, spot[i * 3 + 1]!];
      const r = Math.hypot(x, z);
      if (r > 5.4 && r < 9.5 && Math.abs(x) < 6) holderIdx.push(i);
    }
    // Silhouetten wissen, wer ein Schild trägt: Nummer des Trägers ab 1 (sichtbar bis uSignCount), sonst 0
    const sign = new Float32Array(MAX);
    holderIdx.forEach((i, k) => (sign[i] = k + 1));
    bodies.setAttribute("aSign", new InstancedBufferAttribute(sign, 1));
    const holders = {
      spot: Float32Array.from(holderIdx.flatMap((i) => [...spot.subarray(i * 3, i * 3 + 3)])),
      rand: Float32Array.from(holderIdx.flatMap((i) => [...rand.subarray(i * 4, i * 4 + 4)])),
      idx: holderIdx,
    };
    // wer einen Schirm dabeihat: Silhouetten und Lichter wissen es (der Arm geht hoch), die Schirme selbst stehen in Schirme.tsx
    const schirm = schirmTraeger(spot, holderIdx);
    bodies.setAttribute("aSchirm", new InstancedBufferAttribute(schirm, 1));
    points.setAttribute("aSchirm", new BufferAttribute(dup(schirm, 1), 1));
    return { bodies, points, holders, schirme: { spot, rand, schirm } };
  }, [depth]);
  // nur Träger, die in dieser Qualitätsstufe auch im Publikum stehen; weniger bei kleinem Publikum
  const signHolders = useMemo(() => {
    const visible = holders.idx.filter((i) => i < n).length;
    const count = Math.min(visible, n >= 300 ? SIGN_HOLDERS_MAX : 6);
    return { spot: holders.spot, rand: holders.rand, count };
  }, [holders, n]);
  // Geschichte im Publikum (lib/show/fan-geschichte.ts): welcher Träger der Fan ist (je Song näher an der Bühne) und
  // welche Kachel sein Schild hat; zur Zugabe verlässt er die Menge, sobald er auf die Bühne geht
  const fanStep = choreo.fan?.step;
  const fanUp = !!choreo.fan?.buehne;
  const fanTile = signs.indexOf(FAN_SIGN);
  const fan = useMemo(() => {
    if (fanStep == null || fanTile < 0) return undefined;
    const dist = Array.from({ length: signHolders.count }, (_, i) =>
      Math.hypot(signHolders.spot[i * 3]!, signHolders.spot[i * 3 + 1]!),
    );
    const holder = fanHolder(dist, signHolders.count, { step: fanStep, buehne: fanUp });
    return holder >= 0 ? { holder, tile: fanTile } : undefined;
  }, [signHolders, fanStep, fanUp, fanTile]);
  // Anzahl je Qualitätsstufe/Bühne: die Plätze sind zufällig sortiert → jeder Anfangsteil ist gleichmäßig verteilt
  const bodyMesh = useRef<Mesh>(null);
  const lightPoints = useRef<Points>(null);
  // vor dem ersten Bild setzen und ein neues anfordern: bei angehaltener Szene (nur wenige Bilder) stünde sonst je nach
  // Zeitpunkt das volle oder das gekürzte Publikum im Bild
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    if (bodyMesh.current) (bodyMesh.current.geometry as InstancedBufferGeometry).instanceCount = n;
    lightPoints.current?.geometry.setDrawRange(0, n * 2);
    invalidate();
  }, [bodies, points, n, invalidate]);
  useEffect(
    () => () => {
      bodies.dispose();
      points.dispose();
    },
    [bodies, points],
  );

  // „Zugabe!“-Rufe nach den Namen (wie im Ton, lib/live/crowd-sound.ts)
  const song = useSongContext((st) => st.song);
  const encore = useMemo(() => (song ? encoreCalls(nameCalls(choreo, singersOf(song)), choreo) : []), [choreo, song]);
  // Sprechchor mit dem Künstlernamen im Vorspann (lib/stage/vorspann-show.ts): dieselben Fäuste wie beim „Zugabe!“
  const chant = useMemo(() => (song ? vorspannChant(choreo, chantName(song)) : []), [choreo, song]);
  // Kachel mit dem Namen des Leads (Schilder zum Schluss)
  const leadTile = leadSignTile(signs, song?.artists[0]?.name);
  // Farbe des Leads (Armbänder zum Sprung)
  const leadColor = song ? singersOf(song)[0]?.color : undefined;
  const shared = useMemo(
    () => ({
      // zur gezeigten Glitzer-Flocke vorbeugen (toWorld): auch im Shader der Handys und Armbänder, die gehen mit
      uGlitterLean: { value: 0 },
      // … und fotografieren sie (Blitz im Shader der Handys, danach der Blick aufs Display)
      uGlitterSnap: { value: 0 },
      // Flocke greifen, fangen und zeigen (armAngle/armRoll): die Armbänder am Handgelenk gehen mit
      uGlitterLook: { value: 0 },
      uGlitterCatch: { value: 0 },
      uGlitterShow: { value: 0 },
      // Duell im Instrumentalteil (toWorld): die Menge dreht sich zu dem, der dran ist (duellLookAt) – Handys mit
      uDuelFrom: { value: new Vector2() },
      uDuelTo: { value: new Vector2() },
      uDuelBeats: { value: 0 },
      uDuelLook: { value: 0 },
      uBeats: { value: 0 },
      uTakt: { value: 4 },
      uTime: { value: 0 },
      uRufe: { value: new Vector3() },
      uReakt: { value: new Vector3() },
      uHands: { value: 0 },
      uJump: { value: 0 },
      uPhones: { value: 0 },
      uSway: { value: 0 },
      uMosh: { value: 0 },
      uClap: { value: 0 },
      // Zuschauergruppen (gruppenAt): prep() liest sie, darum auch für Handys und Armbänder
      uTeam: { value: 0 },
      uTeamSides: { value: new Vector2() },
      uWave: { value: 0 },
      uSing: { value: 0 },
      uArme: { value: 0 },
      uCircle: { value: 0 },
      // Moshkreis und Wall of Death (pitAt): x wie weit der Platz offen steht, y wie sehr gemosht wird, z 1 = Wall
      uKreis: { value: new Vector3() },
      uRap: { value: new Vector2() },
      uRunway: { value: runway ? 1 : 0 },
      uExitAge: { value: -1 },
      uSwing: { value: 0 },
      uFist: { value: 0 },
      uLeap: { value: 0 },
      uRaise: { value: 0 },
      uFrontLeap: { value: 0 },
      uFrontHold: { value: 0 },
      uFrontUp: { value: 0 },
      // Schilderträger (x, z): ihre Nachbarn in der vordersten Reihe fassen zum Schluss den Ellbogen
      uHolders: {
        value: Array.from(
          { length: SIGN_HOLDERS_MAX },
          (_, k) => new Vector2(holders.spot[k * 3] ?? 99, holders.spot[k * 3 + 1] ?? 99),
        ),
      },
      uHolderCount: { value: 0 },
      uSignBow: { value: 0 },
      uRain: { value: 0 },
      uThumbs: { value: 0 },
      uPat: { value: 0 },
      uPatTap: { value: 0 },
      uPatSide: { value: 0 },
      uClapThrow: { value: 0 },
      uChorusLeap: { value: 0 },
      uCheer: { value: 0 },
      uFountCheer: { value: 0 },
      uFountPump: { value: 0 },
      uFountClap: { value: 0 },
      uFountCatch: { value: 0 },
      uFountHeart: { value: 0 },
      uPatBack: { value: 0 },
      uLaugh: { value: 0 },
      uLaughReply: { value: 0 },
      uPatBackTap: { value: 0 },
      uClapRate: { value: 1 },
      uSprung: { value: 1 },
      // Fassungen von Klatschen, Springen und Händen (crowdKindsAt): prep() liest sie, darum auch für Handys und Armbänder
      uClapKind: { value: 0 },
      uJumpKind: { value: 0 },
      uHandsKind: { value: 0 },
      // Regenschirme (schirmAuf in main)
      uSchirme: { value: 0 },
      uPunch: { value: 0 },
      uBaseY: { value: BASE_Y },
      uCam: { value: new Vector3() },
      uFogColor: { value: new Color(dark) },
      uFogFar: { value: theme.fogFar },
    }),
    [dark, theme.fogFar, runway, holders],
  );
  const peopleUniforms = useMemo(
    () => ({
      ...shared,
      uColor: { value: new Color(dark).lerp(new Color(accent), 0.1) },
      uGlow: { value: new Color(accent) },
      uEnergy: { value: 0.5 },
      uBlind: { value: 0 },
      uSchein: { value: new Color(0, 0, 0) },
      uCapColor: { value: new Color(accent) },
      // Schilder zum Schluss: alle zeigen den Namen des Leads (Kachel) und wippen im Takt der Klatscher
      uLeadSign: { value: 0 },
      uSignToss: { value: 0 },
      uSignRaise: { value: 0 },
      uSignSpin: { value: 0 },
      uSignWiggle: { value: 0 },
      uSpot: { value: 0 },
      uSpotColor: { value: new Color() },
      uSpotPos: { value: new Vector3(...LASER_POINT) },
      uLeadTile: { value: 0 },
      uSignCount: { value: 0 },
      // Fan der Geschichte im Publikum: Nummer seines Trägers (ab 1, 0 = keiner) und ob er auf der Bühne ist
      uFanSign: { value: 0 },
      uFanGone: { value: 0 },
      uRegen: { value: 0 },
      uThanksLook: { value: 0 },
      uThanksNod: { value: 0 },
      // Flitter aus dem Stern landen auf den Köpfen darunter: Haare und Kappen funkeln in den Farben der Strahlen
      uGlitter: { value: 0 },
      uGlitterSeed: { value: 0 },
      uGlitA: { value: new Color() },
      uGlitB: { value: new Color() },
      uGlitC: { value: new Color() },
    }),
    [shared, dark, accent],
  );
  const lightUniforms = useMemo(
    () => ({
      ...shared,
      uBands: { value: 0 },
      uBandMode: { value: 0 },
      uA: { value: new Color(accent) },
      uB: { value: new Color(accent) },
      uC: { value: new Color(accent) },
      uPhoneColor: { value: new Color(theme.id === "jazz" || theme.id === "kathedrale" ? "#ffcf8a" : "#f2f6ff") },
      uLighter: { value: 0 },
      uFunkeln: { value: 0 },
      uLead: { value: new Color(leadColor ?? accent) },
      uBlink: { value: 0 },
      uStarBurst: { value: 0 },
      uPx: { value: 500 },
    }),
    [shared, accent, theme.id, leadColor],
  );

  useFrame(({ camera, gl }) => {
    const f = frameRef.current;
    // Audio-Mapping: Bass trägt das Springen, Gesang das Mitsingen, Höhen die Armbänder (nur mit Mikrofon)
    const live = songContext.getState();
    const drive = audioDrive(live.live, f.songMs);
    const b = live.song && f.playing ? bildPublikumAt(live.song, f.t, bild) : undefined;
    const { crowd, sing } = crowdWithAudio(
      f.playing
        ? crowdAt(choreo, f.t, { dropMs: f.dropMs, pause: f.pause, crewClap: f.crewClap, backing: f.crowdBacking, bild: b })
        : f.umbau && f.umbau.w > 0
          ? umbauMenge(f.umbau.ms, CROWD_IDLE)
          : CROWD_IDLE,
      // Mitsing-Moment im letzten Refrain; Hintergrundstimmen singt die Menge etwas leiser mit; Antworten im
      // Call-and-Response ruft sie voll
      // Call-and-Response ruft sie voll; den Fan-Liebling singt sie ab der ersten Zeile mit (Live-Wissen)
      f.playing
        ? Math.max(
            singAlongAt(choreo.singAlong, f.songMs, choreo.beatMs),
            f.crowdBacking ?? 0,
            rufAt(choreo.rufe, f.songMs),
            lieblingSingAt(choreo, f.songMs),
          )
        : 0,
      drive,
      // Gedächtnis der leisen Stelle (Director) – für den Wiedereinsatz danach
      f.quietMemory ?? 0,
    );
    // Breakdown und A cappella (lib/stage/dynamik.ts): die Menge wartet bzw. leuchtet nur noch mit den Handys
    const c = crowdWithDynamik(crowd, f.dynamik);
    // gemeinsame Uniforms (beide Materialien teilen dieselben Objekte) über das Material setzen
    const u = people.current?.uniforms;
    if (!u) return;
    u.uBeats!.value = (f.taktMs + umgebungMs(f) - f.t) / choreo.beatMs;
    u.uTakt!.value = taktVon(choreo);
    u.uSprung!.value = sprungTempo(choreo);
    u.uTime!.value = umgebungMs(f) / 1000;
    u.uHands!.value = c.hands;
    u.uJump!.value = Math.min(1, c.jump * jumpScale);
    u.uPhones!.value = c.phones;
    u.uSway!.value = c.sway;
    u.uSchirme!.value = u.uRegen!.value = Math.max(regen, b?.regen ?? 0);
    u.uMosh!.value = c.mosh;
    u.uClap!.value = c.clap;
    const team = f.playing ? gruppenAt(choreo, f.t) : null;
    u.uTeam!.value = team?.amount ?? 0;
    if (team) (u.uTeamSides!.value as Vector2).set(team.links, team.rechts);
    const kinds = crowdKindsAt(choreo, f.t);
    u.uClapKind!.value = kinds.clap;
    u.uJumpKind!.value = kinds.jump;
    u.uHandsKind!.value = kinds.hands;
    u.uWave!.value = c.wave;
    u.uCircle!.value = c.circle;
    const kreis = f.playing ? pitAt(choreo, f.t) : null;
    // „Alle runter!“: statt Platz zu machen gehen alle in die Hocke; Geldregen: alle greifen nach den Scheinen
    const runter = kreis?.art === "runter";
    const geld = f.playing ? geldregenAt(choreo, f.t) : 0;
    (u.uKreis!.value as Vector3).set(
      runter ? 0 : (kreis?.offen ?? 0),
      runter ? 0 : (kreis?.mosh ?? 0),
      kreis?.art === "wall" ? 1 : 0,
    );
    (u.uRap!.value as Vector2).set(runter ? kreis.offen : 0, geld);
    // Arm in Arm: alle schunkeln gemeinsam, die Arme um die Nachbarn
    const arme = f.playing ? (armInArmAt(choreo, f.t)?.tanz ?? 0) : 0;
    u.uArme!.value = arme;
    // … ebenso beim „Ohoho“; vor dem Drop zappeln die Hände, nach der Punchline jubeln vorne einige
    const oho = f.playing ? ohohoAt(choreo, f.t) : 0;
    (u.uRufe!.value as Vector3).set(oho, f.playing ? spannungAt(choreo, f.t) : 0, f.playing ? doubletimeAt(choreo, f.t) : 0);
    const reaktion = f.playing ? reaktionAt(choreo, f.songMs - live.playback.offsetMs) : null;
    (u.uReakt!.value as Vector3).set(reaktion?.arme ?? 0, reaktion?.sprung ?? 0, reaktion?.nr ?? 0);
    u.uSing!.value = Math.max(sing, arme, oho);
    // Feuerzeuge/Taschenlampen schwenken im Takt
    u.uSwing!.value = c.lighter;
    // „Zugabe!“ nach den Namensrufen (bzw. der Sprechchor im Vorspann): Fäuste im Takt der Rufe
    const fist = f.playing ? encoreFistAt(f.t < (choreo.vorspann?.einsatzMs ?? 0) ? chant : encore, f.t) : null;
    u.uFist!.value = fist?.weight ?? 0;
    u.uPunch!.value = fist?.punch ?? 0;
    // … und zum letzten „be!“ springen alle gemeinsam
    u.uLeap!.value = f.playing ? Math.max(encoreLeapAt(encore, f.t), 1.6 * sprungAt(choreo, f.t)) : 0;
    // … mit hochgereckten Armbändern in den Farben des Leads
    u.uRaise!.value = f.playing ? encoreBandsAt(encore, f.t) : 0;
    // Abgang: Sekunden seit Beginn (der Applaus läuft von vorn nach hinten durch), sonst −1
    const exitMs = f.playing ? transitionAt(choreo, f.t).exitMs : null;
    u.uExitAge!.value = exitMs === null ? -1 : exitMs / 1000;
    // Saallicht im Vorspann: warmes Licht auf die Menge (wie ein schwacher Blinder)
    u.uBlind!.value = Math.max(
      lightsRef.current?.blinders ?? 0,
      HOUSE_ON_CROWD * (lightsRef.current?.house ?? 0),
      PIT_LICHT * Math.max(kreis?.offen ?? 0, 0.8 * arme),
    );
    // Schein des Wandbilds (Blitz, Feuerwerk, Feuer) oder der Bengalos
    const schein = scheinOf(lightsRef.current);
    (u.uSchein!.value as Color).set(schein.farbe).multiplyScalar(schein.level);
    u.uLeadSign!.value = f.playing ? leadSignAt(encore, f.t, choreo.durationMs ?? 0) : 0;
    u.uSignToss!.value = f.playing ? signTossAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : 0;
    u.uSignRaise!.value = f.playing ? signRaiseAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : 0;
    u.uSignSpin!.value = f.playing ? signSpinAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : 0;
    u.uSignBow!.value = f.playing ? signBowAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : 0;
    u.uSignWiggle!.value = f.playing ? signWiggleAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : 0;
    u.uThumbs!.value = f.playing ? thumbsUpAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : 0;
    // … und die Schilderträger nicken ihnen zum Dank zu
    const thanks = f.playing ? signThanksAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : null;
    u.uThanksLook!.value = thanks?.look ?? 0;
    const duel = f.playing ? duellLookAt(choreo, f.t) : null;
    u.uDuelLook!.value = duel?.look ?? 0;
    if (duel) {
      (u.uDuelFrom!.value as Vector2).set(duel.from[0], duel.from[1]);
      (u.uDuelTo!.value as Vector2).set(duel.to[0], duel.to[1]);
      u.uDuelBeats!.value = duel.beats;
    }
    u.uThanksNod!.value = thanks?.nod ?? 0;
    // … und der Nachbar, dem sie zunicken, klopft ihnen auf die Schulter
    const pat = f.playing ? shoulderPatAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : null;
    u.uPat!.value = pat?.reach ?? 0;
    u.uPatTap!.value = pat?.tap ?? 0;
    // … und klopfen danach einmal zurück
    const back = f.playing ? patBackAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : null;
    u.uPatBack!.value = back?.reach ?? 0;
    u.uLaugh!.value = f.playing ? signLaughAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : 0;
    // … und der Nachbar lacht zurück
    u.uLaughReply!.value = f.playing ? neighborLaughAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : 0;
    u.uPatBackTap!.value = back?.tap ?? 0;
    u.uPatSide!.value = pat?.side ?? back?.side ?? 0;
    // Anlauf: im letzten Takt vor dem Refrain klatscht die Menge doppelt so schnell
    u.uClapRate!.value = f.playing ? clapRateAt(choreo, f.t) : 1;
    // … und zum Refrain-Einsatz reißen die Klatscher die Arme hoch
    u.uClapThrow!.value = f.playing ? clapThrowAt(choreo, f.t) : 0;
    // … und die vorderen Reihen springen dabei einmal hoch
    u.uChorusLeap!.value = f.playing ? chorusLeapAt(choreo, f.t) : 0;
    // Hälse-Stoß von Gitarre und Bass am gemeinsamen Mikrofon: kurzer Jubel
    u.uCheer!.value = f.playing && micPair ? neckCheerAt(choreo, f.t) : 0;
    // Tänzer an den Funkenfontänen stoßen die Faust in die Luft: die vorderste Reihe davor jubelt mit
    const fountFist = f.playing && f.fist ? Object.values(f.fist)[0] : undefined;
    // … und zur Verbeugung der Tänzer reißt sie die Arme noch einmal hoch (ohne zu stoßen)
    const fountBow = f.playing && f.fountainBow ? (Object.values(f.fountainBow)[0] ?? 0) : 0;
    u.uFountCheer!.value = Math.max(fountFist?.amount ?? 0, fountBow);
    u.uFountPump!.value = fountFist?.pump ?? 0;
    // … und klatscht ihnen danach zu
    u.uFountClap!.value = f.playing ? (f.fountainClap ?? 0) : 0;
    // … und fängt die Kusshand der Tänzer, sobald sie geworfen ist
    const fountKiss = f.playing && f.fountainKiss ? Object.values(f.fountainKiss)[0] : undefined;
    u.uFountCatch!.value = fountKiss ? fountKiss.amount * fountKiss.toss : 0;
    // … und antwortet auf das Hände-Herz der Tänzer mit einem eigenen Herz
    const fountHeart = f.playing && f.fountainHeart ? (Object.values(f.fountainHeart)[0] ?? 0) : 0;
    u.uFountHeart!.value = fountainHeartReply(fountHeart);
    // … und zur ersten Silbe des letzten Namensrufs springt die vorderste Reihe gemeinsam hoch
    u.uFrontLeap!.value = f.playing ? frontRowLeapAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : 0;
    // … nach der Landung fasst sie sich an den Händen und reißt sie zum Songende hoch
    const hands = f.playing ? frontHandsAt(encore, f.t, choreo.durationMs ?? 0, choreo.beatMs) : null;
    u.uFrontHold!.value = hands?.hold ?? 0;
    u.uFrontUp!.value = hands?.up ?? 0;
    // Lichtfleck der Laser zum letzten Ton: die Hände darunter leuchten in der Laserfarbe mit
    const lz = lightsRef.current?.lasers;
    u.uSpot!.value = laserSpot && lz?.on ? (lz.title?.spot ?? 0) : 0;
    // … zum Herzschlag der Funken blitzt der Fleck weiß – die Hände darunter auch
    if (lz && u.uSpot!.value > 0) (u.uSpotColor!.value as Color).set(lz.color).lerp(WHITE, 0.5 * (lz.title?.pulse ?? 0));
    // … und wo die Funken des zerfallenen Herzens ankommen, leuchten die Hände kurz auf
    const tt = laserSpot && lz?.on ? lz.title : null;
    u.uRain!.value = tt?.collapseMs != null && tt.windowMs ? heartRainAt(tt.collapseMs / tt.windowMs) : 0;
    u.uLeadTile!.value = leadTile;
    u.uSignCount!.value = signHolders.count;
    u.uHolderCount!.value = signHolders.count;
    u.uFanSign!.value = fan ? fan.holder + 1 : 0;
    u.uFanGone!.value = fan && choreo.fan?.buehne && f.playing && f.t >= choreo.fan.buehne.inMs ? 1 : 0;
    (u.uCam!.value as Vector3).copy(camera.position);
    u.uEnergy!.value = f.energy;
    const l = lights.current?.uniforms;
    const lf = lightsRef.current;
    if (l) {
      // Stern aus dem Funken über der Menge: die Armbänder darunter blitzen in der Farbe des Strahls über ihnen auf
      l.uStarBurst!.value = tt?.collapseMs != null && tt.windowMs ? (cupSparkAt(tt.collapseMs / tt.windowMs)?.burst ?? 0) : 0;
      // … und wo seine Flitter landen, funkeln Haare und Kappen (Farben wie die Strahlen: Wand B, Signal, Wand A)
      const burst = l.uStarBurst!.value as number;
      u.uGlitter!.value = burst > 0 ? starGlitterHeadsAt(burst) : 0;
      u.uGlitterSeed!.value = burst;
      u.uGlitterLook!.value = burst > 0 ? starGlitterLookAt(burst) : 0;
      u.uGlitterCatch!.value = burst > 0 ? starGlitterCatchAt(burst) : 0;
      u.uGlitterShow!.value = burst > 0 ? starGlitterShowAt(burst) : 0;
      u.uGlitterLean!.value = burst > 0 ? starGlitterLeanAt(burst) : 0;
      u.uGlitterSnap!.value = burst > 0 ? starGlitterSnapAt(burst) : 0;
      if (burst > 0 && lf) {
        (u.uGlitA!.value as Color).set(lf.wall.colorB);
        (u.uGlitB!.value as Color).set(lf.signal.base);
        (u.uGlitC!.value as Color).set(lf.wall.colorA);
      }
      l.uBands!.value = c.bands;
      l.uBandMode!.value = c.bandMode;
      l.uLighter!.value = c.lighter;
      l.uFunkeln!.value = b?.feuerwerk ?? 0;
      l.uBlink!.value = f.playing ? encoreBlinkAt(encore, f.t, choreo.durationMs ?? 0) : 0;
      if (lf) {
        (l.uA!.value as Color).set(lf.wall.colorB);
        (l.uB!.value as Color).set(lf.signal.base);
        (l.uC!.value as Color).set(lf.wall.colorA);
      }
      const fov = "fov" in camera ? (camera.fov as number) : 36;
      l.uPx!.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360));
    }
    // für Tests und Debug: was das Publikum gerade tut
    const label = publikumsMarke(c, { arme, oho, pit: kreis, stampft: kinds.jump === 3, geld });
    if (gl.domElement.dataset.crowd !== label) gl.domElement.dataset.crowd = label;
    const reagiert = [
      u.uSchirme!.value > 0.3 && "schirme",
      (b?.feuerwerk ?? 0) > 0.3 && "wunderkerzen",
      (b?.sterne ?? 0) > 0.3 && "sternenlichter",
      (b?.strand ?? 0) > 0.3 && "strand",
      (b?.ballons ?? 0) > 0.3 && "ballons",
    ]
      .filter(Boolean)
      .join(" ");
    if (gl.domElement.dataset.crowdBild !== reagiert) gl.domElement.dataset.crowdBild = reagiert;
  });

  const shaderArgs1 = useShaderArgs({
    uniforms: peopleUniforms,
    vertexShader: /* glsl */ `
                attribute vec3 aSpot; attribute vec4 aRand; attribute float aPart; attribute float aSign, aSchirm;
                ${MOTION}
                uniform float uSignCount, uThanksLook, uThanksNod, uLaugh, uLaughReply, uFanSign, uFanGone, uRegen;
                varying vec3 vN; varying vec3 vW; varying vec3 vAlbedo; varying float vHand; varying float vHead;
                float hv(float x) { return fract(sin(x) * 43758.5453); }
                vec3 pick8(float k, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e, vec3 f, vec3 g, vec3 i) {
                  return k < 0.125 ? a : k < 0.25 ? b : k < 0.375 ? c : k < 0.5 ? d : k < 0.625 ? e : k < 0.75 ? f : k < 0.875 ? g : i;
                }
                uniform vec3 uCapColor;
                void main() {
                  vec3 p = position; vec3 nrm = normal;
                  // Kleidung, Haut, Haare je Person (gedeckte Farben – im Dunkeln wirken sie erst im Licht).
                  // Im Vertex-Shader gerechnet: dort ist die Genauigkeit hoch genug (sonst rauscht die Farbe pro Pixel).
                  float k1 = hv(aRand.z * 91.7 + aRand.w * 13.1); float k2 = hv(aRand.w * 57.3 + aRand.x * 7.7);
                  vec3 shirt = pick8(k1, vec3(0.08), vec3(0.14, 0.2, 0.32), vec3(0.36, 0.1, 0.12), vec3(0.22, 0.27, 0.16),
                    vec3(0.55), vec3(0.2, 0.15, 0.3), vec3(0.38, 0.27, 0.17), vec3(0.1, 0.3, 0.34));
                  vec3 skin = mix(vec3(0.62, 0.45, 0.35), vec3(0.24, 0.15, 0.1), k2);
                  vec3 hair = k2 < 0.3 ? vec3(0.45, 0.34, 0.2) : k2 < 0.6 ? vec3(0.16, 0.1, 0.06) : vec3(0.04);
                  bool cap = hv(aRand.x * 31.3) > 0.86;
                  vAlbedo = shirt;
                  if (aPart < 0.5 && position.y > 1.45) {
                    // Kopf: Gesicht zur Bühne, sonst Haare (oder Kappe)
                    bool face = normal.z > 0.35 && normal.y < 0.55;
                    vAlbedo = face ? skin : cap ? mix(uCapColor, vec3(0.8), step(0.5, k1)) * 0.6 : hair;
                  } else if (aPart > 0.5 && position.y < 1.12) {
                    vAlbedo = skin; // Unterarme und Hände
                  }
                  // Regencape mit Kapuze: knapp jeder Dritte ohne Schirm
                  float k3 = hv(aRand.y * 41.7 + aRand.z * 23.9);
                  if (aSchirm <= 0.0 && k3 < 0.32 * uRegen && vAlbedo != skin) {
                    float k4 = k3 / 0.32;
                    vAlbedo = k4 < 0.4 ? vec3(0.85, 0.66, 0.08) : k4 < 0.6 ? vec3(0.62, 0.72, 0.8) : k4 < 0.8 ? vec3(0.1, 0.32, 0.6) : vec3(0.7, 0.12, 0.12);
                  }
                  vHand = aPart > 0.5 && position.y < 1.12 ? 1.0 : 0.0;
                  vHead = aPart < 0.5 && position.y > 1.45 ? 1.0 : 0.0;
                  gSign = step(0.5, aSign) * step(aSign, uSignCount + 0.5);
                  prep(aSpot, aRand);
                  gSchirm = schirmAuf(aSchirm);
                  // Daumen: nur beim Daumen hoch zu sehen, sonst auf seinen Ansatz in der Hand zusammengezogen
                  if (aPart > 2.5) p = mix(vec3(${THUMB_AT.map((v) => v.toFixed(3)).join(", ")}), p, thumbShow());
                  if (aPart > 0.5) p = armXform(p, aPart < 1.5 ? -1.0 : 1.0, aRand);
                  else if (position.y > 1.45) {
                    // Kopf nickt um den Hals nach vorn (Gesicht zeigt +z)
                    // Schilderträger vorne danken den Nachbarn: Kopf zur Seite drehen und nicken (signThanksAt)
                    float thank = gSign * gFront;
                    float a = nod(aRand) + ${THANKS_NOD.toFixed(2)} * uThanksNod * thank;
                    // … und lacht beim Zurückklopfen dem Nachbarn zu: Kopf in den Nacken
                    a -= ${LAUGH_BACK.toFixed(2)} * uLaugh * thank;
                    // … der Nachbar, dem er zurückklopft, lacht kurz danach mit
                    a -= ${LAUGH_BACK.toFixed(2)} * uLaughReply * gFront * gNear * (1.0 - gSign) * step(0.5, gElbow * uPatSide);
                    // Glitzer aus dem Stern auf dem Kopf: kurz den Kopf in den Nacken, hoch zum Stern
                    a -= ${STAR_GLITTER_LOOK.toFixed(2)} * gGlit;
                    // … wer die Flocke fotografiert hat, schaut danach aufs eigene Display
                    a += ${STAR_GLITTER_PEEK.toFixed(2)} * glitPeek(aRand, aSpot.xy);
                    vec2 q = p.yz - vec2(1.45, 0.0);
                    p.yz = vec2(1.45, 0.0) + vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
                    nrm.yz = vec2(nrm.y * cos(a) - nrm.z * sin(a), nrm.y * sin(a) + nrm.z * cos(a));
                    float yaw = ${THANKS_TURN.toFixed(2)} * uThanksLook * thank;
                    // Flocke gefangen und gezeigt: Kopf zur offenen Hand (Seite der greifenden Hand)
                    yaw += ${STAR_GLITTER_SHOW_LOOK.toFixed(2)} * glitShow(aRand) * sign(aRand.z - 0.5);
                    p.xz = vec2(p.x * cos(yaw) + p.z * sin(yaw), -p.x * sin(yaw) + p.z * cos(yaw));
                    nrm.xz = vec2(nrm.x * cos(yaw) + nrm.z * sin(yaw), -nrm.x * sin(yaw) + nrm.z * cos(yaw));
                  }
                  // Schilderträger vorne: bei jedem Schulterklopfer kurz in den Knien eingefedert
                  p.y -= patDip() * gSign;
                  vW = toWorld(p, aSpot, aRand);
                  // gleiche Blickrichtung wie die Position (toWorld setzt sie; im Circle-Pit in Laufrichtung)
                  vec2 f = gFace;
                  vN = vec3(nrm.x * f.y + nrm.z * f.x, nrm.y, -nrm.x * f.x + nrm.z * f.y);
                  // Fan der Geschichte im Publikum: auf der Bühne – hier fehlt er (unter den Boden)
                  if (uFanGone > 0.5 && uFanSign > 0.5 && abs(aSign - uFanSign) < 0.5) vW.y -= 50.0;
                  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
                }
              `,
    fragmentShader: /* glsl */ `
                uniform vec3 uColor, uGlow, uSchein, uFogColor, uCam, uSpotColor, uSpotPos; uniform float uEnergy, uFogFar, uBlind, uSpot, uRain;
                uniform float uGlitter, uGlitterSeed; uniform vec3 uGlitA, uGlitB, uGlitC;
                varying vec3 vN; varying vec3 vW; varying vec3 vAlbedo; varying float vHand; varying float vHead;
                void main() {
                  vec3 n = normalize(vN);
                  vec3 albedo = mix(uColor, vAlbedo, 0.7);
                  // Bühnenlicht trifft die Vorderseite der vorderen Reihen; die Kamera sieht meist die Rücken → Silhouette mit Lichtkante
                  float front = smoothstep(12.0, 5.0, length(vW.xz));
                  float lit = max(dot(n, normalize(vec3(-vW.x, 1.2, -vW.z))), 0.0);
                  float rim = pow(1.0 - abs(dot(n, normalize(uCam - vW))), 2.5);
                  // Streiflicht von oben auf Köpfe und Schultern – sonst verschwinden die Rücken im dunklen Graben
                  float top = pow(max(n.y, 0.0), 1.5);
                  vec3 col = albedo * (0.18 + lit * front * 0.5 * (0.4 + uEnergy) + top * 0.45 * (0.5 + uEnergy))
                    + uGlow * (rim * 0.1 + top * 0.12 * (0.5 + uEnergy))
                    // Blinder strahlen warm über die Menge
                    + (vec3(1.0, 0.7, 0.4) * uBlind + uSchein) * (0.35 * lit * front + 0.25 * top) * (0.4 + albedo);
                  // Hände unter dem Lichtfleck der Laser (zum letzten Ton): leuchten in der Laserfarbe, als hielten sie das Licht
                  if (uSpot > 0.0) {
                    float near = smoothstep(${SPOT_HAND_RADIUS.toFixed(2)}, 0.3, distance(vW, uSpotPos));
                    near *= near; // wie Licht: nah am Fleck hell, nach außen rasch schwächer
                    col += uSpotColor * uSpot * near * (0.25 + 1.1 * vHand);
                  }
                  // Funken des zerfallenen Herzens landen in den Händen darunter: nur die Hände, warm-hell in der Laserfarbe
                  if (uRain > 0.0) {
                    float under = smoothstep(${HEART_RAIN_RADIUS.toFixed(2)}, 0.2, distance(vW.xz, vec2(${SPARK_HEART_CENTER[0].toFixed(3)}, ${SPARK_HEART_CENTER[2].toFixed(3)})));
                    col += mix(uSpotColor, vec3(1.0, 0.85, 0.6), 0.4) * uRain * under * 1.4 * vHand;
                  }
                  // Flitter aus dem Stern auf Haaren und Kappen darunter: einzelne Pünktchen funkeln in den Strahlfarben auf
                  if (uGlitter > 0.0 && vHead > 0.5) {
                    float under = smoothstep(${STAR_GLITTER_HEAD_RADIUS.toFixed(2)}, 0.3, distance(vW.xz, vec2(${SPARK_HEART_CENTER[0].toFixed(3)}, ${SPARK_HEART_CENTER[2].toFixed(3)})));
                    vec3 cell = floor(vW * 60.0);
                    float h1 = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
                    // jedes Pünktchen blitzt zu seiner Zeit (aus der Songzeit, nicht der Uhr)
                    float twinkle = step(0.84, fract(h1 * 7.31 + uGlitterSeed * 3.0));
                    vec3 glit = h1 < 0.33 ? uGlitA : h1 < 0.66 ? uGlitB : uGlitC;
                    col += mix(glit, vec3(1.0), 0.3) * twinkle * uGlitter * under * (0.4 + 0.6 * top) * 2.0;
                  }
                  float fog = smoothstep(9.0, uFogFar, distance(uCam, vW));
                  gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
                }
              `,
  });
  const shaderArgs2 = useShaderArgs({
    uniforms: lightUniforms,
    vertexShader: /* glsl */ `
                attribute vec3 aSpot; attribute vec4 aRand; attribute float aKind, aSchirm;
                ${MOTION}
                uniform float uBands, uBandMode, uPx, uFogFar, uLighter, uBlink, uStarBurst, uFunkeln;
                uniform vec3 uA, uB, uC, uPhoneColor, uLead;
                varying vec3 vColor; varying float vStern;
                float h(float x) { return fract(sin(x) * 43758.5453); }
                void main() {
                  float side = aKind < 0.5 ? 1.0 : -1.0;
                  // Handy an der Hand, Armband am Handgelenk
                  float len = aKind < 0.5 ? ARM + 0.06 : ARM * 0.86;
                  prep(aSpot, aRand);
                  gSchirm = schirmAuf(aSchirm);
                  vStern = 0.0;
                  vec3 p = armXform(vec3(side * SHOULDER.x, SHOULDER.y - len, 0.0), side, aRand);
                  vec3 w = toWorld(p, aSpot, aRand);
                  float level; vec3 col; float size;
                  if (aKind < 0.5) {
                    // Feuerzeug: warm, flackernd, etwas größer; sonst Handy-Display
                    float flicker = 0.7 + 0.3 * sin(uTime * 11.0 + aRand.x * 50.0) * sin(uTime * 7.3 + aRand.z * 30.0);
                    // Displays unterschiedlich hell (Winkel zur Kamera, Helligkeit des Handys) – einzelne Lichter statt Meer
                    float screen = 0.55 + 0.45 * h(aRand.w * 71.3 + aRand.x * 9.1);
                    // Ballade: gut jeder Dritte hält statt eines Feuerzeugs die Handy-Taschenlampe hoch (ruhig, kalt, größer)
                    float torch = step(0.62, h(aRand.z * 13.7 + aRand.y * 3.1)) * uLighter;
                    level = hasPhone(aRand) * screen * mix(0.75 + 0.25 * sin(uTime * 2.0 + aRand.x * 40.0), mix(flicker, 1.1, torch), uLighter);
                    col = mix(mix(uPhoneColor, vec3(1.0, 0.62, 0.22), uLighter), vec3(0.92, 0.96, 1.0), torch);
                    size = mix(mix(0.075, 0.095, uLighter), 0.115, torch);
                    // wer den Schirm hält, hält kein Handy
                    level *= 1.0 - gSchirm;
                    // Feuerwerk auf der Wand: Wunderkerze statt Handy – sprüht zwölfmal je Sekunde neue Funken
                    float kerze = hasPhone(aRand) * step(aRand.x, uFunkeln) * (1.0 - gSchirm);
                    if (kerze > 0.5) {
                      float bild = floor(uTime * 12.0) + aRand.z * 91.0;
                      level = 0.95 + 0.35 * h(bild);
                      col = vec3(1.0, 0.82, 0.5);
                      size = 0.34;
                      vStern = 1.0 + h(bild * 1.7);
                    }
                    // Fotoblitz: selten, kurz (1/6 s), nur wer eine Hand oben hat, nur in energiereichen Teilen
                    float up = max(hasPhone(aRand), handsUp(aRand));
                    float busy = smoothstep(0.4, 0.8, max(uHands, uJump)) * (1.0 - uLighter);
                    float flash = up * busy * (1.0 - kerze) * step(0.9993, h(floor(uTime * 6.0) * 1.13 + aRand.x * 131.0 + aRand.z * 17.0));
                    if (flash > 0.0) { level = 1.8; col = vec3(1.0); size = 0.17; }
                    // zur Glitzer-Flocke vorgebeugt: jeder fotografiert sie einmal, zu seinem eigenen Zeitpunkt (glitterSnapFlash)
                    if (uGlitterSnap > 0.0) {
                      float d = glitSnapD(aRand);
                      float snap = d > 0.0 && d < 1.0 ? (1.0 - d) * step(0.3, glitLean(aRand, aSpot.xy)) : 0.0;
                      level = mix(level, 1.8, snap);
                      col = mix(col, vec3(1.0), step(0.01, snap));
                      size = mix(size, 0.17, snap);
                    }
                  } else {
                    float sparkle = step(0.62, h(floor(uBeats * 2.0) * 1.37 + aRand.x * 37.0));
                    float pulse = 0.3 + 0.7 * pow(1.0 - fract(uBeats), 2.0);
                    float wave = 0.15 + 0.85 * pow(0.5 + 0.5 * sin(aSpot.x * 0.9 - uBeats * PI * 0.5), 3.0);
                    // Ringe: laufen auf jedem Schlag von der Bühne nach hinten durch die Halle
                    float rings = 0.12 + 0.88 * pow(0.5 + 0.5 * cos((length(aSpot.xy) * 0.55 - fract(uBeats)) * 2.0 * PI), 8.0);
                    // Farbfelder: die Menge in drei Keile geteilt, die Farben wandern jeden Takt einen Keil weiter
                    float slice = mod(floor((atan(aSpot.x, aSpot.y) / 2.0 + 0.5) * 3.0) + floor(uBeats / uTakt), 3.0);
                    level = uBands * (uBandMode < 0.5 ? sparkle : uBandMode < 1.5 ? pulse : uBandMode < 2.5 ? wave
                      : uBandMode < 3.5 ? 0.75 + 0.25 * pow(1.0 - fract(uBeats), 2.0) : rings);
                    // Zuschauergruppen: die Armbänder leuchten auf der Seite, die dran ist
                    level *= mix(1.0, 0.12 + 1.2 * gTeam, uTeam);
                    col = uBandMode > 3.5 ? uA : uBandMode > 2.5 ? (slice < 0.5 ? uA : slice < 1.5 ? uB : uC) : aRand.w < 0.5 ? uA : uB;
                    size = 0.06;
                    // Sprung zur Zugabe: alle Armbänder leuchten in den Farben des Leads (Farbe und hellerer Ton)
                    vec3 lead = aRand.w < 0.5 ? uLead : mix(uLead, vec3(1.0), 0.45);
                    float glow = 0.85 + 0.25 * sin(uTime * 9.0 + aRand.x * 40.0);
                    level = mix(level, glow, uRaise);
                    // danach im Applaus: blitzen auf jedem Klatscher auf (wie die Hände in armRoll)
                    float hit = klatscher();
                    level = mix(level, 0.2 + 1.1 * hit, uBlink * (1.0 - uRaise));
                    col = mix(col, lead, max(uRaise, uBlink));
                    size = mix(size, 0.085, max(uRaise, uBlink));
                    if (uStarBurst > 0.0) {
                      // unter dem Stern (starRayTint): der Strahl über dieser Person – je weiter seitlich, desto flacher –
                      // färbt sich ein, und in diesem Moment blitzt das Armband in seiner Farbe auf
                      vec2 d = aSpot.xy - vec2(${SPARK_HEART_CENTER[0].toFixed(3)}, ${SPARK_HEART_CENTER[2].toFixed(3)});
                      float under = smoothstep(${HEART_RAIN_RADIUS.toFixed(2)}, ${(HEART_RAIN_RADIUS * 0.6).toFixed(2)}, length(d));
                      float ray = mod(floor(atan(d.x, ${STAR_RAY_HEIGHT.toFixed(2)}) / ${((2 * Math.PI) / STAR_BURST_RAYS).toFixed(4)} + 0.5) + ${STAR_BURST_RAYS.toFixed(1)}, ${STAR_BURST_RAYS.toFixed(1)});
                      float band = mod(ray, ${STAR_TINT_BANDS.toFixed(1)});
                      float u = clamp((uStarBurst - ray / ${(STAR_BURST_RAYS - 1).toFixed(1)} * ${STAR_TINT_SPREAD.toFixed(3)}) / ${STAR_TINT_LEN.toFixed(3)}, 0.0, 1.0);
                      float flash = sin(PI * u) * under;
                      col = mix(col, band < 0.5 ? uA : band < 1.5 ? uB : uC, step(0.05, flash));
                      level = max(level, 1.4 * flash);
                      size = mix(size, 0.1, flash);
                    }
                  }
                  float near = smoothstep(1.2, 2.1, distance(aSpot.xy, uCam.xz));
                  float fog = 1.0 - 0.7 * smoothstep(9.0, uFogFar, distance(uCam, w));
                  vColor = col * level * near * fog;
                  vec4 mv = viewMatrix * vec4(w, 1.0);
                  mv.z += 0.09; // ein Stück zur Kamera: das Licht sitzt außen am Arm, nicht im Arm
                  gl_Position = projectionMatrix * mv;
                  gl_PointSize = step(0.02, level) * size * uPx / max(-mv.z, 0.1);
                }
              `,
    fragmentShader: /* glsl */ `
                varying vec3 vColor; varying float vStern;
                void main() {
                  vec2 q = gl_PointCoord - 0.5;
                  float d = length(q);
                  if (vStern > 0.5) {
                    // Wunderkerze: heller Kern, davon weg fliegen Funken auf 13 Strahlen verschieden weit
                    float a = (atan(q.y, q.x + 0.0001) / 6.28318 + 0.5) * 13.0 + vStern * 7.0;
                    float weit = 0.16 + 0.32 * fract(sin(floor(a) * 12.9898 + floor(vStern * 90.0)) * 43758.5453);
                    float strahl = smoothstep(0.5, 0.1, abs(fract(a) - 0.5) * (1.0 + 9.0 * d)) * smoothstep(weit, weit * 0.4, d);
                    float kern = smoothstep(0.12, 0.0, d);
                    gl_FragColor = vec4(vColor * (0.75 * strahl + 1.6 * kern), 1.0);
                    return;
                  }
                  gl_FragColor = vec4(vColor * smoothstep(0.5, 0.05, d), 1.0);
                }
              `,
  });
  return (
    <group>
      {/* Graben: dunkelt den Boden unter der Menge ab (sie steht tiefer als die Bühne) */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.252}>
        <ringGeometry args={[4.75, 16, 48, 1, (Math.PI * 5) / 6 - 0.2, (Math.PI * 4) / 3 + 0.4]} />
        <meshBasicMaterial color={dark} transparent opacity={0.86} depthWrite={false} />
      </mesh>
      <mesh ref={bodyMesh} geometry={bodies} frustumCulled={false}>
        <shaderMaterial ref={people} args={shaderArgs1} />
      </mesh>
      <CrowdProps choreo={choreo} frameRef={frameRef} balls={balls} bild={bild.wand} color={accent} />
      <Schirme traeger={schirme} count={n} accent={accent} uniforms={peopleUniforms} />
      {bild.wand && <BildProps frameRef={frameRef} accent={accent} />}
      {signs.length > 0 && <FanSigns texts={signs} accent={accent} holders={signHolders} uniforms={peopleUniforms} fan={fan} />}
      <points ref={lightPoints} geometry={points} frustumCulled={false}>
        <shaderMaterial
          ref={lights}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
          args={shaderArgs2}
        />
      </points>
    </group>
  );
}
