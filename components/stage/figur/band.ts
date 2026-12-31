import { djHolAt } from "@/lib/stage/ruf-antwort";
import { Object3D, type Group, type BufferGeometry, type Mesh, MeshBasicMaterial } from "three";
import type { BandPart, AvatarProps } from "@/components/stage/figur/typen";
import { findArms, sideOf, reach, reachPartly, curlFingers } from "@/components/stage/pose";
import type { Choreography } from "@/lib/dance/typen";
import {
  keysAt,
  scratchAt,
  glitterThrowAt,
  djPhonesAt,
  glitterHandAt,
  keyboardLidAt,
  lidEdge,
  keyboardTapAt,
  LID_TAP_LIFT,
  djCountAt,
  djFinaleAt,
  DJ_KNOB,
} from "@/lib/stage/musiker/tasten";
import { HAND, bendForward, schauZu, EINSATZ_NICK, bend } from "@/components/stage/figur/haltung";
import { headNodAt } from "@/lib/stage/musiker/raster";
import { type Frame, TARGET_HEIGHT } from "@/components/stage/types";
import type { Figur } from "@/components/stage/figur/bau";
import type { Look } from "@/lib/avatars/looks";
import type { RunwayState } from "@/lib/stage/staging";
import type { RefObject } from "react";
import { bandSaluteAt, curtainRaiseAt, BAND_PUT_DOWN, bandReturnSteps, bandMove, holdOf } from "@/lib/dance/gestures";
import {
  NECK_LIFT,
  neckLiftAt,
  sticksCrossAt,
  sticksRestAt,
  drummerNodAt,
  DRUMMER_NOD_TURN,
  DRUMMER_NOD_DIP,
  NOD_BACK_TURN,
  nodBackAt,
} from "@/lib/stage/musiker/schlussakkord";
import {
  okNeckLiftAt,
  crashBlowAt,
  stickSaluteAt,
  crashNodAt,
  PROBE_NOD_TILT,
  crashCheckAt,
  CRASH_CHECK_TURN,
  CRASH_CHECK_DIP,
  stickLookAt,
  STICK_LOOK_TURN,
  STICK_LOOK_DIP,
  okNodAt,
  okNodBackAt,
  okGrinBackAt,
  OK_GRIN_LOOK,
} from "@/lib/stage/musiker/becken-probe";
import {
  NECK_BUMP,
  neckBumpAt,
  syncStrumAt,
  SYNC_KNEE_DIP,
  syncKneeAt,
  syncJumpAt,
  syncStompAt,
  SYNC_STOMP_DIP,
  backToBackAt,
  backToBackSpot,
  backToBackAsideAt,
  BACK_TO_BACK_ASIDE,
  sharedMicSpot,
  BACK_TO_BACK_LEAN,
  SHARED_MIC_LEAN,
  NECK_GRIN_TILT,
  neckGrinAt,
  NECK_GRIN_TURN,
} from "@/lib/stage/musiker/zusammenspiel";
import { raiseGuitar, HAENGT, holdGuitar, shakeGuitar, GUITAR } from "@/components/stage/figur/saiten";
import {
  guitarVibratoAt,
  POINT_FINGERS,
  countFingers,
  bassVolumeAt,
  BASS_KNOB_TURN,
  bassStringsAt,
  BASS_KNOB,
} from "@/lib/stage/musiker/saiten";
import { stickThrowAt, pickThrowAt, BASS_PICK_TARGET, PICK_TARGET } from "@/lib/stage/musiker/kunststuecke";
import { placePhones, throwStick, flyPick, tossGlitter } from "@/components/stage/figur/wuerfe";
import { akustikGuitarPoint, akustikGuitarTurn } from "@/lib/stage/akustik-gitarre";
import { smoothstep, offstageOf, minus } from "@/components/stage/figur/ebenen";
import { bowJumpAt, bowAngleAt } from "@/lib/dance/evaluate";
import { reachToward, rowHandY, rowHandReach } from "@/components/stage/figur/gesten";
import { soloAt, entryJumpAt, SOLO_STEP, entryHandsUpAt, kickPedal, hihatPedal } from "@/lib/stage/musiker/schlagzeug";
import { bandForwardAt } from "@/lib/stage/zones";
import { duellAt, duellSpot, duellWatchTurn } from "@/lib/stage/duell";
import { fillBlickAt, soloBlickAt } from "@/lib/dance/blicke";
import { setlistBlickAt } from "@/lib/stage/vorgriff";
import { verneigungAt } from "@/lib/stage/original";
import { haelseAt, stoeckeAt } from "@/lib/stage/uebergabe";
import { bandRuht } from "@/lib/stage/dynamik";
import { IDENTITY, playDrums, tapKick, tapHat } from "@/components/stage/figur/trommeln";
import { folgeBrust } from "@/components/stage/griff";
import { songContext } from "@/lib/song-context/store";

/**
 * Ein Musiker in einem Bild der Bühne: Platz (Podest, Reihe, Mikrofon, B-Bühne), Spielhaltung und alles, was die Band
 * zwischendurch und zum Schlussakkord tut. Läuft nach den Clips, legt sich also über deren Pose.
 */

/** Blick auf die Setliste vor den Füßen (Rad) */
const SETLIST_NICK = 0.5;

/** Verneigung vor dem Original einer Coverversion */
const ORIGINAL_NICK = 0.6;

/** Solist an Gitarre oder Bass lehnt sich zurück (Rad), über vier Schläge hin und her */
const SOLO_LEAN = 0.16;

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

/** Was sich für diesen Musiker in diesem Bild schon ergeben hat (AvatarModel in components/stage/Avatar.tsx) */
type BandBild = {
  f: Frame;
  choreo: Choreography;
  member: AvatarProps["member"];
  band: BandPart;
  figur: Figur;
  look: Look;
  seed: number;
  /** Akustik-Moment: der Gitarrist ist auf dem Weg zur B-Bühne */
  guitarOut: RunwayState | null;
  /** am gemeinsamen Mikrofon (0..1) */
  atMic: number;
  /** ruhige Ballade: Besen statt Stöcke */
  brushes: boolean;
  glitterGeo: BufferGeometry | null;
  group: RefObject<Group | null>;
  sticks: RefObject<(Mesh | null)[]>;
  brushHeads: RefObject<(Mesh | null)[]>;
  heldGuitar: RefObject<Group | null>;
  bassKnob: RefObject<Group | null>;
  strings: RefObject<Mesh | null>;
  pick: RefObject<Mesh | null>;
  glitter: RefObject<Object3D | null>;
  /** Füße am Boden halten */
  planted: (g: Group, stageAngle: number, ground: boolean) => void;
};

/** Platz und Spiel eines Musikers */
export function spieleBand(bild: BandBild) {
  const { f, choreo, member, band, look, seed, guitarOut, atMic, brushes, glitterGeo, planted } = bild;
  const { group, sticks, brushHeads, heldGuitar, bassKnob, strings, pick, glitter } = bild;
  const { root, spine, arms, neck, hands, griffe, gurt, legs, phones } = bild.figur;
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
        // Übergabe an den nächsten Song: der Schlagzeuger zählt ihn mit den Stöcken ein, zum letzten Schlag des alten heben sich die Hälse
        band.role === "schlagzeug" ? stoeckeAt(choreo, f.t, f.anchorMs) : 0,
        band.role === "gitarre" || band.role === "bass" ? haelseAt(choreo, f.t) : 0,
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
  // DJ vor dem Drop: beide Hände holen die Menge Takt für Takt hoch (lib/stage/ruf-antwort.ts)
  const hol = g && f.playing && !f.pause && band.role === "dj" ? djHolAt(choreo, f.t) : null;
  if (g && hol && hol.weit > 0.001) {
    g.updateMatrixWorld(true);
    const h = TARGET_HEIGHT * look.height;
    for (const arm of arms)
      reachPartly(g, arm, HAND.set((0.46 - 0.12 * hol.hoch) * sideOf(g, arm), h * (0.66 + 0.56 * hol.hoch), 0.3), hol.weit);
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
      if (side > 0 && djEnd.reach > 0.001) reachPartly(g, arm, HAND.set(DJ_KNOB[0], DJ_KNOB[1] + 0.05, DJ_KNOB[2]), djEnd.reach);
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
}
