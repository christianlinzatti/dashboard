"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import { Vector3, type Object3D, type PerspectiveCamera } from "three";
import type { Choreography } from "@/lib/dance/typen";
import { LEUCHT_VEIL, leuchtDarkAt, NEON_BONES, NEON_COLORS } from "@/lib/stage/leuchtanzug";
import { neonFigures, neonProps, type NeonFigure } from "./neon-figures";
import type { Frame } from "./types";

/** nach den Figuren (−0,5), damit die Knochen schon in der Pose dieses Bildes stehen */
const NEON_PRIORITY = -0.4;
/** Linienstärke und Kopfgröße in Metern (auf Pixel umgerechnet je Abstand zur Kamera) */
const LINE_M = 0.05;
const HEAD_M = 0.11;
/** Instrumente etwas feiner als die Körper */
const PROP_LINE = 0.6;

const BONE_NAMES = [...new Set(NEON_BONES.flat())];

/** sichtbar nur, wenn das Modell und alle Eltern sichtbar sind */
function shown(o: Object3D | null): boolean {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/**
 * Leuchtanzug-Moment (lib/stage/leuchtanzug.ts): zeichnet die Knochen aller Figuren als Neon-Strichfiguren auf eine
 * 2D-Ebene über dem Dunkel-Schleier – projiziert aus der Kamera, mit Leuchten (Schatten-Unschärfe) und hellem Kern.
 * Nur im Bild, solange der Moment läuft; sonst leer (keine Kosten).
 */
export function NeonSuits({
  choreo,
  frameRef,
  canvasRef,
}: {
  choreo: Choreography;
  frameRef: RefObject<Frame>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  const bones = useMemo(() => new WeakMap<Object3D, Map<string, Object3D>>(), []);
  const drawn = useRef(false);
  const v = useMemo(() => new Vector3(), []);
  const pts = useMemo(() => new Map<string, [number, number]>(), []);

  useFrame(({ camera, size, viewport }) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const f = frameRef.current;
    const dark = f ? leuchtDarkAt(choreo, f.t) : null;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    if (dark === null) {
      if (drawn.current) {
        ctx.clearRect(0, 0, cv.width, cv.height);
        drawn.current = false;
      }
      return;
    }
    const dpr = Math.min(viewport.dpr, 1.5);
    const w = Math.round(size.width * dpr);
    const h = Math.round(size.height * dpr);
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    drawn.current = true;
    ctx.clearRect(0, 0, w, h);
    // eigener Schleier: die Mitte der Bühne bleibt unter dem Blackout-Verlauf sonst hell
    ctx.fillStyle = `rgba(0,0,0,${LEUCHT_VEIL * dark})`;
    ctx.fillRect(0, 0, w, h);
    const cam = camera as PerspectiveCamera;
    const pxPerM = (dist: number) => h / (2 * Math.tan(((cam.fov ?? 50) * Math.PI) / 360) * Math.max(dist, 0.1));
    const figures = [...neonFigures].sort((a: NeonFigure, b: NeonFigure) => a.key.localeCompare(b.key));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = dark;
    const colorOf = new Map<string, string>();
    // Leuchten: breit und weich in der Farbe, darüber ein heller Kern
    const glow = (path: Path2D, color: string, width: number) => {
      ctx.shadowColor = color;
      ctx.shadowBlur = Math.max(6, width * 2.5);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, width);
      ctx.stroke(path);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = Math.max(1, width * 0.35);
      ctx.stroke(path);
    };
    figures.forEach((fig, i) => {
      const color = NEON_COLORS[i % NEON_COLORS.length]!;
      colorOf.set(fig.id, color);
      if (!shown(fig.root)) return;
      let map = bones.get(fig.root);
      if (!map) {
        map = new Map();
        for (const n of BONE_NAMES) {
          const b = fig.root.getObjectByName(n);
          if (b) map.set(n, b);
        }
        bones.set(fig.root, map);
      }
      const hips = map.get("Hips");
      if (!hips) return;
      pts.clear();
      let behind = false;
      for (const [n, b] of map) {
        b.getWorldPosition(v);
        if (n === "Hips") {
          const scale = pxPerM(v.distanceTo(cam.position));
          pts.set("_scale", [scale, 0]);
        }
        v.project(cam);
        if (v.z > 1) behind = true;
        pts.set(n, [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]);
      }
      if (behind) return;
      const scale = pts.get("_scale")![0];
      const path = new Path2D();
      for (const [a, b] of NEON_BONES) {
        const p = pts.get(a);
        const q = pts.get(b);
        if (!p || !q) continue;
        path.moveTo(p[0], p[1]);
        path.lineTo(q[0], q[1]);
      }
      const head = pts.get("Head");
      const r = HEAD_M * scale;
      if (head) {
        path.moveTo(head[0] + r, head[1] - r * 0.6);
        path.arc(head[0], head[1] - r * 0.6, r, 0, Math.PI * 2);
      }
      glow(path, color, LINE_M * scale);
    });
    // Instrumente der Musiker: Umrisse in der Farbe ihres Spielers
    for (const prop of neonProps) {
      if (!shown(prop.obj)) continue;
      prop.obj.updateWorldMatrix(true, false);
      prop.obj.getWorldPosition(v);
      const scale = pxPerM(v.distanceTo(cam.position));
      const path = new Path2D();
      let behind = false;
      for (const shape of prop.shapes) {
        shape.pts.forEach(([x, y, z], k) => {
          v.set(x, y, z).applyMatrix4(prop.obj.matrixWorld).project(cam);
          if (v.z > 1) behind = true;
          const px = ((v.x + 1) / 2) * w;
          const py = ((1 - v.y) / 2) * h;
          if (k === 0) path.moveTo(px, py);
          else path.lineTo(px, py);
        });
        if (shape.closed) path.closePath();
      }
      if (behind) continue;
      glow(path, colorOf.get(prop.owner) ?? NEON_COLORS[0], LINE_M * PROP_LINE * scale);
    }
    ctx.globalAlpha = 1;
  }, NEON_PRIORITY);
  return null;
}
