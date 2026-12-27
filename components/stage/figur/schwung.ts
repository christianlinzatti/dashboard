import { Object3D, Quaternion, Vector3 } from "three";
import { umgebungMs, type Frame } from "@/components/stage/types";

/**
 * Lose Teile schwingen nach: Ohren, Schweife, Zöpfe, Umhänge, Hüte … Die gebauten Figuren tragen dafür Knochenketten mit
 * Namen `Schwung_<art>_<kette>_<glied>` (`Builder.lose` in scripts/avatars/geometry.mjs). Kein Tanz bewegt sie; hier läuft
 * nach der fertigen Pose für jedes Glied eine gedämpfte Feder, die seine Spitze zur Ruhelage am Körper zieht.
 *
 * Die Uhr ist die Songzeit: Steht sie (eingefrorene Demo) oder springt sie, sitzen die Teile ohne Schwung in der
 * Ruhelage – jedes Bild derselben Stelle ist dann gleich.
 */

type Art = {
  /** Eigenfrequenz in Hertz: hoch = steif */
  hz: number;
  /** Dämpfung, 1 = kommt ohne Nachschwingen zur Ruhe */
  daempfung: number;
  /** wie stark jede Bewegung des Körpers einschlägt (1 = echte Trägheit; mehr, damit man es von weitem sieht) */
  traege: number;
  /** wie stark das erste bzw. letzte Glied nach unten hängt, statt sich mit dem Körper zu neigen (0..1) */
  haengt: readonly [number, number];
  /** größter Ausschlag je Glied im Bogenmaß */
  max: number;
  /** wie weit es höchstens vor die Ruhelage schwingt (Anteil seiner Länge) – was hinten hängt, soll nicht in den Körper */
  vor?: number;
  /** wedelt von selbst (Bogenmaß) … */
  wedelt?: number;
  /** … oder schlägt auf und ab wie ein Flügel, beide Seiten gleichzeitig */
  schlaegt?: number;
  /** wie schnell es wedelt oder schlägt (Bogenmaß je Sekunde) */
  tempo?: number;
};

const ARTEN: Record<string, Art> = {
  ohr: { hz: 3, daempfung: 0.18, traege: 9, haengt: [0, 0], max: 0.5 },
  schlappohr: { hz: 1.9, daempfung: 0.2, traege: 2.5, haengt: [0.1, 0.35], max: 0.7 },
  schweif: { hz: 1.5, daempfung: 0.22, traege: 5, haengt: [0.2, 0.4], max: 0.6, vor: 0.1, wedelt: 0.16 },
  echsenschwanz: { hz: 1.5, daempfung: 0.35, traege: 4.5, haengt: [0.3, 0.3], max: 0.4, vor: 0.05, wedelt: 0.08 },
  zopf: { hz: 1.5, daempfung: 0.2, traege: 2, haengt: [0.6, 0.8], max: 0.8 },
  straehne: { hz: 2, daempfung: 0.3, traege: 6, haengt: [0.4, 0.4], max: 0.35, vor: 0.1 },
  umhang: { hz: 1.2, daempfung: 0.35, traege: 4, haengt: [0.15, 0.6], max: 0.36, vor: 0 },
  schal: { hz: 1.7, daempfung: 0.22, traege: 3, haengt: [0.4, 0.6], max: 0.7 },
  band: { hz: 1.5, daempfung: 0.2, traege: 2.5, haengt: [0.2, 0.4], max: 0.8, vor: 0.1 },
  zipfel: { hz: 1.8, daempfung: 0.2, traege: 2, haengt: [0, 0.3], max: 0.6 },
  bart: { hz: 2, daempfung: 0.3, traege: 8, haengt: [0.5, 0.5], max: 0.35 },
  feder: { hz: 2.6, daempfung: 0.16, traege: 3.5, haengt: [0, 0], max: 0.45 },
  fuehler: { hz: 2.6, daempfung: 0.12, traege: 2.5, haengt: [0, 0], max: 0.5 },
  schoss: { hz: 1.8, daempfung: 0.28, traege: 20, haengt: [0.3, 0.3], max: 0.4, vor: 0 },
  fluegel: { hz: 2.2, daempfung: 0.35, traege: 3, haengt: [0, 0], max: 0.7, schlaegt: 0.2, tempo: 5 },
  tentakel: { hz: 1.3, daempfung: 0.22, traege: 3.5, haengt: [0.2, 0.3], max: 0.5, wedelt: 0.14 },
  wedel: { hz: 2.8, daempfung: 0.2, traege: 3, haengt: [0, 0], max: 0.7, wedelt: 0.4, tempo: 11 },
  hut: { hz: 3.5, daempfung: 0.25, traege: 6, haengt: [0, 0], max: 0.12 },
};

type Glied = {
  bone: Object3D;
  /** Drehung des Knochens in der Grundhaltung */
  ruhe: Quaternion;
  /** Spitze (nächster Knochen) im Raum dieses Knochens */
  spitzeLokal: Vector3;
  /** Richtung zur Spitze in der Grundhaltung: im Raum der Figur bzw. des Körperteils, an dem die Kette hängt */
  aufrecht: Vector3;
  amKoerper: Vector3;
  haengt: number;
  traege: number;
  /** Zustand: Auslenkung der Spitze aus der Ruhelage (m) und ihre Geschwindigkeit … */
  weg: Vector3;
  tempo: Vector3;
  /** … Ruhelage der Spitze im letzten Bild und wie schnell sie sich bewegte */
  ziel: Vector3;
  zielTempo: Vector3;
};

type Kette = { art: Art; nr: number; eltern: Object3D; vorn: Vector3; glieder: Glied[] };

export type Schwung = { ketten: Kette[]; uhr: number | null; angehalten: boolean; laeuft: boolean; drehung: Quaternion };

const NAME = /^Schwung_([a-z]+)_(\d+)_(\d+)$/;
const OBEN = new Vector3(0, 1, 0);

/** Größerer Sprung der Songzeit (ms): Teile sitzen sofort in der Ruhelage */
const SPRUNG_MS = 250;
/** … ebenso, wenn die Figur sich in einem Bild weiter bewegt als das (m) */
const SPRUNG_M = 0.6;
/** fester Rechenschritt der Feder in Sekunden */
const SCHRITT = 1 / 120;

/** Steifen Hut so einhängen, dass er um `at` (Rand am Kopf) wackelt; `hoehe` = Hebel der Feder */
export function schwungHut(hut: Object3D, at: Vector3, hoehe: number): Object3D {
  const gelenk = new Object3D();
  gelenk.name = "Schwung_hut_99_0";
  gelenk.position.copy(at);
  const spitze = new Object3D();
  spitze.name = "Schwung_hut_99_1";
  spitze.position.y = hoehe;
  gelenk.add(spitze);
  gelenk.updateMatrixWorld(true);
  gelenk.attach(hut);
  return gelenk;
}

/** Lose Teile einer Figur in der Grundhaltung einsammeln (null = sie hat keine) */
export function schwungVon(model: Object3D): Schwung | null {
  model.updateMatrixWorld(true);
  const modellQ = model.getWorldQuaternion(new Quaternion()).invert();
  const anfaenge: Array<{ bone: Object3D; art: Art; nr: number }> = [];
  model.traverse((o) => {
    const [, art, nr, glied] = NAME.exec(o.name) ?? [];
    if (art && glied === "0" && ARTEN[art] && o.parent) anfaenge.push({ bone: o, art: ARTEN[art], nr: Number(nr) });
  });
  if (!anfaenge.length) return null;
  const ketten = anfaenge.map(({ bone, art, nr }): Kette => {
    const eltern = bone.parent!;
    const elternQ = eltern.getWorldQuaternion(new Quaternion()).invert();
    const glieder: Glied[] = [];
    for (let b: Object3D | undefined = bone; b;) {
      const naechster: Object3D | undefined = b.children.find((c) => NAME.test(c.name));
      if (!naechster) break;
      const richtung = naechster.getWorldPosition(new Vector3()).sub(b.getWorldPosition(new Vector3())).normalize();
      glieder.push({
        bone: b,
        ruhe: b.quaternion.clone(),
        spitzeLokal: naechster.position.clone(),
        aufrecht: richtung.clone().applyQuaternion(modellQ),
        amKoerper: richtung.clone().applyQuaternion(elternQ),
        haengt: art.haengt[0],
        // die hinteren Glieder reißt schon der Schwung der vorderen mit
        traege: art.traege / (1 + 0.7 * glieder.length),
        weg: new Vector3(),
        tempo: new Vector3(),
        ziel: new Vector3(),
        zielTempo: new Vector3(),
      });
      b = naechster;
    }
    glieder.forEach((g, i) => (g.haengt += ((art.haengt[1] - art.haengt[0]) * i) / Math.max(glieder.length - 1, 1)));
    return { art, nr, eltern, vorn: new Vector3(0, 0, 1).applyQuaternion(elternQ), glieder };
  });
  return { ketten, uhr: null, angehalten: false, laeuft: false, drehung: new Quaternion() };
}

const elternQ = new Quaternion();
const koerperQ = new Quaternion();
const ruheQ = new Quaternion();
const biegung = new Quaternion();
const vorn = new Vector3();
const ansatz = new Vector3();
const folge = new Vector3();
const ziel = new Vector3();
const richtung = new Vector3();
const achse = new Vector3();
const stelle = new Vector3();

/** Richtung `d` höchstens `max` von `z` weg lassen */
function begrenze(d: Vector3, z: Vector3, max: number) {
  const winkel = d.angleTo(z);
  if (winkel <= max) return;
  achse.crossVectors(z, d);
  if (achse.lengthSq() < 1e-12) return void d.copy(z);
  d.copy(z).applyAxisAngle(achse.normalize(), max);
}

/** Richtung `d` nicht weiter nach vorn lassen als `grenze` (Anteil in Richtung `v`) */
function nichtVor(d: Vector3, v: Vector3, grenze: number) {
  const zuWeit = d.dot(v) - grenze;
  if (zuWeit > 0) d.addScaledVector(v, -zuWeit).normalize();
}

/**
 * Lose Teile einen Schritt weiterschwingen lassen. Nach allem anderen aufrufen: Pose, Platz auf der Bühne und Fußkontakt
 * müssen stehen. `kraft`: so viel stärker schlagen Flügel (1 = wie sonst)
 */
export function schwinge(s: Schwung, root: Object3D, f: Pick<Frame, "t" | "playing" | "umbau">, kraft = 1) {
  // angehaltener Song: die Figuren atmen nach der Uhr des Browsers weiter (wie in figur/leben.ts)
  const angehalten = !f.playing && !f.umbau;
  const jetzt = angehalten ? performance.now() : umgebungMs(f);
  // beim Wechsel der Uhr kein Sprung: ein Bild lang steht die Zeit
  const seit = s.uhr === null ? Infinity : s.angehalten === angehalten ? jetzt - s.uhr : 0;
  s.uhr = jetzt;
  s.angehalten = angehalten;
  if (Math.abs(seit) > SPRUNG_MS) s.laeuft = false;
  else if (seit > 0) s.laeuft = true;
  const dt = s.laeuft ? Math.max(seit, 0) / 1000 : 0;
  const schritte = Math.ceil(dt / SCHRITT - 1e-6);
  const h = schritte ? dt / schritte : 0;

  // aufrechte Figur: nur ihre Drehung um die Senkrechte (liegt sie, gilt die letzte)
  root.updateWorldMatrix(true, false);
  vorn.setFromMatrixColumn(root.matrixWorld, 2).normalize();
  if (Math.hypot(vorn.x, vorn.z) > 0.3) s.drehung.setFromAxisAngle(OBEN, Math.atan2(vorn.x, vorn.z));

  for (const { art, nr, eltern, vorn: vornLokal, glieder } of s.ketten) {
    eltern.updateWorldMatrix(true, false);
    eltern.getWorldQuaternion(koerperQ);
    vorn.copy(vornLokal).applyQuaternion(koerperQ);
    const omega = 2 * Math.PI * art.hz;
    const welle = Math.sin((jetzt / 1000) * (art.tempo ?? 3.1) + (art.schlaegt ? 0 : nr * 0.2));
    const wedeln = (art.wedelt ?? 0) * welle;
    const schlag = (art.schlaegt ?? 0) * welle * kraft * Math.sign(glieder[0]?.aufrecht.x ?? 0);
    for (const g of glieder) {
      const { bone } = g;
      bone.parent!.matrixWorld.decompose(ansatz, elternQ, folge);
      const laenge = g.spitzeLokal.length() * folge.x;
      ansatz.copy(bone.position).applyMatrix4(bone.parent!.matrixWorld);
      ruheQ.multiplyQuaternions(elternQ, g.ruhe);
      // Ruhelage: mit dem Körper geneigt …
      folge.copy(g.spitzeLokal).normalize().applyQuaternion(ruheQ);
      // … und je nach Art so, wie es an der aufrechten Figur hängt
      richtung.copy(g.aufrecht).applyQuaternion(s.drehung);
      ziel.copy(folge).lerp(richtung, g.haengt).normalize();
      if (wedeln) ziel.applyAxisAngle(OBEN, wedeln);
      if (schlag) ziel.applyAxisAngle(vorn, schlag);
      const grenze = art.vor === undefined ? 2 : richtung.copy(g.amKoerper).applyQuaternion(koerperQ).dot(vorn) + art.vor;
      nichtVor(ziel, vorn, grenze);

      stelle.copy(ziel).multiplyScalar(laenge).add(ansatz);
      if (!s.laeuft || g.ziel.distanceTo(stelle) > SPRUNG_M) {
        g.weg.set(0, 0, 0);
        g.tempo.set(0, 0, 0);
        g.zielTempo.set(0, 0, 0);
      } else if (h) {
        // Der Körper reißt den Ansatz mit, die Spitze bleibt zurück …
        achse.copy(stelle).sub(g.ziel).divideScalar(dt);
        g.tempo.addScaledVector(g.zielTempo, g.traege).addScaledVector(achse, -g.traege);
        g.zielTempo.copy(achse);
        // … und die Feder zieht sie nach
        for (let k = 0; k < schritte; k++) {
          g.tempo.addScaledVector(g.weg, -omega * omega * h).multiplyScalar(1 / (1 + 2 * art.daempfung * omega * h));
          g.weg.addScaledVector(g.tempo, h);
        }
      }
      if (h || !s.laeuft) g.ziel.copy(stelle);
      // Länge halten, Ausschlag begrenzen
      richtung.copy(ziel).multiplyScalar(laenge).add(g.weg);
      if (richtung.lengthSq() < 1e-12) richtung.copy(ziel);
      richtung.normalize();
      begrenze(richtung, ziel, art.max);
      nichtVor(richtung, vorn, grenze);
      stelle.copy(richtung).sub(ziel).multiplyScalar(laenge);
      // am Anschlag nimmt der Aufprall den Schwung heraus
      if (h) g.tempo.addScaledVector(achse.copy(stelle).sub(g.weg), 0.5 / dt);
      g.weg.copy(stelle);

      // Knochen so drehen, dass seine Spitze dorthin zeigt
      biegung.setFromUnitVectors(folge, richtung);
      bone.quaternion.copy(elternQ).invert().multiply(biegung).multiply(ruheQ);
      bone.updateWorldMatrix(false, false);
    }
  }
}
