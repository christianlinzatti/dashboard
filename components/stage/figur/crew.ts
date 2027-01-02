import { type Frame, TARGET_HEIGHT } from "@/components/stage/types";
import type { Choreography } from "@/lib/dance/typen";
import type { AvatarProps } from "@/components/stage/figur/typen";
import type { RefObject } from "react";
import { Quaternion, type Group } from "three";
import type { Figur } from "@/components/stage/figur/bau";
import type { Look } from "@/lib/avatars/looks";
import { STYLES } from "@/lib/dance/style";
import type { Vec2 } from "@/lib/dance/formations";
import { type Reaction, cheerHopAt, clapInviteAt, backingClapAt } from "@/lib/dance/reactions";
import { markAt } from "@/lib/dance/markenzeichen";
import type { eigenheitAt } from "@/lib/dance/eigenheiten";
import { verschwunden } from "@/lib/dance/eigenheit-teilchen";
import { applyEigenheit } from "@/components/stage/figur/eigenheit";
import type { LeitmotivGeste } from "@/lib/stage/leitmotiv";
import { umbauFigur } from "@/lib/stage/umbaupause";
import { gesangsFenster, type Einsatz, soloBlickAt, einsatzNickAt, mikroAt } from "@/lib/dance/blicke";
import { backingAt } from "@/lib/dance/lipsync";
import {
  type NameCall,
  cheerFor,
  cheerClapAt,
  heartAt,
  HEART_SIDE,
  HEART_HEIGHT,
  HEART_FRONT,
  waveBackAt,
  WAVE_SWING,
  WAVE_HZ,
} from "@/lib/stage/name-calls";
import { bowJumpAt } from "@/lib/dance/evaluate";
import { schauZu, bendForward, EINSATZ_NICK, HAND, bend, BLICK, Q_ROOT, OBEN, MIKRO } from "@/components/stage/figur/haltung";
import { postureOf } from "@/lib/dance/life";
import {
  holdOutMic,
  handOver,
  HIP_BUMP_LEAN,
  HIGH_FIVE_HEIGHT,
  fasseImKreis,
  fasseSchultern,
  merkeSchultern,
  reachToward,
  FIST_FINGERS,
  shieldFace,
  wipeBrow,
  thankNod,
  trink,
  rowHandY,
  rowHandReach,
  applyGeste,
  applyMark,
  applyAccent,
  CHEER_PUMP,
  CHEER_HANDS,
  TO_CROWD,
  finalePose,
} from "@/components/stage/figur/gesten";
import { istChibi } from "@/lib/stage/kopf";
import { applyBild } from "@/components/stage/figur/bild";
import { haltePaar } from "@/components/stage/figur/paar";
import { curlFingers, reachPartly, sideOf } from "@/components/stage/pose";
import { POINT_FINGERS } from "@/lib/stage/musiker/saiten";
import {
  FOUNTAIN_SHAKE_TURN,
  PAT_HAND,
  FIST_HAND,
  FIST_PUMP,
  FOUNTAIN_WAVE_SWING,
  FOUNTAIN_WAVE_HZ,
  FOUNTAIN_WAVE_HAND,
  FOUNTAIN_KISS_MOUTH,
  FOUNTAIN_KISS_THROWN,
  FOUNTAIN_HEART_HANDS,
} from "@/lib/stage/sparks";
import { micZumMund } from "@/components/stage/griff";
import { crowdGestureAt, curtainRaiseAt, holdOf, holdMax } from "@/lib/dance/gestures";
import { accentAt } from "@/lib/dance/accents";
import { songContext } from "@/lib/song-context/store";
import { ohohoArmeAt, ohohoSchwung, punchlineAt } from "@/lib/stage/ruf-antwort";
import { lauschtAt } from "@/lib/stage/doubletime";
import { taktVon } from "@/lib/dance/zeit";

/**
 * Ein Sänger oder Tänzer in einem Bild der Bühne: Platz und Gesten über dem Tanz, von der kleinen (Akzent, Nicken) bis zur
 * großen (Finale, Abgang). Die Reihenfolge zählt: spätere Gesten überschreiben die Arme der früheren.
 */

/** So weit (rad) wiegt sich die Crew zur Hintergrundstimme zur Seite */
const BACKING_SWAY = 0.09;

/** „Ohoho“: so weit (m) schwenken die Hände über dem Kopf zur Seite; Fächeln: Ausschlag (m) und Tempo der Hand */
const OHO_SCHWUNG = 0.26;
const FAECHELN = 0.09;
const FAECHELN_HZ = 3.5;

/** Line Dance: die Arme, wie der Tanz sie hält (zwei Arme zu je drei Knochen) – danach verstellen Gesten sie */
const TANZARME = Array.from({ length: 6 }, () => new Quaternion());
const armKnochen = (arms: Figur["arms"]) => arms.flatMap((a) => [a.upper, a.fore, a.hand]);

/** Was sich für diesen Tänzer in diesem Bild schon ergeben hat (AvatarModel in components/stage/Avatar.tsx) */
type CrewBild = {
  f: Frame;
  choreo: Choreography;
  member: AvatarProps["member"];
  group: RefObject<Group | null>;
  flasche: RefObject<Group | null>;
  /** Regenschirm (nur in Songs mit Regenbild) */
  schirm: RefObject<Group | null>;
  figur: Figur;
  look: Look;
  seed: number;
  rank: number;
  style: keyof typeof STYLES;
  sings: boolean;
  /** Platz auf der Bühne */
  p: Vec2 | undefined;
  /** Verbeugung (Rad) */
  bow: number;
  /** Drehung um sich selbst (Rad, Markenzeichen) */
  spin: number;
  /** Mitsing-Moment (0..1): das Mikrofon zeigt ins Publikum */
  sing: number;
  reaction: Reaction;
  mark: ReturnType<typeof markAt>;
  geste: LeitmotivGeste | null;
  /** Eigenheit dieser Figur, wenn sie gerade dran ist */
  eigen: ReturnType<typeof eigenheitAt>;
  /** Umbaupause: was diese Figur gerade tut */
  um: Frame["umbau"] | null;
  pausiert: ReturnType<typeof umbauFigur> | null;
  gesang: ReturnType<typeof gesangsFenster>;
  einsaetze: Einsatz[];
  backing: Parameters<typeof backingAt>[0];
  nameCallPlan: NameCall[];
};

/** Platz und Gesten eines Sängers oder Tänzers */
export function bewegeCrew(bild: CrewBild) {
  const { f, choreo, member, group, flasche, schirm, look, seed, rank, style, sings, p, bow, spin, sing, reaction } = bild;
  const { mark, geste, eigen, um, pausiert, gesang, einsaetze, backing, nameCallPlan } = bild;
  const { root, neck, spine, arms, griffe, hands, mund, life } = bild.figur;
  // Rauchbombe: im dichtesten Rauch ist die Figur weg
  root.visible = !(eigen && verschwunden(eigen.art, eigen.b));
  if (group.current && p) {
    // Hubpodest: der Lead fährt aus dem Boden hoch bzw. versinkt am Ende der Zugabe
    // dazu beim Jubeln mit Springen und beim Sprung zum Schluss in der Luft
    const kreis = f.playing && !f.pause ? f.kreis : undefined;
    const imKreis = kreis?.nachbarn[member.avatarId];
    const zug = f.playing && !f.pause ? f.polonaise : undefined;
    const imZug = !!zug && (member.avatarId in zug.vor || member.avatarId === choreo.order[0]);
    const imLine =
      f.playing && !f.pause && !!f.linedance && !!(choreo.linedance?.reihe ?? choreo.rudern?.boot)?.includes(member.avatarId);
    const paar = f.playing && !f.pause && f.paartanz?.partner[member.avatarId] ? f.paartanz : undefined;
    const arm = f.playing && !f.pause && choreo.arminarm?.reihe.includes(member.avatarId) ? f.arminarm : undefined;
    const gemeinsam = paar ?? (imKreis ? kreis : imZug ? zug : arm);
    const frei = 1 - (gemeinsam?.amount ?? (imLine ? f.linedance! : 0));
    const air = f.playing ? cheerHopAt(reaction, f.t, choreo.beatMs, f.anchorMs ?? 0) + bowJumpAt(choreo, f.t) : 0;
    group.current.position.set(p[0], (f.lifts[member.avatarId] ?? 0) + air * frei, p[1]);
    // Drehbühne: Tänzer drehen sich mit; beim Auftritt schauen sie in Gehrichtung
    group.current.rotation.y =
      f.stageAngle + (f.headings[member.avatarId] ?? 0) + spin + (pausiert ? pausiert.dreh * um!.ruhe : 0);
    // Publikumsbad: rücklings auf den Händen der Menge (erst drehen, dann nach hinten kippen)
    const lie = choreo.order[0] === member.avatarId ? (f.lie ?? 0) : 0;
    group.current.rotation.order = "YXZ";
    group.current.rotation.x = -(Math.PI / 2) * lie;
    // Solo: die Crew wendet sich dem Solisten zu (Kopf und Oberkörper, die Füße tanzen weiter)
    const solist = f.playing && !f.pause && bow <= 0.001 ? f.blick?.solo : undefined;
    if (solist)
      schauZu(root, neck, spine, group.current, solist.at, soloBlickAt(choreo, f.t, seed) * (1 - reaction.jubeln) * frei);
    // … und nickt im Schlag vor dem Gesangseinsatz dem Sänger zu (der andere Sänger immer, sonst nach Temperament)
    const nick =
      f.playing && !f.pause && (sings || postureOf(seed).temperament > 0.35)
        ? einsatzNickAt(einsaetze, member.avatarId, f.songMs, choreo.beatMs)
        : 0;
    if (nick > 0.001) bendForward(root, neck.slice(-1), EINSATZ_NICK * nick);
    if (imLine) armKnochen(arms).forEach((o, i) => TANZARME[i]!.copy(o.quaternion));
    if (sing > 0) {
      holdOutMic(group.current, arms, griffe, sing);
      // die freie Hand zeigt mit dem Zeigefinger ins Publikum („Alle zusammen!“)
      if (hands.left) curlFingers(hands.left, POINT_FINGERS, sing);
    }
    // Sänger: zum Einsatz von Vorrefrain und Refrain die freie Hand zum Publikum (nicht beim Mitsingen)
    const gesture =
      sings && sing <= 0 && frei > 0.9 && f.playing && choreo.order[0] === member.avatarId ? crowdGestureAt(choreo, f.t) : 0;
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
    if (shield && shield.amount > 0.001) shieldFace(group.current, arms, shield.from, shield.amount, TARGET_HEIGHT * look.height);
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
    if (thanks && thanks.turn > 0.001) thankNod(group.current, root, neck, [thanks.to[0], thanks.to[1]], thanks.turn, thanks.nod);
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
    const back = f.playing && !f.pause && sing < 0.1 ? backingAt(backing, f.songMs) : 0;
    if (back > 0.001) {
      // die Crew wiegt sich dabei im Takt der Antwort (Schlag für Schlag zur Seite, einen Takt hin und her)
      if (!sings) bend(root, spine, "z", BACKING_SWAY * back * Math.sin((Math.PI * f.taktMs) / choreo.beatMs));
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
    // Line Dance: keine Einzelgesten – alle halten die Arme gleich (nur das Mikrofon geht danach noch zum Mund)
    if (imLine) armKnochen(arms).forEach((o, i) => o.quaternion.slerp(TANZARME[i]!, 1 - frei));
    // Mikrofon am Mund, solange die Figur singt (rechtzeitig vor dem ersten Ton, danach führt wieder der Tanz) – es folgt
    // dem Kopf. Weich gegen die anderen Gesten der Hand überblendet, damit nichts springt
    const kopf = neck.at(-1);
    if (sings && kopf && mund && griffe.right) {
      const singt = f.playing && !f.pause ? mikroAt(gesang, f.songMs) * (1 - sing) : 0;
      // nur Gesten mit der Mikrofonhand – Weiterreichen und Kusshand macht die freie
      const andere = Math.max(invite, shield?.amount ?? 0, five?.amount ?? 0, handHeart) * (imLine ? frei : 1);
      const mikro = Math.max(singt, back) * (1 - Math.min(andere, 1));
      if (mikro > 0.001) {
        group.current.updateMatrixWorld(true);
        kopf.getWorldDirection(BLICK);
        kopf.getWorldQuaternion(Q_ROOT);
        OBEN.set(0, 1, 0).applyQuaternion(Q_ROOT);
        micZumMund(griffe.right, mund.getWorldPosition(MIKRO), BLICK, OBEN, mikro);
      }
    }
    // Kreistanz: beide Hände zu den Nachbarn; wer singt, behält das Mikrofon am Mund
    const nachbarn = imKreis?.map((id) => f.positions[id]);
    if (nachbarn?.[0] && nachbarn[1]) {
      const mikro = (id: string) => kreis!.mikro[id] ?? 0;
      const rechts = (1 - frei) * (1 - (sings ? mikro(member.avatarId) : 0));
      fasseImKreis(group.current, arms, [nachbarn[0], nachbarn[1]], [1 - frei, rechts], kreis!.hoch, mikro(imKreis![0]));
    }
    // Polonaise: beide Hände auf die Schultern des Vordermanns; wer singt, behält das Mikrofon am Mund
    if (imZug) {
      merkeSchultern(arms, group.current, member.avatarId, zug.schultern);
      const vorn = zug.schultern[zug.vor[member.avatarId] ?? ""];
      if (vorn)
        fasseSchultern(group.current, arms, vorn, [1 - frei, (1 - frei) * (1 - (sings ? (zug.mikro[member.avatarId] ?? 0) : 0))]);
    }
    // Paartanz: Hand in Hand zur Seite, die andere am Rücken bzw. auf der Schulter; wer singt, behält das Mikrofon am Mund
    if (paar) haltePaar(group.current, arms, member.avatarId, paar, f.positions);
    // Arm in Arm: die Arme um die Schultern der Nachbarn, wie die Reihe im Finale; wer singt, behält das Mikrofon am Mund
    if (arm) {
      const reihe = { kind: "reihe" as const, ids: [...choreo.arminarm!.reihe], pose: arm.amount };
      const ohneMikro = 1 - (sings ? (arm.mikro[member.avatarId] ?? 0) : 0);
      finalePose(group.current, arms, reihe, member.avatarId, arm.amount, TARGET_HEIGHT * look.height, f.positions, ohneMikro);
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
    if (at)
      reachToward(
        group.current,
        arms,
        at,
        reaction.zuwenden * 0.85 * (imLine ? frei : 1),
        TARGET_HEIGHT * look.height * 0.8,
        0.55,
      );
    // Antwort auf die Rufe der Menge (lib/stage/ruf-antwort.ts): beim „Ohoho“ schwenken alle mit, nach der Punchline nickt der Rapper
    const dran = f.playing && !f.pause && !eigen ? frei : 0;
    const oho = dran * ohohoArmeAt(choreo, f.t, choreo.order[0] === member.avatarId);
    const punch = dran ? punchlineAt(choreo, choreo.order, f.songMs - songContext.getState().playback.offsetMs) : null;
    const heiss = punch?.wer === member.avatarId ? dran * punch.weit : 0;
    if (punch && choreo.order[0] === member.avatarId) bendForward(root, neck.slice(-1), EINSATZ_NICK * punch.nicken * dran);
    // Akzente nach der Bewegungsgrammatik (lib/dance/accents.ts): Lead beginnt, die Crew greift auf
    // … eine Einlage zum Wandbild geht vor (unten, nach den übrigen Gesten)
    const einlage = f.playing && !f.pause ? f.bild?.einlage : null;
    const free =
      f.playing &&
      !einlage &&
      frei > 0.9 &&
      reaction.jubeln < 0.1 &&
      invite < 0.1 &&
      sing <= 0 &&
      oho < 0.1 &&
      heiss < 0.1 &&
      lauschtAt(choreo, member.avatarId, f.t) < 0.1 &&
      !f.pause &&
      hand < 0.1 &&
      (five?.amount ?? 0) < 0.1 &&
      fin < 0.1 &&
      holdMax(joined) < 0.1 &&
      back < 0.1 &&
      reaction.zuwenden < 0.1;
    // … das Markenzeichen der Figur hat Vorrang vor dem Akzent
    // … das Leitmotiv der ganzen Crew hat Vorrang vor beidem
    // … und wer seine Eigenheit zeigt, macht nur das
    if (eigen) applyEigenheit(group.current, bild.figur, eigen, sings, TARGET_HEIGHT * look.height);
    else if (free && geste) applyGeste(group.current, arms, hands, geste, sings, TARGET_HEIGHT * look.height);
    else if (free && mark) applyMark(group.current, arms, hands, mark, sings, TARGET_HEIGHT * look.height);
    // zur gehörten Snare, sonst auf den Schlag, auf dem die Figur tanzt
    const snareMs = f.micActive ? (f.drums?.snare ?? null) : null;
    const accent =
      free && !mark && !geste && !eigen
        ? accentAt(choreo, rank, snareMs === null ? f.t - f.versatzMs : f.t, seed, STYLES[style], snareMs)
        : null;
    if (accent) applyAccent(group.current, root, arms, life.shoulders, accent, sings, TARGET_HEIGHT * look.height);
    // Jubeln (Crew, leicht versetzt): beide Arme hoch, rechte Faust im Takt pumpen oder die Arme weit zum V
    if (reaction.jubeln * frei > 0.001) {
      group.current.updateMatrixWorld(true);
      const h = TARGET_HEIGHT * look.height;
      // Springen: die Arme oben wie beim Armehochreißen, dazu die Sprünge (Höhe beim Platzieren der Figur)
      const kind = reaction.jubelArt === "sprung" ? "arme" : (reaction.jubelArt ?? "arme");
      if (kind === "faust") {
        const pump = CHEER_PUMP * Math.abs(Math.sin((Math.PI * f.t) / choreo.beatMs));
        for (const arm of arms)
          if (sideOf(group.current, arm) > 0)
            reachPartly(group.current, arm, HAND.set(0.24, h * 1.08 + pump, 0.18), reaction.jubeln * frei);
        if (hands.right) curlFingers(hands.right, FIST_FINGERS, reaction.jubeln * frei);
      } else {
        const [x, y, z] = CHEER_HANDS[kind];
        for (const arm of arms)
          reachPartly(group.current, arm, HAND.set(x * sideOf(group.current, arm), h * y, z), reaction.jubeln * frei);
      }
    }
    if (oho > 0.001) {
      group.current.updateMatrixWorld(true);
      const x = OHO_SCHWUNG * ohohoSchwung((f.t - (f.anchorMs ?? 0)) / choreo.beatMs, taktVon(choreo));
      for (const arm of arms)
        reachPartly(
          group.current,
          arm,
          HAND.set(0.26 * sideOf(group.current, arm) + x, TARGET_HEIGHT * look.height * 1.2, 0.12),
          oho * (1 - reaction.jubeln),
        );
    }
    // … und einer fächelt sich mit der freien Hand Luft zu
    if (heiss > 0.001) {
      group.current.updateMatrixWorld(true);
      const w = FAECHELN * Math.sin((f.t / 1000) * FAECHELN_HZ * 2 * Math.PI);
      for (const arm of arms)
        if (!arm.right)
          reachPartly(
            group.current,
            arm,
            HAND.set((0.2 + w) * sideOf(group.current, arm), TARGET_HEIGHT * look.height * 0.84, 0.26),
            heiss,
          );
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
    // Einlage zum Wandbild (lib/stage/bild-crew.ts): Schirm, Sonnenbrille, Blick zum Feuerwerk oder zu den Sternen
    if (schirm.current) schirm.current.visible = false;
    if (einlage)
      applyBild(group.current, bild.figur, einlage, {
        weit:
          1 -
          Math.min(
            1,
            Math.max(reaction.jubeln, sing, invite, hand, fin, shield?.amount ?? 0, five?.amount ?? 0, holdMax(joined)),
          ),
        rank,
        sings,
        singt: gesang.some(([von, bis]) => von < f.songMs + 4000 && bis > f.songMs - 4000),
        schirm: schirm.current,
        chibi: istChibi(member.avatarId),
        platz: f.camPos ? Math.min(1, Math.max(0, (Math.hypot(f.camPos[0] - p[0], f.camPos[2] - p[1]) - 3.6) / 1.2)) : 1,
        height: TARGET_HEIGHT * look.height,
      });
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
}
