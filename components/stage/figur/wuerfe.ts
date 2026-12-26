import { Vector3, Mesh, Color, BufferGeometry, BufferAttribute, Quaternion, type Group } from "three";
import { findArms, sideOf } from "@/components/stage/pose";
import { STICK_LENGTH } from "@/components/stage/figur/trommeln";
import { fanStickAt, THROW_TARGET, stickFlight, THROW_APEX, PICK_APEX } from "@/lib/stage/musiker/kunststuecke";
import { GLITTER_COUNT, glitterFlake, phonesPath } from "@/lib/stage/musiker/tasten";
import type { DjPhones } from "@/components/stage/Accessories";

/**
 * Was zum Schlussakkord fliegt: Stock, Plektrum, Glitzer – und die Kopfhörer des DJs.
 */

const FLY_FROM = new Vector3();

const FLY_TO = new Vector3();

const FLY_AXIS = new Vector3(1, 0, 0);

const FAN_AXIS = new Vector3(0, 0, 1);

/**
 * Stockwurf: der rechte Stock fliegt von über dem Kopf (dort, wo der Gruß die Stöcke kreuzt) im Bogen zu den vorderen
 * Reihen und überschlägt sich dabei (um die Querachse); gefangen reckt ihn ein Fan bis zum Songende in die Luft
 */
export function throwStick(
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
export function flyPick(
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
export function tossGlitter(g: Group, geo: BufferGeometry, sinceMs: number, from: readonly [number, number, number]) {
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
export function placePhones(p: DjPhones, lift: number) {
  const { up, forward, tilt } = phonesPath(lift);
  p.group.position.copy(p.rest).addScaledVector(p.up, up).addScaledVector(p.forward, forward);
  // der Bügel kippt nach hinten (um die Querachse des Teils, die in der Grundhaltung waagerecht liegt)
  p.group.quaternion.copy(p.restQ).multiply(PHONES_TILT.setFromAxisAngle(PHONES_X, -tilt));
}
