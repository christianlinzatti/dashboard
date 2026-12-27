import { taktVon } from "@/lib/dance/zeit";
import { Matrix4, Vector3, Quaternion, Euler, type Group } from "three";
import { VIBRATO_SHAKE, chordIndexAt, VIBRATO_BEND, chordFingersAt, pluckFingersAt } from "@/lib/stage/musiker/saiten";
import { findArms, reach, closeFingers, type Hand } from "@/components/stage/pose";
import type { Griffe } from "@/components/stage/figur/typen";
import type { Choreography } from "@/lib/dance/typen";
import { syncStrokeAt, SYNC_STRUM_SWING, SYNC_STRUM_LIFT } from "@/lib/stage/musiker/zusammenspiel";
import { greifHals, schlagSaiten } from "@/components/stage/griff";

/**
 * Gitarre und Bass am Körper: Hände an Hals und Saiten, Gitarre hochrecken und beben.
 */

/** Lage der Gitarre im Avatar-Raum (wie in Guitar.tsx) */
export const GUITAR = new Matrix4().compose(
  new Vector3(0.02, 0.98, 0.2),
  new Quaternion().setFromEuler(new Euler(0.1, 0, 0.95)),
  new Vector3(1, 1, 1),
);

const GRIP = new Vector3();

const HELD = new Matrix4();

export const HAENGT = new Matrix4();

const RAISE = new Matrix4();

const RAISE_Q = new Quaternion();

const RAISE_AXIS = new Vector3(0, 0, 1);

const GUITAR_CENTER = new Vector3(0.02, 0.98, 0.2);

/**
 * Gitarre zum Abschiedsgruß hochrecken (`w` 0..1): um ihre Mitte steiler gestellt (Hals nach oben) und über die
 * Schultern gehoben. Lage relativ zur gewohnten Haltung (Raum des Avatars).
 */
export function raiseGuitar(w: number): Matrix4 {
  RAISE_Q.setFromAxisAngle(RAISE_AXIS, -0.7 * w);
  return RAISE.compose(
    new Vector3(0, 0.42 * w, 0.06 * w).add(GUITAR_CENTER).sub(GUITAR_CENTER.clone().applyQuaternion(RAISE_Q)),
    RAISE_Q,
    new Vector3(1, 1, 1),
  );
}

/** Bass: die Greifhand liegt mit allen Fingern gleich gebeugt auf einer Saite */
const BASS_FINGERS = { Thumb: 0.5, Index: 0.6, Middle: 0.6, Ring: 0.6, Little: 0.6 } as const;

/** Anschlaghand der Gitarre: Plektrum zwischen Daumen und Zeigefinger, die übrigen Finger locker eingerollt */
const PLEKTRUM_FINGERS = { Thumb: 0.5, Index: 0.55, Middle: 0.5, Ring: 0.55, Little: 0.6 } as const;

/** Drehpunkt des Bebens: Mitte des gehaltenen Korpus (Avatar-Raum, wie `GUITAR`) */
const SHAKE_PIVOT = new Vector3(0.02, 0.98, 0.2);

const SHAKE = new Matrix4();

const SHAKE_ROT = new Matrix4();

/** Vibrato: die Gitarre bebt um den Korpus (kleine Drehung in ihrer Ebene, ein Hauch nach oben) */
export function shakeGuitar(wobble: number): Matrix4 {
  SHAKE.makeTranslation(SHAKE_PIVOT.x, SHAKE_PIVOT.y + 0.006 * Math.abs(wobble), SHAKE_PIVOT.z);
  SHAKE_ROT.makeRotationZ(VIBRATO_SHAKE * wobble);
  SHAKE.multiply(SHAKE_ROT);
  return SHAKE.multiply(SHAKE_ROT.makeTranslation(-SHAKE_PIVOT.x, -SHAKE_PIVOT.y, -SHAKE_PIVOT.z));
}

/**
 * Gitarre und Bass führen: die Greifhand sitzt am Hals (wandert alle zwei Takte zu einer anderen Lage), die
 * Anschlaghand schlägt über den Saiten im Achtel-Raster an. Punkte im Raum der Gitarre (Saiten laufen entlang y).
 */
export function holdGuitar(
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
  const lage = [0.25, 0.45, 0.35, 0.6][chordIndexAt(beats, taktVon(choreo))]!;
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
      closeFingers(hand, bass ? BASS_FINGERS : chordFingersAt(beats, choreo.beatMs, taktVon(choreo)));
    } else {
      schlagSaiten(griff, g, at, strum.x, strum.y, strum.z);
      // Bass: Zeige- und Mittelfinger zupfen im Wechsel (hochgereckt nicht), Gitarre: Plektrum zwischen Daumen und Zeigefinger
      closeFingers(hand, bass && !raised ? pluckFingersAt(beats) : PLEKTRUM_FINGERS);
    }
  }
}
