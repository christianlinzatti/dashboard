import type { Group } from "three";
import { Quaternion, Vector3 } from "three";
import type { Figur } from "@/components/stage/figur/bau";
import { FIST_FINGERS } from "@/components/stage/figur/gesten";
import { HAND, bend, bendForward } from "@/components/stage/figur/haltung";
import { curlFingers, reachPartly, sideOf } from "@/components/stage/pose";
import { feuerSchwenk, SCHWENK } from "@/lib/dance/eigenheit-teilchen";
import type { eigenheitAt } from "@/lib/dance/eigenheiten";

/**
 * Gesten zu den Eigenheiten der Figuren (lib/dance/eigenheiten.ts): über dem Tanz, die Beine tanzen weiter. Ziele der Hände
 * im Raum der Figur, Höhen als Anteil ihrer Größe; `b` = Schlag 0..8.
 */

const HOCH = new Vector3();
const Q = new Quaternion();
const SKALA = new Vector3();

type V3 = readonly [number, number, number];
const weich = (v: number) => {
  const u = Math.max(0, Math.min(1, v));
  return u * u * (3 - 2 * u);
};
const misch = (a: V3, b: V3, w: number): V3 => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];

const ARME_OBEN: V3 = [0.42, 1.12, 0.12];
const VOR_DER_BRUST: V3 = [0.1, 0.64, 0.3];

/** Kopf vom Hals heben (m) */
function hebeKopf(kopf: Figur["neck"][number], meter: number) {
  kopf.parent!.getWorldQuaternion(Q).invert();
  kopf.parent!.getWorldScale(SKALA);
  kopf.position.add(HOCH.set(0, meter / (SKALA.y || 1), 0).applyQuaternion(Q));
}

export function applyEigenheit(
  g: Group,
  figur: Pick<Figur, "root" | "arms" | "hands" | "spine" | "neck">,
  e: NonNullable<ReturnType<typeof eigenheitAt>>,
  /** Sänger halten rechts das Mikrofon (sie singen gerade nicht): bei ihnen führt die linke Hand */
  singer: boolean,
  height: number,
) {
  const { root, arms, hands, spine, neck } = figur;
  const { art, b, amount } = e;
  const kopf = neck.at(-1);
  // zum Publikum: die Kamera steht vorn
  g.rotation.y -= Math.atan2(Math.sin(g.rotation.y), Math.cos(g.rotation.y)) * amount;
  const kippe = (rad: number) => bendForward(root, spine, rad * amount);
  /** Hände ans Ziel; `ort` für die Seite +1 (gespiegelt für die andere), `haupt`: die Hand, die die Geste führt */
  const greife = (ort: (seite: number, haupt: boolean) => V3, weit = 1) => {
    g.updateMatrixWorld(true);
    for (const arm of arms) {
      const seite = sideOf(g, arm);
      const [x, y, z] = ort(seite, arm.right !== singer);
      reachPartly(g, arm, HAND.set(x * seite, y * height, z), amount * weit);
    }
  };
  const faeuste = (w: number) => {
    if (hands.left) curlFingers(hands.left, FIST_FINGERS, w * amount);
    if (hands.right) curlFingers(hands.right, FIST_FINGERS, w * amount);
  };

  switch (art) {
    case "regenbogen": {
      // Kopf in den Nacken, die Arme zeichnen den Bogen mit
      if (kopf) bend(root, [kopf], "x", -0.3 * amount);
      kippe(-0.12);
      const auf = weich((b - 0.6) / 2.4);
      greife(() => misch([0.25, 0.6, 0.3], [0.62, 1, 0.05], auf));
      break;
    }
    case "bruellen": {
      // ausholen, dann nach vorn brüllen: Pranken neben dem Kopf, der Kopf bebt
      const los = weich((b - 1.6) / 0.5);
      kippe(-0.22 + 0.62 * los);
      if (kopf) bend(root, [kopf], "x", (-0.25 - 0.1 * los) * amount);
      if (kopf) bend(root, [kopf], "y", 0.09 * los * Math.sin(b * 14) * amount);
      greife(() => misch([0.42, 0.9, -0.05], [0.42, 0.82, 0.42], los));
      break;
    }
    case "kurzschluss": {
      // ruckelt: die Haltung springt achtelweise, statt zu gleiten
      const s = Math.floor(b * 4);
      const ruck = (k: number) => Math.sin(s * 12.9 + k * 4.1);
      const stark = weich((b - 0.8) / 0.5) * weich((7.2 - b) / 0.8);
      bend(root, spine, "y", 0.3 * ruck(1) * stark * amount);
      bend(root, spine, "z", 0.16 * ruck(2) * stark * amount);
      if (kopf) bend(root, [kopf], "z", 0.35 * ruck(3) * stark * amount);
      greife((seite) => [0.42, 0.62 + 0.24 * ruck(4 + seite), 0.24 + 0.14 * ruck(6 + seite)], stark);
      break;
    }
    case "fledermaeuse": {
      // Umhang vors Gesicht (ein Arm quer davor), dann beide Arme aufreißen
      const auf = weich((b - 2.5) / 0.5);
      kippe(0.24 - 0.36 * auf);
      greife((_, haupt) => misch(haupt ? [-0.04, 0.84, 0.3] : [0.3, 0.6, 0.12], [0.68, 0.98, 0.02], auf));
      break;
    }
    case "zauber": {
      // eine Hand kreist über dem Kopf, die andere beschwört vor dem Bauch
      const w = b * Math.PI * 0.75;
      greife((_, haupt) =>
        haupt
          ? [0.25 + 0.16 * Math.cos(w), 1.1 + 0.05 * Math.sin(w), 0.2 + 0.14 * Math.sin(w)]
          : [0.24, 0.66 + 0.04 * Math.sin(w), 0.36],
      );
      if (kopf) bend(root, [kopf], "x", -0.15 * amount);
      break;
    }
    case "rauchbombe": {
      // Bombe hoch und vor die Füße, danach steht der Ninja in Siegerpose da
      const wurf = weich((b - 1.1) / 0.5);
      const da = weich((b - 4.2) / 0.4);
      kippe(0.35 * wurf * (1 - da));
      greife(() => misch(misch([0.3, 1.12, 0.05], [0.18, 0.38, 0.42], wurf), [0.07, 0.68, 0.34], da));
      break;
    }
    case "schneesturm":
    case "muenzen": {
      // aus der Hüfte schöpfen und beidhändig hochwerfen, dann staunend oben lassen
      const wurf = weich((b - 1.2) / 0.7);
      kippe(0.22 * (1 - wurf) - 0.08 * wurf);
      greife(() => misch([0.2, 0.42, 0.34], ARME_OBEN, wurf));
      if (kopf) bend(root, [kopf], "x", -0.25 * wurf * amount);
      break;
    }
    case "feuer": {
      // Fäuste geballt, Oberkörper gespannt zurück
      const an = weich((b - 1) / 0.5);
      kippe(0.12 - 0.26 * an);
      greife(() => misch([0.3, 0.5, 0.25], [0.44, 0.74, 0.2], an));
      faeuste(1);
      break;
    }
    case "kopflos": {
      // der Kopf hebt ab, dreht sich zweimal, die Hände suchen ihn – und fangen ihn wieder ein
      const oben = weich((b - 1.4) / 1) * weich((6.4 - b) / 0.8);
      if (kopf) {
        bend(root, [kopf], "y", 4 * Math.PI * weich((b - 1.8) / 4));
        hebeKopf(kopf, 0.42 * oben);
      }
      const sucht = 0.06 * Math.sin(b * 5) * oben;
      greife(() => [0.24 + sucht, 0.86 + 0.16 * oben, 0.14]);
      break;
    }
    case "schweben": {
      // hebt ab, schaukelt langsam, die Arme treiben seitlich
      const hoch = weich((b - 0.8) / 2) * weich((7.8 - b) / 1.6);
      g.position.y += (0.42 + 0.05 * Math.sin(b * 1.6)) * hoch;
      bend(root, spine, "z", 0.13 * Math.sin(b * 1.1) * hoch);
      greife((seite) => [0.6, 0.72 + 0.08 * Math.sin(b * 1.4 + seite), 0.12], 0.4 + 0.6 * hoch);
      break;
    }
    case "glitzer": {
      // einmal rundherum, dann Diva-Pose: eine Hand hoch, eine an der Hüfte
      g.rotation.y += 2 * Math.PI * weich((b - 1) / 2.4);
      greife((_, haupt) => (haupt ? [0.28, 1.14, 0.1] : [0.26, 0.52, 0.06]));
      break;
    }
    case "herzen": {
      // Herz vor der Brust, dann schickt sie es ins Publikum
      const los = weich((b - 4.6) / 0.8);
      greife(() => misch(VOR_DER_BRUST, [0.4, 0.8, 0.48], los));
      bend(root, spine, "z", 0.07 * Math.sin(Math.PI * b * 0.5) * amount);
      break;
    }
    case "noten": {
      // dirigiert: beide Hände schwingen im Takt
      const w = Math.PI * b;
      greife((seite) => [0.4 + 0.1 * Math.cos(w), 0.86 + 0.12 * Math.sin(w + (seite > 0 ? 0 : Math.PI)), 0.34]);
      break;
    }
    case "feuerspeien": {
      // hebt mit schlagenden Flügeln ab, holt Luft und speit Feuer über die Menge
      const hoch = weich((b - 0.4) / 1.4) * weich((7.8 - b) / 1.2);
      const los = weich((b - 1.9) / 0.4) * weich((6.8 - b) / 0.6);
      g.position.y += (0.32 + 0.05 * Math.sin(b * 2.4)) * hoch;
      kippe(-0.24 * weich(b / 1.6) + 0.42 * los);
      if (kopf) bend(root, [kopf], "x", (-0.12 - 0.12 * los) * amount);
      if (kopf) bend(root, [kopf], "y", SCHWENK * feuerSchwenk(b) * los);
      greife(() => misch([0.44, 0.86, -0.02], [0.54, 0.62, -0.08], los));
      break;
    }
    case "scratchen": {
      // eine Hand am Ohr, die andere scratcht im Sechzehntel-Wechsel
      const ruck = Math.sin(2 * Math.PI * b) + 0.5 * Math.sin(4 * Math.PI * b);
      kippe(0.12 + 0.05 * Math.sin(Math.PI * b));
      greife((_, haupt) => (haupt ? [0.2 + 0.08 * ruck, 0.62, 0.42 + 0.04 * ruck] : [0.3, 0.9, 0.06]));
      if (kopf) bend(root, [kopf], "z", 0.12 * Math.sin(Math.PI * b) * amount);
      break;
    }
    case "mondgeheul": {
      // Kopf in den Nacken und den Mond anheulen, Pfoten neben der Brust, die Stimme zittert
      const heult = weich((b - 1.6) / 0.8) * weich((7 - b) / 0.8);
      kippe(-0.1 - 0.16 * heult);
      if (kopf) bend(root, [kopf], "x", (-0.2 - 0.45 * heult) * amount);
      if (kopf) bend(root, [kopf], "z", 0.03 * Math.sin(b * 16) * heult);
      greife(() => misch([0.2, 0.62, 0.32], [0.34, 0.6, 0.22], heult));
      break;
    }
    case "pyramide": {
      // Tanz wie auf den Wandbildern: ein Arm oben, einer unten angewinkelt, alle zwei Schläge getauscht
      const seitenwechsel = weich((b % 4) / 0.5) - weich(((b % 4) - 2) / 0.5);
      greife((seite) => misch([0.5, 0.56, -0.02], [0.44, 1, 0.06], seite > 0 ? seitenwechsel : 1 - seitenwechsel));
      if (kopf) bend(root, [kopf], "y", 0.5 * (2 * seitenwechsel - 1) * amount);
      break;
    }
  }
}

/** in der Luft oder in der Drehung: Füße nicht am Boden festhalten */
export const loestFuesse = (e: ReturnType<typeof eigenheitAt>) =>
  e?.art === "schweben" || e?.art === "glitzer" || e?.art === "feuerspeien";
