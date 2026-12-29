import { CylinderGeometry, Vector3, Object3D, type Group } from "three";
import { aimAt, findArms, sideOf, reachPartly, curlFingers, type Hand } from "@/components/stage/pose";
import { HAND, MIKRO, BLICK, OBEN, bend, bendForward } from "@/components/stage/figur/haltung";
import { solveKnee } from "@/components/stage/feet";
import type { Griffe } from "@/components/stage/figur/typen";
import { micInsPublikum } from "@/components/stage/griff";
import { grooveAt } from "@/lib/stage/groove";
import type { Accent } from "@/lib/dance/accents";
import { leitmotivHandPunkt, type LeitmotivGeste } from "@/lib/stage/leitmotiv";
import { POINT_FINGERS } from "@/lib/stage/musiker/saiten";
import type { Markenzeichen } from "@/lib/dance/markenzeichen";
import type { Vec2 } from "@/lib/dance/formations";
import { TARGET_HEIGHT, type Frame, type Schultern } from "@/components/stage/types";
import { SHIELD_HAND, WIPE_ACROSS, WIPE_HAND, THANK_NOD_TURN, THANK_NOD_DIP } from "@/lib/stage/sparks";
import { rowNeighbours } from "@/lib/dance/gestures";

/**
 * Gesten der Sänger und Crew: Mikrofon ins Publikum, Akzente, Leitmotiv, Markenzeichen, Weiterreichen, Finale, Schluck Wasser.
 */

/** Wasserflasche: Ursprung in der Hand (Griff an der unteren Hälfte), Öffnung nach oben (+y) */
export const FLASCHE = new CylinderGeometry(0.034, 0.036, 0.2, 12).translate(0, 0.05, 0);

export const DECKEL = new CylinderGeometry(0.014, 0.018, 0.045, 10).translate(0, 0.17, 0);

const FLASCHE_OBEN = new Vector3();

const FLASCHE_ZIEL = new Vector3();

const AUFRECHT = new Vector3(0, 1, 0);

/** Trinken: die linke Hand hält die Flasche vor dem Bauch und führt sie an den Mund, dabei kippt sie */
export function trink(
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
export const TO_CROWD = new Vector3(-0.42, 1.55, 0.6);

/** Mitsing-Moment: Mikrofon-Hand weit nach vorn zum Publikum, die andere Hand hoch („Alle zusammen!“) */
export function holdOutMic(g: Group, arms: ReturnType<typeof findArms>, griffe: Griffe, amount: number) {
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

export const scaleGroove = (g: ReturnType<typeof grooveAt>, k: number) => ({
  squash: g.squash * k,
  nod: g.nod * k,
  sway: g.sway * k,
});

/**
 * Akzent ausführen: Faust hoch, Zeigen nach vorn, Arme kreuzen oder Schulter-Pop. Sänger nur mit der freien Hand
 * (die andere hält das Mikrofon). Ziele im Avatar-Raum, nach Figurengröße.
 */
export function applyAccent(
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
export function applyGeste(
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
export function applyMark(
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
export function handOver(g: Group, arms: ReturnType<typeof findArms>, partner: Vec2, amount: number, height: number) {
  g.updateMatrixWorld(true);
  const to = g.worldToLocal(HAND.set(partner[0], height * 0.78, partner[1]));
  const len = Math.hypot(to.x, to.z) || 1;
  for (const arm of arms) {
    if (arm.right) continue;
    reachPartly(g, arm, HAND.set((to.x / len) * 0.55, height * 0.78, Math.max(0.15, (to.z / len) * 0.55)), amount);
  }
}

/** Reihe beim Abgang: gefasste Hände auf Hüfthöhe, zum letzten Schlag (`raise`) über den Kopf – dafür näher am Körper */
export const rowHandY = (raise: number, height: number) => TARGET_HEIGHT * height * (0.5 + 0.65 * raise);

export const rowHandReach = (raise: number, half: number) => Math.min(0.42, half) * (1 - 0.35 * raise);

/** Arm auf der Seite von `from` (Welt x/z) vors Gesicht, Unterarm quer davor – wie gegen Funken oder grelles Licht */
export function shieldFace(g: Group, arms: ReturnType<typeof findArms>, from: Vec2, amount: number, height: number) {
  g.updateMatrixWorld(true);
  const to = g.worldToLocal(HAND.set(from[0], 0, from[1]));
  const side = to.x >= 0 ? 1 : -1;
  for (const arm of arms)
    if (sideOf(g, arm) === side)
      reachPartly(g, arm, HAND.set(SHIELD_HAND[0] * side, height * SHIELD_HAND[1], SHIELD_HAND[2]), amount);
}

/** … danach mit dem Handrücken über die Stirn: dieselbe Hand, von ihrer Seite quer zur anderen (`fountainWipeAt`) */
export function wipeBrow(
  g: Group,
  arms: ReturnType<typeof findArms>,
  from: Vec2,
  amount: number,
  across: number,
  height: number,
) {
  g.updateMatrixWorld(true);
  const to = g.worldToLocal(HAND.set(from[0], 0, from[1]));
  const side = to.x >= 0 ? 1 : -1;
  const x = WIPE_ACROSS[0] + (WIPE_ACROSS[1] - WIPE_ACROSS[0]) * across;
  for (const arm of arms)
    if (sideOf(g, arm) === side) reachPartly(g, arm, HAND.set(x * side, height * WIPE_HAND[0], WIPE_HAND[1]), amount);
}

/** … der Geklopfte dreht den Kopf zum Nachbarn (höchstens THANK_NOD_TURN) und nickt ihm zu (`fountainThanksAt`) */
export function thankNod(g: Group, root: Object3D, neck: Object3D[], to: Vec2, turn: number, nod: number) {
  g.updateMatrixWorld(true);
  const local = g.worldToLocal(HAND.set(to[0], 0, to[1]));
  const yaw = Math.max(-THANK_NOD_TURN, Math.min(THANK_NOD_TURN, Math.atan2(local.x, local.z)));
  bend(root, neck, "y", yaw * turn);
  if (nod > 0.001) bendForward(root, neck.slice(-1), THANK_NOD_DIP * nod);
}

/**
 * Gesten zu einer anderen Figur (Abklatschen, Zeigen): der Arm auf ihrer Seite streckt sich zu ihr – Hand auf Höhe `y`
 * (Avatar-Raum), höchstens `dist` von der Körpermitte entfernt.
 */
export function reachToward(g: Group, arms: ReturnType<typeof findArms>, target: Vec2, amount: number, y: number, dist: number) {
  g.updateMatrixWorld(true);
  const to = g.worldToLocal(HAND.set(target[0], y, target[1]));
  const len = Math.hypot(to.x, to.z) || 1;
  const d = Math.min(dist, len);
  const x = (to.x / len) * d;
  const z = (to.z / len) * d;
  for (const arm of arms) if (sideOf(g, arm) * x > 0) reachPartly(g, arm, HAND.set(x, y, Math.max(0.12, z)), amount);
}

/** Kreistanz: gefasste Hände auf Hüfthöhe, zur Mitte hin über den Köpfen (`hoch` 0..1) */
export function fasseImKreis(
  g: Group,
  arms: ReturnType<typeof findArms>,
  [links, rechts]: readonly [Vec2, Vec2],
  /** wie weit der linke und der rechte Arm folgen (Sänger halten rechts das Mikrofon am Mund) */
  amount: readonly [number, number],
  hoch: number,
  /** wie weit der linke Nachbar sein Mikrofon am Mund hat: dann geht die Hand an seinen Arm */
  linksSingt: number,
) {
  g.updateMatrixWorld(true);
  const y = KREIS_HAND[0] + (KREIS_HAND[1] - KREIS_HAND[0]) * hoch;
  for (const arm of arms) {
    // Blick zur Mitte (+z): der linke Arm ist auf der Seite +x
    const seite = sideOf(g, arm) > 0 ? 0 : 1;
    const to = seite === 0 ? links : rechts;
    // die Mitte zwischen beiden – für beide derselbe Punkt, davor bleibt Platz für die eigene Hand
    const [dx, dz] = [to[0] - g.position.x, to[1] - g.position.z];
    const halb = Math.hypot(dx, dz) / 2 || 1;
    const amArm = seite === 0 ? linksSingt : 0;
    const weit = ((halb - KREIS_FINGER) / halb / 2) * (1 - amArm) + KREIS_ARM[0] * amArm;
    streckeZu(
      arm,
      KREIS_ZIEL.set(g.position.x + dx * weit, y + (KREIS_ARM[1] - y) * amArm, g.position.z + dz * weit),
      amount[seite],
    );
  }
}

/** Polonaise: eigene Schultern (Welt) eintragen, damit der Hintermann sie findet – auch bei verschieden großen Figuren */
export function merkeSchultern(arms: ReturnType<typeof findArms>, g: Group, id: string, alle: Schultern) {
  g.updateMatrixWorld(true);
  const eigene = (alle[id] ??= { links: new Vector3(), rechts: new Vector3() });
  for (const arm of arms) arm.upper.getWorldPosition(eigene[sideOf(g, arm) > 0 ? "links" : "rechts"]);
}

/** Polonaise: Hände auf die Schultern des Vordermanns, etwas zur Mitte hin und knapp darüber */
export function fasseSchultern(
  g: Group,
  arms: ReturnType<typeof findArms>,
  vorn: Schultern[string],
  /** wie weit der linke und der rechte Arm folgen */
  amount: readonly [number, number],
) {
  g.updateMatrixWorld(true);
  for (const arm of arms) {
    const links = sideOf(g, arm) > 0;
    const [hier, dort] = links ? [vorn.links, vorn.rechts] : [vorn.rechts, vorn.links];
    ZUG_ZIEL.copy(hier).lerp(dort, 0.12);
    // das Handgelenk bleibt etwas davor, die Hand liegt auf
    const [dx, dz] = [g.position.x - ZUG_ZIEL.x, g.position.z - ZUG_ZIEL.z];
    const d = Math.hypot(dx, dz) || 1;
    ZUG_ZIEL.set(ZUG_ZIEL.x + (dx / d) * ZUG_HAND[0], ZUG_ZIEL.y + ZUG_HAND[1], ZUG_ZIEL.z + (dz / d) * ZUG_HAND[0]);
    streckeZu(arm, ZUG_ZIEL, amount[links ? 0 : 1]);
  }
}
/** Handgelenk so weit hinter und über der Schulter (m) */
const ZUG_HAND = [0.08, 0.07] as const;
const ZUG_ZIEL = new Vector3();

/**
 * Handgelenk genau zu einem Punkt (Welt) – anders als `reach`, das nur in die Richtung zeigt. Der Ellbogen hängt nach unten
 * oder zeigt in die angegebene Richtung (Welt).
 */
export function streckeZu(arm: ReturnType<typeof findArms>[number], ziel: Vector3, amount: number, richtung?: Vector3) {
  if (amount <= 0.001) return;
  const schulter = arm.upper.getWorldPosition(new Vector3());
  const ellbogen = arm.fore.getWorldPosition(new Vector3());
  const hand = arm.hand.getWorldPosition(new Vector3());
  const laenge = [schulter.distanceTo(ellbogen), ellbogen.distanceTo(hand)] as const;
  hand.lerp(ziel, Math.min(amount, 1));
  const beuge = richtung ? schulter.clone().add(richtung) : schulter.clone().setY(schulter.y - 1);
  aimAt(arm.upper, arm.fore, solveKnee(schulter, hand, laenge[0], laenge[1], beuge));
  aimAt(arm.fore, arm.hand, hand);
}
/** Hand am Arm des Nachbarn: so weit zu ihm (Anteil des Abstands) und so hoch (m) */
const KREIS_ARM = [0.68, 1.15] as const;
/** vom Handgelenk bis dahin, wo sich zwei Hände fassen (m) */
const KREIS_FINGER = 0.07;
const KREIS_ZIEL = new Vector3();
/** Höhe der gefassten Hände (m) unten und oben – für alle gleich, auch bei verschieden großen Figuren */
const KREIS_HAND = [0.92, 1.58] as const;

/** Reihe Arm in Arm: Hand auf der fernen Schulter des Nachbarn – so weit zu ihm (Anteil des Abstands), Höhe, hinter ihm (m) */
const ROW_ARM = { reach: 0.8, y: 0.8, behind: 0.1 };

/**
 * Finale-Pose (lib/dance/gestures.ts). Rücken an Rücken: die Figur schaut schräg nach außen, die äußere Hand (weg vom
 * Partner) reckt die Faust hoch. Umarmung: die Figur schaut den Partner an, beide Hände legen sich um seinen Rücken.
 * Reihe Arm in Arm: je Nachbar ein Arm hinter seinem Rücken um die Schulter; wer außen steht, reckt die freie Faust hoch.
 */
export function finalePose(
  g: Group,
  arms: ReturnType<typeof findArms>,
  finale: NonNullable<Frame["finale"]>,
  id: string,
  amount: number,
  height: number,
  positions: Record<string, Vec2>,
  /** so weit folgt in der Reihe die rechte Hand (sie hält das Mikrofon) */
  rechts = 1,
) {
  g.updateMatrixWorld(true);
  const folgt = (arm: (typeof arms)[number]) => amount * (arm.right ? rechts : 1);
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
          reachPartly(g, arm, HAND.set(to.x * ROW_ARM.reach, height * ROW_ARM.y, to.z - ROW_ARM.behind), folgt(arm));
    }
    // außen: die freie Hand reckt die Faust hoch
    if (used.size === 1)
      for (const arm of arms)
        if (!used.has(sideOf(g, arm))) reachPartly(g, arm, HAND.set(0.22 * sideOf(g, arm), height * 1.2, 0.1), folgt(arm));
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

/** Faust um den Griff des Mikrofons */
export const MIC_FINGERS = { Thumb: 0.75, Index: 0.85, Middle: 0.85, Ring: 0.85, Little: 0.85 } as const;

/** Faust-Check beim Abklatschen: alle Finger gebeugt */
export const FIST_FINGERS = { Thumb: 1, Index: 1, Middle: 1, Ring: 1, Little: 1 } as const;

/** Jubeln: Handziel (x zur Seite in m, Höhe als Anteil der Körperhöhe, z nach vorn in m) – Arme hoch bzw. weit zum V */
export const CHEER_HANDS = { arme: [0.32, 1.18, 0.12], weit: [0.62, 1.0, 0.05] } as const;

/** Jubeln mit der Faust: so weit (m) pumpt die Faust im Takt */
export const CHEER_PUMP = 0.1;

/** Höhe der Hände beim Abklatschen (Anteil der Körperhöhe): über dem Kopf, Brust, Hüfte */
export const HIGH_FIVE_HEIGHT = { hoch: 1.02, faust: 0.72, tief: 0.5, huefte: 0 } as const; // Hüftstoß: ohne Hände

/** Hüftstoß: so weit (Rad) neigt sich der Oberkörper vom Partner weg, während die Hüfte zu ihm stößt */
export const HIP_BUMP_LEAN = 0.36;

const MIC_OUT = new Vector3(0.18, 1.5, 0.85);

const OTHER_UP = new Vector3(-0.3, 2.15, 0.15);
