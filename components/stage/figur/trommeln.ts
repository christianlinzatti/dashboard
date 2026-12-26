import { Vector3, Matrix4, Mesh, Quaternion, type Group } from "three";
import { findArms, sideOf, reach, reachPartly } from "@/components/stage/pose";
import type { Choreography } from "@/lib/dance/typen";
import type { HeardDrums } from "@/lib/stage/musiker/raster";
import { drumSticks } from "@/lib/stage/musiker/schlagzeug";
import { stickTwirlAt } from "@/lib/stage/musiker/kunststuecke";
import {
  crashTwirlAt,
  HAND_BLOW_MOUTH,
  HAND_BLOW_PUFF,
  STICK_SALUTE_HAND,
  STICK_SALUTE_TIP,
  STICK_SALUTE_FLICK,
} from "@/lib/stage/musiker/becken-probe";
import { snareRestPose, STICKS_REST_TAP_HEIGHT, STICKS_HOP_HEIGHT } from "@/lib/stage/musiker/schlussakkord";
import type { Leg } from "@/components/stage/feet";

/**
 * Der Schlagzeuger am Gerät: Stöcke in den Händen, Füße auf den Pedalen.
 */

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

export const IDENTITY = new Matrix4();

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
export function playDrums(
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

/** So lang ist ein Stock, wenn er frei in der Hand wirbelt (m) */
export const STICK_LENGTH = 0.42;

/** Länge des Besen-Fächers (m) */
export const BRUSH_HEAD = 0.14;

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
export function tapKick(g: Group, legs: Leg[], pedal: number) {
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
export function tapHat(g: Group, legs: Leg[], press: number) {
  g.updateMatrixWorld(true);
  const gx = g.getWorldPosition(KICK_AT).x;
  const left = legs.find((l) => l.foot.getWorldPosition(KICK_AT).x > gx);
  if (!left?.foot.parent) return;
  left.foot.parent.getWorldQuaternion(KICK_Q);
  KICK_AXIS.set(1, 0, 0).applyQuaternion(KICK_Q.invert());
  left.foot.quaternion.premultiply(KICK_Q.setFromAxisAngle(KICK_AXIS, FOOT_UP + (FOOT_DOWN - FOOT_UP) * press));
}
