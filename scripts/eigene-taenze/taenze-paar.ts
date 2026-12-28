import { PAAR_ABSTAND, paarOrt } from "../../lib/stage/paartanz";
import { SEITEN, vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { misch, weich } from "./hilfen";

/**
 * Walzer zu zweit: Rechtsdrehung, auf jedem Schlag ein Schritt – der rechte Fuß auf Eins, im nächsten Takt der linke. Die
 * Füße setzen dort auf, wo der Körper (`paarOrt`) kurz danach steht, und bleiben, bis sie wieder dran sind. Der Partner tanzt
 * dasselbe einen Takt später; die Hände legt die Bühne zusammen (components/stage/figur/gesten.ts, `haltePaar`).
 */
const DAUER = 0.75;
/** halbe Spurbreite (m) */
const SPUR = 0.1;
/** so weit folgt die Hüfte der Mitte zwischen beiden Füßen (je Fuß) – sonst reichen die Beine nicht, und der Fuß rutscht */
export const MITTE = 0.26;

const heben = (b: number) => {
  const u = ((b % 3) + 3) % 3;
  return weich((u - 0.35) / 1.25) * (1 - weich((u - 2.25) / 0.75));
};

/** Ort und Richtung des Fußes, der auf Schlag `at` landet (Raum des Tanzes) */
function landung(at: number, v: number, abstand: number) {
  const { ort, blick } = paarOrt(at + 0.5, 0, abstand);
  return { x: ort[0] + v * SPUR * Math.cos(blick), z: ort[1] - v * SPUR * Math.sin(blick), blick };
}

/** mit Abstand: beide Hände vorn auf Brusthöhe */
const vorn = (v: 1 | -1): Hand => ({ raum: "brust", ort: [v * 0.17, 0.04, 0.46], ellbogen: [v * 0.4, -1, 0] });

export function paartanz(b: number, abstand: number): Pose {
  const hub = heben(b);
  const { ort, blick } = paarOrt(b, 0, abstand);
  const [cos, sin] = [Math.cos(blick), Math.sin(blick)];
  const luft = { Left: 0, Right: 0 };
  const fuss = (s: Seite): Fuss => {
    const v = vorzeichen(s);
    // rechts auf 0, 2, 4, links auf 1, 3, 5 – fortlaufend gezählt, auch über die Naht
    const erste = s === "Right" ? 0 : 1;
    const nach = erste + 2 * Math.ceil((b - erste) / 2 - 1e-9);
    const w = weich(1 + (b - nach) / DAUER);
    const [von, zu] = [landung(nach - 2, v, abstand), landung(nach, v, abstand)];
    luft[s] = Math.sin(Math.PI * w);
    const [x, z] = [misch(von.x, zu.x, w) - ort[0], misch(von.z, zu.z, w) - ort[1]];
    return {
      x: x * cos - z * sin,
      z: x * sin + z * cos,
      y: 0.045 * luft[s] + 0.045 * hub,
      spitze: 0.15 * luft[s] + 0.38 * hub,
      aus: v * (misch(von.blick, zu.blick, w) - blick) + 0.08,
    };
  };
  const [Left, Right] = [fuss("Left"), fuss("Right")];
  // der Körper steht über dem Fuß, der trägt, und neigt sich im Schwung in die Kurve
  const last = luft.Right - luft.Left;
  const neige = Math.sin((Math.PI * (b - 0.4)) / 3);
  return {
    huefte: {
      x: 0.035 * last + MITTE * (Left.x + Right.x),
      y: 0.895 + 0.07 * hub,
      z: 0.02 + MITTE * (Left.z + Right.z),
      neigung: [0, 0, -0.03 * neige],
    },
    rumpf: [-0.04, 0, 0.03 * neige],
    brust: [-0.07 - 0.03 * hub, 0.05, 0.05 * neige],
    hals: [-0.03, 0.12, 0],
    // beide schauen über die gefassten Hände des Partners hinweg
    kopf: [-0.04 - 0.05 * hub, 0.22, -0.05 * neige],
    fuesse: { Left, Right },
    haende:
      abstand > PAAR_ABSTAND.eng
        ? { Left: vorn(1), Right: vorn(-1) }
        : {
            Left: { raum: "brust", ort: [0.44, 0.1, 0.3], ellbogen: [0.4, -1, -0.3] },
            Right: { raum: "brust", ort: [-0.16, 0.0, 0.4], ellbogen: [-1, -0.1, 0.1] },
          },
  };
}

/** fürs Prüfen: Füße im Raum des Tanzes (dort steht ein stehender Fuß still) */
export function fuesseImRaum(b: number, abstand: number) {
  const { ort, blick } = paarOrt(b, 0, abstand);
  const pose = paartanz(b, abstand);
  return SEITEN.map((s) => {
    const f = pose.fuesse[s];
    return {
      x: ort[0] + f.x * Math.cos(blick) + f.z * Math.sin(blick),
      z: ort[1] - f.x * Math.sin(blick) + f.z * Math.cos(blick),
      y: f.y!,
    };
  });
}
