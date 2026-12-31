import { TRUSS_Y, TRUSS_Z } from "@/components/stage/layout";
import {
  Vector3,
  Quaternion,
  Color,
  CanvasTexture,
  Euler,
  SRGBColorSpace,
  MeshBasicMaterial,
  BufferGeometry,
  BufferAttribute,
  Object3D,
  Matrix4,
  AdditiveBlending,
  type Group,
  type Mesh,
  type InstancedMesh,
  type SpriteMaterial,
  type Points,
} from "three";
import type { LightFrame } from "@/lib/stage/typen";
import { useRef, useMemo, useEffect } from "react";
import {
  SPARK_COUNT,
  LASER_POINT,
  spotSpark,
  heartOutlineAt,
  heartOutline,
  SPARK_PULSE_GROW,
  sparkPulseAt,
  heartCrumble,
} from "@/lib/stage/laser-funken";
import { STAR_BURST_RAYS, STAR_GLITTER_PER_RAY, cupSparkAt, starBurstRays, starGlitter } from "@/lib/stage/laser-glitzer";
import { useFrame } from "@react-three/fiber";
import { laserStrokes, besideWriting, strokesOf } from "@/lib/stage/laser-figuren";
import { leadFrameSegs, LASER_FAN } from "@/lib/stage/laser-name";
import { Instances } from "@/components/stage/instances";

/**
 * Laser: Fächer, Figuren, Schriftzüge und was aus dem Lichtpunkt des Leads wird.
 */

/** Laser-Ziffer auf der Rückwand: so groß (m je Einheit, Ziffer 1 × 2) und so weit hinter der Traverse */
const DIGIT_UNIT = 1.05;

const DIGIT_Z = -0.42;

/** Mitte der Ziffer, relativ zur Traverse (die Rückwand hat ihre Mitte auf 2,3 m) */
const DIGIT_Y = 2.3 - (TRUSS_Y - 0.1);

const UP_AXIS = new Vector3(0, -1, 0);

const AIM = new Vector3();

const SCALE = new Vector3();

const AT = new Vector3();

const Q = new Quaternion();

const FAN_DIR = new Vector3();

const POINT = new Vector3();

/** Lichtfleck am Treffpunkt der Strahlen: Durchmesser (m) von Kern und Hof */
const SPOT_CORE = 1.0;

const SPARK_COLOR = new Color();

/** Umriss des Funken-Herzens: so viele Striche */
const HEART_SEGS = 40;

const SPOT_HALO = 3.6;

/** weicher runder Lichtpunkt (Mitte hell, nach außen auslaufend) für den Fleck am Treffpunkt der Strahlen */
function softDotTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

const FAN_EULER = new Euler();

const MAX_STROKES = 16;

/** Abstand (m) des Ausrufezeichens hinter dem Namen */
const BANG_GAP = 0.3;

/** Ausrufezeichen: halbe Breite und Höhe auf der Wand (m), für den Rahmen um Name und „!“ */
const BANG_HALF = 0.08 * DIGIT_UNIT;

const BANG_HEIGHT = 0.9 * DIGIT_UNIT;

const STROKE_WHITE = new Color("#ffffff");

/** Farben der Sternstrahlen (je Instanz) */
const TINT = new Color();

const BAND = new Color();

/** Breite des Songtitels auf der Rückwand (m), höchstens so hoch */
const TITLE_WIDTH = 5.6;

const TITLE_MAX_HEIGHT = 0.9;

/** Titel als leuchtende Umrissschrift (weiß, die Farbe kommt vom Material); Breite/Höhe in Metern. `gross`: der Name des Abends, dicker und mit Füllung */
function titleTexture(title: string, gross = false): { texture: CanvasTexture; width: number; height: number } | null {
  if (typeof document === "undefined" || !title.trim()) return null;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const font = "bold 96px system-ui, sans-serif";
  ctx.font = font;
  const textW = Math.ceil(ctx.measureText(title).width) + 32;
  canvas.width = Math.min(2048, textW);
  canvas.height = 128;
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  // zu lange Titel schmaler setzen statt abschneiden
  const squeeze = Math.min(1, canvas.width / textW);
  ctx.setTransform(squeeze, 0, 0, 1, canvas.width / 2, canvas.height / 2);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = gross ? 8 : 5;
  ctx.lineJoin = "round";
  ctx.strokeText(title, 0, 0);
  if (gross) {
    ctx.fillStyle = "rgb(255 255 255 / 0.4)";
    ctx.fillText(title, 0, 0);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const aspect = canvas.width / canvas.height;
  const height = Math.min(gross ? 1.2 : TITLE_MAX_HEIGHT, (gross ? 7 : TITLE_WIDTH) / aspect);
  return { texture, width: height * aspect, height };
}

/**
 * Laser-Fächer von der Traverse – nur bei hoher Energie (Refrain, Drop). Im Countdown eines bekannten Breaks zeichnen
 * sie die Ziffer auf die Rückwand: die Strahlen laufen auf Punkte der gezeichneten Striche, die Striche leuchten.
 */
export function Lasers({
  count,
  lightsRef,
  title = "",
  lead = "",
  guest = "",
  winner = "",
  abend = "",
  stand = "",
}: {
  count: number;
  lightsRef: React.RefObject<LightFrame | null>;
  /** Songtitel: schreiben die Laser zum Einsatz nach dem Break auf die Rückwand */
  title?: string;
  /** Name des Leads: schreiben die Laser zum Schlussakkord auf die Rückwand */
  lead?: string;
  /** Name des Gasts (Gastauftritt): schreiben die Laser zu seinem Einsatz */
  guest?: string;
  /** Titel des Siegers der Zugabe-Abstimmung (lib/stage/sieger-laser.ts) */
  winner?: string;
  /** Name des Abends (lib/stage/eroeffnung.ts) */
  abend?: string;
  /** Halbzeit ohne LED-Wand: „12 VON 24“ */
  stand?: string;
}) {
  const group = useRef<Group>(null);
  const titleMesh = useRef<Mesh>(null);
  const titleMaterial = useRef<MeshBasicMaterial>(null);
  const titleTex = useMemo(() => titleTexture(title), [title]);
  useEffect(() => () => titleTex?.texture.dispose(), [titleTex]);
  const leadTex = useMemo(() => titleTexture(lead), [lead]);
  useEffect(() => () => leadTex?.texture.dispose(), [leadTex]);
  const guestTex = useMemo(() => (guest ? titleTexture(guest) : null), [guest]);
  useEffect(() => () => guestTex?.texture.dispose(), [guestTex]);
  const winnerTex = useMemo(() => (winner ? titleTexture(winner) : null), [winner]);
  useEffect(() => () => winnerTex?.texture.dispose(), [winnerTex]);
  const abendTex = useMemo(() => (abend ? titleTexture(abend, true) : null), [abend]);
  useEffect(() => () => abendTex?.texture.dispose(), [abendTex]);
  const standTex = useMemo(() => (stand ? titleTexture(stand, true) : null), [stand]);
  useEffect(() => () => standTex?.texture.dispose(), [standTex]);
  const beams = useRef<InstancedMesh>(null);
  const strokes = useRef<InstancedMesh>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const strokeMaterial = useRef<MeshBasicMaterial>(null);
  const spot = useRef<Group>(null);
  const spotCore = useRef<SpriteMaterial>(null);
  const spotHalo = useRef<SpriteMaterial>(null);
  const dot = useMemo(() => softDotTexture(), []);
  // Funken aus den Händen unter dem Lichtfleck (Welt-Raum, außerhalb der drehbaren Laser-Gruppe)
  const sparks = useRef<Points>(null);
  const sparkGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3));
    return g;
  }, []);
  useEffect(() => () => sparkGeo.dispose(), [sparkGeo]);
  // Umriss des Funken-Herzens, von den Lasern zum Herzschlag nachgezeichnet (Welt-Raum, dünne Striche)
  const outline = useRef<InstancedMesh>(null);
  const outlineMaterial = useRef<MeshBasicMaterial>(null);
  const cupSpark = useRef<InstancedMesh>(null);
  // Flitter aus dem zerplatzten Stern, der auf die Köpfe rieselt (Welt-Raum, leuchtende Punkte)
  const glitter = useRef<Points>(null);
  const glitterGeo = useMemo(() => {
    const g = new BufferGeometry();
    const n = STAR_BURST_RAYS * STAR_GLITTER_PER_RAY;
    g.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(n * 3), 3));
    return g;
  }, []);
  useEffect(() => () => glitterGeo.dispose(), [glitterGeo]);
  const cupMaterial = useRef<MeshBasicMaterial>(null);
  useEffect(() => () => dot?.dispose(), [dot]);
  const pivot = useMemo(() => new Object3D(), []);
  const m = useMemo(() => new Matrix4(), []);
  // Drehpunkt an der Traverse, Strahl nach unten/vorn: Strahlmitte 7 m unter dem Drehpunkt
  const down = useMemo(() => new Matrix4().makeTranslation(0, -7, 0), []);
  const start = useMemo(() => Array.from({ length: count }, () => new Matrix4()), [count]);
  const strokeStart = useMemo(() => Array.from({ length: MAX_STROKES }, () => new Matrix4()), []);
  useFrame(() => {
    const l = lightsRef.current?.lasers;
    if (!l || !group.current) return;
    group.current.visible = l.on;
    if (sparks.current && !l.on) sparks.current.visible = false;
    if (!l.on) return;
    group.current.rotation.z = l.rotation;
    const b = beams.current;
    const fig = l.figure ? laserStrokes(l.figure.digit, l.figure.draw) : null;
    // Songtitel oder Name des Leads: von links nach rechts aufgedeckt, die Strahlen treffen die „Feder“ (rechte Kante)
    const tex =
      l.title?.text === "lead"
        ? leadTex
        : l.title?.text === "gast"
          ? guestTex
          : l.title?.text === "sieger"
            ? winnerTex
            : l.title?.text === "abend"
              ? abendTex
              : l.title?.text === "stand"
                ? standTex
                : titleTex;
    // Stern und Ausrufezeichen dürfen neben dem Namen stehen – dann teilen sich Figur und Schrift die Strahlen
    const written = (!fig?.length || besideWriting(l.figure?.digit)) && l.title && tex ? l.title : null;
    // das Ausrufezeichen steht rechts hinter dem Namen
    const figX = l.figure?.digit === "ausruf" && written && tex ? tex.width / 2 + BANG_GAP : (l.figure?.x ?? 0);
    const toWall = (x: number, y: number) => AT.set((x - 0.5) * DIGIT_UNIT + figX, DIGIT_Y + (y - 1) * DIGIT_UNIT, DIGIT_Z);
    // zum Songende: Rahmen um den Namen (und das „!“ dahinter), in Metern um die Schriftmitte
    const bangRight = l.figure?.digit === "ausruf" && fig?.length ? figX + BANG_HALF : null;
    const frame =
      written?.frame && tex
        ? strokesOf(leadFrameSegs(tex.width, Math.max(tex.height, BANG_HEIGHT), bangRight), written.frame)
        : [];
    const pen = written?.frame !== undefined && written.frame < 1 ? frame.at(-1) : undefined;
    const flash = frame.length ? (written?.flash ?? 0) : 0;
    const tm = titleMesh.current;
    if (tm) {
      tm.visible = !!written;
      if (written && tex) {
        const mat = titleMaterial.current;
        if (mat && mat.map !== tex.texture) mat.map = tex.texture;
        const shown = Math.max(written.draw, 0.001);
        tm.scale.set(tex.width * shown, tex.height, 1);
        tm.position.set(-tex.width / 2 + (tex.width * shown) / 2, DIGIT_Y, DIGIT_Z);
        tex.texture.repeat.set(shown, 1);
      }
    }
    if (b) {
      for (let i = 0; i < count; i++) {
        if (written && tex && !(fig?.length && i % 2 === 0)) {
          const v = count > 1 ? i / (count - 1) - 0.5 : 0;
          // während der Rahmen entsteht, laufen die Strahlen der Schrift auf seine Spitze
          if (pen) AT.set(pen[2], DIGIT_Y + pen[3], DIGIT_Z);
          else AT.set(-tex.width / 2 + tex.width * written.draw, DIGIT_Y + v * tex.height * 0.7, DIGIT_Z);
          let len = AT.length();
          AIM.copy(AT).normalize();
          // nach dem Aufblitzen des Rahmens: die Strahlen lösen sich von der Wand und fächern weit übers Publikum
          const fan = written.fan ?? 0;
          if (fan > 0) {
            FAN_DIR.copy(UP_AXIS).applyEuler(
              FAN_EULER.set(-LASER_FAN.tilt, 0, v * 2 * LASER_FAN.spread + (written.sweep ?? 0) * LASER_FAN.sweep),
            );
            AIM.lerp(FAN_DIR, fan).normalize();
            len += (14 - len) * fan;
          }
          // zum letzten Ton: alle auf einen Punkt mitten im Publikum (Raum der Laser-Gruppe an der Traverse)
          const collapse = written.collapse ?? 0;
          if (collapse > 0) {
            POINT.set(LASER_POINT[0], LASER_POINT[1] - (TRUSS_Y - 0.1), LASER_POINT[2] - TRUSS_Z);
            len += (POINT.length() - len) * collapse;
            AIM.lerp(POINT.normalize(), collapse).normalize();
          }
          Q.setFromUnitVectors(UP_AXIS, AIM);
          m.compose(AIM.set(0, 0, 0), Q, SCALE.set(1, len / 14, 1));
          b.setMatrixAt(i, m.multiply(down));
        } else if (fig?.length) {
          // Strahl auf einen Punkt der gezeichneten Striche (gleichmäßig verteilt, der letzte auf der Spitze)
          const s = fig[Math.min(fig.length - 1, Math.floor(((i + 0.5) / count) * fig.length))]!;
          const u = i === count - 1 ? 1 : ((i + 0.5) / count) * fig.length - Math.floor(((i + 0.5) / count) * fig.length);
          toWall(s[0] + (s[2] - s[0]) * u, s[1] + (s[3] - s[1]) * u);
          const len = AT.length();
          Q.setFromUnitVectors(UP_AXIS, AIM.copy(AT).normalize());
          m.compose(AIM.set(0, 0, 0), Q, SCALE.set(1, len / 14, 1));
          b.setMatrixAt(i, m.multiply(down));
        } else {
          pivot.rotation.set(-0.35, 0, ((i / Math.max(count - 1, 1)) * 2 - 1) * l.spread);
          pivot.updateMatrix();
          b.setMatrixAt(i, m.multiplyMatrices(pivot.matrix, down));
        }
      }
      b.instanceMatrix.needsUpdate = true;
      b.computeBoundingSphere();
    }
    const st = strokes.current;
    if (st) {
      // Striche auf der Wand in Metern: erst die Figur, dann der Rahmen um den Namen
      const wall: [number, number, number, number][] = [];
      for (const s of fig ?? []) {
        const [x0, y0] = [toWall(s[0], s[1]).x, AT.y];
        wall.push([x0, y0, toWall(s[2], s[3]).x, AT.y]);
      }
      for (const s of frame) wall.push([s[0], DIGIT_Y + s[1], s[2], DIGIT_Y + s[3]]);
      st.visible = wall.length > 0;
      if (wall.length) {
        for (let i = 0; i < MAX_STROKES; i++) {
          const s = wall[i];
          if (!s) {
            st.setMatrixAt(i, m.makeScale(0, 0, 0));
            continue;
          }
          const dx = s[2] - s[0];
          const dy = s[3] - s[1];
          AT.set((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, DIGIT_Z);
          Q.setFromAxisAngle(AIM.set(0, 0, 1), Math.atan2(dy, dx) - Math.PI / 2);
          // geschlossen blitzt der Rahmen auf: die Striche werden kurz breiter
          st.setMatrixAt(i, m.compose(AT, Q, SCALE.set(1 + 1.5 * flash, Math.max(Math.hypot(dx, dy), 0.001), 1)));
        }
        st.instanceMatrix.needsUpdate = true;
        st.computeBoundingSphere();
      }
    }
    // Lichtfleck, wo die Strahlen zusammenfallen (kein echtes Licht: nur zwei leuchtende Sprites)
    const glow = written?.spot ?? 0;
    if (spot.current) {
      spot.current.visible = glow > 0.005;
      if (glow > 0.005) {
        spot.current.position.set(LASER_POINT[0], LASER_POINT[1] - (TRUSS_Y - 0.1), LASER_POINT[2] - TRUSS_Z);
        // zum Herzschlag der Funken blitzt der Fleck weiß auf
        const beat = written?.pulse ?? 0;
        // (nur der Kern wird weiß und etwas größer – ein weißer Hof überstrahlt im Nachglühen das ganze Bild)
        spotCore.current?.color.set(l.color).lerp(STROKE_WHITE, 0.7 + 0.3 * beat);
        if (spotCore.current) spotCore.current.opacity = Math.min(1, glow * (1 + 0.8 * beat));
        spotHalo.current?.color.set(l.color).lerp(STROKE_WHITE, 0.25 * beat);
        if (spotHalo.current) spotHalo.current.opacity = 0.6 * glow;
        spot.current.scale.setScalar(1 + 0.15 * beat);
      }
    }
    // … und aus den Händen darunter steigen Funken auf (ab dem Zusammenfallen der Strahlen), die sich zum Herz sammeln
    const since = written?.collapseMs ?? null;
    if (sparks.current) {
      sparks.current.visible = since !== null && since >= 0;
      if (since !== null && since >= 0) {
        const pos = sparkGeo.getAttribute("position") as BufferAttribute;
        const col = sparkGeo.getAttribute("color") as BufferAttribute;
        SPARK_COLOR.set(l.color).lerp(STROKE_WHITE, 0.6).multiplyScalar(1.6);
        for (let i = 0; i < SPARK_COUNT; i++) {
          const p = spotSpark(i, since, written?.windowMs);
          pos.setXYZ(i, p.x, p.y, p.z);
          col.setXYZ(i, SPARK_COLOR.r * p.glow, SPARK_COLOR.g * p.glow, SPARK_COLOR.b * p.glow);
        }
        pos.needsUpdate = true;
        col.needsUpdate = true;
      }
    }
    // zum Herzschlag zeichnen die Laser den Umriss des Herzens nach (Strich für Strich), danach zerfällt er in Funken
    const ol = outline.current;
    if (ol) {
      const w = since !== null && written?.windowMs ? since / written.windowMs : -1;
      const heart = heartOutlineAt(w);
      const shown = Math.round(heart.draw * HEART_SEGS);
      ol.visible = shown > 0 && heart.glow > 0.01;
      if (ol.visible) {
        const pts = heartOutline(HEART_SEGS, 1 + SPARK_PULSE_GROW * sparkPulseAt(w));
        for (let i = 0; i < shown; i++) {
          const [x0, y0, z0] = pts[i]!;
          const [x1, y1] = pts[(i + 1) % HEART_SEGS]!;
          // nach dem Herzschlag: jeder Strich schrumpft zum Funken und rieselt in die Menge
          const bit = heartCrumble(i, heart.crumble);
          AT.set((x0 + x1) / 2 + bit.dx, (y0 + y1) / 2 + bit.dy, z0);
          Q.setFromAxisAngle(AIM.set(0, 0, 1), Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2);
          ol.setMatrixAt(i, m.compose(AT, Q, SCALE.set(1, Math.hypot(x1 - x0, y1 - y0) * 1.05 * bit.len, 1)));
        }
        ol.count = shown;
        ol.instanceMatrix.needsUpdate = true;
        outlineMaterial.current?.color.set(l.color).lerp(STROKE_WHITE, 0.5);
        if (outlineMaterial.current) outlineMaterial.current.opacity = heart.glow;
      }
      // zum letzten Ton steigt aus den Händen-Schalen darunter ein einzelner Funke senkrecht auf und zerplatzt oben
      // in einen kleinen Stern (Instanz 0 der Funke, danach die Strahlen – ein Zeichenaufruf)
      const rise = cupSpark.current;
      const up = cupSparkAt(w);
      if (rise) {
        rise.visible = !!up && up.glow > 0.01;
        if (up) {
          Q.identity();
          // der Funke selbst: ein kurzer senkrechter Strich, beim Zerplatzen nur noch ein Punkt
          rise.setMatrixAt(0, m.compose(AT.set(up.x, up.y, up.z), Q, SCALE.set(1, 0.28 * (1 - 0.8 * up.burst), 1)));
          const rays = starBurstRays(up.burst);
          rays.forEach((ray, i) => {
            const dx = Math.sin(ray.angle);
            const dy = Math.cos(ray.angle);
            Q.setFromAxisAngle(AIM.set(0, 0, 1), -ray.angle);
            AT.set(up.x + (dx * ray.length) / 2, up.y + (dy * ray.length) / 2, up.z);
            rise.setMatrixAt(i + 1, m.compose(AT, Q, SCALE.set(0.6, ray.length, 0.6)));
            // reihum in den Farben der Armbänder im Publikum (wie dort: Wand-Farbe B, Signal, Wand-Farbe A)
            const lf = lightsRef.current;
            const band = lf ? [lf.wall.colorB, lf.signal.base, lf.wall.colorA][ray.band]! : l.color;
            rise.setColorAt(i + 1, TINT.set(l.color).lerp(STROKE_WHITE, 0.6).lerp(BAND.set(band), ray.tint));
          });
          rise.setColorAt(0, TINT.set(l.color).lerp(STROKE_WHITE, 0.6));
          rise.count = 1 + rays.length;
          rise.instanceMatrix.needsUpdate = true;
          if (rise.instanceColor) rise.instanceColor.needsUpdate = true;
          if (cupMaterial.current) cupMaterial.current.opacity = up.glow;
        }
      }
      // … dessen Flitter lösen sich von den Strahlspitzen und rieseln funkelnd auf die Köpfe
      const gl = glitter.current;
      if (gl) {
        const bits = up ? starGlitter(up.burst) : [];
        gl.visible = bits.length > 0;
        if (up && bits.length) {
          const pos = glitterGeo.getAttribute("position") as BufferAttribute;
          const col = glitterGeo.getAttribute("color") as BufferAttribute;
          const lf = lightsRef.current;
          bits.forEach((b, i) => {
            pos.setXYZ(i, up.x + b.dx, up.y + b.dy, up.z);
            const band = lf ? [lf.wall.colorB, lf.signal.base, lf.wall.colorA][b.band]! : l.color;
            TINT.set(l.color)
              .lerp(STROKE_WHITE, 0.6)
              .lerp(BAND.set(band), b.tint)
              .multiplyScalar(b.fade * (0.35 + 0.65 * b.sparkle));
            col.setXYZ(i, TINT.r, TINT.g, TINT.b);
          });
          glitterGeo.setDrawRange(0, bits.length);
          pos.needsUpdate = true;
          col.needsUpdate = true;
        }
      }
    }
    // alle Strahlen in derselben Farbe: ein Material, ein Zeichenaufruf
    material.current?.color.set(l.color);
    // … und erlöschen zum Schluss
    if (material.current) material.current.opacity = l.intensity * 0.8 * (1 - (written?.out ?? 0));
    // die Striche etwas heller als die Strahlen (dort trifft der Laser die Wand)
    strokeMaterial.current?.color.set(l.color).lerp(STROKE_WHITE, 0.35 + 0.6 * flash);
    // das Herz blendet zum Schluss aus
    if (strokeMaterial.current)
      strokeMaterial.current.opacity = Math.max(flash, Math.min(l.figure?.level ?? 1, frame.length ? (written?.level ?? 1) : 1));
    if (written && titleMaterial.current) {
      titleMaterial.current.color.set(l.color).lerp(STROKE_WHITE, 0.35);
      // der Name des Abends strahlt durch den Nebel der Halle
      if (written.text === "abend" || written.text === "stand")
        titleMaterial.current.color.lerp(STROKE_WHITE, 0.5).multiplyScalar(1.7);
      titleMaterial.current.opacity = written.level;
    }
  });
  return (
    <>
      {/* Funken: leuchtende Punkte (kein Licht), additiv – schwarz = unsichtbar */}
      <points ref={sparks} geometry={sparkGeo} visible={false} frustumCulled={false}>
        <pointsMaterial
          size={0.2}
          map={dot ?? undefined}
          vertexColors
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </points>
      {/* Umriss des Funken-Herzens: dünne leuchtende Laser-Striche (kein Licht) */}
      <instancedMesh ref={outline} args={[undefined, undefined, HEART_SEGS]} visible={false} frustumCulled={false}>
        <boxGeometry args={[0.03, 1, 0.01]} />
        <meshBasicMaterial ref={outlineMaterial} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </instancedMesh>
      {/* Flitter aus dem Stern: leuchtende Punkte (kein Licht), additiv – schwarz = unsichtbar */}
      <points ref={glitter} geometry={glitterGeo} visible={false} frustumCulled={false}>
        <pointsMaterial
          size={0.2}
          map={dot ?? undefined}
          vertexColors
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </points>
      {/* einzelner Funke aus den Händen-Schalen: kurzer leuchtender Strich, oben ein Stern aus Strahlen (kein Licht) */}
      <instancedMesh ref={cupSpark} args={[undefined, undefined, 1 + STAR_BURST_RAYS]} visible={false} frustumCulled={false}>
        <boxGeometry args={[0.05, 1, 0.05]} />
        <meshBasicMaterial ref={cupMaterial} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </instancedMesh>
      <group ref={group} position={[0, TRUSS_Y - 0.1, TRUSS_Z]}>
        <Instances matrices={start} meshRef={beams}>
          <boxGeometry args={[0.025, 14, 0.025]} />
          <meshBasicMaterial ref={material} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
        </Instances>
        {/* gezeichnete Ziffer: dünne leuchtende Striche (Länge 1 je Instanz, skaliert) – nur im Countdown sichtbar */}
        <Instances matrices={strokeStart} meshRef={strokes}>
          <boxGeometry args={[0.07, 1, 0.02]} />
          <meshBasicMaterial ref={strokeMaterial} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
        </Instances>
        {/* Lichtfleck am Treffpunkt der Strahlen zum letzten Ton */}
        {dot && (
          <group ref={spot} visible={false}>
            <sprite scale={SPOT_HALO}>
              <spriteMaterial
                ref={spotHalo}
                map={dot}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
                toneMapped={false}
              />
            </sprite>
            <sprite scale={SPOT_CORE}>
              <spriteMaterial
                ref={spotCore}
                map={dot}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
                toneMapped={false}
              />
            </sprite>
          </group>
        )}
        {/* Songtitel / Name des Leads auf der Rückwand – nur zum Einsatz nach dem Break und zum Schluss sichtbar */}
        {(titleTex ?? leadTex) && (
          <mesh ref={titleMesh} visible={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial
              ref={titleMaterial}
              map={(titleTex ?? leadTex)!.texture}
              transparent
              depthWrite={false}
              blending={AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
        )}
      </group>
    </>
  );
}
