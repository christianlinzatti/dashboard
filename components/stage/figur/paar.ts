import { Vector3, type Group } from "three";
import { merkeSchultern, streckeZu } from "@/components/stage/figur/gesten";
import { sideOf, type findArms } from "@/components/stage/pose";
import type { Frame } from "@/components/stage/types";
import type { Vec2 } from "@/lib/dance/formations";

/** gefasste Hände: so weit zur Seite der Mitte zwischen beiden, so weit unter ihren Schultern, vom Handgelenk bis zum Griff (m) */
const GRIFF = { weit: 0.46, tief: 0.03, finger: 0.05 } as const;
/** Tango: im Ausfallschritt gehen die gefassten Hände so viel weiter hinaus (m) */
const AUSFALL = 0.12;
/** … und vorn an beiden Händen, wenn sie weiter auseinander stehen */
const GRIFF_VORN = { weit: 0.17, tief: 0.06, finger: 0.06 } as const;
/** Rock’n’Roll: nur eine Hand gefasst, tief zwischen beiden */
const GRIFF_OFFEN = { weit: 0.08, tief: 0.24, finger: 0.05 } as const;
/** Discofox, Rock’n’Roll: gefasste Hände über dem Kopf dessen, der sich dreht – über den Schultern, von ihm aus zum Partner hin (m) */
const BOGEN = { hoch: 0.46, vor: 0.24 } as const;
/** Hand am Rücken: unter der Schulter des Partners, außen an ihm vorbei und um ihn herum (m) */
const RUECKEN = { tief: 0.2, aussen: 0.05, herum: 0.02 } as const;
/** Hand auf der Schulter: darüber und davor (m) */
const SCHULTER = { hoch: 0.06, davor: 0.06 } as const;

const ZIEL = new Vector3();
const VOR = new Vector3();
const LINKS = new Vector3();
const BEUGE = new Vector3();
const OBEN = new Vector3();
const AUSSEN = new Vector3();

/**
 * Tanzhaltung im Paartanz (lib/stage/paartanz.ts): Wer führt, hält mit der linken Hand die rechte des Partners zur Seite und legt
 * die rechte an seinen Rücken; der Partner legt die linke auf dessen Schulter. Mit Abstand fassen sich beide vorn an beiden Händen.
 * Im Discofox dreht sich der Partner unter den gefassten Händen hindurch, die beiden anderen Hände lassen so lange los. Im
 * Rock’n’Roll ist überhaupt nur eine Hand gefasst, die andere schwingt mit dem Tanz – mit Abstand schwingen beide.
 * Mikrofone sind rechts – wer singt, behält es am Mund.
 */
export function haltePaar(
  g: Group,
  arms: ReturnType<typeof findArms>,
  id: string,
  { amount, partner, weit, offen, tief, bogen, mikro, schultern }: NonNullable<Frame["paartanz"]>,
  positions: Record<string, Vec2>,
) {
  merkeSchultern(arms, g, id, schultern);
  const { mit, fuehrt } = partner[id]!;
  const [hier, dort, platz] = [schultern[id]!, schultern[mit], positions[mit]];
  if (!dort || !platz) return;
  VOR.set(platz[0] - g.position.x, 0, platz[1] - g.position.z);
  const abstand = VOR.length() || 1;
  VOR.divideScalar(abstand);
  LINKS.set(VOR.z, 0, -VOR.x);
  for (const arm of arms) {
    const links = sideOf(g, arm) > 0;
    const seite = links ? 1 : -1;
    const gefasst = links === fuehrt;
    if (offen && (weit || !gefasst)) continue;
    const wie = amount * (links ? 1 : 1 - (mikro[id] ?? 0)) * (gefasst && !weit ? 1 : 1 - bogen);
    if (weit || gefasst) {
      const griff = offen ? GRIFF_OFFEN : weit ? GRIFF_VORN : GRIFF;
      // für beide derselbe Punkt, jeder bleibt eine Handlänge davor
      const y = (hier.links.y + hier.rechts.y + dort.links.y + dort.rechts.y) / 4 - griff.tief;
      ZIEL.set(g.position.x, y, g.position.z)
        .addScaledVector(VOR, abstand / 2 - griff.finger)
        .addScaledVector(LINKS, seite * (griff.weit + AUSFALL * tief * (weit ? 0 : 1)));
      BEUGE.copy(LINKS)
        .multiplyScalar(0.3 * seite)
        .setY(-1);
      if (bogen > 0 && !weit) {
        // für beide derselbe Punkt: über dem, der sich dreht, ein Stück zum anderen hin
        OBEN.set(g.position.x, y + griff.tief + BOGEN.hoch, g.position.z).addScaledVector(
          VOR,
          fuehrt ? abstand - BOGEN.vor : BOGEN.vor,
        );
        ZIEL.lerp(OBEN, bogen);
        AUSSEN.subVectors(links ? hier.links : hier.rechts, g.position)
          .setY(0)
          .normalize();
        BEUGE.normalize().lerp(AUSSEN, bogen);
      }
      streckeZu(arm, ZIEL, wie, BEUGE);
    } else if (fuehrt) {
      // seine linke Schulter steht meiner rechten gegenüber
      ZIEL.copy(dort.links)
        .addScaledVector(LINKS, seite * RUECKEN.aussen)
        .addScaledVector(VOR, RUECKEN.herum);
      ZIEL.y -= RUECKEN.tief;
      streckeZu(arm, ZIEL, wie, BEUGE.copy(LINKS).multiplyScalar(seite).setY(-0.4));
    } else {
      ZIEL.copy(dort.rechts).addScaledVector(VOR, -SCHULTER.davor);
      ZIEL.y += SCHULTER.hoch;
      streckeZu(arm, ZIEL, wie, BEUGE.copy(LINKS).multiplyScalar(seite).setY(-0.6));
    }
  }
}
