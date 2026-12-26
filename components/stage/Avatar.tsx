"use client";

import {
  akustikGuitarAt,
  akustikGuitarMeters,
  akustikGuitarPoint,
  akustikGuitarTurn,
  akustikGuitarWalk,
} from "@/lib/stage/akustik-gitarre";
import { duellAt, duellSpot, duellWatchTurn } from "@/lib/stage/duell";
import { tanzUndPause, umbauFigur } from "@/lib/stage/umbaupause";
import { useFrame, useThree } from "@react-three/fiber";
import { Html, useGLTF } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  AnimationMixer,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type AnimationAction,
  type Group,
  type Material,
  type MeshStandardMaterial,
  type SkinnedMesh,
} from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { neonFigures } from "./neon-figures";
import { avatarById } from "@/lib/avatars/catalog";
import { isMissing, safeLoader } from "@/lib/avatars/safe-gltf";
import { mergeClips } from "@/lib/avatars/merge-clips";
import { applyVertexPbrTo } from "@/lib/avatars/vertex-pbr";
import { mergeSkinnedParts } from "@/lib/avatars/merge-parts";
import { materialRole, outfitById } from "@/lib/avatars/outfits";
import { IDLE_CLIP, WAVE_CLIP } from "@/lib/dance/clips";
import { bandRuht, haltZeit } from "@/lib/stage/dynamik";
import { ruhigerTanz } from "@/lib/stage/zurueckhaltung";
import { forceMixerApply } from "@/lib/dance/mixer";
import { fallbackFor } from "@/lib/dance/mixamo";
import { loadedMixamo } from "@/lib/dance/mixamo-loader";
import { mirrorClip, mirrorSkeleton } from "@/lib/dance/mirror";
import {
  bowAngleAt,
  bowJumpAt,
  crowdGestureAt,
  farewellOf,
  layersAt,
  OFFSTAGE_X,
  WALK_CLIP,
  walkTime,
  weightShiftAt,
  type Layer,
} from "@/lib/dance/evaluate";
import {
  BAND_PUT_DOWN,
  bandMove,
  bandReturnSteps,
  bandSaluteAt,
  curtainRaiseAt,
  holdMax,
  holdOf,
  rowNeighbours,
} from "@/lib/dance/gestures";
import { backingClapAt, cheerHopAt, clapInviteAt, reactionAt, type Reaction } from "@/lib/dance/reactions";
import { accentAt, breakHoldAt, type Accent } from "@/lib/dance/accents";
import { markAt, markSpin, planMarkenzeichen, type Markenzeichen } from "@/lib/dance/markenzeichen";
import { verneigungAt } from "@/lib/stage/original";
import { setlistBlickAt } from "@/lib/stage/vorgriff";
import { leitmotivGesteAt, leitmotivGesten, leitmotivHandPunkt, type LeitmotivGeste } from "@/lib/stage/leitmotiv";
import { styleOf, STYLES } from "@/lib/dance/style";
import { facingEachOther } from "@/lib/dance/duet";
import { backingAt, backingWindows, CLOSED, lipsyncTracks, mouthAt } from "@/lib/dance/lipsync";
import type { Choreography } from "@/lib/dance/typen";
import type { CastMember, SongStatic } from "@/lib/song-context/schema";
import { ErrorBoundary } from "../ErrorBoundary";
import { TARGET_HEIGHT, umgebungMs, type Frame } from "./types";
import type { Vec2 } from "@/lib/dance/formations";
import { Guitar } from "@/components/stage/Guitar";
import type { BandRole } from "@/lib/stage/band";
import { gastAt, gastSpot } from "@/lib/stage/gastauftritt";
import { fanAt } from "@/lib/show/fan-geschichte";
import {
  crashBlowAt,
  crashTwirlAt,
  crashNodAt,
  crashCheckAt,
  stickLookAt,
  okNodAt,
  okNodBackAt,
  okWinkAt,
  okGrinBackAt,
  okNeckLiftAt,
  OK_GRIN_LOOK,
  STICK_LOOK_TURN,
  STICK_LOOK_DIP,
  CRASH_CHECK_TURN,
  CRASH_CHECK_DIP,
  PROBE_NOD_TILT,
  HAND_BLOW_MOUTH,
  STICK_SALUTE_HAND,
  STICK_SALUTE_TIP,
  STICK_SALUTE_FLICK,
  stickSaluteAt,
  HAND_BLOW_PUFF,
  crashGrimaceAt,
  HAND_SHAKE_GRIMACE,
  drumSticks,
  fanStickAt,
  BASS_PICK_TARGET,
  GLITTER_COUNT,
  glitterFlake,
  glitterHandAt,
  BASS_KNOB,
  BASS_KNOB_TURN,
  bassStringsAt,
  bassVolumeAt,
  guitarVibratoAt,
  backToBackAt,
  sharedMicAt,
  neckBumpAt,
  NECK_BUMP,
  neckGrinAt,
  syncStrumAt,
  syncKneeAt,
  syncJumpAt,
  syncStompAt,
  SYNC_STOMP_DIP,
  SYNC_KNEE_DIP,
  syncStrokeAt,
  SYNC_STRUM_SWING,
  SYNC_STRUM_LIFT,
  NECK_GRIN_TURN,
  NECK_GRIN_TILT,
  sharedMicSpot,
  SHARED_MIC_LEAN,
  backToBackSpot,
  backToBackAsideAt,
  drummerNodAt,
  DRUMMER_NOD_DIP,
  DRUMMER_NOD_TURN,
  nodBackAt,
  NOD_BACK_TURN,
  neckLiftAt,
  NECK_LIFT,
  sticksCrossAt,
  sticksRestAt,
  STICKS_REST_TAP_HEIGHT,
  STICKS_HOP_HEIGHT,
  snareRestPose,
  BACK_TO_BACK_ASIDE,
  BACK_TO_BACK_LEAN,
  VIBRATO_BEND,
  VIBRATO_SHAKE,
  keyboardLidAt,
  keyboardTapAt,
  LID_TAP_LIFT,
  lidEdge,
  glitterThrowAt,
  pickThrowAt,
  PICK_APEX,
  PICK_TARGET,
  stickFlight,
  stickThrowAt,
  stickTwirlAt,
  THROW_APEX,
  THROW_TARGET,
  type HeardDrums,
  brushesFor,
  headNodAt,
  chordFingersAt,
  chordIndexAt,
  countFingers,
  pluckFingersAt,
  djCountAt,
  djFinaleAt,
  djPhonesAt,
  phonesPath,
  DJ_KNOB,
  POINT_FINGERS,
  entryHandsUpAt,
  entryJumpAt,
  hihatPedal,
  keysAt,
  kickPedal,
  scratchAt,
  SOLO_STEP,
  soloAt,
} from "@/lib/stage/musicians";
import {
  SHIELD_HAND,
  FOUNTAIN_SHAKE_TURN,
  PAT_HAND,
  THANK_NOD_DIP,
  FIST_HAND,
  FOUNTAIN_WAVE_HAND,
  FOUNTAIN_WAVE_HZ,
  FOUNTAIN_WAVE_SWING,
  FOUNTAIN_BOW_ANGLE,
  FOUNTAIN_KISS_MOUTH,
  FOUNTAIN_KISS_THROWN,
  FOUNTAIN_HEART_HANDS,
  FIST_PUMP,
  THANK_NOD_TURN,
  SHIELD_SQUINT,
  WIPE_ACROSS,
  WIPE_HAND,
} from "@/lib/stage/sparks";
import { bandForwardAt } from "@/lib/stage/zones";
import { grooveAt } from "@/lib/stage/groove";
import { songContext } from "@/lib/song-context/store";
import {
  cheerClapAt,
  cheerFor,
  HEART_FRONT,
  HEART_HEIGHT,
  HEART_SIDE,
  heartAt,
  nameBowAt,
  nameCalls,
  singersOf,
  WAVE_HZ,
  WAVE_SWING,
  waveBackAt,
} from "@/lib/stage/name-calls";
import { gesichtOf } from "@/lib/avatars/gesicht";
import { closeFingers, curlFingers, findArms, findHand, type Hand, reach, reachPartly, setzeGesicht, sideOf } from "./pose";
import {
  greifHals,
  handForm,
  folgeBrust,
  gurtung,
  micImGriff,
  micInsPublikum,
  micZumMund,
  schlagSaiten,
  type HandForm,
} from "./griff";
import { micAusDemRumpf, rumpfVon } from "./rumpf";
import { findLegs, settleFeet, type FeetState, type Leg } from "./feet";
import { singAlongAt } from "@/lib/show/singalong";
import { rufAt } from "@/lib/stage/rufe";
import { blinkAt, breathAt, expressionAt, GAZE_MAX, gazeAt, lifeSeed, microAt, postureOf } from "@/lib/dance/life";
import {
  atemAt,
  blickDrehung,
  einsatzNickAt,
  fillBlickAt,
  gesangsEinsaetze,
  gesangsFenster,
  mikroAt,
  soloBlickAt,
} from "@/lib/dance/blicke";
import { motiveFor } from "@/lib/stage/identitaet";
import { addDjHeadphones, addMicrophone, dressUp, type DjPhones } from "./Accessories";
import { applyLookOverride, lookForAvatar, lookSeed, lookStyle } from "@/lib/avatars/looks";
import { EXIT_BARS, exitAt } from "@/lib/dance/zeit";

/** Bandmitglied: fester Platz hinten, eine Animation im Songtakt, ggf. Instrument in der Hand */
type BandPart = {
  clip: string;
  position: Vec2;
  lift?: number;
  role: BandRole;
  /** Clip-Versatz (s), damit zwei Musiker mit demselben Clip nicht im Gleichschritt spielen */
  offset?: number;
  /** Rock-Band: im Refrain wird geheadbangt */
  rock?: boolean;
  /** Podest von x bis x (Zugabe: hier steigt der Musiker hinauf) */
  stage?: readonly [number, number];
};

type AvatarProps = {
  member: CastMember;
  song: SongStatic;
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  band?: BandPart;
  /** Gastauftritt (lib/stage/gastauftritt.ts): tanzt im letzten Refrain synchron mit dem Lead an seiner Seite */
  /** Gast im letzten Refrain – oder (`fan`) der Fan aus der Geschichte im Publikum, der zur Zugabe von links kommt */
  guest?: { leadId: string; name: string; color: string; fan?: boolean };
  /** Fußkontakt halten (Bein-IK, components/stage/feet.ts) – ab mittlerer Qualität */
  feet?: boolean;
};

const GROUND = new Vector3();

/** ruft `run` einmal auf, sobald es eingehängt ist */
function OnMount({ run }: { run: () => void }) {
  useEffect(() => run(), [run]);
  return null;
}

/** Gast: unterwegs gehen (kurz vor dem Platz in den Tanz des Leads überblenden), am Platz synchron mit dem Lead */
function guestLayers(spot: ReturnType<typeof gastSpot> | null, lead: Layer[]): Layer[] {
  if (!spot) return [{ clip: IDLE_CLIP, time: 0, weight: 1 }];
  if (!spot.walking) return lead;
  return [{ clip: WALK_CLIP, time: walkTime(spot.meters), weight: 1 }];
}

/** Mund zum Singen (in Knochen-Einheiten des Modells: Kopf ≈ 0,13 breit) */
const MOUTH_GEOMETRY = new CircleGeometry(0.026, 24);
const MOUTH_MATERIAL = new MeshBasicMaterial({ color: "#3a0d18" });

/** Comic-Mund formen: runder Mund schmaler, breiter flacher; das gemalte Lächeln weicht dem offenen Mund. */
function shapeMouth(mouth: Mesh, smile: Object3D, open: number, round: number) {
  mouth.visible = open > 0;
  mouth.scale.set(1 - 0.4 * round, Math.max(0.12, open), 1);
  smile.scale.setScalar(open > 0 ? 0.001 : 1);
}

/**
 * Reihenfolge im Bild: Regie (−1) füllt den Frame, dann die Avatare, dann alles mit 0 (u. a. die Live-Bildschirme,
 * die die Bühne abfilmen). Sonst filmten die Bildschirme die Pose des vorigen Bildes – bei angehaltener Szene (nur
 * wenige Bilder) je nach Ladezeit eine andere.
 */
const AVATAR_PRIORITY = -0.5;

const AXIS = new Vector3();
const Q_ROOT = new Quaternion();
const Q_PARENT = new Quaternion();
const Q_BEND = new Quaternion();

/**
 * Glieder um eine Achse des Modells beugen (x: links-rechts → nach vorn, y: hoch → drehen, z: vorn-hinten → zur Seite), in den
 * lokalen Raum jedes Glieds umgerechnet (die Knochen haben eigene Achsen); die Beugung verteilt sich auf alle.
 */
function bend(root: Object3D, bones: Object3D[], axis: "x" | "y" | "z", angle: number) {
  // getWorldQuaternion aktualisiert selbst die Kette der Vorfahren (auch das eben gedrehte Glied für das nächste) –
  // das ganze Skelett samt Zubehör jedes Mal neu zu rechnen (updateMatrixWorld(true)) ist unnötig: Das macht der
  // Renderer vor dem Zeichnen ohnehin einmal.
  root.getWorldQuaternion(Q_ROOT);
  for (const b of bones) {
    b.parent!.getWorldQuaternion(Q_PARENT);
    AXIS.set(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0)
      .applyQuaternion(Q_ROOT)
      .applyQuaternion(Q_PARENT.invert());
    b.quaternion.premultiply(Q_BEND.setFromAxisAngle(AXIS, angle / bones.length));
  }
}

type Life = { eyes: Object3D[]; chest: Object3D[]; shoulders: Object3D[]; smile?: Object3D };

/**
 * Lebendigkeit über dem Clip (lib/dance/life.ts): blinzeln, atmen, kleine Mikrobewegungen (ruhige Musik deutlicher) und –
 * als Tänzer neben dem Lead – ab und zu der Blick zum Sänger statt starr nach vorn.
 */
function liveliness(o: {
  root: Object3D;
  life: Life;
  neck: Object3D[];
  seed: number;
  f: Frame;
  mirror: boolean;
  band: boolean;
  id: string;
  lead: string | undefined;
  /** Reaktion (lib/dance/reactions.ts): Augen beim Jubeln, Zuwenden zum Sänger */
  reaction: Reaction;
  /** verzogenes Gesicht 0..1 (Schlagzeuger schüttelt die Hand aus, `crashGrimaceAt`): Augen zugekniffen */
  grimace?: number;
  /** Zwinkern 0..1 (Schlagzeuger zum Bassisten, `okWinkAt`): nur das linke Auge zu */
  wink?: number;
  /** Luftholen vor dem Gesangseinsatz 0..1 (lib/dance/blicke.ts) */
  atem?: number;
}) {
  const { root, life, neck, seed, f } = o;
  // eigene Haltung je Figur (lib/dance/life.ts): Oberkörper vor/zurück, Kopf schief, Schultern
  const posture = postureOf(seed);
  // Umbaupause: Songstelle + Pausenzeit, damit Atmen und Blicke eingefroren (?pause=…) stillstehen
  const t = f.playing ? f.t : f.umbau ? umgebungMs(f) : performance.now();
  const energy = f.playing ? f.energy : 0;
  const closed = blinkAt(seed, t);
  const expression = expressionAt(seed, t, energy, o.reaction.jubeln, f.pause?.hold ?? 0);
  // Comic-Augen: beim Jubeln vor Freude zusammengekniffen – und wer vor den Funken zurückweicht, kneift sie zu
  const wince = f.playing && !f.pause ? (f.shield?.[o.id]?.amount ?? 0) : 0;
  const squint = Math.min(
    0.95,
    Math.max(0.55 * o.reaction.jubeln, expression.squint, SHIELD_SQUINT * wince, HAND_SHAKE_GRIMACE * (o.grimace ?? 0)),
  );
  if (closed > 0 || squint > 0) for (const e of life.eyes) e.scale.y *= (1 - 0.92 * closed) * (1 - squint);
  if (o.wink) for (const e of life.eyes) if (e.name.includes("Left")) e.scale.y *= 1 - 0.92 * o.wink;
  if (life.smile) life.smile.scale.y = 0.86 + expression.smile * 0.28;
  if (life.chest.length) bend(root, life.chest, "x", -0.03 * breathAt(seed, t, energy) + (o.band ? 0 : posture.lean));
  const m = microAt(seed, t, energy);
  if (life.shoulders.length) bend(root, life.shoulders, "z", (m.shoulder + posture.shoulders) * (o.mirror ? -1 : 1));
  // Luftholen vor dem Einsatz: Brust auf, Kinn leicht hoch
  if (o.atem) {
    if (life.chest.length) bend(root, life.chest, "x", -ATEM_BRUST * o.atem);
    bend(root, neck.slice(-1), "x", -ATEM_KINN * o.atem);
  }
  let turn = m.turn;
  // Blick zum Sänger (oder Lead): nur Tänzer, nicht der Sänger selbst und nicht die Band
  // im Duett-Dialog singen sich die beiden an: der Sänger schaut zum Partner
  const d = f.duet;
  const partner = d && facingEachOther(d) > 0.3 ? (o.id === d.a ? d.b : o.id === d.b ? d.a : undefined) : undefined;
  const target = partner ?? (f.focus && f.focus !== o.id ? f.focus : o.lead);
  const me = f.positions[o.id];
  const them = target && target !== o.id ? f.positions[target] : undefined;
  if (!o.band && me && them && f.playing) {
    const facing = f.stageAngle + (f.headings[o.id] ?? 0);
    const raw = Math.atan2(them[0] - me[0], them[1] - me[1]) - facing;
    const toLead = Math.atan2(Math.sin(raw), Math.cos(raw));
    if (Math.abs(toLead) < 1.6) {
      const gaze = gazeAt(seed, t, toLead);
      // Zuwenden: zum Einsatz ganz zum Sänger drehen (statt nur ab und zu hinzuschauen)
      const full = Math.max(-GAZE_MAX, Math.min(GAZE_MAX, toLead));
      // … im Duett-Dialog halten die beiden Blickkontakt, statt nur ab und zu hinzuschauen
      const kontakt = partner && d ? facingEachOther(d) : 0;
      turn += gaze + (full - gaze) * Math.max(o.reaction.zuwenden, kontakt);
    }
  }
  // Nahaufnahme: die Figur im Fokus bemerkt die Kamera und schaut hinein (mit Pausen, nicht starr)
  const cam = f.camPos;
  if (!o.band && f.playing && cam && me && f.focus === o.id && CAMERA_SHOTS.has(f.shot ?? "")) {
    const facing = f.stageAngle + (f.headings[o.id] ?? 0);
    const raw = Math.atan2(cam[0] - me[0], cam[2] - me[1]) - facing;
    const toCam = Math.max(-GAZE_MAX, Math.min(GAZE_MAX, Math.atan2(Math.sin(raw), Math.cos(raw))));
    const w = 0.5 + 0.5 * Math.sin(t / 2300 + seed * 9);
    turn += (toCam - turn) * Math.min(1, w * 1.3);
  }
  if (neck.length) {
    bend(root, neck, "y", turn);
    bend(root, neck.slice(-1), "z", m.tilt + posture.tilt);
  }
}

/** Oberkörper nach vorn beugen. Positiv = Kopf Richtung Publikum (+z). */
const bendForward = (root: Object3D, bones: Object3D[], angle: number) => bend(root, bones, "x", angle);

/** Ruhehaltung aller Knochen, um sie vor jedem Bild wiederherzustellen */
type RestPose = Array<{ bone: Object3D; p: Vector3; q: Quaternion; s: Vector3 }>;

function captureRest(model: Object3D): RestPose {
  const rest: RestPose = [];
  model.traverse((o) => {
    if ((o as Object3D & { isBone?: boolean }).isBone)
      rest.push({ bone: o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
  });
  return rest;
}

const HAND = new Vector3();
const MIKRO = new Vector3();
const BLICK = new Vector3();
const OBEN = new Vector3();
/** Hände mit gemessener Form (griff.ts) – null, wenn der Figur Finger fehlen */
type Griffe = { left: HandForm | null; right: HandForm | null };
const MIC_OUT = new Vector3(0.18, 1.5, 0.85);
const OTHER_UP = new Vector3(-0.3, 2.15, 0.15);
/** Luftholen vor dem Gesangseinsatz (Rad): Brust und Kinn */
const ATEM_BRUST = 0.16;
const ATEM_KINN = 0.14;
/** Nicken zum Einsatz eines anderen und des Schlagzeugers auf die „Eins“ (Rad) */
const EINSATZ_NICK = 0.22;
/** Blick auf die Setliste vor den Füßen (Rad) */
const SETLIST_NICK = 0.5;
/** Verneigung vor dem Original einer Coverversion */
const ORIGINAL_NICK = 0.6;
/** Solist an Gitarre oder Bass lehnt sich zurück (Rad), über vier Schläge hin und her */
const SOLO_LEAN = 0.16;

/** Kopf und Oberkörper zu einem Punkt der Bühne drehen (lib/dance/blicke.ts), `w` 0..1 */
function schauZu(root: Object3D, neck: Object3D[], spine: Object3D[], g: Group, to: Vec2, w: number) {
  if (w <= 0.001) return;
  const { kopf, rumpf } = blickDrehung(g.rotation.y, [g.position.x, g.position.z], to);
  bend(root, spine, "y", rumpf * w);
  bend(root, neck, "y", kopf * w);
}

/** Wasserflasche: Ursprung in der Hand (Griff an der unteren Hälfte), Öffnung nach oben (+y) */
const FLASCHE = new CylinderGeometry(0.034, 0.036, 0.2, 12).translate(0, 0.05, 0);
const DECKEL = new CylinderGeometry(0.014, 0.018, 0.045, 10).translate(0, 0.17, 0);
const FLASCHE_OBEN = new Vector3();
const FLASCHE_ZIEL = new Vector3();
const AUFRECHT = new Vector3(0, 1, 0);

/** Trinken: die linke Hand hält die Flasche vor dem Bauch und führt sie an den Mund, dabei kippt sie */
function trink(
  g: Group,
  arms: ReturnType<typeof findArms>,
  kopf: Object3D,
  mund: Object3D | null,
  flasche: Group,
  s: { hand: number; mund: number },
  height: number,
) {
  g.updateMatrixWorld(true);
  const arm = arms.find((a) => !a.right);
  if (!arm) return;
  const side = sideOf(g, arm);
  const lippen = g.worldToLocal((mund ?? kopf).getWorldPosition(FLASCHE_ZIEL));
  // Hand neben und vor dem Mund, die Öffnung zeigt schräg nach oben zu den Lippen
  const x = 0.17 * side + (lippen.x + 0.05 * side - 0.17 * side) * s.mund;
  const y = height * 0.58 + (lippen.y - 0.05 - height * 0.58) * s.mund;
  const z = 0.24 + (lippen.z + 0.17 - 0.24) * s.mund;
  reachPartly(g, arm, HAND.set(x, y, z), s.hand);
  g.updateMatrixWorld(true);
  const hand = g.worldToLocal(arm.hand.getWorldPosition(MIKRO));
  flasche.position.copy(hand);
  FLASCHE_OBEN.set(0, 1, 0.12)
    .lerp(FLASCHE_ZIEL.set(-0.1 * side, 0.45, -1), s.mund)
    .normalize();
  flasche.quaternion.setFromUnitVectors(AUFRECHT, FLASCHE_OBEN);
  flasche.scale.setScalar(Math.min(1, s.hand * 1.6));
}

/** freie Hand zum Publikum: seitlich vorn, etwas über Schulterhöhe */
const TO_CROWD = new Vector3(-0.42, 1.55, 0.6);

/** Mitsing-Moment: Mikrofon-Hand weit nach vorn zum Publikum, die andere Hand hoch („Alle zusammen!“) */
function holdOutMic(g: Group, arms: ReturnType<typeof findArms>, griffe: Griffe, amount: number) {
  g.updateMatrixWorld(true);
  for (const arm of arms) {
    const side = sideOf(g, arm);
    if (arm.right && griffe.right) {
      g.getWorldDirection(BLICK);
      micInsPublikum(
        griffe.right,
        g.localToWorld(HAND.set(MIC_OUT.x * side, MIC_OUT.y + 0.1, MIC_OUT.z)),
        BLICK,
        OBEN.copy(g.up),
        amount,
      );
      continue;
    }
    const target = arm.right ? MIC_OUT : OTHER_UP;
    reachPartly(g, arm, HAND.set(Math.abs(target.x) * side, target.y, target.z), amount);
  }
}

/**
 * Musiker über die Animation legen: Keyboarder greifen in die Tasten (Akkord je Takt, Anschlag auf jedem Schlag),
 * der DJ hat eine Hand am Plattenteller (scratcht im Refrain) und eine am Mischpult; alle nicken im Takt, Rock-Bands
 * headbangen im Refrain. Ziele im Raum der Avatar-Gruppe (Instrumente stehen fest vor dem Musiker).
 */
function playInstrument(
  g: Group,
  band: BandPart,
  arms: ReturnType<typeof findArms>,
  neck: Object3D[],
  root: Object3D,
  choreo: Choreography,
  t: number,
  anchorMs: number | null,
  /** 0..1: der Musiker ruht (Breakdown, A cappella) – Hände bleiben liegen, kein Nicken */
  ruht = 0,
) {
  if ((band.role === "keyboard" || band.role === "dj") && arms.length === 2) {
    g.updateMatrixWorld(true);
    for (const arm of arms) {
      const side = sideOf(g, arm);
      if (band.role === "keyboard") {
        const { zones, press } = keysAt(choreo, t, anchorMs);
        // linke Hand: tiefe Tasten, rechte: hohe; gedrückte Zone bestimmt die Lage
        const zone = side < 0 ? (zones[0] ? 0 : 1) : zones[2] ? 2 : 3;
        HAND.set(-0.42 + zone * 0.28, 0.98 - press * 0.03 * (1 - ruht), 0.42);
      } else if (side > 0) {
        HAND.set(0.5 + scratchAt(choreo, t, anchorMs) * 0.07 * (1 - ruht), 1.12, 0.48);
      } else {
        HAND.set(-0.05, 1.14 + 0.02 * Math.sin(t / 700), 0.5);
      }
      reach(g, arm, HAND);
    }
  }
  const nod = headNodAt(choreo, t, anchorMs, band.rock) * (1 - ruht);
  if (nod > 0.001) {
    if (band.rock && nod > 0.2) bendForward(root, neck, nod);
    else bendForward(root, neck.slice(0, 1), nod);
  }
}

const NO_REACTION: Reaction = { jubeln: 0, zuwenden: 0 };
/** Einstellungen, in denen die Figur im Fokus in die Kamera schaut */
const CAMERA_SHOTS = new Set(["nah", "halbnah", "zoom", "aufbau"]);

const scaleGroove = (g: ReturnType<typeof grooveAt>, k: number) => ({
  squash: g.squash * k,
  nod: g.nod * k,
  sway: g.sway * k,
});

/**
 * Akzent ausführen: Faust hoch, Zeigen nach vorn, Arme kreuzen oder Schulter-Pop. Sänger nur mit der freien Hand
 * (die andere hält das Mikrofon). Ziele im Avatar-Raum, nach Figurengröße.
 */
function applyAccent(
  g: Group,
  root: Object3D,
  arms: ReturnType<typeof findArms>,
  shoulders: Object3D[],
  a: Accent,
  singer: boolean,
  height: number,
) {
  if (a.motif === "schulter") {
    if (shoulders.length) bend(root, shoulders, "z", 0.14 * a.amount * a.side);
    return;
  }
  g.updateMatrixWorld(true);
  for (const arm of arms) {
    if (singer && arm.right) continue;
    const side = sideOf(g, arm);
    if (a.motif === "kreuz") {
      // beide Arme kreuzen vor der Brust
      reachPartly(g, arm, HAND.set(-0.12 * side, height * 0.72, 0.32), a.amount);
      continue;
    }
    // Faust und Zeigen: nur der Arm auf der Seite des Akzents (Sänger: seine freie Hand)
    if (!singer && side !== a.side) continue;
    if (a.motif === "faust") reachPartly(g, arm, HAND.set(0.22 * side, height * 1.15, 0.2), a.amount);
    else reachPartly(g, arm, HAND.set(0.3 * side, height * 0.8, 0.62), a.amount);
  }
}

const ease01 = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};

/**
 * Leitmotiv der Crew (lib/stage/leitmotiv.ts): beide Hände beginnen oben an der Spitze der Form und zeichnen je eine
 * Hälfte des Umrisses vor dem Gesicht nach, bis sie sich unten treffen; Sänger nur mit der freien Hand. Im Finale
 * (Verwandlung) größer, zum Schluss fliegen die Hände nach außen oben auseinander.
 */
function applyGeste(
  g: Group,
  arms: ReturnType<typeof findArms>,
  hands: { left: Hand | null; right: Hand | null },
  m: LeitmotivGeste,
  singer: boolean,
  height: number,
) {
  g.updateMatrixWorld(true);
  const big = m.stufe === 2;
  const size = big ? 0.3 : 0.24;
  const [px, py] = leitmotivHandPunkt(m.form, m.u);
  const burst = big ? ease01((m.u - 0.8) / 0.12) : 0;
  for (const arm of arms) {
    if (singer && arm.right) continue;
    const side = sideOf(g, arm);
    const x = (px * size + 0.03) * (1 - burst) + 0.55 * burst;
    const y = height * (0.9 * (1 - burst) + 1.15 * burst) + py * size * (1 - burst);
    reachPartly(g, arm, HAND.set(x * side, y, 0.42 - 0.12 * burst), m.amount);
    const hand = arm.right ? hands.right : hands.left;
    if (hand) curlFingers(hand, POINT_FINGERS, m.amount * (1 - burst));
  }
}

/**
 * Markenzeichen der Figur (lib/dance/markenzeichen.ts) mit einer Hand – der rechten, bei Sängern der freien linken:
 * nach der Drehung der Fingerzeig ins Publikum, Salut von der Stirn nach außen, durch die Haare wischen, Kusshand.
 * `u` = Fortschritt 0..1, `amount` = Hüllkurve. Ziele im Avatar-Raum, nach Figurengröße.
 */
function applyMark(
  g: Group,
  arms: ReturnType<typeof findArms>,
  hands: { left: Hand | null; right: Hand | null },
  m: { motif: Markenzeichen; u: number; amount: number },
  singer: boolean,
  height: number,
) {
  g.updateMatrixWorld(true);
  const mix = (a: [number, number, number], b: [number, number, number], k: number) =>
    HAND.set(a[0] + (b[0] - a[0]) * k, height * (a[1] + (b[1] - a[1]) * k), a[2] + (b[2] - a[2]) * k);
  for (const arm of arms) {
    if (singer ? arm.right : !arm.right) continue;
    const side = sideOf(g, arm);
    const hand = arm.right ? hands.right : hands.left;
    if (m.motif === "drehung") {
      // nach der Drehung: Fingerzeig nach vorn oben
      const point = m.amount * ease01((m.u - 0.45) / 0.15);
      reachPartly(g, arm, HAND.set(0.45 * side, height * 1.02, 0.45), point);
      if (hand) curlFingers(hand, POINT_FINGERS, point);
    } else if (m.motif === "salut") {
      // Hand an die Stirn, nach einem Schlag zackig nach außen
      const out = ease01((m.u - 0.5) / 0.12);
      reachPartly(g, arm, mix([0.07 * side, 0.92, 0.16], [0.5 * side, 1.0, 0.22], out), m.amount);
    } else if (m.motif === "wisch") {
      // von der Stirn über den Kopf nach hinten
      const back = ease01((m.u - 0.2) / 0.5);
      reachPartly(g, arm, mix([0.07 * side, 0.93, 0.16], [0.08 * side, 1.0, -0.08], back), m.amount);
    } else {
      // Kusshand: an den Mund, dann nach vorn geworfen
      const toss = ease01((m.u - 0.45) / 0.18);
      reachPartly(g, arm, mix([0.04 * side, 0.86, 0.15], [0.32 * side, 0.98, 0.66], toss), m.amount);
    }
  }
}

/**
 * Übergabe im Duett: die freie (linke) Hand öffnet sich auf Brusthöhe zum Partner – Richtung aus seinem Platz auf der
 * Bühne, im Raum der Figur.
 */
function handOver(g: Group, arms: ReturnType<typeof findArms>, partner: Vec2, amount: number, height: number) {
  g.updateMatrixWorld(true);
  const to = g.worldToLocal(HAND.set(partner[0], height * 0.78, partner[1]));
  const len = Math.hypot(to.x, to.z) || 1;
  for (const arm of arms) {
    if (arm.right) continue;
    reachPartly(g, arm, HAND.set((to.x / len) * 0.55, height * 0.78, Math.max(0.15, (to.z / len) * 0.55)), amount);
  }
}

/**
 * Gesten zu einer anderen Figur (Abklatschen, Zeigen): der Arm auf ihrer Seite streckt sich zu ihr – Hand auf Höhe `y`
 * (Avatar-Raum), höchstens `dist` von der Körpermitte entfernt.
 */
/** Reihe beim Abgang: gefasste Hände auf Hüfthöhe, zum letzten Schlag (`raise`) über den Kopf – dafür näher am Körper */
const rowHandY = (raise: number, height: number) => TARGET_HEIGHT * height * (0.5 + 0.65 * raise);
const rowHandReach = (raise: number, half: number) => Math.min(0.42, half) * (1 - 0.35 * raise);

/** Arm auf der Seite von `from` (Welt x/z) vors Gesicht, Unterarm quer davor – wie gegen Funken oder grelles Licht */
function shieldFace(g: Group, arms: ReturnType<typeof findArms>, from: Vec2, amount: number, height: number) {
  g.updateMatrixWorld(true);
  const to = g.worldToLocal(HAND.set(from[0], 0, from[1]));
  const side = to.x >= 0 ? 1 : -1;
  for (const arm of arms)
    if (sideOf(g, arm) === side)
      reachPartly(g, arm, HAND.set(SHIELD_HAND[0] * side, height * SHIELD_HAND[1], SHIELD_HAND[2]), amount);
}

/** … danach mit dem Handrücken über die Stirn: dieselbe Hand, von ihrer Seite quer zur anderen (`fountainWipeAt`) */
function wipeBrow(g: Group, arms: ReturnType<typeof findArms>, from: Vec2, amount: number, across: number, height: number) {
  g.updateMatrixWorld(true);
  const to = g.worldToLocal(HAND.set(from[0], 0, from[1]));
  const side = to.x >= 0 ? 1 : -1;
  const x = WIPE_ACROSS[0] + (WIPE_ACROSS[1] - WIPE_ACROSS[0]) * across;
  for (const arm of arms)
    if (sideOf(g, arm) === side) reachPartly(g, arm, HAND.set(x * side, height * WIPE_HAND[0], WIPE_HAND[1]), amount);
}

/** … der Geklopfte dreht den Kopf zum Nachbarn (höchstens THANK_NOD_TURN) und nickt ihm zu (`fountainThanksAt`) */
function thankNod(g: Group, root: Object3D, neck: Object3D[], to: Vec2, turn: number, nod: number) {
  g.updateMatrixWorld(true);
  const local = g.worldToLocal(HAND.set(to[0], 0, to[1]));
  const yaw = Math.max(-THANK_NOD_TURN, Math.min(THANK_NOD_TURN, Math.atan2(local.x, local.z)));
  bend(root, neck, "y", yaw * turn);
  if (nod > 0.001) bendForward(root, neck.slice(-1), THANK_NOD_DIP * nod);
}

function reachToward(g: Group, arms: ReturnType<typeof findArms>, target: Vec2, amount: number, y: number, dist: number) {
  g.updateMatrixWorld(true);
  const to = g.worldToLocal(HAND.set(target[0], y, target[1]));
  const len = Math.hypot(to.x, to.z) || 1;
  const d = Math.min(dist, len);
  const x = (to.x / len) * d;
  const z = (to.z / len) * d;
  for (const arm of arms) if (sideOf(g, arm) * x > 0) reachPartly(g, arm, HAND.set(x, y, Math.max(0.12, z)), amount);
}

/** Reihe Arm in Arm: Hand auf der fernen Schulter des Nachbarn – so weit zu ihm (Anteil des Abstands), Höhe, hinter ihm (m) */
const ROW_ARM = { reach: 0.8, y: 0.8, behind: 0.1 };

/**
 * Finale-Pose (lib/dance/gestures.ts). Rücken an Rücken: die Figur schaut schräg nach außen, die äußere Hand (weg vom
 * Partner) reckt die Faust hoch. Umarmung: die Figur schaut den Partner an, beide Hände legen sich um seinen Rücken.
 * Reihe Arm in Arm: je Nachbar ein Arm hinter seinem Rücken um die Schulter; wer außen steht, reckt die freie Faust hoch.
 */
function finalePose(
  g: Group,
  arms: ReturnType<typeof findArms>,
  finale: NonNullable<Frame["finale"]>,
  id: string,
  amount: number,
  height: number,
  positions: Record<string, Vec2>,
) {
  g.updateMatrixWorld(true);
  if (finale.kind === "reihe") {
    const { left, right } = rowNeighbours(finale, id);
    const used = new Set<number>();
    for (const mate of [left, right]) {
      const at = mate ? positions[mate] : undefined;
      if (!at) continue;
      const to = g.worldToLocal(HAND.set(at[0], 0, at[1]));
      const side = to.x >= 0 ? 1 : -1;
      used.add(side);
      for (const arm of arms)
        if (sideOf(g, arm) === side)
          reachPartly(g, arm, HAND.set(to.x * ROW_ARM.reach, height * ROW_ARM.y, to.z - ROW_ARM.behind), amount);
    }
    // außen: die freie Hand reckt die Faust hoch
    if (used.size === 1)
      for (const arm of arms)
        if (!used.has(sideOf(g, arm))) reachPartly(g, arm, HAND.set(0.22 * sideOf(g, arm), height * 1.2, 0.1), amount);
    return;
  }
  if (finale.kind === "umarmen") {
    for (const arm of arms) reachPartly(g, arm, HAND.set(0.17 * sideOf(g, arm), height * 0.78, 0.3), amount);
    return;
  }
  // Wer links steht, schaut nach links-vorn hinaus; der Partner liegt dann lokal hinten bei +x, die äußere Hand bei −x
  // (rechts gespiegelt)
  const outer = id === finale.ids[0] ? -1 : 1;
  for (const arm of arms) {
    if (sideOf(g, arm) * outer <= 0) continue;
    reachPartly(g, arm, HAND.set(0.22 * sideOf(g, arm), height * 1.2, 0.1), amount);
  }
}

const UP = new Vector3(0, 1, 0);
const TIP = new Vector3();
const HOLD = new Vector3();
const SHOULDER = new Vector3();
const CROSS = new Vector3();
const PLAN_HOLD = new Vector3();
const REST_BUTT = new Vector3();
const REST_TIP = new Vector3();
const TAP_AT = new Vector3();
const BLOW_AT = new Vector3();
const IDENTITY = new Matrix4();
/** Stocklänge von der Hand bis zur Spitze (m) */
const STICK = 0.36;

/**
 * Schlagzeug: beide Hände führen die Stöcke nach dem Schlagplan (`drumSticks` in lib/stage/musicians.ts). Die Spitze
 * liegt im Moment des Schlags auf dem Fell, dazwischen holt die Hand aus. Die linke Hand der Figur liegt bei +x (sie
 * schaut nach +z): sie spielt Ride und Standtom, die rechte Snare und Crash. Der Stock wird von der tatsächlichen Hand
 * zur Spitze gelegt – so trifft er auch, wenn der Arm das Ziel nicht ganz erreicht. `dz`: Versatz der Figur zum Kit
 * (Solo: nach vorn getreten). Mit Mikrofon (`heard`) schlagen die Stöcke die gehörten Schläge. Im Break direkt nach einem
 * Crash (`pauseFromMs`) greift die Hand das Becken und stoppt es ab.
 */
function playDrums(
  g: Group,
  arms: ReturnType<typeof findArms>,
  sticks: (Mesh | null)[],
  choreo: Choreography,
  t: number,
  anchorMs: number | null,
  dz: number,
  heard: HeardDrums | null,
  cross = 0,
  heads: (Mesh | null)[] = [],
  pauseFromMs: number | null = null,
  finalJoins: boolean | null = null,
  rest: { lay: number; release: number; tap: number; hop: number } | null = null,
  blow: { amount: number; puff: number } | null = null,
  salute: { amount: number; flick: number } | null = null,
) {
  g.updateMatrixWorld(true);
  const plan = drumSticks(choreo, t, anchorMs, heard, pauseFromMs, finalJoins);
  // vor dem Finale-Einsatz: der rechte Stock wirbelt durch die Finger
  const twirl = cross > 0.001 ? null : stickTwirlAt(choreo, t);
  // … und nach dem Nachgreifen (Becken festgehalten, ausgeschüttelt, gepustet) wirbelt er den linken einmal zur Probe
  const probe = cross > 0.001 ? null : crashTwirlAt(choreo, t);
  arms.forEach((arm, i) => {
    const side = sideOf(g, arm);
    if (twirl && side >= 0) {
      twirlStick(g, arm, sticks[i] ?? null, twirl);
      return;
    }
    if (probe && side < 0) {
      twirlStick(g, arm, sticks[i] ?? null, probe);
      return;
    }
    const st = plan[side < 0 ? "links" : "rechts"];
    TIP.set(st.at[0], st.at[1] + 0.22 * st.lift, st.at[2] - 0.06 * st.lift - dz);
    // Hand auf dem Weg von der Schulter zur Spitze, in natürlicher Armlänge (gebeugt, nicht gestreckt, nie an der
    // Schulter) – so bleibt jedes Ziel, auch das hohe Ride, in Reichweite; den Rest überbrückt der Stock
    arm.upper.getWorldPosition(SHOULDER);
    g.worldToLocal(SHOULDER);
    const d = SHOULDER.distanceTo(TIP);
    const along = Math.max(0.3, Math.min(0.45, d - STICK));
    HOLD.copy(TIP).sub(SHOULDER).normalize().multiplyScalar(along).add(SHOULDER);
    HOLD.y += -0.04 + 0.1 * st.lift;
    // der Stock zeigt zum Fell hinunter, nie nach oben
    HOLD.y = Math.max(HOLD.y, TIP.y + 0.04);
    // nach den gekreuzten Stöcken: quer über die Snare gelegt (aus dem Kreuzen heraus), die Hand danach ohne Stock zurück
    const laid = rest && rest.lay > 0.001 ? snareRestPose(side) : null;
    if (laid && rest) {
      PLAN_HOLD.copy(HOLD);
      REST_BUTT.set(laid.butt[0], laid.butt[1], laid.butt[2] - dz);
      REST_TIP.set(laid.tip[0], laid.tip[1], laid.tip[2] - dz);
      HOLD.lerp(CROSS.copy(REST_BUTT).setY(REST_BUTT.y + 0.03), rest.lay);
      TIP.lerp(REST_TIP, rest.lay);
    }
    // Abschiedsgruß: Hände über den Kopf, die Stöcke kreuzen sich darüber zu einem X
    if (cross > 0.001) {
      HOLD.lerp(CROSS.set(SHOULDER.x * 0.6, SHOULDER.y + 0.4, SHOULDER.z + 0.12), cross);
      TIP.lerp(CROSS.set(-SHOULDER.x * 1.4, SHOULDER.y + 0.72, SHOULDER.z + 0.12), cross);
    }
    const released = laid && rest ? rest.release : 0;
    if (released > 0.001) CROSS.copy(HOLD).lerp(PLAN_HOLD, released);
    // … zum Abschluss: die rechte Hand klopft einmal flach auf die Kreuzung der liegenden Stöcke
    if (released > 0.001 && rest && rest.tap > 0.001 && side > 0) {
      TAP_AT.copy(REST_BUTT).add(REST_TIP).multiplyScalar(0.5);
      TAP_AT.y += STICKS_REST_TAP_HEIGHT;
      CROSS.lerp(TAP_AT, rest.tap);
    }
    // nach dem Ausschütteln: die linke Hand vor den Mund, er pustet sich auf die Finger (bei jedem Pusten etwas näher)
    if (blow && blow.amount > 0.001 && side < 0) {
      BLOW_AT.set(SHOULDER.x * HAND_BLOW_MOUTH[0], SHOULDER.y + HAND_BLOW_MOUTH[1], SHOULDER.z + HAND_BLOW_MOUTH[2]);
      BLOW_AT.z -= HAND_BLOW_PUFF * blow.puff;
      HOLD.lerp(BLOW_AT, blow.amount);
    }
    // nach dem Zwinkern: Gruß mit dem linken Stock an die Stirn, die Spitze nach oben, zum Ende nach vorn geschnippt
    if (salute && salute.amount > 0.001 && side < 0) {
      const [hx, hy, hz] = STICK_SALUTE_HAND;
      BLOW_AT.set(SHOULDER.x * hx, SHOULDER.y + hy, SHOULDER.z + hz);
      HOLD.lerp(BLOW_AT, salute.amount);
      BLOW_AT.x += Math.sign(SHOULDER.x) * STICK_SALUTE_TIP[0];
      BLOW_AT.y += STICK_SALUTE_TIP[1];
      BLOW_AT.z += STICK_SALUTE_TIP[2] + STICK_SALUTE_FLICK * salute.flick;
      TIP.lerp(BLOW_AT, salute.amount);
    }
    reach(g, arm, released > 0.001 ? CROSS : HOLD);
    const stick = sticks[i];
    if (!stick) return;
    if (released > 0.001) {
      HOLD.copy(REST_BUTT);
      // unter dem Klaps der flachen Hand hüpfen die liegenden Stöcke kurz auf dem Fell
      if (rest && rest.hop > 0.001) {
        HOLD.y += STICKS_HOP_HEIGHT * rest.hop;
        TIP.y += STICKS_HOP_HEIGHT * rest.hop;
      }
    } else {
      arm.hand.getWorldPosition(HOLD);
      g.worldToLocal(HOLD);
    }
    // Stock von der Hand zur Spitze; die Spitze sitzt immer auf dem Ziel (auch wenn der Arm es knapp verfehlt)
    const len = Math.max(0.2, Math.min(0.55, HOLD.distanceTo(TIP)));
    const dir = HOLD.sub(TIP).normalize();
    stick.position.copy(TIP).addScaledVector(dir, len / 2);
    stick.quaternion.setFromUnitVectors(UP, dir);
    stick.scale.set(1, len, 1);
    // Besen: der Drahtfächer sitzt an der Spitze, in Stockrichtung
    const head = heads[i];
    if (head?.visible) {
      head.position.copy(TIP).addScaledVector(dir, BRUSH_HEAD / 2);
      head.quaternion.copy(stick.quaternion);
    }
  });
}

/**
 * Stock wirbeln: die Hand hebt sich vor die Schulter, der Stock liegt mittig in ihr und dreht sich wie ein Propeller zum
 * Publikum hin (um die Blickrichtung der Figur, +z)
 */
function twirlStick(
  g: Group,
  arm: ReturnType<typeof findArms>[number],
  stick: Mesh | null,
  twirl: { angle: number; amount: number },
) {
  arm.upper.getWorldPosition(SHOULDER);
  g.worldToLocal(SHOULDER);
  reachPartly(g, arm, HOLD.set(SHOULDER.x * 0.8, SHOULDER.y + 0.05, SHOULDER.z + 0.32), twirl.amount);
  if (!stick) return;
  arm.hand.getWorldPosition(HOLD);
  g.worldToLocal(HOLD);
  stick.position.copy(HOLD);
  stick.quaternion.setFromUnitVectors(UP, TIP.set(Math.sin(twirl.angle), Math.cos(twirl.angle), 0));
  stick.scale.set(1, STICK_LENGTH, 1);
}
const FLY_FROM = new Vector3();
const FLY_TO = new Vector3();
const FLY_AXIS = new Vector3(1, 0, 0);
const FAN_AXIS = new Vector3(0, 0, 1);

/**
 * Stockwurf: der rechte Stock fliegt von über dem Kopf (dort, wo der Gruß die Stöcke kreuzt) im Bogen zu den vorderen
 * Reihen und überschlägt sich dabei (um die Querachse); gefangen reckt ihn ein Fan bis zum Songende in die Luft
 */
function throwStick(
  g: Group,
  arms: ReturnType<typeof findArms>,
  sticks: (Mesh | null)[],
  heads: (Mesh | null)[],
  thrown: { u: number; angle: number; landed: boolean; heldMs: number },
  beatMs: number,
  /** Abflugpunkt im Bezugsraum der Band (über dem Hocker) */
  from: readonly [number, number, number],
) {
  const i = arms.findIndex((arm) => sideOf(g, arm) >= 0);
  const stick = sticks[i];
  const arm = arms[i];
  if (!stick || !arm) return;
  // ein Besen fliegt ohne seinen Fächer (der bliebe sonst in der Luft stehen)
  const head = heads[i];
  if (head) head.visible = false;
  // sichtbar, auch wenn die Band die Instrumente schon ablegt
  stick.visible = true;
  g.updateMatrixWorld(true);
  stick.scale.set(1, STICK_LENGTH, 1);
  if (thrown.landed) {
    // gefangen: ein Fan reckt ihn über den Kopf und schwenkt ihn im Takt (um die Blickachse zur Bühne)
    const fan = fanStickAt(thrown.heldMs, beatMs);
    g.worldToLocal(FLY_TO.set(THROW_TARGET[0], THROW_TARGET[1] + fan.lift, THROW_TARGET[2]));
    stick.position.copy(FLY_TO);
    stick.quaternion.setFromAxisAngle(FAN_AXIS, fan.sway);
    return;
  }
  FLY_FROM.set(...from);
  if (g.parent) g.parent.localToWorld(FLY_FROM);
  g.worldToLocal(FLY_FROM);
  g.worldToLocal(FLY_TO.set(...THROW_TARGET));
  const [x, y, z] = stickFlight(FLY_FROM.toArray(), FLY_TO.toArray(), THROW_APEX, thrown.u);
  stick.position.set(x, y, z);
  stick.quaternion.setFromAxisAngle(FLY_AXIS, thrown.angle);
}

/**
 * Plektrum-Wurf: von der Anschlaghand (`from`, Bezugsraum der Band) im flachen Bogen zu den vorderen Reihen, dreht sich
 * dabei in seiner Ebene
 */
function flyPick(
  g: Group,
  pick: Mesh,
  flick: { u: number; angle: number },
  from: readonly [number, number, number],
  target: readonly [number, number, number],
) {
  g.updateMatrixWorld(true);
  FLY_FROM.set(...from);
  if (g.parent) g.parent.localToWorld(FLY_FROM);
  g.worldToLocal(FLY_FROM);
  g.worldToLocal(FLY_TO.set(...target));
  const [x, y, z] = stickFlight(FLY_FROM.toArray(), FLY_TO.toArray(), PICK_APEX, flick.u);
  pick.position.set(x, y, z);
  // fast senkrecht zur Bühnenkamera gekippt (flach gesehen wäre es nur ein Strich), dreht sich in seiner Ebene
  pick.rotation.set(1.3, flick.angle, 0);
}

/** Farben des Glitzers: Gold, Weiß, Rosa, Hellblau (je Flitter fest) */
const GLITTER_COLORS = ["#ffd166", "#ffffff", "#ff9de2", "#9be7ff"].map((c) => new Color(c));

/**
 * Glitzer des Keyboarders: jeder Flitter fliegt von der Wurfhand (`from`, Bezugsraum der Band) auseinander und sinkt
 * taumelnd; er blitzt auf, wenn er sich zur Kamera dreht (Farbe × Helligkeit)
 */
function tossGlitter(g: Group, geo: BufferGeometry, sinceMs: number, from: readonly [number, number, number]) {
  g.updateMatrixWorld(true);
  const pos = geo.getAttribute("position") as BufferAttribute;
  const col = geo.getAttribute("color") as BufferAttribute;
  FLY_FROM.set(...from);
  if (g.parent) g.parent.localToWorld(FLY_FROM);
  for (let i = 0; i < GLITTER_COUNT; i++) {
    const f = glitterFlake(i, sinceMs);
    g.worldToLocal(FLY_TO.set(FLY_FROM.x + f.x, Math.max(FLY_FROM.y + f.y, -1), FLY_FROM.z + f.z));
    pos.setXYZ(i, FLY_TO.x, FLY_TO.y, FLY_TO.z);
    const c = GLITTER_COLORS[i % GLITTER_COLORS.length]!;
    col.setXYZ(i, c.r * f.sparkle, c.g * f.sparkle, c.b * f.sparkle);
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
}

const PHONES_TILT = new Quaternion();
const PHONES_X = new Vector3(1, 0, 0);

/** Kopfhörer des DJs entlang ihres Wegs vom Kopf (0) zum Hals (1) setzen (`phonesPath`, im Raum des Kopfknochens) */
function placePhones(p: DjPhones, lift: number) {
  const { up, forward, tilt } = phonesPath(lift);
  p.group.position.copy(p.rest).addScaledVector(p.up, up).addScaledVector(p.forward, forward);
  // der Bügel kippt nach hinten (um die Querachse des Teils, die in der Grundhaltung waagerecht liegt)
  p.group.quaternion.copy(p.restQ).multiply(PHONES_TILT.setFromAxisAngle(PHONES_X, -tilt));
}

/** So lang ist ein Stock, wenn er frei in der Hand wirbelt (m) */
const STICK_LENGTH = 0.42;

/** Länge des Besen-Fächers (m) */
const BRUSH_HEAD = 0.14;

const KICK_AT = new Vector3();
const KICK_Q = new Quaternion();
const KICK_AXIS = new Vector3();
/** Fußneigung (rad, + = Spitze nach unten) mit Pedal oben und durchgetreten */
const FOOT_UP = -0.2;
const FOOT_DOWN = 0.3;

/**
 * Bassdrum-Fuß: der rechte Fuß der Figur (bei −x, sie schaut nach +z) tritt das Pedal im Takt des Schlägels
 * (`kickPedal`) – Spitze nach unten, wenn der Schlägel am Fell liegt. Gedreht um die Querachse der Bühne.
 */
function tapKick(g: Group, legs: Leg[], pedal: number) {
  g.updateMatrixWorld(true);
  const gx = g.getWorldPosition(KICK_AT).x;
  const right = legs.find((l) => l.foot.getWorldPosition(KICK_AT).x < gx);
  if (!right?.foot.parent) return;
  right.foot.parent.getWorldQuaternion(KICK_Q);
  KICK_AXIS.set(1, 0, 0).applyQuaternion(KICK_Q.invert());
  right.foot.quaternion.premultiply(KICK_Q.setFromAxisAngle(KICK_AXIS, FOOT_UP + (FOOT_DOWN - FOOT_UP) * pedal));
}

/**
 * Hi-Hat-Fuß: der linke Fuß der Figur (bei +x) tritt das Hi-Hat-Pedal (`hihatPedal`) – Spitze unten = geschlossen.
 */
function tapHat(g: Group, legs: Leg[], press: number) {
  g.updateMatrixWorld(true);
  const gx = g.getWorldPosition(KICK_AT).x;
  const left = legs.find((l) => l.foot.getWorldPosition(KICK_AT).x > gx);
  if (!left?.foot.parent) return;
  left.foot.parent.getWorldQuaternion(KICK_Q);
  KICK_AXIS.set(1, 0, 0).applyQuaternion(KICK_Q.invert());
  left.foot.quaternion.premultiply(KICK_Q.setFromAxisAngle(KICK_AXIS, FOOT_UP + (FOOT_DOWN - FOOT_UP) * press));
}

/** So weit (rad) wiegt sich die Crew zur Hintergrundstimme zur Seite */
const BACKING_SWAY = 0.09;

/** Lage der Gitarre im Avatar-Raum (wie in Guitar.tsx) */
const GUITAR = new Matrix4().compose(
  new Vector3(0.02, 0.98, 0.2),
  new Quaternion().setFromEuler(new Euler(0.1, 0, 0.95)),
  new Vector3(1, 1, 1),
);
const GRIP = new Vector3();
const HELD = new Matrix4();
const HAENGT = new Matrix4();
const RAISE = new Matrix4();
const RAISE_Q = new Quaternion();
const RAISE_AXIS = new Vector3(0, 0, 1);
const GUITAR_CENTER = new Vector3(0.02, 0.98, 0.2);

/**
 * Gitarre zum Abschiedsgruß hochrecken (`w` 0..1): um ihre Mitte steiler gestellt (Hals nach oben) und über die
 * Schultern gehoben. Lage relativ zur gewohnten Haltung (Raum des Avatars).
 */
function raiseGuitar(w: number): Matrix4 {
  RAISE_Q.setFromAxisAngle(RAISE_AXIS, -0.7 * w);
  return RAISE.compose(
    new Vector3(0, 0.42 * w, 0.06 * w).add(GUITAR_CENTER).sub(GUITAR_CENTER.clone().applyQuaternion(RAISE_Q)),
    RAISE_Q,
    new Vector3(1, 1, 1),
  );
}

const minus = (a: Vec2, b: Vec2) => [a[0] - b[0], a[1] - b[1]] as const;
const smoothstep = (x: number, a: number, b: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/**
 * Band zum Abgang (`walk` 0..1 aus `curtainCallAt`): erst das Instrument ablegen (vom Spiel-Clip in Ruhe), dann den
 * Weg `meters` in die Reihe gehen (Geh-Clip nach Strecke), dort wie die Crew winken und zur Verbeugung ruhig stehen.
 */
function bandLayers(c: Choreography, t: number, play: Layer, walk: number, meters: number): Layer[] {
  if (walk <= 0) return [play];
  const exit = exitAt(c, t);
  const there: Layer =
    exit?.phase === "winken"
      ? { clip: farewellOf(c), time: (t - (c.durationMs - EXIT_BARS * c.barMs)) / 1000, weight: 1 }
      : { clip: IDLE_CLIP, time: t / 1000, weight: 1 };
  if (walk < BAND_PUT_DOWN) {
    const put = walk / BAND_PUT_DOWN;
    return [
      { ...play, weight: 1 - put },
      { clip: IDLE_CLIP, time: t / 1000, weight: put },
    ];
  }
  const move = bandMove(walk);
  if (move >= 1) return [there];
  const arrive = Math.max(0, (move - 0.85) / 0.15);
  const step: Layer = { clip: WALK_CLIP, time: walkTime(meters * move), weight: 1 - arrive };
  return arrive > 0 ? [step, { ...there, weight: arrive }] : [step];
}

/** Akustik-Moment: unterwegs gehen, draußen und am Platz spielen (`u` aus `akustikGuitarAt`) */
function akustikGuitarLayers(play: Layer, u: number, meters: number): Layer[] {
  const w = akustikGuitarWalk(u);
  if (w <= 0.001) return [play];
  const step: Layer = { clip: WALK_CLIP, time: walkTime(meters), weight: w };
  return w >= 0.999 ? [step] : [step, { ...play, weight: 1 - w }];
}

/** Zugabe: von der Seite zurück an das Instrument (`u` aus `bandReturnAt`) – gehen, ankommen, Instrument aufnehmen */
function bandReturnLayers(t: number, play: Layer, u: number, meters: number): Layer[] {
  const { move, pick } = bandReturnSteps(u);
  const rest: Layer = { clip: IDLE_CLIP, time: t / 1000, weight: 1 };
  if (move < 1) {
    const arrive = Math.max(0, (move - 0.85) / 0.15);
    const step: Layer = { clip: WALK_CLIP, time: walkTime(meters * move), weight: 1 - arrive };
    return arrive > 0 ? [step, { ...rest, weight: arrive }] : [step];
  }
  return pick >= 1
    ? [play]
    : [
        { ...rest, weight: 1 - pick },
        { ...play, weight: pick },
      ];
}

/** Zugabe: von hier (Bühnenseite, auf Höhe des eigenen Platzes) kommt der Musiker zurück */
const offstageOf = (home: Vec2): Vec2 => [(home[0] < 0 ? -1 : 1) * OFFSTAGE_X, home[1]];

/** Bass: die Greifhand liegt mit allen Fingern gleich gebeugt auf einer Saite */
const BASS_FINGERS = { Thumb: 0.5, Index: 0.6, Middle: 0.6, Ring: 0.6, Little: 0.6 } as const;
/** Anschlaghand der Gitarre: Plektrum zwischen Daumen und Zeigefinger, die übrigen Finger locker eingerollt */
const PLEKTRUM_FINGERS = { Thumb: 0.5, Index: 0.55, Middle: 0.5, Ring: 0.55, Little: 0.6 } as const;
/** Faust um den Griff des Mikrofons */
const MIC_FINGERS = { Thumb: 0.75, Index: 0.85, Middle: 0.85, Ring: 0.85, Little: 0.85 } as const;
/** Faust-Check beim Abklatschen: alle Finger gebeugt */
const FIST_FINGERS = { Thumb: 1, Index: 1, Middle: 1, Ring: 1, Little: 1 } as const;
/** Jubeln: Handziel (x zur Seite in m, Höhe als Anteil der Körperhöhe, z nach vorn in m) – Arme hoch bzw. weit zum V */
const CHEER_HANDS = { arme: [0.32, 1.18, 0.12], weit: [0.62, 1.0, 0.05] } as const;
/** Jubeln mit der Faust: so weit (m) pumpt die Faust im Takt */
const CHEER_PUMP = 0.1;
/** Höhe der Hände beim Abklatschen (Anteil der Körperhöhe): über dem Kopf, Brust, Hüfte */
const HIGH_FIVE_HEIGHT = { hoch: 1.02, faust: 0.72, tief: 0.5, huefte: 0 } as const; // Hüftstoß: ohne Hände
/** Hüftstoß: so weit (Rad) neigt sich der Oberkörper vom Partner weg, während die Hüfte zu ihm stößt */
const HIP_BUMP_LEAN = 0.36;

/** Drehpunkt des Bebens: Mitte des gehaltenen Korpus (Avatar-Raum, wie `GUITAR`) */
const SHAKE_PIVOT = new Vector3(0.02, 0.98, 0.2);
const SHAKE = new Matrix4();
const SHAKE_ROT = new Matrix4();
/** Vibrato: die Gitarre bebt um den Korpus (kleine Drehung in ihrer Ebene, ein Hauch nach oben) */
function shakeGuitar(wobble: number): Matrix4 {
  SHAKE.makeTranslation(SHAKE_PIVOT.x, SHAKE_PIVOT.y + 0.006 * Math.abs(wobble), SHAKE_PIVOT.z);
  SHAKE_ROT.makeRotationZ(VIBRATO_SHAKE * wobble);
  SHAKE.multiply(SHAKE_ROT);
  return SHAKE.multiply(SHAKE_ROT.makeTranslation(-SHAKE_PIVOT.x, -SHAKE_PIVOT.y, -SHAKE_PIVOT.z));
}

/**
 * Gitarre und Bass führen: die Greifhand sitzt am Hals (wandert alle zwei Takte zu einer anderen Lage), die
 * Anschlaghand schlägt über den Saiten im Achtel-Raster an. Punkte im Raum der Gitarre (Saiten laufen entlang y).
 */
function holdGuitar(
  g: Group,
  arms: ReturnType<typeof findArms>,
  hands: { left: Hand | null; right: Hand | null },
  griffe: Griffe,
  bass: boolean,
  choreo: Choreography,
  t: number,
  anchorMs: number | null,
  /** Lage des umgehängten Instruments (Raum der Figur) */
  instrument: Matrix4,
  /** hochgereckt */
  raised: boolean,
  vibrato: { hold: number; wobble: number } | null = null,
  /** Gleichschlag mit dem Partner (0..1, `syncStrumAt`): große gemeinsame Abschläge statt des normalen Anschlags */
  sync = 0,
) {
  if (arms.length !== 2) return;
  const neckLen = bass ? 0.7 : 0.55;
  const beats = (t - (anchorMs ?? 0)) / choreo.beatMs;
  const lage = [0.25, 0.45, 0.35, 0.6][chordIndexAt(beats)]!;
  // hochgereckt: Hände am Instrument, wo es gerade ist; angeschlagen wird dann nicht
  const at = HELD.multiplyMatrices(instrument, GUITAR);
  // Vibrato zum Schluss: hohe Lage, die Greifhand bebt quer zur Saite
  const bend = vibrato ? vibrato.hold : 0;
  const neck = new Vector3(VIBRATO_BEND * (vibrato?.wobble ?? 0), 0.2 + neckLen * (lage + (0.7 - lage) * bend), 0.045);
  // angeschlagen wird nicht, solange die Saite im Vibrato ausklingt: die Anschlaghand ruht neben den Saiten
  const still = raised ? 1 : bend;
  const stroke = sync > 0 ? syncStrokeAt(beats) : null;
  const strum = new Vector3(
    (1 - still) * (1 - sync) * Math.sin(beats * Math.PI * 2) * 0.05 + 0.06 * bend + sync * SYNC_STRUM_SWING * (stroke?.x ?? 0),
    -0.03,
    0.07 + sync * SYNC_STRUM_LIFT * (stroke?.lift ?? 0),
  );
  g.updateMatrixWorld(true);
  for (const arm of arms) {
    // der Hals zeigt zur rechten Seite der Figur: rechts greift, links schlägt an – fest je Arm, nicht nach der Lage der
    // Schultern (gedreht standen beide auf derselben Seite, und keine Hand griff zum Hals)
    const fret = arm.right;
    const hand = arm.right ? hands.right : hands.left;
    const griff = arm.right ? griffe.right : griffe.left;
    if (!griff || !hand) reach(g, arm, GRIP.copy(fret ? neck : strum).applyMatrix4(at));
    else if (fret) {
      greifHals(griff, g, at, neck.x, neck.y, 0.24);
      // jeder Finger einzeln gebeugt, je nach Griff (Bass: alle Finger gleich auf einer Saite)
      closeFingers(hand, bass ? BASS_FINGERS : chordFingersAt(beats, choreo.beatMs));
    } else {
      schlagSaiten(griff, g, at, strum.x, strum.y, strum.z);
      // Bass: Zeige- und Mittelfinger zupfen im Wechsel (hochgereckt nicht), Gitarre: Plektrum zwischen Daumen und Zeigefinger
      closeFingers(hand, bass && !raised ? pluckFingersAt(beats) : PLEKTRUM_FINGERS);
    }
  }
}

/** Modell laden, ohne dass ein Ladefehler geworfen wird (lib/avatars/safe-gltf.ts) */
const useAvatarGltf = (url: string) => useGLTF(url, true, true, safeLoader);
/** Skelett-Tänze liegen in einer gemeinsamen Datei (die Figur nennt sie); ohne Verweis: alles in der Figur */
const tanzUrl = (scene: Object3D) => (typeof scene.userData.tanz === "string" ? `/avatars/${scene.userData.tanz}` : null);

/** Ein Avatar; scheitert das Laden (z. B. Netzwerk), fehlt nur dieser Tänzer – die Bühne läuft weiter. */
export function Avatar(props: AvatarProps) {
  const info = avatarById.get(props.member.avatarId);
  if (!info) return null;
  return (
    <ErrorBoundary fallback={null} label={`Avatar ${info.id}`}>
      <AvatarGate url={info.url} {...props} />
    </ErrorBoundary>
  );
}

/** Figur und Tanzdatei laden; fehlt eine davon, bleibt der Platz leer */
function AvatarGate(props: AvatarProps & { url: string }) {
  const gltf = useAvatarGltf(props.url);
  const tanz = tanzUrl(gltf.scene);
  const shared = useAvatarGltf(tanz ?? props.url);
  if (isMissing(gltf) || isMissing(shared)) return null;
  return <AvatarModel {...props} />;
}

function AvatarModel({ url, member, song, choreo, frameRef, band, guest, feet }: AvatarProps & { url: string }) {
  const { scene, animations: own } = useAvatarGltf(url);
  const tanz = tanzUrl(scene);
  const shared = useAvatarGltf(tanz ?? url);
  const animations = useMemo(() => (tanz ? mergeClips(shared.animations, own) : own), [tanz, shared, own]);
  const group = useRef<Group>(null);
  const sticks = useRef<(Mesh | null)[]>([]);
  const brushHeads = useRef<(Mesh | null)[]>([]);
  // ruhige Ballade: Besen statt Stöcke
  const brushes = band?.role === "schlagzeug" && brushesFor(choreo);
  const heldGuitar = useRef<Group>(null);
  const bassKnob = useRef<Group>(null);
  const strings = useRef<Mesh>(null);
  const pick = useRef<Mesh>(null);
  const glitter = useRef<Object3D>(null);
  // Glitzer des Keyboarders: je Flitter ein Punkt (Lage und Farbe setzt tossGlitter je Bild)
  const glitterGeo = useMemo(() => {
    if (band?.role !== "keyboard") return null;
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(GLITTER_COUNT * 3), 3));
    geo.setAttribute("color", new BufferAttribute(new Float32Array(GLITTER_COUNT * 3), 3));
    return geo;
  }, [band?.role]);
  useEffect(() => () => glitterGeo?.dispose(), [glitterGeo]);
  const ledsTouched = useRef(false);
  const feetState = useRef<FeetState | null>(null);

  // Look (Zubehör, Statur): Künstler immer gleich, Crew je Song anders; Sänger halten ein Mikrofon
  const isBand = !!band;
  const look = useMemo(
    () =>
      applyLookOverride(
        lookForAvatar(
          member.avatarId,
          lookSeed({ avatarId: member.avatarId, artistId: member.artistId }, song.trackKey, isBand),
          // Crew nach Genre und Stimmung des Songs; Künstler und Band bleiben über alle Songs gleich
          member.artistId || isBand ? undefined : lookStyle(song.music.genres, song.music.mood),
        ),
        member.look,
      ),
    [member.avatarId, member.artistId, song.trackKey, isBand, member.look, song.music.genres, song.music.mood],
  );
  const sings = !isBand && !!member.artistId;
  // feste Motive des Künstlers (lib/stage/identitaet.ts): Gurt an Gitarre und Bass, Tuch am Mikrofon des Leads
  const motive = useMemo(() => motiveFor(song), [song]);
  const tuch = motive?.tuch && member.role === "lead" ? `${motive.farbe},${motive.zweit}` : "";
  const {
    root,
    mixer,
    leds,
    dyed,
    spine,
    smile,
    mouth,
    extras,
    arms,
    hands,
    griffe,
    micGriff,
    gurt,
    mund,
    neck,
    rest,
    body,
    life,
    legs,
    phones,
  } = useMemo(() => {
    const model = cloneSkinned(scene) as Group;
    // zusammengelegte Figurenteile: Farbe/Rauheit/Metall/Leuchten je Eckpunkt (Materialien sind geteilt → nur einmal)
    applyVertexPbrTo(model);
    // Outfit: Anzug, Rüstung und Leuchtstreifen umfärben (Materialien sind zwischen Kopien geteilt → erst kopieren)
    const outfit = member.outfit ? outfitById.get(member.outfit) : undefined;
    const dyed: Material[] = [];
    if (outfit || member.trim) {
      model.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        const recolor = (m: Material) => {
          const role = materialRole(m.name);
          const color = role === "trim" ? member.trim : role && outfit ? outfit[role] : undefined;
          if (!color || !("color" in m)) return m;
          const copy = m.clone() as MeshStandardMaterial;
          copy.color.set(color);
          // Leuchtstreifen leuchten in ihrer Farbe (Stärke wie im Original)
          if (role === "trim" && copy.emissive) copy.emissive.set(color);
          dyed.push(copy);
          return copy;
        };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(recolor) : recolor(mesh.material);
      });
    }
    // Teile (Anzug, Rüstung, Leuchtstreifen, Haut …) zu einem Teil zusammenlegen – Farben stehen jetzt fest und wandern
    // in die Eckpunkte: ein Zeichenaufruf statt vier bis fünf (lib/avatars/merge-parts.ts)
    const merged = mergeSkinnedParts(model);
    model.updateMatrixWorld(true); // Bone-Matrizen aktualisieren, sonst ist die Skinned-Bounding-Box falsch
    const box = new Box3().setFromObject(model, true);
    const size = box.getSize(new Vector3());
    // Statur aus dem Look: etwas größer oder kleiner als die Normalgröße
    const scale = (TARGET_HEIGHT / Math.max(size.y, 0.001)) * look.height;
    model.scale.setScalar(scale);
    model.position.y = -box.min.y * scale;
    // Ruhehöhe der Fußgelenke über dem Boden (für Fußkontakt und Bodenausgleich)
    const footRest = model.getObjectByName("LeftFoot")?.getWorldPosition(new Vector3()).y;
    const ankle = footRest === undefined ? 0 : (footRest - box.min.y) * scale;
    // LED-Gesicht: Balken (Stimme) und Augen (Beat)
    const leds = {
      // LED-Gesicht (5 Balken) oder Visier (3 Pegel) – beide zeigen den Gesang als Balken
      bars: [
        ...[0, 1, 2, 3, 4].map((i) => model.getObjectByName(`FaceLedBar${i}`)),
        ...[0, 1, 2].map((i) => model.getObjectByName(`FaceMeter${i}`)),
      ].filter((b): b is Object3D => !!b),
      eyes: ["FaceLedEyeLeft", "FaceLedEyeRight"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b),
    };
    // Comic-Gesicht: gemaltes Lächeln; zum Singen kommt ein Mund dazu (dunkle Ellipse am Lächeln-Knochen)
    const gesicht = gesichtOf(member.avatarId);
    if (gesicht) setzeGesicht(model, gesicht);
    const smile = model.getObjectByName("FaceSmile") ?? undefined;
    let mouth: Mesh | undefined;
    if (smile?.parent) {
      // am Kopf auf Höhe des Lächelns (nicht am Lächeln selbst – das wird beim Singen ausgeblendet)
      mouth = new Mesh(MOUTH_GEOMETRY, MOUTH_MATERIAL);
      mouth.position.copy(smile.position).add(new Vector3(0, -0.004, 0.006));
      mouth.visible = false;
      smile.parent.add(mouth);
    }
    // Rücken für die Verbeugung (zwei Glieder teilen sich die Beugung)
    const spine = ["Spine", "Chest"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b);
    // Arme und Hals für Musiker ohne eigene Animation (Keyboard, DJ) und fürs Kopfnicken
    const arms = findArms(model);
    // Finger (DJ zählt den Countdown mit)
    const hands = { left: findHand(model, false), right: findHand(model, true) };
    const form = (right: boolean) => {
      const arm = arms.find((a) => a.right === right);
      return arm ? handForm(arm, right ? hands.right : hands.left) : null;
    };
    const gurt = band?.role === "gitarre" || band?.role === "bass" ? gurtung(model) : null;
    const griffe: Griffe = { left: form(false), right: form(true) };
    const neck = ["Neck", "Head"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b);
    // Lebendigkeit (lib/dance/life.ts): Augen zum Blinzeln (gemalte Comic-Augen), Brust zum Atmen, Schultern
    const life = {
      eyes: ["FaceEyeLeft", "FaceEyeRight"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b),
      chest: ["Chest"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b),
      shoulders: ["LeftShoulder", "RightShoulder"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b),
      smile,
    };
    // Zubehör nach dem Look (Hut, Kopfhörer, Brille) und das Mikrofon für Sänger – in der Grundhaltung angepasst
    const outfitColors = outfit ? [outfit.suit, outfit.armor] : [];
    const palette = [member.trim, ...outfitColors, "#1d1d24", "#e9e3d6", song.album.palette.accent].filter(
      (c): c is string => !!c,
    );
    // der DJ trägt immer Kopfhörer – als eigenes Teil, damit er sie zum Schluss absetzen kann
    const dj = band?.role === "dj";
    const extras = dressUp(model, dj ? { ...look, headphones: false } : look, {
      color: palette[Math.floor(look.tint * palette.length)] ?? "#1d1d24",
      accent: member.trim ?? song.album.palette.accent,
      comic: !!smile,
    });
    // … und wo der Rumpf ist: in runden Bäuchen steckte das gesenkte Mikrofon sonst fest
    const rumpf = sings && griffe.right ? rumpfVon(model) : null;
    const micGriff = rumpf && griffe.right ? { rumpf, griff: griffe.right, lage: micImGriff(griffe.right) } : null;
    if (sings && griffe.right) addMicrophone(griffe.right, extras, tuch ? (tuch.split(",") as [string, string]) : undefined);
    const phones: DjPhones | null = dj ? addDjHeadphones(model, member.trim ?? song.album.palette.accent, extras) : null;
    // Ruhehaltung merken: Clips ohne Spur für einen Knochen (steht dort still) lassen ihn sonst, wie ihn das letzte
    // Bild hinterlassen hat – Beugen und Nicken würden sich aufaddieren
    const rest = captureRest(model);
    const body = { scale, minY: box.min.y, ankle };
    extras.geometries.push(...merged.geometries);
    extras.materials.push(...merged.materials);
    return {
      root: model,
      mixer: new AnimationMixer(model),
      leds,
      dyed,
      spine,
      smile,
      mouth,
      extras,
      arms,
      hands,
      griffe,
      micGriff,
      gurt,
      mund: mouth ?? leds.bars[Math.floor(leds.bars.length / 2)] ?? null,
      neck,
      rest,
      body,
      life,
      legs: findLegs(model),
      phones,
    };
  }, [scene, member.avatarId, member.outfit, member.trim, look, sings, song.album.palette.accent, band?.role, tuch]);
  useEffect(
    () => () => {
      extras.geometries.forEach((g) => g.dispose());
      extras.materials.forEach((m) => m.dispose());
      // geklontes Skelett: seine Knochen-Textur gehört nur dieser Figur (die Bühne behält ihren Grafikkontext über den
      // ganzen Abend – sonst blieb je Figur und Song eine liegen)
      root.traverse((o) => (o as Partial<SkinnedMesh>).skeleton?.dispose());
    },
    [extras, root],
  );
  // Lippensynchron: Mundbewegung dieses Avatars aus den Lyrics (Feature-Songs: der jeweilige Sänger)
  const lipTrack = useMemo(() => {
    const byArtist = new Map(song.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    return lipsyncTracks(song, (a) => (a ? byArtist.get(a) : undefined)).get(member.avatarId);
  }, [song, member.avatarId]);
  // Einsätze aller Sänger: Luft holen und Mikrofon heben (selbst), zunicken (die anderen)
  const einsaetze = useMemo(() => {
    if (isBand) return [];
    const byArtist = new Map(song.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    return gesangsEinsaetze(
      lipsyncTracks(song, (a) => (a ? byArtist.get(a) : undefined)),
      song.cast,
      choreo.order[0],
    );
  }, [song, choreo.order, isBand]);
  const gesang = useMemo(() => gesangsFenster(lipTrack), [lipTrack]);
  // … Gitarrist und Bassist singen am gemeinsamen Mikrofon die Zeilen des Leads mit
  const micTrack = useMemo(() => {
    if (!band || (band.role !== "gitarre" && band.role !== "bass") || !song.cast[0]) return undefined;
    const byArtist = new Map(song.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    return lipsyncTracks(song, (a) => (a ? byArtist.get(a) : undefined)).get(song.cast[0].avatarId);
  }, [song, band]);
  // Hintergrundstimme: wann diese Figur sie singt (Geste: Hand ans Ohr bzw. Mikrofon an den Mund)
  const backing = useMemo(() => {
    const byArtist = new Map(song.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    return backingWindows(song, (a) => (a ? byArtist.get(a) : undefined)).get(member.avatarId);
  }, [song, member.avatarId]);
  useEffect(() => () => dyed.forEach((m) => m.dispose()), [dyed]);
  // Leuchtanzug-Moment: die Knochen dieser Figur als Neon-Strichfigur (NeonSuits)
  useEffect(() => {
    const entry = { key: `${member.position}:${member.avatarId}`, id: member.avatarId, root };
    neonFigures.add(entry);
    return () => void neonFigures.delete(entry);
  }, [root, member.position, member.avatarId]);
  const clipSet = useMemo(() => new Set(animations.map((a) => a.name)), [animations]);

  const actions = useRef(new Map<string, AnimationAction>());
  useEffect(() => {
    const map = actions.current;
    return () => {
      mixer.stopAllAction();
      map.clear();
    };
  }, [mixer]);

  const skeleton = useMemo(
    () =>
      mirrorSkeleton(
        root,
        rest.map((r) => ({ bone: r.bone, rest: r.q })),
      ),
    [root, rest],
  );
  const action = (name: string, mirror = false): AnimationAction | undefined => {
    const key = mirror ? `${name}:gespiegelt` : name;
    let a = actions.current.get(key);
    if (!a) {
      // eingebaut, sonst geladener Mixamo-Clip; fehlt er (noch), tanzt der Avatar den Ersatz-Clip
      const clip = animations.find((c) => c.name === name) ?? loadedMixamo(name);
      if (!clip) {
        const fb = fallbackFor(name);
        return fb ? action(fb, mirror) : undefined;
      }
      // Paare: einmal je Figur und Clip aus ihrer Ruhehaltung gespiegelt (lib/dance/mirror.ts)
      a = mixer.clipAction(mirror ? mirrorClip(clip, skeleton.bones, skeleton.base) : clip);
      a.play();
      actions.current.set(key, a);
    }
    return a;
  };

  // Clip-Ebenen aus dem Plan setzen (zustandslos: gleiche Songzeit → gleiche Pose)
  const chibi = member.avatarId.startsWith("chibi-");
  // Körperpersönlichkeit nutzt dieselbe Identität wie der Look: Künstler stabil, Crew je Song, Band je Musiker.
  const seed = useMemo(
    () => lifeSeed(lookSeed({ avatarId: member.avatarId, artistId: member.artistId }, song.trackKey, isBand)),
    [member.avatarId, member.artistId, song.trackKey, isBand],
  );
  // Umbaupause: Wasserflasche in der linken Hand; ihre Clips laden erst, wenn jemand auf Pause drückt
  const flasche = useRef<Group>(null);
  // Pose jedes Bildes (Priorität: nach der Regie, vor den Live-Bildschirmen – die filmen so die aktuelle Pose)
  const mirror = choreo.order.indexOf(member.avatarId) % 2 === 1;
  const rank = Math.max(0, choreo.order.indexOf(member.avatarId));
  const style = useMemo(() => styleOf(seed), [seed]);
  // Markenzeichen aller Figuren im Song (je Figur höchstens einmal)
  const marks = useMemo(() => planMarkenzeichen(choreo), [choreo]);
  const gesten = useMemo(() => leitmotivGesten(choreo), [choreo]);
  // Namensrufe im Abgang (lib/stage/name-calls.ts): wer gerufen wird, winkt zurück
  const nameCallPlan = useMemo(() => nameCalls(choreo, singersOf(song)), [choreo, song]);
  // Fußkontakt halten und Bodenausgleich (Band: ohne Ausgleich – ihr Körper wird nicht je Bild neu gesetzt)
  const planted = (g: Group, stageAngle: number, ground: boolean) => {
    const f = frameRef.current;
    if (!feetState.current || feetState.current.legs !== legs) feetState.current = { legs, ankle: body.ankle, lastT: null };
    settleFeet(feetState.current, g, root, g.getWorldPosition(GROUND).y, stageAngle, f.t, !!feet && f.playing, ground);
  };
  useFrame(() => {
    const f = frameRef.current;
    for (const r of rest) {
      r.bone.position.copy(r.p);
      r.bone.quaternion.copy(r.q);
      r.bone.scale.copy(r.s);
    }
    const gs = !guest || !f.playing ? null : guest.fan ? fanAt(choreo.fan?.buehne, f.t) : gastAt(choreo.gast, f.t);
    const leadAt = guest ? f.positions[guest.leadId] : undefined;
    const spot = gs && leadAt ? gastSpot(gs, leadAt, f.stageAngle, guest?.fan ? -1 : 1) : null;
    // Fan: zum Abschied winkt er am Platz, bevor er abgeht
    const waving = gs && "wave" in gs && gs.wave ? (choreo.fan?.buehne ?? null) : null;
    // Akustik-Moment: der Gitarrist geht mit auf die B-Bühne (lib/stage/akustik-gitarre.ts)
    const guitarOut = f.playing && band?.role === "gitarre" ? akustikGuitarAt(choreo, f.t) : null;
    // Umbaupause (lib/stage/umbaupause.ts): absetzen, trinken, plaudern, winken – aus dem Tanz heraus und wieder hinein
    const um = f.umbau && !guest ? f.umbau : null;
    const pausiert = um
      ? umbauFigur(
          um.ms,
          um.aufgaben[member.avatarId] ?? { tat: "ruhen" },
          f.positions[member.avatarId],
          (id) => f.positions[id],
          (clip) => !!loadedMixamo(clip),
        )
      : null;
    const tanz: Layer[] =
      !f.playing && (guest || !um || um.ruhe >= 1)
        ? [{ clip: IDLE_CLIP, time: (f.umbau ? umgebungMs(f) : performance.now()) / 1000, weight: 1 }]
        : waving
          ? [{ clip: WAVE_CLIP, time: ((f.t - waving.offMs) / 1000) * choreo.timeScale, weight: 1 }]
          : guest
            ? guestLayers(
                spot,
                layersAt(choreo, guest.leadId, f.t, {
                  anchorMs: f.anchorMs,
                  dropMs: f.dropMs,
                  pause: f.pause,
                  clipsOf: () => clipSet,
                }),
              )
            : band
              ? // Band: spielt durchgehend im Songtakt (Clips sind auf 120 BPM normiert) – zum Abgang in die Reihe, zur
                // Zugabe zurück an die Instrumente; der Gitarrist geht im Akustik-Moment mit auf die B-Bühne
                guitarOut
                ? akustikGuitarLayers(
                    { clip: band.clip, time: Math.max(0, (f.t / 1000) * choreo.timeScale + (band.offset ?? 0)), weight: 1 },
                    guitarOut.u,
                    akustikGuitarMeters(band.position, guitarOut.u),
                  )
                : f.bandReturn != null && f.bandReturn < 1
                  ? bandReturnLayers(
                      f.t,
                      { clip: band.clip, time: Math.max(0, (f.t / 1000) * choreo.timeScale + (band.offset ?? 0)), weight: 1 },
                      f.bandReturn,
                      Math.abs(band.position[0] - offstageOf(band.position)[0]),
                    )
                  : bandLayers(
                      choreo,
                      f.t,
                      { clip: band.clip, time: Math.max(0, (f.t / 1000) * choreo.timeScale + (band.offset ?? 0)), weight: 1 },
                      f.bandRow?.[member.avatarId] ? (f.bandWalk ?? 0) : 0,
                      f.bandRow?.[member.avatarId] ? Math.hypot(...minus(f.bandRow[member.avatarId]!, band.position)) : 0,
                    )
              : // unsicherer Schlag: anteilig in die Ruhehaltung (lib/stage/zurueckhaltung.ts)
                ruhigerTanz(
                  layersAt(choreo, member.avatarId, f.t, {
                    anchorMs: f.anchorMs,
                    dropMs: f.dropMs,
                    pause: f.pause,
                    clipsOf: () => clipSet,
                  }),
                  f.ruhe ?? 0,
                  { clip: IDLE_CLIP, time: f.t / 1000, weight: 1 },
                );
    const layers = um && pausiert ? tanzUndPause(tanz, pausiert.layers, um.ruhe) : tanz;
    for (const a of actions.current.values()) a.setEffectiveWeight(0);
    const halt = band && f.playing ? bandRuht(f.dynamik, band.role) : 0;
    const haltS = Math.max(0, ((f.dynamik?.seitMs ?? 0) / 1000) * choreo.timeScale + (band?.offset ?? 0));
    for (const l of layers) {
      const a = action(l.clip, !!l.mirror) ?? action(IDLE_CLIP);
      if (!a) continue;
      const d = a.getClip().duration || 1;
      a.enabled = true;
      a.setEffectiveWeight(l.weight);
      // Breakdown, A cappella: wer nicht spielt, hält in der Bewegung inne
      a.time = (halt > 0 && l.clip === band?.clip ? haltZeit(l.time, haltS, d, halt) : l.time) % d;
    }
    forceMixerApply(mixer);
    mixer.update(0);
    if (guest) {
      // Gast: nur zu sehen, solange er kommt, tanzt oder geht – Platz neben dem Lead, Namensschild darüber
      const g = group.current;
      if (g) {
        g.visible = !!spot;
        if (spot) {
          g.position.set(spot.pos[0], 0, spot.pos[1]);
          g.rotation.y = f.stageAngle + spot.heading;
          planted(g, f.stageAngle, true);
        }
      }
      if (guestTag.current) guestTag.current.style.display = spot ? "" : "none";
      return;
    }
    const reaction = f.playing && !band ? reactionAt(choreo, member.avatarId, f.t, seed) : NO_REACTION;
    // Schlagzeuger schüttelt die Hand nach dem Festhalten des Beckens aus und verzieht dabei kurz das Gesicht
    const grimace = f.playing && band?.role === "schlagzeug" ? crashGrimaceAt(choreo, f.t) : 0;
    // … und zwinkert dem Bassisten zu, während der zurücknickt
    const wink = f.playing && band?.role === "schlagzeug" ? okWinkAt(choreo, f.t) : 0;
    liveliness({
      atem: f.playing && sings && !f.pause ? atemAt(einsaetze, member.avatarId, f.t) : 0,
      root,
      life,
      neck,
      seed,
      f,
      mirror,
      band: !!band,
      id: member.avatarId,
      lead: choreo.order[0],
      reaction,
      grimace,
      wink,
    });

    // Mitsing-Moment: der Lead hält das Mikrofon ins Publikum und schweigt – die Menge singt
    // … ebenso bei jeder Antwort im Call-and-Response (lib/stage/rufe.ts)
    const sing =
      f.playing && sings && choreo.order[0] === member.avatarId
        ? Math.max(singAlongAt(choreo.singAlong, f.t, choreo.beatMs), rufAt(choreo.rufe, f.t))
        : 0;
    // Lippensynchron (nach der Animation): Silben aus den Lyrics, mit Mikrofon zusätzlich nach der Lautstärke
    // Gitarrist und Bassist am gemeinsamen Mikrofon (Refrain): singen die Zeilen des Leads mit
    const atMic = band && f.playing && (band.role === "gitarre" || band.role === "bass") ? sharedMicAt(choreo, f.t) : 0;
    const lip =
      f.playing && !band && sing < 0.5 ? mouthAt(lipTrack, f.t) : atMic > 0.5 && micTrack ? mouthAt(micTrack, f.t) : CLOSED;
    let open = lip.open;
    if (f.micActive) {
      const focusVocal = !f.focus || f.focus === member.avatarId ? f.vocal : f.vocal * 0.3;
      // gemessener Gesang: Silben werden lauter/leiser; ohne Silbe (z. B. Ad-libs) öffnet die Stimme allein
      open = lip.open > 0 ? lip.open * (0.5 + Math.min(focusVocal * 1.5, 1) * 0.5) : focusVocal * 0.6;
    }
    const singing = open > 0.04;
    if (singing || ledsTouched.current) {
      // Balken: Mitte am höchsten bei „a“, flacher und breiter bei „e/i“
      const mid = (leds.bars.length - 1) / 2;
      leds.bars.forEach((b, i) => {
        const centre = 1 - Math.abs(i - mid) / Math.max(mid, 1);
        b.scale.setScalar(singing ? 0.35 + open * (0.75 + 0.6 * centre * (0.4 + 0.6 * lip.round)) : 1);
      });
    }
    // LED-Gesicht: Augen leuchten im Takt (Mikrofon) und werden beim Jubeln groß
    const expression = expressionAt(seed, f.t, f.energy, reaction.jubeln, f.pause?.hold ?? 0);
    leds.eyes.forEach((e) =>
      e.scale.setScalar((f.micActive ? 1 + f.pulse * 0.35 : 1) * (1 + 0.45 * reaction.jubeln) * (0.9 + expression.widen * 0.18)),
    );
    // … und werden beim Ausweichen vor den Funken zu schmalen Strichen (zugekniffen)
    const wince = f.playing && !f.pause ? (f.shield?.[member.avatarId]?.amount ?? 0) : 0;
    if (wince > 0.001) leds.eyes.forEach((e) => (e.scale.y *= 1 - SHIELD_SQUINT * wince));
    // … und ebenso beim Ausschütteln der Hand (Schlagzeuger)
    if (grimace > 0.001) leds.eyes.forEach((e) => (e.scale.y *= 1 - HAND_SHAKE_GRIMACE * grimace));
    // … und beim Zwinkern: nur das linke Auge wird zum Strich
    if (wink > 0.001) leds.eyes.forEach((e) => e.name.includes("Left") && (e.scale.y *= 1 - 0.92 * wink));
    ledsTouched.current = singing;
    if (mouth && smile) shapeMouth(mouth, smile, singing ? open : 0, lip.round);

    if (band) {
      // Band steht fest hinten (dreht sich nicht mit der Drehbühne)
      const g = group.current;
      // Abschiedsgruß: Gitarre hochrecken bzw. Stöcke über dem Kopf kreuzen
      // am Platz: zum letzten Schlag mit der Reihe die Instrumente noch einmal hoch
      const salute = f.playing
        ? Math.max(
            bandSaluteAt(choreo, f.t, !!f.bandJoins),
            f.bandJoins ? 0 : curtainRaiseAt(choreo, f.t),
            // nach dem Zurücknicken: den Hals kurz zum Schlagzeuger anheben
            band.role === "gitarre" || band.role === "bass" ? NECK_LIFT * neckLiftAt(choreo, f.t, !!f.bandJoins, band.role) : 0,
            // … nach dem Stock-Gruß des Schlagzeugers: der Bassist hebt zur Antwort kurz den Hals
            band.role === "bass" ? NECK_LIFT * okNeckLiftAt(choreo, f.t) : 0,
            // … am gemeinsamen Mikrofon im Refrain-Höhepunkt: die Hälse kurz aneinander
            band.role === "gitarre" || band.role === "bass" ? NECK_BUMP * neckBumpAt(choreo, f.t) : 0,
            // … der Schlagzeuger antwortet mit gekreuzten Stöcken über dem Kopf
            band.role === "schlagzeug" ? sticksCrossAt(choreo, f.t, !!f.bandJoins) : 0,
          )
        : 0;
      const raised = salute > 0.001 ? raiseGuitar(salute) : null;
      // Gitarrist zum Schluss: die letzte Saite klingt im Vibrato aus, die Gitarre bebt dabei um den Korpus
      const vibrato = band.role === "gitarre" && f.playing ? guitarVibratoAt(choreo, f.t, !!f.bandJoins) : null;
      if (heldGuitar.current) {
        heldGuitar.current.matrixAutoUpdate = false;
      }
      // Abgang: Instrument ablegen, vom Podest in die Reihe der Crew, dort winken, Hände fassen, verbeugen
      // nach dem Song (Nachspiel) bleibt sie in der Reihe stehen
      const to = f.playing || f.after ? f.bandRow?.[member.avatarId] : undefined;
      const put = to ? Math.min(1, (f.bandWalk ?? 0) / BAND_PUT_DOWN) : 0;
      // Zugabe: zurück von der Seite (`back`), dann das Instrument aufnehmen
      const back = f.playing && f.bandReturn != null && f.bandReturn < 1 ? bandReturnSteps(f.bandReturn) : null;
      const holds = put < 0.6 && (!back || back.pick >= 0.4);
      if (heldGuitar.current) heldGuitar.current.visible = holds;
      sticks.current.forEach((m) => m && (m.visible = holds));
      brushHeads.current.forEach((m) => m && (m.visible = holds && brushes));
      // Schlussakkord: der rechte Stock fliegt aus dem gekreuzten Gruß über dem Kopf ins Publikum – auch wenn der
      // Schlagzeuger danach schon in die Reihe geht (Abflug über dem Hocker, nicht an der weitergehenden Hand)
      const thrown = f.playing && band.role === "schlagzeug" ? stickThrowAt(choreo, f.t, !!f.bandJoins) : null;
      const throwFrom: [number, number, number] = [
        band.position[0],
        (band.lift ?? 0) + TARGET_HEIGHT * look.height * 0.95,
        band.position[1] + 0.15,
      ];
      // … Gitarrist und (einen Schlag später) Bassist schnippen ihr Plektrum aus der Anschlaghand (rechts vor dem Bauch)
      const bass = band.role === "bass";
      const flick = f.playing && (band.role === "gitarre" || bass) ? pickThrowAt(choreo, f.t, !!f.bandJoins, bass) : null;
      const pickFrom: [number, number, number] = [
        band.position[0] - 0.2,
        (band.lift ?? 0) + TARGET_HEIGHT * look.height * 0.6,
        band.position[1] + 0.25,
      ];
      if (pick.current) pick.current.visible = !!flick;
      // … und der Keyboarder wirft eine Handvoll Glitzer aus der hochgerissenen rechten Hand
      const tossed = f.playing && glitterGeo ? glitterThrowAt(choreo, f.t, !!f.bandJoins) : null;
      const glitterFrom: [number, number, number] = [
        band.position[0] + 0.3,
        (band.lift ?? 0) + TARGET_HEIGHT * look.height * 0.95,
        band.position[1] + 0.2,
      ];
      if (glitter.current) glitter.current.visible = tossed !== null;
      // DJ zum Schluss: Kopfhörer vom Kopf heben und um den Hals legen (bleiben dort, auch auf dem Weg in die Reihe)
      const djPhones = phones && f.playing ? djPhonesAt(choreo, f.t, !!f.bandJoins) : null;
      if (phones) placePhones(phones, djPhones?.lift ?? 0);
      if (guitarOut && g) {
        const [x, z] = akustikGuitarPoint(band.position, guitarOut.u);
        // vom Podest herunter, auf dem Steg auf Bühnenhöhe
        g.position.set(x, (band.lift ?? 0) * (1 - smoothstep(guitarOut.u, 0.03, 0.12)), z);
        g.rotation.y = akustikGuitarTurn(band.position, guitarOut);
        planted(g, 0, false);
        return;
      }
      if (back && g) {
        const from = offstageOf(band.position);
        const x = from[0] + (band.position[0] - from[0]) * back.move;
        // Stufe aufs Podest an seiner Kante
        const outside = band.stage ? Math.max(band.stage[0] - x, x - band.stage[1], 0) : 0;
        g.position.set(x, (band.lift ?? 0) * (1 - smoothstep(outside, 0, 0.35)), band.position[1]);
        // unterwegs in Gehrichtung, zum Ankommen zum Publikum
        g.rotation.y = Math.atan2(band.position[0] - from[0], 0) * (1 - smoothstep(back.move, 0.85, 1));
        planted(g, 0, false);
        return;
      }
      if (to && g) {
        const move = bandMove(f.bandWalk ?? 0);
        const [dx, dz] = minus(to, band.position);
        g.position.set(
          band.position[0] + dx * move,
          // Stufe vom Podest: nach dem ersten Drittel des Wegs unten; in der Reihe springt die Band zum Schluss mit
          (band.lift ?? 0) * (1 - smoothstep(move, 0.2, 0.4)) + (move >= 1 ? bowJumpAt(choreo, f.t) : 0),
          band.position[1] + dz * move,
        );
        // unterwegs in Gehrichtung, am Platz (und beim Ablegen) zum Publikum (Drehbühne mitgedreht)
        const facing = move > 0 && move < 1 ? Math.sin(Math.PI * Math.min(1, move * 1.25)) : 0;
        g.rotation.y = f.stageAngle + Math.atan2(dx, dz) * facing;
        const bow = bowAngleAt(choreo, f.t, { id: member.avatarId, rank: f.bowRank?.[member.avatarId] });
        if (bow > 0.001) bendForward(root, spine, bow);
        const joined = f.curtain?.[member.avatarId];
        const raise = curtainRaiseAt(choreo, f.t);
        for (const id of joined?.partners ?? []) {
          const mate = f.positions[id];
          if (!mate) continue;
          const half = Math.hypot(mate[0] - g.position.x, mate[1] - g.position.z) / 2;
          reachToward(g, arms, mate, holdOf(joined!, id), rowHandY(raise, look.height), rowHandReach(raise, half));
        }
        planted(g, 0, false);
        if (thrown) throwStick(g, arms, sticks.current, brushHeads.current, thrown, choreo.beatMs, throwFrom);
        if (flick && pick.current) flyPick(g, pick.current, flick, pickFrom, bass ? BASS_PICK_TARGET : PICK_TARGET);
        if (tossed !== null && glitterGeo) tossGlitter(g, glitterGeo, tossed, glitterFrom);
        return;
      }
      // Solo: tritt nach vorn an die Podestkante und spielt mit vollem Einsatz (headbangen)
      const solo = f.playing ? soloAt(choreo, f.t) : null;
      // Finale: Gitarre und Bass kommen ebenfalls nach vorn (die ganze Band an die Podestkante)
      const forward = f.playing ? bandForwardAt(choreo, f.t, band.role) : 0;
      const step = Math.max(solo?.role === band.role ? solo.w : 0, forward);
      // Einsatz nach einem bekannten Break: Gitarre und Bass springen und landen auf der „Eins“
      const jump = f.playing ? entryJumpAt(choreo, f.t, band.role) : 0;
      // Gleichschlag nach dem Grinsen: beide wippen dabei im selben Takt in den Knien
      const kneeSync = f.playing && (band.role === "gitarre" || band.role === "bass") ? syncStrumAt(choreo, f.t) : 0;
      const knee = kneeSync > 0.001 ? SYNC_KNEE_DIP * kneeSync * syncKneeAt((f.t - (f.anchorMs ?? 0)) / choreo.beatMs) : 0;
      // … und zum letzten Abschlag springen beide gleichzeitig hoch
      const hop = f.playing && (band.role === "gitarre" || band.role === "bass") ? syncJumpAt(choreo, f.t) : 0;
      // … und stampfen bei der Landung auf (tief in die Knie, federn zurück)
      const stomp = f.playing && (band.role === "gitarre" || band.role === "bass") ? syncStompAt(choreo, f.t) : 0;
      g?.position.set(
        band.position[0],
        (band.lift ?? 0) + jump + (hop > 0 ? hop : -knee) - SYNC_STOMP_DIP * stomp,
        band.position[1] + SOLO_STEP * step,
      );
      // Schluss: Gitarrist und Bassist gehen aufeinander zu und stellen sich Rücken an Rücken (vor dem Schlagzeug)
      const pair = f.playing && (band.role === "gitarre" || band.role === "bass") ? backToBackAt(choreo, f.t, !!f.bandJoins) : 0;
      if (g && (band.role === "gitarre" || band.role === "bass")) {
        const spot = backToBackSpot(band.role);
        // zum Schlussbecken einen halben Schritt zur Seite, damit man den Schlagzeuger sieht
        const aside = pair > 0.001 && f.playing ? backToBackAsideAt(choreo, f.t, !!f.bandJoins) : 0;
        spot.x += BACK_TO_BACK_ASIDE[band.role] * aside;
        if (pair > 0.001) {
          g.position.x += (spot.x - g.position.x) * pair;
          g.position.z += (spot.z - g.position.z) * pair;
        }
        g.rotation.y = spot.turn * pair;
        // Refrain: zusammen ans gemeinsame Mikrofon, einander zugewandt
        if (atMic > 0.001 && pair <= 0.001) {
          const at = sharedMicSpot(band.role);
          g.position.x += (at.x - g.position.x) * atMic;
          g.position.z += (at.z - g.position.z) * atMic;
          g.rotation.y = at.turn * atMic;
        }
        // Duell im Instrumentalteil: der Wartende dreht sich zum Spielenden, zum Schluss spielen beide einander
        // zugewandt in der Mitte
        const duo = f.playing && pair <= 0.001 ? duellAt(choreo, f.t) : null;
        if (duo && duo.together > 0.001) {
          const at = duellSpot(band.role);
          g.position.x += (at.x - g.position.x) * duo.together;
          g.position.z += (at.z - g.position.z) * duo.together;
          g.rotation.y = at.turn * duo.together;
        } else if (duo) g.rotation.y += duellWatchTurn(duo, band.role);
      }
      // Verbeugung am Songende: die Band verbeugt sich mit – Hände bleiben am Instrument, der Schlagzeuger sitzt
      // und beugt sich nur halb (vor den Händen, damit sie danach ihre Ziele vom gebeugten Oberkörper aus finden)
      const bandBow = f.playing
        ? bowAngleAt(choreo, f.t, { id: member.avatarId, rank: f.bowRank?.[member.avatarId] }) *
          (band.role === "schlagzeug" ? 0.5 : 0.8)
        : 0;
      if (bandBow > 0.001) bendForward(root, spine, bandBow);
      // Solo an Gitarre und Bass: lehnt sich in die Töne zurück
      else if (solo?.role === band.role && (band.role === "gitarre" || band.role === "bass"))
        bendForward(root, spine, -SOLO_LEAN * solo.w * (0.6 + 0.4 * Math.sin((Math.PI * f.t) / (2 * choreo.beatMs))));
      // Rücken an Rücken: etwas zurück an den anderen gelehnt
      else if (pair > 0.001) bendForward(root, spine, -BACK_TO_BACK_LEAN * pair);
      // am gemeinsamen Mikrofon: in den Korb hineingebeugt
      else if (atMic > 0.001) bendForward(root, spine, SHARED_MIC_LEAN * atMic);
      // Fill zum Abschnittswechsel: alle schauen zum Schlagzeuger, er nickt auf die „Eins“; im Solo zum Solisten
      // (geplant am Abschnittsende oder mit Mikrofon gehört, lib/stage/dynamik.ts)
      const geplant = f.playing && !f.pause ? fillBlickAt(choreo, f.t) : null;
      const fill =
        f.fill && !f.pause
          ? { blick: Math.max(f.fill.blick, geplant?.blick ?? 0), nick: Math.max(f.fill.nick, geplant?.nick ?? 0) }
          : geplant;
      const frei = bandBow <= 0.001 && !duellAt(choreo, f.t) ? (1 - atMic) * (1 - pair) : 0;
      if (g && fill && f.blick?.schlagzeug && band.role !== "schlagzeug")
        schauZu(root, neck, [], g, f.blick.schlagzeug, fill.blick * frei);
      // beginnt mit dem Abschnitt ein Solo, löst der Blick zum Solisten den zum Schlagzeuger weich ab
      if (g && f.blick?.solo && f.blick.solo.avatarId !== member.avatarId)
        schauZu(root, neck, [], g, f.blick.solo.at, soloBlickAt(choreo, f.t, seed) * (1 - (fill?.blick ?? 0)) * frei);
      if (f.vorgriff && !f.pause) bendForward(root, neck, SETLIST_NICK * setlistBlickAt(choreo, f.t, seed) * frei);
      if (f.originalMs !== undefined && !f.pause)
        bendForward(root, neck, ORIGINAL_NICK * verneigungAt(f.originalMs, choreo, f.t, seed) * frei);
      if (fill && band.role === "schlagzeug") bendForward(root, neck.slice(-1), EINSATZ_NICK * fill.nick);
      if (g && f.playing)
        playInstrument(
          g,
          step > 0.5 ? { ...band, rock: true } : band,
          arms,
          neck,
          root,
          choreo,
          f.t,
          f.anchorMs,
          bandRuht(f.dynamik, band.role),
        );
      // Keyboard zum Einsatz nach einem bekannten Break: Hände über den Kopf, auf der „Eins“ zurück in die Tasten
      const handsUp = g && f.playing ? entryHandsUpAt(choreo, f.t, band.role) : 0;
      if (g && handsUp > 0.001) {
        g.updateMatrixWorld(true);
        const top = TARGET_HEIGHT * look.height * 1.2;
        for (const arm of arms) reachPartly(g, arm, HAND.set(0.25 * sideOf(g, arm), top, 0.15), handsUp);
      }
      // Schlussakkord: der Keyboarder holt mit der rechten Hand über den Kopf aus und wirft den Glitzer
      const toss = g && f.playing && band.role === "keyboard" ? glitterHandAt(choreo, f.t, !!f.bandJoins) : 0;
      if (g && toss > 0.001) {
        g.updateMatrixWorld(true);
        for (const arm of arms)
          if (sideOf(g, arm) > 0) reachPartly(g, arm, HAND.set(0.3, TARGET_HEIGHT * look.height * 1.2, 0.2), toss);
      }
      // … dann greift die rechte Hand an den Deckel, klappt ihn zu, und beide Hände liegen flach darauf
      const lid = g && f.playing && band.role === "keyboard" ? keyboardLidAt(choreo, f.t, !!f.bandJoins) : null;
      if (g && lid && (lid.pull > 0.001 || lid.rest > 0.001)) {
        g.updateMatrixWorld(true);
        const edge = lidEdge(lid.close);
        for (const arm of arms) {
          const side = sideOf(g, arm);
          if (side > 0 && lid.pull > 0.001) reachPartly(g, arm, HAND.set(0.3, edge.y + 0.03, edge.z), lid.pull);
          // zum letzten Ton hebt die rechte Hand kurz ab und tippt mit dem Zeigefinger auf den Deckel
          const tap = side > 0 ? keyboardTapAt(choreo, f.t, !!f.bandJoins) : null;
          const up = tap ? LID_TAP_LIFT * tap.lift : 0;
          if (lid.rest > 0.001) reachPartly(g, arm, HAND.set(0.26 * side, 1.0 + up, 0.44), lid.rest);
          const hand = arm.right ? hands.right : hands.left;
          if (tap && hand && (tap.lift > 0 || tap.flash > 0)) curlFingers(hand, POINT_FINGERS, 1);
        }
      }
      // DJ im Countdown eines bekannten Breaks: die Plattenhand zählt „3, 2, 1“ in die Luft, auf der Eins zurück
      const djCount = g && f.playing && band.role === "dj" ? djCountAt(choreo, f.t) : null;
      if (g && djCount && djCount.amount > 0.001) {
        g.updateMatrixWorld(true);
        const y = TARGET_HEIGHT * look.height * (1.02 + 0.14 * djCount.level) + 0.06 * djCount.punch;
        for (const arm of arms) {
          if (sideOf(g, arm) <= 0) continue;
          reachPartly(g, arm, HAND.set(0.32, y, 0.32 - 0.05 * djCount.punch), djCount.amount);
          // die Zahl mit den Fingern: Zeigefinger, dann Mittel- und Ringfinger dazu
          const hand = arm.right ? hands.right : hands.left;
          if (hand) curlFingers(hand, countFingers(djCount.count), djCount.amount);
        }
      }
      // … dafür greifen beide Hände an die Ohrmuscheln und folgen ihnen bis zum Hals
      if (g && djPhones && djPhones.hands > 0.001) {
        g.updateMatrixWorld(true);
        const y = TARGET_HEIGHT * look.height * (0.92 - 0.1 * djPhones.lift);
        for (const arm of arms) reachPartly(g, arm, HAND.set(0.13 * sideOf(g, arm), y, 0.08), djPhones.hands);
      }
      // DJ zum Schlussakkord: beide Arme hoch, dann dreht die rechte Hand den Regler am Mischpult zu
      const djEnd = g && f.playing && band.role === "dj" ? djFinaleAt(choreo, f.t, !!f.bandJoins) : null;
      if (g && djEnd && (djEnd.arms > 0.001 || djEnd.reach > 0.001)) {
        g.updateMatrixWorld(true);
        const top = TARGET_HEIGHT * look.height * 1.2;
        for (const arm of arms) {
          const side = sideOf(g, arm);
          if (djEnd.arms > 0.001) reachPartly(g, arm, HAND.set(0.3 * side, top, 0.2), djEnd.arms);
          if (side > 0 && djEnd.reach > 0.001)
            reachPartly(g, arm, HAND.set(DJ_KNOB[0], DJ_KNOB[1] + 0.05, DJ_KNOB[2]), djEnd.reach);
        }
      }
      // Gitarre und Bass hängen am Gurt: sie folgen Brust und Bauch (sonst steckten sie bei großen Bewegungen im Körper)
      const instrument = heldGuitar.current?.matrix ?? HAENGT.identity();
      if (g && heldGuitar.current) {
        g.updateMatrixWorld(true);
        instrument.copy(raised ?? IDENTITY);
        if (gurt) instrument.multiply(folgeBrust(gurt, g, HAENGT));
      }
      // … Greifhand am Hals, Anschlaghand über den Saiten (statt nur ungefähr in der Nähe)
      if (g && f.playing && (band.role === "gitarre" || band.role === "bass"))
        holdGuitar(
          g,
          arms,
          hands,
          griffe,
          band.role === "bass",
          choreo,
          f.t,
          f.anchorMs,
          instrument,
          raised !== null,
          vibrato,
          // nach dem Grinsen: ein Takt im Gleichschlag (beide dieselbe Bewegung)
          raised ? 0 : syncStrumAt(choreo, f.t),
        );
      // das Vibrato bebt an der Gitarre, nicht an den Händen
      if (heldGuitar.current && vibrato && vibrato.hold > 0.001) instrument.multiply(shakeGuitar(vibrato.wobble));
      // Bass zum Schluss: Anschlaghand an den Lautstärkeregler, langsam zudrehen – die Saiten verklingen
      const volume = band.role === "bass" && f.playing ? bassVolumeAt(choreo, f.t, !!f.bandJoins) : null;
      if (bassKnob.current) bassKnob.current.rotation.z = -BASS_KNOB_TURN * (volume?.turn ?? 0);
      if (strings.current && band.role === "bass") {
        const ring = bassStringsAt(volume?.turn ?? 0);
        // schwingen: im Takt der Songzeit breiter und schmaler (fest aus der Zeit, keine Zufallszahlen je Bild)
        const swing = Math.abs(Math.sin(f.t * 0.11));
        (strings.current.material as MeshBasicMaterial).opacity = ring * (0.4 + 0.2 * swing);
        strings.current.scale.x = 1 + 0.8 * ring * swing;
        strings.current.visible = ring > 0.01;
      }
      // Gitarre: die letzte Saite leuchtet im Vibrato und schwingt breit, bis sie verklingt
      if (strings.current && band.role === "gitarre") {
        const ring = vibrato?.ring ?? 0;
        (strings.current.material as MeshBasicMaterial).opacity = Math.min(1, ring * 1.2);
        strings.current.scale.x = 1 + 2.5 * Math.abs(vibrato?.wobble ?? 0);
        strings.current.visible = ring > 0.01;
      }
      if (g && volume && volume.reach > 0.001 && arms.length === 2) {
        g.updateMatrixWorld(true);
        // der Regler im Avatar-Raum; die Hand folgt der Drehung ein Stück
        const knobAt = HAND.set(
          BASS_KNOB[0] + 0.02 * Math.sin(volume.turn * BASS_KNOB_TURN),
          BASS_KNOB[1] - 0.01,
          BASS_KNOB[2] + 0.04,
        )
          .applyMatrix4(GUITAR)
          .applyMatrix4(instrument);
        for (const arm of arms) if (!arm.right) reachPartly(g, arm, knobAt, volume.reach);
      }
      // Schlagzeug: Stöcke treffen Felle und Becken im Takt
      if (g && f.playing && band.role === "schlagzeug")
        playDrums(
          g,
          arms,
          sticks.current,
          choreo,
          f.t,
          f.anchorMs,
          SOLO_STEP * step,
          f.micActive ? songContext.getState().live.drums : null,
          salute,
          brushHeads.current,
          // Break direkt nach dem Crash: die Hand stoppt das Becken ab
          f.pause?.fromMs ?? null,
          // zum letzten Ton: Schlussbecken, abgestoppt, während Gitarre und Bass verklingen
          !!f.bandJoins,
          // … nach den gekreuzten Stöcken: quer über die Snare gelegt
          sticksRestAt(choreo, f.t, !!f.bandJoins),
          // nach dem Ausschütteln der Hand (Becken festgehalten): auf die Finger pusten
          crashBlowAt(choreo, f.t),
          // nach dem Zwinkern: Gruß mit dem Stock an die Stirn
          stickSaluteAt(choreo, f.t),
        );
      // nach dem Abstoppen: kurzes Nicken erst zum Gitarristen (links), dann zum Bassisten (rechts)
      const nodTo = f.playing && band.role === "schlagzeug" ? drummerNodAt(choreo, f.t, !!f.bandJoins) : null;
      if (nodTo && (Math.abs(nodTo.look) > 0.001 || nodTo.nod > 0.001)) {
        bend(root, neck, "y", DRUMMER_NOD_TURN * nodTo.look);
        bendForward(root, neck.slice(-1), DRUMMER_NOD_DIP * nodTo.nod);
      }
      // … und nach dem Probewirbel nickt er sich selbst zufrieden zu (Kopf leicht schief)
      const selfNod = f.playing && band.role === "schlagzeug" ? crashNodAt(choreo, f.t) : null;
      if (selfNod) {
        bend(root, neck.slice(-1), "z", PROBE_NOD_TILT * selfNod.tilt);
        bendForward(root, neck.slice(-1), DRUMMER_NOD_DIP * selfNod.nod);
      }
      // … und schaut danach kurz zum Crash-Becken (links vorn), ob es wieder ruhig hängt
      const check = f.playing && band.role === "schlagzeug" ? crashCheckAt(choreo, f.t) : null;
      if (check) {
        bend(root, neck, "y", -CRASH_CHECK_TURN * check);
        bendForward(root, neck.slice(-1), CRASH_CHECK_DIP * check);
      }
      // … und schaut nach dem Antippen kurz auf den Stock in der linken Hand
      const stickLook = f.playing && band.role === "schlagzeug" ? stickLookAt(choreo, f.t) : null;
      if (stickLook) {
        bend(root, neck, "y", -STICK_LOOK_TURN * stickLook);
        bendForward(root, neck.slice(-1), STICK_LOOK_DIP * stickLook);
      }
      // … nickt danach dem Bassisten vor ihm zu (alles in Ordnung), der nickt über die Schulter zurück
      const okNod =
        f.playing && band.role === "schlagzeug"
          ? okNodAt(choreo, f.t)
          : f.playing && band.role === "bass"
            ? okNodBackAt(choreo, f.t)
            : null;
      // … und grinst zum Zwinkern des Schlagzeugers zurück: Kopf schief, Blick bleibt dabei über der Schulter
      const grinBack = f.playing && band.role === "bass" ? okGrinBackAt(choreo, f.t) : 0;
      const okLook = Math.min(okNod?.look ?? 0, -OK_GRIN_LOOK * grinBack);
      if (okNod || grinBack > 0.001) {
        bend(root, neck, "y", NOD_BACK_TURN * (band.role === "bass" ? okLook : (okNod?.look ?? 0)));
        bendForward(root, neck.slice(-1), DRUMMER_NOD_DIP * (okNod?.nod ?? 0));
        if (grinBack > 0.001) bend(root, neck.slice(-1), "z", -NECK_GRIN_TILT * grinBack);
      }
      // … Gitarrist und Bassist nicken zurück, mit einem Blick über die Schulter nach hinten zum Schlagzeug
      const nodBack =
        f.playing && (band.role === "gitarre" || band.role === "bass") ? nodBackAt(choreo, f.t, !!f.bandJoins, band.role) : null;
      if (nodBack && (Math.abs(nodBack.look) > 0.001 || nodBack.nod > 0.001)) {
        bend(root, neck, "y", NOD_BACK_TURN * nodBack.look);
        bendForward(root, neck.slice(-1), DRUMMER_NOD_DIP * nodBack.nod);
      }
      // … und nach dem Hälse-Stoß grinsen sich Gitarrist und Bassist kurz an (Kopf zum anderen, schief gelegt)
      const grin = f.playing && (band.role === "gitarre" || band.role === "bass") ? neckGrinAt(choreo, f.t) : 0;
      if (grin > 0.001) {
        const to = band.role === "gitarre" ? 1 : -1;
        bend(root, neck, "y", to * NECK_GRIN_TURN * grin);
        bend(root, neck.slice(-1), "z", to * NECK_GRIN_TILT * grin);
      }
      if (g && thrown) throwStick(g, arms, sticks.current, brushHeads.current, thrown, choreo.beatMs, throwFrom);
      if (g && flick && pick.current) flyPick(g, pick.current, flick, pickFrom, bass ? BASS_PICK_TARGET : PICK_TARGET);
      if (g && tossed !== null && glitterGeo) tossGlitter(g, glitterGeo, tossed, glitterFrom);
      if (g) planted(g, 0, false);
      // Bassdrum-Fuß: tritt das Pedal mit dem Schlägel (mit Mikrofon beim gehörten Schlag)
      if (g && f.playing && band.role === "schlagzeug") {
        const heard = f.micActive ? songContext.getState().live.drums.kick : undefined;
        tapKick(g, legs, kickPedal(choreo, f.t, f.anchorMs, heard));
        // Hi-Hat-Fuß: hält das Pedal, chickt auf 2 und 4 (mit Mikrofon: oben, solange die Hi-Hat offen klingt)
        const open = f.micActive ? songContext.getState().live.drums.hatOpen : undefined;
        tapHat(g, legs, hihatPedal(choreo, f.t, f.anchorMs, open));
      }
      return;
    }
    // Verbeugung am Songende: Oberkörper nach vorn beugen (über die Grundhaltung gelegt)
    // dazu beim eigenen Namen eine kurze Verbeugung zu den Rufern
    // … und an den Funkenfontänen nach dem Zurückwinken eine kurze zum Publikum
    const fountainBow = f.playing && !f.pause ? (f.fountainBow?.[member.avatarId] ?? 0) : 0;
    const bow = f.playing
      ? bowAngleAt(choreo, f.t, { id: member.avatarId, rank: f.bowRank?.[member.avatarId] }) +
        nameBowAt(nameCallPlan, member.avatarId, f.t) +
        FOUNTAIN_BOW_ANGLE * fountainBow
      : 0;
    if (bow > 0.001) bendForward(root, spine, bow);

    // Groove über dem Tanz: im Takt federn, nicken, wiegen (nicht während der Verbeugung)
    // Grundgroove im persönlichen Tanzstil (lib/dance/style.ts); vor dem großen Einsatz halten alle inne
    // auch bei einem Break (die Musik bricht weg, lib/dance/pauses.ts): alle frieren ein
    const hold = f.playing ? Math.max(breakHoldAt(choreo, f.t), f.pause?.hold ?? 0) : 0;
    const g =
      f.playing && bow <= 0.001 && hold < 1
        ? scaleGroove(
            grooveAt(choreo, f.t, { anchorMs: f.anchorMs, chibi, mirror, style: STYLES[style], id: member.avatarId }),
            1 - hold,
          )
        : null;
    const squash = g?.squash ?? 0;
    root.scale.set(body.scale * (1 + squash / 2), body.scale * (1 - squash), body.scale * (1 + squash / 2));
    root.position.setY(-body.minY * body.scale * (1 - squash)); // Füße bleiben am Boden
    // Gewichtsverlagerung beim Clipwechsel: kurz in die Knie, Oberkörper wiegt mit
    const shift = f.playing && bow <= 0.001 ? weightShiftAt(choreo, member.avatarId, f.t) : 0;
    if (shift > 0.001) {
      root.position.setY(root.position.y - 0.03 * shift);
      bend(root, spine, "z", 0.05 * shift * (mirror ? -1 : 1));
    }
    // Sänger: der Kopf geht mit den Silben (betonte Silbe = kleines Nicken)
    if (singing && sings) bendForward(root, neck.slice(-1), 0.06 * open);
    if (g) {
      if (Math.abs(g.sway) > 0.001) bend(root, spine, "z", g.sway);
      if (g.nod > 0.001) bendForward(root, neck.slice(-1), g.nod);
    }

    // Markenzeichen der Figur (lib/dance/markenzeichen.ts): einmal je Song im freien Tanz
    const mark =
      f.playing && !f.pause && sing <= 0 && reaction.jubeln < 0.1 ? markAt(marks.get(member.avatarId), f.t, choreo.beatMs) : null;
    // Leitmotiv: die Crew zeichnet die Form des Songs mit den Händen (Refrain und Finale, lib/stage/leitmotiv.ts)
    const geste =
      f.playing && !f.pause && !isBand && sing <= 0 && reaction.jubeln < 0.1 ? leitmotivGesteAt(choreo, gesten, f.t) : null;
    const spin = mark?.motif === "drehung" ? markSpin(mark.u) : 0;
    const p = f.positions[member.avatarId];
    if (group.current && p) {
      // Hubpodest: der Lead fährt aus dem Boden hoch bzw. versinkt am Ende der Zugabe
      // dazu beim Jubeln mit Springen und beim Sprung zum Schluss in der Luft
      const air = f.playing ? cheerHopAt(reaction, f.t, choreo.beatMs, f.anchorMs ?? 0) + bowJumpAt(choreo, f.t) : 0;
      group.current.position.set(p[0], (f.lifts[member.avatarId] ?? 0) + air, p[1]);
      // Drehbühne: Tänzer drehen sich mit; beim Auftritt schauen sie in Gehrichtung
      group.current.rotation.y =
        f.stageAngle + (f.headings[member.avatarId] ?? 0) + spin + (pausiert ? pausiert.dreh * um!.ruhe : 0);
      // Publikumsbad: rücklings auf den Händen der Menge (erst drehen, dann nach hinten kippen)
      const lie = choreo.order[0] === member.avatarId ? (f.lie ?? 0) : 0;
      group.current.rotation.order = "YXZ";
      group.current.rotation.x = -(Math.PI / 2) * lie;
      // Solo: die Crew wendet sich dem Solisten zu (Kopf und Oberkörper, die Füße tanzen weiter)
      const solist = f.playing && !f.pause && bow <= 0.001 ? f.blick?.solo : undefined;
      if (solist) schauZu(root, neck, spine, group.current, solist.at, soloBlickAt(choreo, f.t, seed) * (1 - reaction.jubeln));
      // … und nickt im Schlag vor dem Gesangseinsatz dem Sänger zu (der andere Sänger immer, sonst nach Temperament)
      const nick =
        f.playing && !f.pause && (sings || postureOf(seed).temperament > 0.35)
          ? einsatzNickAt(einsaetze, member.avatarId, f.t, choreo.beatMs)
          : 0;
      if (nick > 0.001) bendForward(root, neck.slice(-1), EINSATZ_NICK * nick);
      if (sing > 0) {
        holdOutMic(group.current, arms, griffe, sing);
        // die freie Hand zeigt mit dem Zeigefinger ins Publikum („Alle zusammen!“)
        if (hands.left) curlFingers(hands.left, POINT_FINGERS, sing);
      }
      // Sänger: zum Einsatz von Vorrefrain und Refrain die freie Hand zum Publikum (nicht beim Mitsingen)
      const gesture = sings && sing <= 0 && f.playing && choreo.order[0] === member.avatarId ? crowdGestureAt(choreo, f.t) : 0;
      // Lead fordert zum Klatschen auf: Hände über dem Kopf, im Takt zusammen und auseinander
      const invite = f.playing && choreo.order[0] === member.avatarId && sing <= 0 ? clapInviteAt(choreo, f.t) : 0;
      if (invite > 0.001) {
        group.current.updateMatrixWorld(true);
        const top = TARGET_HEIGHT * look.height * 1.12;
        const apart = 0.05 + 0.12 * Math.abs(Math.sin((Math.PI * f.t) / choreo.beatMs));
        for (const arm of arms) reachPartly(group.current, arm, HAND.set(apart * sideOf(group.current, arm), top, 0.15), invite);
      }
      // Duett: wer gerade fertig ist, reicht mit der freien Hand an den Nächsten weiter
      const hand = f.playing && f.duet && f.duet.from === member.avatarId ? f.duet.handover : 0;
      const next = hand > 0.001 && f.duet?.to ? f.positions[f.duet.to] : undefined;
      if (next) handOver(group.current, arms, next, hand, TARGET_HEIGHT * look.height);
      // Abklatschen am Refrainende (lib/dance/gestures.ts): Hand zum Nachbarn, Treffen auf der Phrasengrenze – hoch über
      // dem Kopf, als Faust-Check auf Brusthöhe, als „Low five“ an der Hüfte oder als Hüftstoß ohne Hände
      const five = f.playing && !f.pause && reaction.jubeln < 0.1 ? f.highFive?.[member.avatarId] : undefined;
      if (five?.kind === "huefte") {
        // Hüftstoß: die Hüfte geht zum Partner (Platz in highFivePositions), der Oberkörper neigt sich weg
        const mate = five.partners[0] ? f.positions[five.partners[0]] : undefined;
        if (mate) {
          group.current.updateMatrixWorld(true);
          const side = Math.sign(group.current.worldToLocal(HAND.set(mate[0], 0, mate[1])).x);
          bend(root, spine, "z", side * HIP_BUMP_LEAN * five.amount);
        }
      }
      const reach = five?.kind === "huefte" ? undefined : five;
      const fiveY = TARGET_HEIGHT * look.height * HIGH_FIVE_HEIGHT[reach?.kind ?? "hoch"];
      for (const id of reach?.partners ?? []) {
        const mate = f.positions[id];
        if (!mate || !p) continue;
        const half = Math.hypot(mate[0] - p[0], mate[1] - p[1]) / 2;
        reachToward(group.current, arms, mate, reach!.amount, fiveY, Math.min(0.6, half));
      }
      if (five?.kind === "faust" && five.partners.length)
        for (const hand of [hands.left, hands.right]) if (hand) curlFingers(hand, FIST_FINGERS, five.amount);
      // Funkenbrunnen: wer zurückweicht, hebt den Arm auf der Seite der Kanone schützend vors Gesicht
      const shield = f.playing && !f.pause ? f.shield?.[member.avatarId] : undefined;
      if (shield && shield.amount > 0.001)
        shieldFace(group.current, arms, shield.from, shield.amount, TARGET_HEIGHT * look.height);
      // … und schüttelt danach kurz den Kopf, als wäre nichts gewesen
      const shake = f.playing && !f.pause ? (f.shake?.[member.avatarId] ?? 0) : 0;
      if (Math.abs(shake) > 0.001) bend(root, neck, "y", FOUNTAIN_SHAKE_TURN * shake);
      const wipe = f.playing && !f.pause ? f.wipe?.by[member.avatarId] : undefined;
      if (wipe && wipe.amount > 0.001)
        wipeBrow(group.current, arms, wipe.from, wipe.amount, f.wipe!.across, TARGET_HEIGHT * look.height);
      // … und ein Nachbar klopft ihm danach kurz auf die Schulter
      const pat = f.playing && !f.pause && p ? f.pat?.[member.avatarId] : undefined;
      if (pat && pat.amount > 0.001) {
        const h = TARGET_HEIGHT * look.height;
        const d = Math.hypot(pat.to[0] - p![0], pat.to[1] - p![1]);
        const toward: Vec2 = [pat.to[0], pat.to[1]];
        reachToward(
          group.current,
          arms,
          toward,
          pat.amount,
          h * PAT_HAND[0] + PAT_HAND[1] * pat.tap,
          Math.max(0.25, d - PAT_HAND[2]),
        );
      }
      // … der Geklopfte dreht sich danach zu ihm und nickt ihm dankbar zu
      const thanks = f.playing && !f.pause ? f.thanks?.[member.avatarId] : undefined;
      if (thanks && thanks.turn > 0.001)
        thankNod(group.current, root, neck, [thanks.to[0], thanks.to[1]], thanks.turn, thanks.nod);
      // … und beide stoßen danach kurz die rechte Faust in die Luft
      const fist = f.playing && !f.pause ? f.fist?.[member.avatarId] : undefined;
      if (fist && fist.amount > 0.001) {
        group.current.updateMatrixWorld(true);
        const h = TARGET_HEIGHT * look.height;
        for (const arm of arms)
          if (sideOf(group.current, arm) > 0)
            reachPartly(
              group.current,
              arm,
              HAND.set(FIST_HAND[0], h * FIST_HAND[1] + FIST_PUMP * fist.pump, FIST_HAND[2]),
              fist.amount,
            );
      }
      // … und winken danach dem Beifall des Publikums davor zurück: rechte Hand über dem Kopf, hin und her
      const waveT = f.playing && !f.pause ? (f.fountainWave?.[member.avatarId] ?? 0) : 0;
      if (waveT > 0.001) {
        group.current.updateMatrixWorld(true);
        const h = TARGET_HEIGHT * look.height;
        const swing = FOUNTAIN_WAVE_SWING * Math.sin((f.t / 1000) * FOUNTAIN_WAVE_HZ * 2 * Math.PI);
        for (const arm of arms)
          if (sideOf(group.current, arm) > 0)
            reachPartly(
              group.current,
              arm,
              HAND.set(FOUNTAIN_WAVE_HAND[0] + swing, h * FOUNTAIN_WAVE_HAND[1], FOUNTAIN_WAVE_HAND[2]),
              waveT,
            );
      }
      // … und werfen nach der Verbeugung eine Kusshand: rechte Hand an den Mund, dann nach vorn oben geworfen
      const kiss = f.playing && !f.pause ? f.fountainKiss?.[member.avatarId] : undefined;
      if (kiss && kiss.amount > 0.001) {
        group.current.updateMatrixWorld(true);
        const h = TARGET_HEIGHT * look.height;
        const at = (i: 0 | 1 | 2) => FOUNTAIN_KISS_MOUTH[i] + (FOUNTAIN_KISS_THROWN[i] - FOUNTAIN_KISS_MOUTH[i]) * kiss.toss;
        for (const arm of arms)
          if (sideOf(group.current, arm) > 0) reachPartly(group.current, arm, HAND.set(at(0), h * at(1), at(2)), kiss.amount);
      }
      // … und formen danach mit beiden Händen ein Herz vor der Brust (die Hände berühren sich in der Mitte)
      const handHeart = f.playing && !f.pause ? (f.fountainHeart?.[member.avatarId] ?? 0) : 0;
      if (handHeart > 0.001) {
        group.current.updateMatrixWorld(true);
        const h = TARGET_HEIGHT * look.height;
        const [hx, hy, hz] = FOUNTAIN_HEART_HANDS;
        for (const arm of arms) reachPartly(group.current, arm, HAND.set(hx * sideOf(group.current, arm), h * hy, hz), handHeart);
      }
      // Hintergrundstimme: Sänger führen das Mikrofon an den Mund, die Crew legt eine Hand ans Ohr (wie an den In-Ear)
      const back = f.playing && !f.pause && sing < 0.1 ? backingAt(backing, f.t) : 0;
      if (back > 0.001) {
        // die Crew wiegt sich dabei im Takt der Antwort (Schlag für Schlag zur Seite, einen Takt hin und her)
        if (!sings) bend(root, spine, "z", BACKING_SWAY * back * Math.sin((Math.PI * (f.t - (f.anchorMs ?? 0))) / choreo.beatMs));
        group.current.updateMatrixWorld(true);
        const h = TARGET_HEIGHT * look.height;
        // im Refrain klatscht die Crew dazu auf 2 und 4 (beide Hände vor der Brust) statt die Hand ans Ohr zu legen
        const clap = sings ? null : backingClapAt(choreo, f.t, f.anchorMs);
        if (clap !== null)
          for (const arm of arms)
            reachPartly(group.current, arm, HAND.set((0.035 + 0.13 * clap) * sideOf(group.current, arm), h * 0.62, 0.26), back);
        else
          for (const arm of arms)
            if (!arm.right && !sings)
              reachPartly(group.current, arm, HAND.set(0.15 * sideOf(group.current, arm), h * 0.95, 0.02), back);
      }
      // Mikrofon am Mund, solange die Figur singt (rechtzeitig vor dem ersten Ton, danach führt wieder der Tanz) – es folgt
      // dem Kopf. Weich gegen die anderen Gesten der Hand überblendet, damit nichts springt
      const kopf = neck.at(-1);
      if (sings && kopf && mund && griffe.right) {
        const singt = f.playing && !f.pause ? mikroAt(gesang, f.t) * (1 - sing) : 0;
        // nur Gesten mit der Mikrofonhand – Weiterreichen und Kusshand macht die freie
        const andere = Math.max(invite, shield?.amount ?? 0, five?.amount ?? 0, handHeart);
        const mikro = Math.max(singt, back) * (1 - Math.min(andere, 1));
        if (mikro > 0.001) {
          group.current.updateMatrixWorld(true);
          kopf.getWorldDirection(BLICK);
          kopf.getWorldQuaternion(Q_ROOT);
          OBEN.set(0, 1, 0).applyQuaternion(Q_ROOT);
          micZumMund(griffe.right, mund.getWorldPosition(MIKRO), BLICK, OBEN, mikro);
        }
      }
      // Umbaupause: ein Schluck aus der Flasche (freie linke Hand)
      const schluck = pausiert && um!.ruhe >= 1 ? pausiert.schluck : null;
      if (flasche.current) flasche.current.visible = !!schluck && schluck.hand > 0.05;
      if (schluck && schluck.hand > 0.001 && flasche.current && kopf)
        trink(group.current, arms, kopf, mund, flasche.current, schluck, TARGET_HEIGHT * look.height);
      // Abgang: in der Reihe die Hände der Nachbarn fassen (Hüfthöhe), gemeinsam verbeugen
      const joined = f.playing ? f.curtain?.[member.avatarId] : undefined;
      // letzter Schlag: die gefassten Hände gemeinsam hoch
      const raise = joined ? curtainRaiseAt(choreo, f.t) : 0;
      for (const id of joined?.partners ?? []) {
        const mate = f.positions[id];
        if (!mate || !p) continue;
        const half = Math.hypot(mate[0] - p[0], mate[1] - p[1]) / 2;
        reachToward(group.current, arms, mate, holdOf(joined!, id), rowHandY(raise, look.height), rowHandReach(raise, half));
      }
      // Finale: Rücken an Rücken (äußere Faust hoch), Umarmung (beide Arme um den Partner) oder Reihe Arm in Arm
      const finale = f.playing && !f.pause ? f.finale : null;
      const fin = finale?.ids.includes(member.avatarId) ? finale.pose : 0;
      // Zeigen: zum Einsatz des Vorrefrains wendet sich die Crew dem Sänger zu und zeigt auf ihn
      const singer = f.focus ?? choreo.order[0];
      const at = reaction.zuwenden > 0.001 && singer && singer !== member.avatarId ? f.positions[singer] : undefined;
      if (at) reachToward(group.current, arms, at, reaction.zuwenden * 0.85, TARGET_HEIGHT * look.height * 0.8, 0.55);
      // Akzente nach der Bewegungsgrammatik (lib/dance/accents.ts): Lead beginnt, die Crew greift auf
      const free =
        f.playing &&
        reaction.jubeln < 0.1 &&
        invite < 0.1 &&
        sing <= 0 &&
        !f.pause &&
        hand < 0.1 &&
        (five?.amount ?? 0) < 0.1 &&
        fin < 0.1 &&
        holdMax(joined) < 0.1 &&
        back < 0.1 &&
        reaction.zuwenden < 0.1;
      // … das Markenzeichen der Figur hat Vorrang vor dem Akzent
      // … das Leitmotiv der ganzen Crew hat Vorrang vor beidem
      if (free && geste) applyGeste(group.current, arms, hands, geste, sings, TARGET_HEIGHT * look.height);
      else if (free && mark) applyMark(group.current, arms, hands, mark, sings, TARGET_HEIGHT * look.height);
      const accent =
        free && !mark && !geste
          ? accentAt(choreo, rank, f.t, seed, STYLES[style], f.micActive ? songContext.getState().live.drums.snare : null)
          : null;
      if (accent) applyAccent(group.current, root, arms, life.shoulders, accent, sings, TARGET_HEIGHT * look.height);
      // Jubeln (Crew, leicht versetzt): beide Arme hoch, rechte Faust im Takt pumpen oder die Arme weit zum V
      if (reaction.jubeln > 0.001) {
        group.current.updateMatrixWorld(true);
        const h = TARGET_HEIGHT * look.height;
        // Springen: die Arme oben wie beim Armehochreißen, dazu die Sprünge (Höhe beim Platzieren der Figur)
        const kind = reaction.jubelArt === "sprung" ? "arme" : (reaction.jubelArt ?? "arme");
        if (kind === "faust") {
          const pump = CHEER_PUMP * Math.abs(Math.sin((Math.PI * f.t) / choreo.beatMs));
          for (const arm of arms)
            if (sideOf(group.current, arm) > 0)
              reachPartly(group.current, arm, HAND.set(0.24, h * 1.08 + pump, 0.18), reaction.jubeln);
          if (hands.right) curlFingers(hands.right, FIST_FINGERS, reaction.jubeln);
        } else {
          const [x, y, z] = CHEER_HANDS[kind];
          for (const arm of arms)
            reachPartly(group.current, arm, HAND.set(x * sideOf(group.current, arm), h * y, z), reaction.jubeln);
        }
      }
      if (gesture > 0.001) {
        group.current.updateMatrixWorld(true);
        for (const arm of arms)
          if (!arm.right)
            reachPartly(
              group.current,
              arm,
              HAND.set(Math.abs(TO_CROWD.x) * sideOf(group.current, arm), TO_CROWD.y, TO_CROWD.z),
              gesture,
            );
      }
      if (fin > 0.001 && finale)
        finalePose(group.current, arms, finale, member.avatarId, fin, TARGET_HEIGHT * look.height, f.positions);
      // Abgang: ruft die Menge einen anderen Namen, klatscht die Crew dem Gerufenen zu (Sänger halten das Mikrofon)
      const cheer = f.playing && !sings ? cheerFor(nameCallPlan, member.avatarId, f.t) : null;
      if (cheer) {
        group.current.updateMatrixWorld(true);
        const open = cheerClapAt(f.t, choreo.beatMs);
        const h = TARGET_HEIGHT * look.height;
        for (const arm of arms)
          reachPartly(group.current, arm, HAND.set((0.035 + 0.12 * open) * sideOf(group.current, arm), h * 0.68, 0.28), cheer.w);
      }
      // Abgang: ruft die Menge seinen Namen, legt der Sänger die Mikrofonhand aufs Herz …
      const heart = f.playing ? heartAt(nameCallPlan, member.avatarId, f.t) : 0;
      if (heart > 0.001) {
        group.current.updateMatrixWorld(true);
        const h = TARGET_HEIGHT * look.height;
        for (const arm of arms) {
          if (!arm.right) continue;
          // links der Mitte: auf der Seite gegenüber der rechten Hand
          const x = -HEART_SIDE * sideOf(group.current, arm);
          reachPartly(group.current, arm, HAND.set(x, h * HEART_HEIGHT, HEART_FRONT), heart);
        }
      }
      // … und winkt mit der freien Hand groß über dem Kopf zurück
      const waveBack = f.playing ? waveBackAt(nameCallPlan, member.avatarId, f.t) : 0;
      if (waveBack > 0.001) {
        group.current.updateMatrixWorld(true);
        const top = TARGET_HEIGHT * look.height * 1.22;
        const swing = WAVE_SWING * Math.sin((f.t / 1000) * WAVE_HZ * 2 * Math.PI);
        for (const arm of arms) {
          if (arm.right) continue;
          const side = sideOf(group.current, arm);
          reachPartly(group.current, arm, HAND.set((0.3 + swing) * side, top, 0.18), waveBack);
        }
      }
    }
    if (micGriff && group.current) {
      group.current.updateMatrixWorld(true);
      micAusDemRumpf(micGriff.rumpf, micGriff.griff, micGriff.lage);
    }
    // die Faust bleibt um das Mikrofon geschlossen, egal was der Tanz mit den Fingern macht
    if (sings && hands.right) closeFingers(hands.right, MIC_FINGERS);
    // in der Luft bzw. auf den Händen der Menge kein Bodenkontakt
    // in der Luft (Publikumsbad) oder mitten in der Drehung des Markenzeichens: Füße nicht am Boden festhalten
    const airborne = (choreo.order[0] === member.avatarId && (f.lie ?? 0) > 0) || (spin > 0 && spin < 2 * Math.PI);
    if (group.current && !airborne) planted(group.current, f.stageAngle, true);
  }, AVATAR_PRIORITY);

  const guestTag = useRef<HTMLSpanElement>(null);
  const invalidate = useThree((s) => s.invalidate);

  const artist = song.track.isFeature ? song.artists.find((a) => a.spotifyId === member.artistId) : undefined;

  return (
    <group ref={group}>
      <primitive object={root} />
      {/* Wasserflasche: nur in der Umbaupause zu sehen */}
      {!guest && (
        <group ref={flasche} visible={false}>
          <mesh geometry={FLASCHE}>
            <meshStandardMaterial color="#bfe6ff" roughness={0.15} metalness={0.05} emissive="#4f9fd0" emissiveIntensity={0.25} />
          </mesh>
          <mesh geometry={DECKEL}>
            <meshStandardMaterial color="#2f7de1" roughness={0.5} />
          </mesh>
        </group>
      )}
      {(band?.role === "gitarre" || band?.role === "bass") && (
        <group ref={heldGuitar}>
          <Guitar
            bass={band.role === "bass"}
            knob={bassKnob}
            strings={strings}
            gurt={motive?.farbe}
            neon={choreo.leuchtanzug ? member.avatarId : undefined}
          />
        </group>
      )}
      {(band?.role === "gitarre" || band?.role === "bass") && (
        // Plektrum: nur im Wurf zum Schlussakkord zu sehen – leuchtend, damit der kleine Punkt im Flug auffällt
        <mesh ref={pick} visible={false}>
          <cylinderGeometry args={[0.06, 0.06, 0.01, 3]} />
          <meshBasicMaterial color="#ffd166" toneMapped={false} />
        </mesh>
      )}
      {glitterGeo && (
        // Glitzer: nur nach dem Wurf zum Schlussakkord zu sehen; leuchtende Punkte, kein Licht
        <points ref={glitter} geometry={glitterGeo} visible={false} frustumCulled={false}>
          <pointsMaterial
            size={0.08}
            vertexColors
            transparent
            depthWrite={false}
            blending={AdditiveBlending}
            toneMapped={false}
          />
        </points>
      )}
      {band?.role === "schlagzeug" &&
        [0, 1].map((i) => (
          <mesh key={i} ref={(m) => void (sticks.current[i] = m)}>
            <cylinderGeometry args={[0.008, 0.011, 1, 6]} />
            <meshStandardMaterial color={brushes ? "#3a3a40" : "#d9b27a"} roughness={0.6} />
          </mesh>
        ))}
      {band?.role === "schlagzeug" &&
        brushes &&
        [0, 1].map((i) => (
          // Besen: flacher Drahtfächer, zur Spitze hin breit
          <mesh key={`b${i}`} ref={(m) => void (brushHeads.current[i] = m)} scale={[1, 1, 0.25]}>
            <cylinderGeometry args={[0.012, 0.045, BRUSH_HEAD, 8, 1, true]} />
            <meshStandardMaterial color="#c9ccd2" metalness={0.6} roughness={0.35} side={DoubleSide} />
          </mesh>
        ))}
      {guest && (
        <Html position={[0, TARGET_HEIGHT + 0.05, 0]} center zIndexRange={[10, 0]} pointerEvents="none">
          <span
            ref={guestTag}
            className="whitespace-nowrap rounded-full px-3 py-1 text-[clamp(11px,1.8vmin,18px)] font-bold text-black shadow"
            style={{ background: guest.color, display: "none" }}
            data-testid="guest-tag"
          >
            {guest.name}
          </span>
          {/* das Schild hängt erst nach dem Rendern ein – bei angehaltener Szene käme danach kein Bild mehr, das es zeigt */}
          <OnMount run={invalidate} />
        </Html>
      )}
      {artist && (
        <Html position={[0, TARGET_HEIGHT + 0.05, 0]} center zIndexRange={[10, 0]} pointerEvents="none">
          <span
            className="whitespace-nowrap rounded-full px-3 py-1 text-[clamp(11px,1.8vmin,18px)] font-bold text-black shadow"
            style={{ background: artist.color }}
            data-testid="name-tag"
          >
            {artist.name}
            {song.user?.artists[artist.spotifyId]?.following && <span className="ml-1">★</span>}
          </span>
        </Html>
      )}
    </group>
  );
}
