import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Group,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Figur } from "@/components/stage/figur/bau";
import { FIST_FINGERS } from "@/components/stage/figur/gesten";
import { HAND, bend, bendForward } from "@/components/stage/figur/haltung";
import { curlFingers, reachPartly, sideOf } from "@/components/stage/pose";
import { POINT_FINGERS } from "@/lib/stage/musiker/saiten";
import type { LaufendeEinlage } from "@/lib/stage/bild-crew";

/**
 * Gesten der Crew zum Wandbild (lib/stage/bild-crew.ts), über dem Tanz. Es führt immer die linke Hand: rechts halten die Sänger das
 * Mikrofon, und so machen alle dasselbe. Ziele im Raum der Figur: zur Seite der Hand, Höhe als Anteil ihrer Größe, nach vorn.
 */

type V3 = readonly [number, number, number];
const weich = (v: number) => {
  const u = Math.max(0, Math.min(1, v));
  return u * u * (3 - 2 * u);
};
const misch = (a: V3, b: V3, w: number): V3 => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];

const BAHNEN = 8;
/** Regenschirm um seinen Stiel (+y), die Hand liegt im Ursprung: Dach aus acht Bahnen im Wechsel, Stiel und Griff */
export function regenschirm(farbe: string): BufferGeometry {
  const faerbe = (g: BufferGeometry, je: (dreieck: number) => Color) => {
    const n = g.index ? g.toNonIndexed() : g;
    const farben = new Float32Array(n.getAttribute("position").count * 3);
    for (let i = 0; i < farben.length; i += 3) je(Math.floor(i / 9)).toArray(farben, i);
    n.setAttribute("color", new BufferAttribute(farben, 3));
    return n;
  };
  const [bunt, hell, dunkel] = [new Color(farbe), new Color("#f4f1ea"), new Color("#26262e")];
  const dach = new SphereGeometry(0.62, BAHNEN * 3, 5, 0, Math.PI * 2, 0, 1).translate(0, 0.17, 0).toNonIndexed();
  const uv = dach.getAttribute("uv");
  return mergeGeometries([
    faerbe(dach, (d) => {
      const u = (uv.getX(d * 3) + uv.getX(d * 3 + 1) + uv.getX(d * 3 + 2)) / 3;
      return Math.floor(u * BAHNEN) % 2 ? hell : bunt;
    }),
    faerbe(new CylinderGeometry(0.011, 0.011, 0.92, 6).translate(0, 0.4, 0), () => dunkel),
    faerbe(new TorusGeometry(0.05, 0.014, 6, 10, Math.PI).rotateX(Math.PI).translate(0.05, -0.06, 0), () => bunt),
  ])!;
}

/** Schirm in den vier Takten: wo die Hand ist und wohin der Stiel zeigt; Chibis halten ihn weiter außen am großen Kopf vorbei */
function schirmLage(b: number, platz: number, chibi: boolean): { hand: V3; stiel: V3; dreh: number } {
  const wiegen = Math.sin((Math.PI / 2) * (b - 4)) * weich((b - 4) / 0.6) * (chibi ? 0.5 : 1);
  const nachVorn = weich((b - 7.6) / 0.8) * platz;
  const schulter = weich((b - 11.6) / 0.8);
  const oben: V3 = chibi ? [0.46 + 0.06 * wiegen, 0.5, 0.3] : [0.24 + 0.1 * wiegen, 0.8, 0.24];
  const aufSchulter: V3 = chibi ? [0.46, 0.46, 0.24] : [0.26, 0.62, 0.2];
  return {
    hand: misch(misch(oben, [chibi ? 0.5 : 0.38, chibi ? 0.45 : 0.6, 0.4], nachVorn), aufSchulter, schulter),
    stiel: misch(
      misch([(chibi ? -0.05 : -0.12) + 0.5 * wiegen, 1, -0.12], [0.75, 0.25, 1], nachVorn),
      chibi ? [0.5, 1, -0.3] : [0.35, 1, -0.75],
      schulter,
    ),
    dreh: 2 * Math.PI * (0.5 * Math.min(4, Math.max(0, b - 8)) + 0.25 * Math.max(0, b - 12)),
  };
}
/** so viel länger ist der Schirm der Chibis: das Dach steht über dem Kopf */
const CHIBI_STIEL = 1.75;

const STIEL = new Vector3();
const HOCH = new Vector3(0, 1, 0);
const DREH = new Quaternion();
const VORHER = new Vector3();
const NACHHER = new Vector3();

export function applyBild(
  g: Group,
  figur: Pick<Figur, "root" | "arms" | "hands" | "spine" | "neck">,
  e: LaufendeEinlage,
  {
    weit,
    rank,
    sings,
    singt,
    schirm,
    platz,
    chibi,
    height,
  }: {
    /** 0..1: weniger, wenn die Hände gerade etwas anderes tun */
    weit: number;
    /** Platz in der Crew: die Schirme gehen nacheinander auf */
    rank: number;
    /** hält rechts ein Mikrofon */
    sings: boolean;
    /** singt in diesen Takten: dreht sich nicht vom Publikum weg */
    singt: boolean;
    schirm: Group | null;
    /** 0..1: Platz bis zur Kamera – in der Nahaufnahme bleibt der Schirm oben, nach vorn füllte er das Bild */
    platz: number;
    chibi: boolean;
    height: number;
  },
) {
  const { root, arms, hands, spine, neck } = figur;
  const { art, b } = e;
  const w = e.amount * weit;
  const kopf = neck.at(-1);
  const links = arms.find((a) => !a.right);
  if (!links || w <= 0.001) return;
  const fuehre = (arm: typeof links, [x, y, z]: V3, stark = 1) =>
    reachPartly(g, arm, HAND.set(x * sideOf(g, arm), y * height, z), w * stark);

  switch (art) {
    case "schirm": {
      const { hand, stiel, dreh } = schirmLage(b, platz, chibi);
      g.updateMatrixWorld(true);
      // neben dem Kopf, nicht neben dem Standplatz: lehnt sich die Figur im Tanz hinüber, stünde das Dach sonst vor dem Gesicht
      const neben = kopf ? g.worldToLocal(kopf.getWorldPosition(HAND)).x * sideOf(g, links) : 0;
      fuehre(links, [hand[0] + Math.max(-0.1, Math.min(0.4, neben)), hand[1], hand[2]]);
      if (hands.left) curlFingers(hands.left, FIST_FINGERS, w);
      if (!schirm) return;
      g.updateMatrixWorld(true);
      schirm.position.copy(g.worldToLocal(links.hand.getWorldPosition(HAND)));
      STIEL.set(stiel[0] * sideOf(g, links), stiel[1], stiel[2]).normalize();
      schirm.quaternion.setFromUnitVectors(HOCH, STIEL).multiply(DREH.setFromAxisAngle(HOCH, dreh));
      const auf = weich((b - 0.5 - 0.35 * rank) / 0.5) * weich((15.8 - b) / 0.7) * weich(weit * 1.5);
      // zu: das Dach liegt am Stiel an
      schirm.scale
        .set(
          0.08 + 0.92 * auf,
          (chibi ? 1 + (CHIBI_STIEL - 1) * auf * (1 - weich((b - 7.6) / 0.8) * weich((12.4 - b) / 0.8)) : 1) *
            (0.85 + 0.15 * auf),
          0.08 + 0.92 * auf,
        )
        .multiplyScalar(weich(w * 1.6));
      schirm.visible = w > 0.05;
      return;
    }
    case "brille": {
      // Hand an die Stirn, Brille herunter, dann lässig ins Publikum zeigen
      const runter = weich((b - 2) / 1.2);
      const zeigt = weich((b - 3.8) / 0.7);
      bendForward(root, spine, -0.12 * zeigt * w);
      if (kopf) bend(root, [kopf], "x", (0.12 * runter - 0.24 * zeigt) * w);
      g.updateMatrixWorld(true);
      fuehre(links, misch(misch([0.13, 1, 0.2], [0.13, 0.92, 0.22], runter), [0.3, 0.76, 0.58], zeigt));
      if (hands.left) curlFingers(hands.left, POINT_FINGERS, zeigt * w);
      return;
    }
    case "feuerwerk": {
      // über die Mitte zur Wand umdrehen, hinaufzeigen, bei der großen Rakete die Arme hoch
      const um = weich((b - 0.2) / 1.6) * weich((7.8 - b) / 1.5);
      // um die Hüfte: im Tanz steht die Figur oft neben ihrem Platz, um den herum schwenkte sie sonst weg
      const huefte = spine[0]?.parent ?? root;
      huefte.getWorldPosition(VORHER);
      g.rotation.y += (g.position.x > 0 ? -1 : 1) * (singt ? 0.7 : 2.5) * um * weit;
      huefte.getWorldPosition(NACHHER);
      g.position.x += VORHER.x - NACHHER.x;
      g.position.z += VORHER.z - NACHHER.z;
      const jubel = weich((b - 3.8) / 0.4) * weich((6.4 - b) / 0.6);
      bendForward(root, spine, -0.14 * um * w);
      if (kopf) bend(root, [kopf], "x", -0.4 * um * w);
      g.updateMatrixWorld(true);
      fuehre(links, misch([0.3, 1.02, 0.34], [0.44, 1.12, 0.1], jubel));
      if (hands.left) curlFingers(hands.left, POINT_FINGERS, (1 - jubel) * w);
      if (!sings) for (const arm of arms) if (arm.right) fuehre(arm, [0.44, 1.12, 0.1], jubel);
      return;
    }
    case "sterne": {
      // Kopf in den Nacken, die Hand fährt langsam den Himmel entlang, der Blick folgt ihr
      const s = weich((b - 1) / 5.4);
      const seite = sideOf(g, links);
      if (kopf) {
        bend(root, [kopf], "x", -0.34 * w);
        bend(root, [kopf], "y", seite * (0.6 * s - 0.2) * w);
      }
      bendForward(root, spine, -0.08 * w);
      g.updateMatrixWorld(true);
      fuehre(links, [-0.05 + 0.6 * s, 1.02 + 0.08 * Math.sin(Math.PI * s), 0.42 - 0.2 * s]);
      if (hands.left) curlFingers(hands.left, POINT_FINGERS, w);
      return;
    }
  }
}

/** beim Umdrehen treten die Füße um, statt am Boden zu kleben */
export const drehtUm = (e: LaufendeEinlage | null | undefined) => e?.art === "feuerwerk";
