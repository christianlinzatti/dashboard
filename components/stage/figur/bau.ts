import type { CastMember } from "@/lib/song-context/schema";
import type { BandRole } from "@/lib/stage/band";
import type { Look } from "@/lib/avatars/looks";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { type Group, type Material, Mesh, type MeshStandardMaterial, Box3, Vector3, Object3D, AnimationMixer } from "three";
import { applyVertexPbrTo } from "@/lib/avatars/vertex-pbr";
import { outfitById, materialRole } from "@/lib/avatars/outfits";
import { mergeSkinnedParts } from "@/lib/avatars/merge-parts";
import { schildplatzVon } from "@/components/stage/figur/schildplatz";
import { TARGET_HEIGHT } from "@/components/stage/types";
import { gesichtOf } from "@/lib/avatars/gesicht";
import { setzeGesicht, findArms, findHand } from "@/components/stage/pose";
import { MOUTH_GEOMETRY, MOUTH_MATERIAL } from "@/components/stage/figur/leben";
import { handForm, gurtung, micImGriff } from "@/components/stage/griff";
import type { Griffe } from "@/components/stage/figur/typen";
import { dressUp, addMicrophone, type DjPhones, addDjHeadphones, addStrandbrille } from "@/components/stage/Accessories";
import { grosskopfVon } from "@/components/stage/grosskopf";
import { rumpfVon } from "@/components/stage/rumpf";
import { legeGarderobeAn } from "@/components/stage/figur/garderobe";
import type { Garderobe } from "@/lib/avatars/garderobe";
import { captureRest } from "@/components/stage/figur/haltung";
import { findLegs } from "@/components/stage/feet";
import { schwungVon } from "@/components/stage/figur/schwung";
import { istChibi } from "@/lib/stage/kopf";
import { huefteVon } from "@/lib/dance/huefte";

/**
 * Baut eine Figur aus ihrem Modell: Kopie, Outfit, Statur, Gesicht, Zubehör und die Knochen, die die Bühne je Bild
 * bewegt. Läuft einmal je Figur und Song.
 */
export function baueFigur({
  scene,
  avatarId,
  outfitId,
  trim,
  look,
  sings,
  accent,
  rolle,
  tuch,
  kostuem,
  strand,
}: {
  scene: Group;
  avatarId: string;
  outfitId: CastMember["outfit"];
  /** Farbe der Leuchtstreifen */
  trim: CastMember["trim"];
  look: Look;
  /** Sänger halten ein Mikrofon */
  sings: boolean;
  /** Akzentfarbe des Covers */
  accent: string;
  /** Rolle in der Band (Gurt, Kopfhörer) */
  rolle: BandRole | undefined;
  /** Tuch am Mikrofon: zwei Farben, mit Komma getrennt (leer = keins) */
  tuch: string;
  /** Bühnenkostüm (lib/avatars/garderobe.ts) */
  kostuem: Garderobe | null;
  /** der Song spielt am Strand: Sonnenbrille zum Aufsetzen (lib/stage/bild-crew.ts) */
  strand: boolean;
}) {
  const model = cloneSkinned(scene) as Group;
  // zusammengelegte Figurenteile: Farbe/Rauheit/Metall/Leuchten je Eckpunkt (Materialien sind geteilt → nur einmal)
  applyVertexPbrTo(model);
  // Outfit: Anzug, Rüstung und Leuchtstreifen umfärben (Materialien sind zwischen Kopien geteilt → erst kopieren)
  const outfit = outfitId ? outfitById.get(outfitId) : undefined;
  const dyed: Material[] = [];
  if (outfit || trim) {
    model.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const recolor = (m: Material) => {
        const role = materialRole(m.name);
        const color = role === "trim" ? trim : role && outfit ? outfit[role] : undefined;
        if (!color || !("color" in m)) return m;
        const copy = m.clone() as MeshStandardMaterial;
        copy.color.set(color);
        // Leuchtstreifen leuchten in ihrer Farbe (Stärke wie im Original)
        if (role === "trim" && copy.emissive) copy.emissive.set(color);
        dyed.push(copy);
        return copy;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(recolor) : recolor(mesh.material);
    });
  }
  // Teile (Anzug, Rüstung, Leuchtstreifen, Haut …) zu einem Teil zusammenlegen – Farben stehen jetzt fest und wandern
  // in die Eckpunkte: ein Zeichenaufruf statt vier bis fünf (lib/avatars/merge-parts.ts)
  const merged = mergeSkinnedParts(model, kostuem ? (name) => ["suit", "armor"].includes(materialRole(name) ?? "") : undefined);
  model.updateMatrixWorld(true); // Bone-Matrizen aktualisieren, sonst ist die Skinned-Bounding-Box falsch
  const box = new Box3().setFromObject(model, true);
  const size = box.getSize(new Vector3());
  // Statur aus dem Look: etwas größer oder kleiner als die Normalgröße
  const scale = (TARGET_HEIGHT / Math.max(size.y, 0.001)) * look.height;
  model.scale.setScalar(scale);
  model.position.y = -box.min.y * scale;
  // Ruhehöhe der Fußgelenke über dem Boden (für Fußkontakt und Bodenausgleich)
  const footRest = model.getObjectByName("LeftFoot")?.getWorldPosition(new Vector3()).y;
  const ankle = footRest === undefined ? 0 : (footRest - box.min.y) * scale;
  // LED-Gesicht: Balken (Stimme) und Augen (Beat)
  const leds = {
    // LED-Gesicht (5 Balken) oder Visier (3 Pegel) – beide zeigen den Gesang als Balken
    bars: [
      ...[0, 1, 2, 3, 4].map((i) => model.getObjectByName(`FaceLedBar${i}`)),
      ...[0, 1, 2].map((i) => model.getObjectByName(`FaceMeter${i}`)),
    ].filter((b): b is Object3D => !!b),
    eyes: ["FaceLedEyeLeft", "FaceLedEyeRight"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b),
  };
  // Comic-Gesicht: gemaltes Lächeln; zum Singen kommt ein Mund dazu (dunkle Ellipse am Lächeln-Knochen)
  const gesicht = gesichtOf(avatarId);
  if (gesicht) setzeGesicht(model, gesicht);
  const smile = model.getObjectByName("FaceSmile") ?? undefined;
  let mouth: Mesh | undefined;
  if (smile?.parent) {
    // am Kopf auf Höhe des Lächelns (nicht am Lächeln selbst – das wird beim Singen ausgeblendet)
    mouth = new Mesh(MOUTH_GEOMETRY, MOUTH_MATERIAL);
    mouth.position.copy(smile.position).add(new Vector3(0, -0.004, 0.006));
    mouth.visible = false;
    smile.parent.add(mouth);
  }
  // Rücken für die Verbeugung (zwei Glieder teilen sich die Beugung)
  const spine = ["Spine", "Chest"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b);
  // Arme und Hals für Musiker ohne eigene Animation (Keyboard, DJ) und fürs Kopfnicken
  const arms = findArms(model);
  // Finger (DJ zählt den Countdown mit)
  const hands = { left: findHand(model, false), right: findHand(model, true) };
  const form = (right: boolean) => {
    const arm = arms.find((a) => a.right === right);
    return arm ? handForm(arm, right ? hands.right : hands.left) : null;
  };
  const gurt = rolle === "gitarre" || rolle === "bass" ? gurtung(model) : null;
  const griffe: Griffe = { left: form(false), right: form(true) };
  const neck = ["Neck", "Head"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b);
  // Lebendigkeit (lib/dance/life.ts): Augen zum Blinzeln (gemalte Comic-Augen), Brust zum Atmen, Schultern
  const life = {
    eyes: ["FaceEyeLeft", "FaceEyeRight"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b),
    chest: ["Chest"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b),
    shoulders: ["LeftShoulder", "RightShoulder"].map((n) => model.getObjectByName(n)).filter((b): b is Object3D => !!b),
    smile,
  };
  const grosskopf = grosskopfVon(model);
  // Zubehör nach dem Look (Hut, Kopfhörer, Brille) und das Mikrofon für Sänger – in der Grundhaltung angepasst
  const outfitColors = outfit ? [outfit.suit, outfit.armor] : [];
  const palette = [trim, ...outfitColors, "#1d1d24", "#e9e3d6", accent].filter((c): c is string => !!c);
  // der DJ trägt immer Kopfhörer – als eigenes Teil, damit er sie zum Schluss absetzen kann
  const dj = rolle === "dj";
  const extras = dressUp(model, dj ? { ...look, headphones: false } : look, {
    color: palette[Math.floor(look.tint * palette.length)] ?? "#1d1d24",
    accent: trim ?? accent,
    comic: !!smile,
    grosskopf: !!grosskopf,
  });
  // … und wo der Rumpf ist: in runden Bäuchen steckte das gesenkte Mikrofon sonst fest
  const rumpf = sings && griffe.right ? rumpfVon(model) : null;
  const micGriff = rumpf && griffe.right ? { rumpf, griff: griffe.right, lage: micImGriff(griffe.right) } : null;
  if (sings && griffe.right) addMicrophone(griffe.right, extras, tuch ? (tuch.split(",") as [string, string]) : undefined);
  const kostuemTeil =
    kostuem &&
    legeGarderobeAn(
      model,
      kostuem,
      { rumpf: rumpf ?? rumpfVon(model), farbe: trim ?? accent, zweit: outfit?.suit ?? palette[1] ?? "#1d1d24" },
      extras,
    );
  // wer schon eine Brille trägt oder kein Comic-Gesicht hat, braucht keine; Chibis verdeckte sie die großen Augen
  const strandbrille =
    strand && smile && !look.glasses && !istChibi(avatarId) ? addStrandbrille(model, trim ?? accent, extras) : null;
  const phones: DjPhones | null = dj ? addDjHeadphones(model, trim ?? accent, extras) : null;
  const schildplatz = schildplatzVon(model, TARGET_HEIGHT * look.height);
  // Ruhehaltung merken: Clips ohne Spur für einen Knochen (steht dort still) lassen ihn sonst, wie ihn das letzte
  // Bild hinterlassen hat – Beugen und Nicken würden sich aufaddieren
  const rest = captureRest(model);
  const body = { scale, minY: box.min.y, ankle };
  const huefte = huefteVon(model);
  // Ohren, Schweife, Umhänge, Hüte …: schwingen nach
  const schwung = schwungVon(model);
  extras.geometries.push(...merged.geometries);
  extras.materials.push(...merged.materials);
  return {
    root: model,
    mixer: new AnimationMixer(model),
    leds,
    dyed,
    spine,
    smile,
    mouth,
    extras,
    arms,
    hands,
    griffe,
    micGriff,
    grosskopf,
    gurt,
    mund: mouth ?? leds.bars[Math.floor(leds.bars.length / 2)] ?? null,
    neck,
    rest,
    body,
    huefte,
    schildplatz,
    schwung,
    kostuem: kostuemTeil,
    life,
    legs: findLegs(model),
    phones,
    strandbrille,
  };
}

export type Figur = ReturnType<typeof baueFigur>;
